(() => {
  "use strict";

  const { model, viewport } = globalThis.FeynmanDrawingBoard;
  const maxHistory = 100;
  const minEdgeDragLength = 12;

  function sanitizeParticle(particle) {
    if (!particle) return undefined;
    if (particle.kind === "custom") {
      const name = typeof particle.name === "string" ? particle.name.trim() : "";
      return name ? { kind: "custom", name } : undefined;
    }
    return particle;
  }

  function sameHover(a, b) {
    if (a === b) return true;
    if (!a || !b) return false;
    return a.kind === b.kind && a.id === b.id && a.vertexId === b.vertexId && a.edgeId === b.edgeId;
  }

  function selectionExists(diagram, selection) {
    if (!selection) return false;
    if (selection.kind === "vertex") return diagram.vertices.some((v) => v.id === selection.id);
    if (selection.kind === "edge") return diagram.edges.some((e) => e.id === selection.id);
    return false;
  }

  function createSampleDiagram() {
    const preset = (id) => ({ kind: "preset", id });
    const endpoint = (id, x, y) => ({ id, x, y, marker: "none" });
    return {
      ...model.createDiagram("e⁻ e⁺ → μ⁻ μ⁺"),
      vertices: [
        endpoint("e-minus", 100, 93),
        endpoint("e-plus", 100, 273),
        { id: "left", x: 267, y: 183, marker: "dot" },
        { id: "right", x: 453, y: 183, marker: "dot" },
        endpoint("mu-minus", 620, 93),
        endpoint("mu-plus", 620, 273)
      ],
      edges: [
        { id: "in-e-minus", from: "e-minus", to: "left", particle: preset("electron") },
        { id: "in-e-plus", from: "e-plus", to: "left", particle: preset("positron") },
        { id: "exchange", from: "left", to: "right", particle: preset("virtual-photon") },
        { id: "out-mu-minus", from: "right", to: "mu-minus", particle: preset("muon") },
        { id: "out-mu-plus", from: "right", to: "mu-plus", particle: preset("antimuon") }
      ]
    };
  }

  /**
   * @param {Diagram} initialDiagram
   */
  function createEditor(initialDiagram) {
    const errors = model.validateDiagram(initialDiagram);
    if (errors.length) {
      throw new Error(`Invalid initial diagram: ${errors.join(", ")}`);
    }

    let diagram = initialDiagram;
    /** @type {"select" | "add-vertex" | "add-edge"} */
    let tool = "select";
    /** @type {{kind: "vertex" | "edge", id: string} | null} */
    let selection = null;
    let hover = null;
    let snapToGrid = true;
    /** @type {Particle | null} */
    let draftParticle = { kind: "preset", id: "virtual-photon" };
    /** @type {LineKind | null} */
    let draftLineKind = null;
    let draftBend = 0;
    /** @type {Diagram[]} */
    let undoStack = [];
    /** @type {Diagram[]} */
    let redoStack = [];
    /** @type {any} */
    let interaction = null;

    const listeners = new Set();

    function pushHistory(previousDiagram) {
      undoStack = [...undoStack.slice(-(maxHistory - 1)), previousDiagram];
      redoStack = [];
    }

    function commit(nextDiagram, nextSelection = selection) {
      const validation = model.validateDiagram(nextDiagram);
      if (validation.length) {
        throw new Error(`Invalid diagram transition: ${validation.join(", ")}`);
      }
      if (nextDiagram !== diagram) {
        pushHistory(diagram);
        diagram = nextDiagram;
      }
      selection = selectionExists(diagram, nextSelection) ? nextSelection : null;
      notify();
    }

    function tidyLayout(mode = "angle") {
      const points = diagram.vertices.map(v => ({ ...v }));
      const byId = new Map(points.map(v => [v.id, v]));
      const constraints = [];
      const angles = [0, 30, 45, 60];
      for (const edge of diagram.edges) {
        if (edge.from === edge.to || edge.bend) continue;
        const a = byId.get(edge.from), b = byId.get(edge.to);
        const dx = b.x - a.x, dy = b.y - a.y;
        if (!dx && !dy) continue;
        const angle = Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI;
        const closest = angles.reduce((best, v) => Math.abs(angle - v) < Math.abs(angle - best) ? v : best);
        const rad = (mode === "length" ? angle : closest) * Math.PI / 180;
        constraints.push({ a, b, ux: (Math.sign(dx) || 1) * Math.cos(rad),
          uy: (Math.sign(dy) || 1) * Math.sin(rad), length: Math.hypot(dx, dy) });
      }
      if (!constraints.length) {
        if (mode === "angle") tidyUnconnected();
        return true;
      }
      const lengths = constraints.map(e => e.length).sort((a,b) => a-b);
      const middle = Math.floor(lengths.length / 2);
      const commonLength = (lengths[middle] + lengths[Math.floor((lengths.length-1)/2)]) / 2;
      // A tree can keep every original line length. Around a cycle the endpoints
      // must also meet, so lengths may need to change to realize the directions.
      const adjacency = new Map(points.map(v => [v, []]));
      for (const edge of constraints) {
        adjacency.get(edge.a).push(edge);
        adjacency.get(edge.b).push(edge);
      }
      const seen = new Set();
      for (const root of points) {
        if (seen.has(root) || !adjacency.get(root).length) continue;
        const queue = [root], edges = new Set();
        const positions = new Map([[root, { x: root.x, y: root.y }]]);
        seen.add(root);
        for (let i = 0; i < queue.length; i++) {
          const current = queue[i], position = positions.get(current);
          for (const edge of adjacency.get(current)) {
            edges.add(edge);
            const forward = edge.a === current;
            const next = forward ? edge.b : edge.a;
            if (seen.has(next)) continue;
            const length = mode === "angle" ? edge.length : commonLength;
            const step = forward ? length : -length;
            positions.set(next, { x: position.x + edge.ux * step, y: position.y + edge.uy * step });
            seen.add(next);
            queue.push(next);
          }
        }
        if (edges.size === queue.length - 1 || mode === "both") {
          const adjustment = axis => queue.reduce((sum,v) => sum + v[axis] - positions.get(v)[axis], 0) / queue.length;
          const tx = adjustment("x"), ty = adjustment("y");
          for (const v of queue) {
            v.x = positions.get(v).x + tx;
            v.y = positions.get(v).y + ty;
          }
          continue;
        }
        for (let pass = 0; pass < 1000; pass++) {
          let maxError = 0;
          for (const { a, b, ux, uy } of edges) {
            if (mode === "length") {
              const dx = b.x - a.x, dy = b.y - a.y;
              const distance = Math.hypot(dx, dy);
              const error = distance - commonLength;
              maxError = Math.max(maxError, Math.abs(error));
              const cx = (distance ? dx / distance : ux) * error / 2;
              const cy = (distance ? dy / distance : uy) * error / 2;
              a.x += cx; a.y += cy;
              b.x -= cx; b.y -= cy;
              continue;
            }
            const offset = -(b.x - a.x) * uy + (b.y - a.y) * ux;
            maxError = Math.max(maxError, Math.abs(offset));
            a.x -= uy * offset / 2; a.y += ux * offset / 2;
            b.x += uy * offset / 2; b.y -= ux * offset / 2;
          }
          if (maxError < 0.00001) break;
        }
      }
      // Incompatible directions on a closed cycle can force an edge to collapse.
      if (constraints.some(({ a, b, ux, uy, length }) =>
        (mode !== "angle" && Math.abs(Math.hypot(b.x-a.x, b.y-a.y) - commonLength) > 0.001) ||
        (mode !== "length" && ((b.x-a.x)*ux + (b.y-a.y)*uy < Math.min(4, length / 2) ||
          Math.abs((b.y-a.y)*ux - (b.x-a.x)*uy) > 0.001)))) return false;
      const xs = points.map(v => v.x), ys = points.map(v => v.y);
      const left = Math.min(...xs), top = Math.min(...ys);
      const right = Math.max(...xs), bottom = Math.max(...ys);
      const scale = Math.min(1, 688 / (right-left || 1), 328 / (bottom-top || 1));
      const shiftX = Math.max(16-left*scale, Math.min(0, 704-right*scale));
      const shiftY = Math.max(16-top*scale, Math.min(0, 344-bottom*scale));
      for (const p of points) {
        p.x = p.x * scale + shiftX;
        p.y = p.y * scale + shiftY;
      }
      if (points.some((v,i) => Math.hypot(v.x-diagram.vertices[i].x, v.y-diagram.vertices[i].y) > 0.0001)) {
        commit({ ...diagram, vertices: points });
      }
      return true;
    }

    function tidyUnconnected() {
      const vertices = diagram.vertices;
      if (vertices.length < 2) return;
      // Nearby coordinates form a column or row. Keep their original order.
      function bands(axis) {
        const sorted = [...vertices].sort((a, b) => a[axis] - b[axis]);
        const ranks = new Map();
        let start = -Infinity;
        let rank = -1;
        for (const vertex of sorted) {
          if (vertex[axis] - start > 32) {
            start = vertex[axis];
            rank++;
          }
          ranks.set(vertex.id, rank);
        }
        return { ranks, count: rank + 1 };
      }
      const columns = bands("x");
      const rows = bands("y");
      const heights = Array(rows.count).fill(1);
      const slots = new Map();
      const positions = [...vertices].sort((a, b) => a.y - b.y).map(vertex => {
        const col = columns.ranks.get(vertex.id);
        const row = rows.ranks.get(vertex.id);
        const key = [col, row].join(",");
        const slot = slots.get(key) ?? 0;
        slots.set(key, slot + 1);
        heights[row] = Math.max(heights[row], slot + 1);
        return { id: vertex.id, col, row, slot };
      });
      let totalRows = 0;
      const starts = heights.map(height => {
        const start = totalRows;
        totalRows += height;
        return start;
      });
      const xStep = Math.min(170, 580 / Math.max(1, columns.count - 1));
      const yStep = Math.min(90, 256 / Math.max(1, totalRows - 1));
      const coords = new Map(positions.map(({ id, col, row, slot }) => [id, {
        x: Math.round(360 + (col - (columns.count - 1) / 2) * xStep),
        y: Math.round(180 + (starts[row] + slot - (totalRows - 1) / 2) * yStep)
      }]));
      if (vertices.some(v => v.x !== coords.get(v.id).x || v.y !== coords.get(v.id).y)) {
        commit({ ...diagram, vertices: vertices.map(v => ({ ...v, ...coords.get(v.id) })) });
      }
    }

    function buildDraftEdgeOverlay() {
      if (interaction?.type !== "draw-edge") return null;
      const particle = sanitizeParticle(draftParticle);
      const spec = {};
      if (particle) spec.particle = particle;
      if (draftLineKind) spec.lineKind = draftLineKind;
      const style = model.resolveEdgeStyle(spec);
      return {
        fromPoint: interaction.startPoint,
        toPoint: interaction.currentPoint,
        bend: draftBend,
        lineKind: style.lineKind,
        label: style.label,
        snapVertexId: interaction.snapVertexId
      };
    }

    function getState() {
      return {
        diagram,
        tool,
        selection,
        hover,
        snapToGrid,
        draftParticle,
        draftLineKind,
        draftBend,
        canUndo: undoStack.length > 0,
        canRedo: redoStack.length > 0,
        mergeTarget: interaction?.mergeTarget,
        isDragging: interaction?.type === "drag-vertex",
        isDrawingEdge: interaction?.type === "draw-edge",
        draftEdge: buildDraftEdgeOverlay()
      };
    }

    function notify() {
      const snapshot = getState();
      for (const listener of listeners) listener(snapshot);
    }

    function subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }

    function effectiveSnap(modifiers) {
      return modifiers?.shiftKey ? !snapToGrid : snapToGrid;
    }

    function findVertexNear(point, excludeId = null) {
      const hit = viewport.hitTest(diagram, point);
      if (hit?.kind === "vertex" && hit.id !== excludeId) {
        return diagram.vertices.find((vertex) => vertex.id === hit.id) ?? null;
      }
      return null;
    }

    function finishEdgeDrawing(point, modifiers) {
      if (interaction?.type !== "draw-edge") return false;
      const snapVertex = findVertexNear(point, interaction.startVertexId);
      const endPoint = snapVertex
        ? { x: snapVertex.x, y: snapVertex.y }
        : viewport.snapPoint(point, effectiveSnap(modifiers));

      const distance = Math.hypot(
        endPoint.x - interaction.startPoint.x,
        endPoint.y - interaction.startPoint.y
      );
      if ((snapVertex && snapVertex.id === interaction.startVertexId) || (!snapVertex && distance < minEdgeDragLength)) {
        interaction = null;
        notify();
        return false;
      }

      const startDiagram = diagram;
      let next = diagram;
      let fromId = interaction.startVertexId;
      if (!fromId) {
        fromId = model.nextVertexId(next);
        next = model.addVertex(next, {
          id: fromId,
          x: interaction.startPoint.x,
          y: interaction.startPoint.y,
          marker: "dot"
        });
      }
      let toId = snapVertex ? snapVertex.id : null;
      if (!toId) {
        toId = model.nextVertexId(next);
        next = model.addVertex(next, {
          id: toId,
          x: endPoint.x,
          y: endPoint.y,
          marker: "dot"
        });
      }

      const edgeId = model.nextEdgeId(next);
      const particle = sanitizeParticle(draftParticle);
      const edgeSpec = { id: edgeId, from: fromId, to: toId, bend: draftBend };
      if (particle) edgeSpec.particle = particle;
      if (draftLineKind) edgeSpec.lineKind = draftLineKind;
      next = model.addEdge(next, edgeSpec);

      interaction = null;
      pushHistory(startDiagram);
      diagram = next;
      selection = null;
      notify();
      return true;
    }

    function setTool(nextTool) {
      if (nextTool !== "select" && nextTool !== "add-vertex" && nextTool !== "add-edge") return;
      if (interaction) cancelInteraction();
      tool = nextTool;
      if (nextTool === "add-edge") selection = null;
      notify();
    }

    function setSnapToGrid(enabled) {
      snapToGrid = Boolean(enabled);
      notify();
    }

    function setDraftParticle(particle) {
      if (draftParticle?.kind !== particle?.kind || draftParticle?.id !== particle?.id) draftLineKind = null;
      draftParticle = particle;
      notify();
    }

    function setDraftLineKind(lineKind) {
      draftLineKind = lineKind && Object.hasOwn(model.lineKinds, lineKind) ? lineKind : null;
      notify();
    }

    function setTitle(title) {
      const trimmed = typeof title === "string" ? title.trim() : "";
      if (!trimmed || trimmed === diagram.title) return;
      commit(model.updateTitle(diagram, trimmed));
    }

    function replaceDiagram(nextDiagram, options = {}) {
      if (interaction) interaction = null;
      const recordHistory = options.recordHistory ?? true;
      const validation = model.validateDiagram(nextDiagram);
      if (validation.length) {
        throw new Error(`Invalid diagram: ${validation.join(", ")}`);
      }
      if (recordHistory) {
        pushHistory(diagram);
      } else {
        undoStack = [];
        redoStack = [];
      }
      diagram = nextDiagram;
      selection = options.selection && selectionExists(diagram, options.selection) ? options.selection : null;
      hover = null;
      notify();
    }

    function select(nextSelection) {
      selection = selectionExists(diagram, nextSelection) ? nextSelection : null;
      notify();
    }

    function undo() {
      if (interaction) cancelInteraction();
      if (!undoStack.length) return false;
      redoStack = [...redoStack, diagram];
      diagram = undoStack[undoStack.length - 1];
      undoStack = undoStack.slice(0, -1);
      if (!selectionExists(diagram, selection)) selection = null;
      hover = null;
      notify();
      return true;
    }

    function redo() {
      if (interaction) cancelInteraction();
      if (!redoStack.length) return false;
      undoStack = [...undoStack, diagram];
      diagram = redoStack[redoStack.length - 1];
      redoStack = redoStack.slice(0, -1);
      if (!selectionExists(diagram, selection)) selection = null;
      hover = null;
      notify();
      return true;
    }

    function addVertexAt(point, spec = {}) {
      const pos = viewport.clampPoint(point);
      const id = spec.id ?? model.nextVertexId(diagram);
      const next = model.addVertex(diagram, { ...spec, id, x: pos.x, y: pos.y });
      commit(next, { kind: "vertex", id });
      return id;
    }

    function updateVertex(id, patch) {
      const next = model.updateVertex(diagram, id, patch);
      commit(next, { kind: "vertex", id });
    }

    function setDraftBend(bend) {
      draftBend = bend;
      notify();
    }

    function addLoop(id) {
      const vertex = diagram.vertices.find(item => item.id === id);
      const bend = vertex.y < 105 ? -1 : 1;
      addEdgeBetween(id, id, { bend, particle: draftParticle, lineKind: draftLineKind ?? undefined });
    }

    function addEdgeBetween(from, to, spec = {}) {
      const id = spec.id ?? model.nextEdgeId(diagram);
      const nextSpec = { ...spec, id, from, to };
      if (Object.hasOwn(nextSpec, "particle")) {
        const cleaned = sanitizeParticle(nextSpec.particle);
        if (cleaned) nextSpec.particle = cleaned;
        else delete nextSpec.particle;
      }
      const next = model.addEdge(diagram, nextSpec);
      commit(next, { kind: "edge", id });
      return id;
    }

    function updateEdge(id, patch) {
      const nextPatch = { ...patch };
      if (Object.hasOwn(nextPatch, "particle")) {
        nextPatch.particle = sanitizeParticle(nextPatch.particle);
      }
      const next = model.updateEdge(diagram, id, nextPatch);
      commit(next, { kind: "edge", id });
    }

    function reverseSelectedEdge() {
      if (selection?.kind !== "edge") return false;
      commit(model.reverseEdge(diagram, selection.id), selection);
      return true;
    }

    function deleteSelection() {
      if (!selection) return false;
      if (selection.kind === "vertex") {
        commit(model.removeVertex(diagram, selection.id), null);
        return true;
      }
      if (selection.kind === "edge") {
        commit(model.removeEdge(diagram, selection.id), null);
        return true;
      }
      return false;
    }

    function cancelInteraction() {
      if (!interaction) return false;
      if (interaction.type === "drag-vertex") {
        diagram = interaction.startDiagram;
        if (!selectionExists(diagram, selection)) selection = null;
      }
      interaction = null;
      notify();
      return true;
    }

    function pointerDown(point, pointerId = 0, modifiers = {}) {
      if (tool === "add-edge") {
        if (interaction?.type === "draw-edge" && interaction.mode === "click") {
          finishEdgeDrawing(point, modifiers);
          return { capture: false };
        }
        const snapVertex = findVertexNear(point);
        const startPoint = snapVertex
          ? { x: snapVertex.x, y: snapVertex.y }
          : viewport.snapPoint(point, effectiveSnap(modifiers));
        interaction = {
          type: "draw-edge",
          pointerId,
          mode: "drag",
          startVertexId: snapVertex ? snapVertex.id : null,
          startPoint,
          currentPoint: startPoint,
          snapVertexId: null,
          dragged: false
        };
        notify();
        return { capture: true };
      }

      if (tool === "add-vertex") {
        const target = viewport.snapPoint(point, effectiveSnap(modifiers));
        const startDiagram = diagram;
        const id = model.nextVertexId(diagram);
        diagram = model.addVertex(diagram, { id, x: target.x, y: target.y, marker: "dot" });
        selection = { kind: "vertex", id };
        interaction = {
          type: "drag-vertex",
          pointerId,
          vertexId: id,
          offsetX: 0,
          offsetY: 0,
          startDiagram,
          moved: true
        };
        notify();
        return { capture: true };
      }

      const hit = viewport.hitTest(diagram, point);
      if (hit?.kind === "vertex" || hit?.kind === "endpoint") {
        const vertexId = hit.kind === "vertex" ? hit.id : hit.vertexId;
        const vertex = diagram.vertices.find((item) => item.id === vertexId);
        if (!vertex) return { capture: false };
        selection = { kind: "vertex", id: vertexId };
        interaction = {
          type: "drag-vertex",
          pointerId,
          vertexId,
          offsetX: vertex.x - point.x,
          offsetY: vertex.y - point.y,
          startDiagram: diagram,
          moved: false
        };
        notify();
        return { capture: true };
      }

      if (hit?.kind === "edge") {
        selection = { kind: "edge", id: hit.id };
        notify();
        return { capture: false };
      }

      if (selection !== null) {
        selection = null;
        notify();
      }
      return { capture: false };
    }

    function pointerMove(point, pointerId = 0, modifiers = {}) {
      if (interaction?.type === "drag-vertex") {
        if (interaction.pointerId !== pointerId) return;
        const raw = {
          x: point.x + interaction.offsetX,
          y: point.y + interaction.offsetY
        };
        const snapped = viewport.snapPoint(raw, effectiveSnap(modifiers));
        let target = snapped, distance = 14;
        for (const v of diagram.vertices) {
          if (v.id === interaction.vertexId) continue;
          const d = Math.min(Math.hypot(v.x-raw.x, v.y-raw.y), Math.hypot(v.x-snapped.x, v.y-snapped.y));
          if (d < distance) { target = v; distance = d; }
        }
        const changed = interaction.mergeTarget !== target.id;
        interaction.mergeTarget = target.id;
        const current = diagram.vertices.find((item) => item.id === interaction.vertexId);
        if (current && (changed || current.x !== target.x || current.y !== target.y)) {
          diagram = model.moveVertex(diagram, interaction.vertexId, target.x, target.y);
          interaction.moved = true;
          notify();
        }
        return;
      }

      if (interaction?.type === "draw-edge") {
        if (interaction.mode === "drag" && interaction.pointerId !== pointerId) return;
        const dist = Math.hypot(point.x - interaction.startPoint.x, point.y - interaction.startPoint.y);
        if (dist > 8) interaction.dragged = true;
        const snapVertex = findVertexNear(point, interaction.startVertexId);
        interaction.snapVertexId = snapVertex ? snapVertex.id : null;
        interaction.currentPoint = snapVertex
          ? { x: snapVertex.x, y: snapVertex.y }
          : viewport.snapPoint(point, effectiveSnap(modifiers));
        notify();
        return;
      }

      const nextHover = viewport.hitTest(diagram, point);
      if (!sameHover(hover, nextHover)) {
        hover = nextHover;
        notify();
      }
    }

    function pointerUp(point, pointerId = 0, modifiers = {}) {
      if (interaction?.type === "drag-vertex") {
        if (interaction.pointerId !== pointerId) return;
        if (interaction.moved && interaction.startDiagram !== diagram) {
          const { vertexId, mergeTarget } = interaction;
          if (mergeTarget) {
            const source = diagram.vertices.find(v => v.id === vertexId);
            const dest = diagram.vertices.find(v => v.id === mergeTarget);
            const merged = { ...dest };
            if (!dest.label && source.label) {
              merged.label = source.label;
              merged.labelSide = source.labelSide;
            }
            if (source.marker === "cross" || dest.marker === "none") merged.marker = source.marker;
            diagram = {
              ...diagram,
              vertices: diagram.vertices.filter(v => v !== source).map(v => v === dest ? merged : v),
              edges: diagram.edges.map(e => ({ ...e,
                from: e.from === vertexId ? mergeTarget : e.from,
                to: e.to === vertexId ? mergeTarget : e.to
              }))
            };
            selection = { kind: "vertex", id: mergeTarget };
            hover = null;
          }
          pushHistory(interaction.startDiagram);
        }
        interaction = null;
        notify();
        return;
      }

      if (interaction?.type === "draw-edge" && interaction.mode === "drag") {
        if (interaction.pointerId !== pointerId) return;
        if (!interaction.dragged) {
          interaction.mode = "click";
          notify();
          return;
        }
        finishEdgeDrawing(point, modifiers);
      }
    }

    function pointerLeave() {
      if (!interaction && hover !== null) {
        hover = null;
        notify();
      }
    }

    function doubleClick(point, modifiers = {}) {
      if (tool !== "select") return false;
      if (viewport.hitTest(diagram, point)) return false;
      const target = viewport.snapPoint(point, effectiveSnap(modifiers));
      addVertexAt(target, { marker: "dot" });
      return true;
    }

    return Object.freeze({
      getState,
      subscribe,
      setTool,
      setSnapToGrid,
      setDraftParticle,
      setDraftLineKind,
      setTitle,
      tidyLayout,
      replaceDiagram,
      select,
      undo,
      redo,
      addVertexAt,
      updateVertex,
      addEdgeBetween,
      addLoop,
      setDraftBend,
      updateEdge,
      reverseSelectedEdge,
      deleteSelection,
      cancelInteraction,
      pointerDown,
      pointerMove,
      pointerUp,
      pointerLeave,
      doubleClick
    });
  }

  globalThis.FeynmanDrawingBoard.createSampleDiagram = createSampleDiagram;
  globalThis.FeynmanDrawingBoard.createEditor = createEditor;
})();
