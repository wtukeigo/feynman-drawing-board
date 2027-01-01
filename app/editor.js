// What the pointer and the buttons do to a diagram. No DOM here: the page passes points in diagram coordinates.
(() => {
  "use strict";

  const { model, viewport } = globalThis.FeynmanDrawingBoard;
  const maxHistory = 200;
  const tools = ["select", "line", "vertex", ...model.noteKinds];
  const key = item => item.kind + ":" + item.id;
  const near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function createSampleDiagram() {
    const preset = id => ({ kind: "preset", id });
    const at = (id, x, y) => ({ id, x, y, marker: "none" });
    return {
      ...model.createDiagram("e⁻ e⁺ → μ⁻ μ⁺"),
      vertices: [at("e-minus", 100, 93), at("e-plus", 100, 273), at("left", 267, 183), at("right", 453, 183), at("mu-minus", 620, 93), at("mu-plus", 620, 273)],
      edges: [
        { id: "in-e-minus", from: "e-minus", to: "left", particle: preset("electron") },
        { id: "in-e-plus", from: "e-plus", to: "left", particle: preset("positron") },
        { id: "exchange", from: "left", to: "right", particle: preset("virtual-photon") },
        { id: "out-mu-minus", from: "right", to: "mu-minus", particle: preset("muon") },
        { id: "out-mu-plus", from: "right", to: "mu-plus", particle: preset("antimuon") }
      ]
    };
  }

  /** @param {Diagram} initialDiagram */
  function createEditor(initialDiagram) {
    const errors = model.validateDiagram(initialDiagram);
    if (errors.length) throw new Error(`Invalid initial diagram: ${errors.join(", ")}`);

    let diagram = initialDiagram;
    let tool = "select";
    /** @type {{kind: "vertex" | "edge" | "note", id: string}[]} */
    let selected = [];
    let hover = null, target = null, draft = null, marquee = null;
    let snap = true;
    /** Style of the next line: particle, lineKind, arrow, color, bend. */
    let next = { lineKind: "fermion" };
    let nextMarker = "bullet";
    let undoStack = [], redoStack = [], mergeKey = null;
    let action = null, clipboard = null;
    const listeners = new Set();

    const vertexOf = (id, d = diagram) => d.vertices.find(v => v.id === id);
    const edgeOf = id => diagram.edges.find(e => e.id === id);
    const noteOf = id => diagram.notes?.find(n => n.id === id);
    const exists = ({ kind, id }) => Boolean({ vertex: vertexOf, edge: edgeOf, note: noteOf }[kind](id));
    const isSelected = item => selected.some(s => key(s) === key(item));

    // ---- State ----
    /** Round marks that change the shape of the one selected item. */
    function handles() {
      if (selected.length !== 1 || action?.type === "move" || draft) return [];
      const [{ kind, id }] = selected;
      if (kind === "edge") {
        const edge = edgeOf(id), curve = model.edgeGeometry(diagram, edge, false);
        if (!curve.length) return [];
        const { x, y } = curve.at(0.5);
        return [{ type: edge.from === edge.to ? "loop" : "bend", id, x, y }];
      }
      if (kind === "vertex") {
        const vertex = vertexOf(id);
        if (!model.markers[vertex.marker].sizable) return [];
        const { rx, ry } = model.markerRadii(vertex);
        return [{ type: "size", id, x: vertex.x + rx * Math.SQRT1_2, y: vertex.y + ry * Math.SQRT1_2 }];
      }
      const note = noteOf(id);
      return note.kind === "text" ? [] : [{ type: "start", id, x: note.x, y: note.y }, { type: "end", id, x: note.x2, y: note.y2 }];
    }
    function getState() {
      return {
        diagram, tool, selected, selection: selected.length === 1 ? selected[0] : null, hover, target, draft, marquee, snap, next, nextMarker,
        handles: handles(), showGrid: snap, canUndo: undoStack.length > 0, canRedo: redoStack.length > 0, canPaste: Boolean(clipboard),
        busy: action?.type ?? null
      };
    }
    function notify() {
      const state = getState();
      for (const listener of listeners) listener(state);
    }
    function subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
    function remember(previous, merge) {
      // Typing a name or moving a slider is one step back, not one per key.
      if (!merge || merge !== mergeKey) undoStack = [...undoStack.slice(1 - maxHistory), previous];
      mergeKey = merge ?? null;
      redoStack = [];
    }
    function commit(changed, selection = selected, merge) {
      const problems = model.validateDiagram(changed);
      if (problems.length) throw new Error(`Invalid diagram transition: ${problems.join(", ")}`);
      if (changed !== diagram) {
        remember(diagram, merge);
        diagram = changed;
      }
      selected = selection.filter(exists);
      hover = null;
      notify();
    }
    function step(from, to) {
      cancel();
      if (!from.length) return false;
      to.push(diagram);
      diagram = from.pop();
      selected = selected.filter(exists);
      hover = mergeKey = null;
      notify();
      return true;
    }
    const undo = () => step(undoStack, redoStack);
    const redo = () => step(redoStack, undoStack);

    // ---- Settings ----
    function setTool(name) {
      if (!tools.includes(name)) return;
      cancel();
      tool = name;
      if (name !== "select") selected = [];
      notify();
    }
    function setSnap(on) { snap = Boolean(on); notify(); }
    function setNext(spec) { next = { ...spec }; notify(); }
    function setNextMarker(marker) { nextMarker = marker; notify(); }

    // ---- Changes from buttons and fields ----
    function select(items) {
      const list = Array.isArray(items) ? items : items ? [items] : [];
      selected = list.filter(exists);
      mergeKey = null;
      notify();
    }
    function selectAll() {
      cancel();
      tool = "select";
      select([...diagram.vertices.map(v => ({ kind: "vertex", id: v.id })), ...diagram.edges.map(e => ({ kind: "edge", id: e.id })), ...(diagram.notes ?? []).map(n => ({ kind: "note", id: n.id }))]);
    }
    function setTitle(title) {
      const trimmed = typeof title === "string" ? title.trim() : "";
      if (trimmed && trimmed !== diagram.title) commit(model.updateTitle(diagram, trimmed));
    }
    function updateSettings(patch) {
      const changed = { ...diagram, ...patch };
      for (const [name, value] of Object.entries(patch)) if (value === undefined) delete changed[name];
      commit(changed);
    }
    function replaceDiagram(changed, { recordHistory = true, selection = [] } = {}) {
      const problems = model.validateDiagram(changed);
      if (problems.length) throw new Error(`Invalid diagram: ${problems.join(", ")}`);
      cancel();
      if (recordHistory) remember(diagram);
      else { undoStack = []; redoStack = []; }
      diagram = changed;
      tool = "select";
      selected = selection.filter(exists);
      hover = null;
      notify();
    }
    /** Put another diagram to the right of this one. */
    function insertDiagram(part) {
      if (!diagram.vertices.length && !diagram.notes?.length) return replaceDiagram({ ...part, title: diagram.title });
      cancel();
      const here = spanOf(diagram), there = spanOf(part), round = v => Math.round(v / 15) * 15;
      const { diagram: changed, added } = model.insert(diagram, part, { x: round(here.right + 90 - there.left), y: round((here.top + here.bottom - there.top - there.bottom) / 2) });
      tool = "select";
      commit(changed, added);
    }
    function spanOf({ vertices, notes = [] }) {
      const points = [...vertices, ...notes, ...notes.filter(n => n.kind !== "text").map(n => ({ x: n.x2, y: n.y2 }))];
      const xs = points.map(p => p.x), ys = points.map(p => p.y);
      return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
    }
    const clean = patch => {
      if (patch.particle?.kind !== "custom") return patch;
      const name = patch.particle.name.trim();
      return { ...patch, particle: name ? { kind: "custom", name } : undefined };
    };
    /** The arrow of an antiparticle points against time, to the left, whichever way the line was drawn. */
    function aim(d, id) {
      const edge = d.edges.find(e => e.id === id), from = vertexOf(edge.from, d), to = vertexOf(edge.to, d);
      if (edge.particle?.kind !== "preset" || edge.from === edge.to || model.resolveEdgeStyle(edge).arrow !== -1 || from.x - to.x <= 0.2 * Math.abs(from.y - to.y)) return d;
      const turned = model.reverseEdge(d, id);
      return edge.momentum ? model.updateEdge(turned, id, { momentum: { ...edge.momentum, reverse: !edge.momentum.reverse } }) : turned;
    }
    const withPatch = (d, id, patch) => { const changed = model.updateEdge(d, id, clean(patch)); return patch.particle ? aim(changed, id) : changed; };
    const updateVertex = (id, patch, merge) => commit(model.updateVertex(diagram, id, patch), [{ kind: "vertex", id }], merge);
    const updateEdge = (id, patch, merge) => commit(withPatch(diagram, id, patch), [{ kind: "edge", id }], merge);
    const updateNote = (id, patch, merge) => commit(model.updateNote(diagram, id, patch), [{ kind: "note", id }], merge);
    /** One patch for every selected line, or for every selected item when it is a colour. */
    /** patch: fields for every selected thing, or a function that gives the fields for one line. */
    function updateSelected(patch, merge) {
      let changed = diagram;
      for (const { kind, id } of selected) {
        if (kind === "edge") changed = withPatch(changed, id, typeof patch === "function" ? patch(edgeOf(id)) : patch);
        else if (Object.keys(patch).every(name => name === "color")) changed = kind === "vertex" ? model.updateVertex(changed, id, patch) : model.updateNote(changed, id, patch);
      }
      commit(changed, selected, merge);
    }
    function addVertexAt(point, spec = {}) {
      const id = spec.id ?? model.nextVertexId(diagram);
      commit(model.addVertex(diagram, { ...spec, id, x: point.x, y: point.y }), [{ kind: "vertex", id }]);
      return id;
    }
    function addEdgeBetween(from, to, spec = {}) {
      const id = spec.id ?? model.nextEdgeId(diagram);
      commit(model.addEdge(diagram, { ...clean(spec), id, from, to }), [{ kind: "edge", id }]);
      return id;
    }
    /** A line that starts and ends at the vertex, in the widest gap between its other lines. */
    function addLoop(id) {
      const others = diagram.edges.filter(e => e.from === id || e.to === id), vertex = vertexOf(id);
      const free = [-90, 90, 0, 180].map(angle => {
        const p = { x: vertex.x + 60 * Math.cos(angle * Math.PI / 180), y: vertex.y + 60 * Math.sin(angle * Math.PI / 180) };
        return { angle, room: Math.min(90, ...others.map(e => { const c = model.edgeGeometry(diagram, e, false); return Math.min(...[0.1, 0.2, 0.3, 0.5, 0.7, 0.8, 0.9].map(s => near(c.at(s), p))); })) };
      });
      const best = free.reduce((a, b) => b.room > a.room + 1 ? b : a);
      return addEdgeBetween(id, id, { ...next, bend: undefined, ...(best.angle === -90 ? {} : { loopAngle: best.angle }) });
    }
    /** Give every line its own end again. */
    function detach(id) {
      const ends = diagram.edges.flatMap(e => [e.from === id && [e, "from"], e.to === id && [e, "to"]].filter(Boolean)).slice(1);
      if (!ends.length) return;
      const vertex = vertexOf(id);
      let changed = diagram;
      const made = [];
      for (const [edge, side] of ends) {
        const curve = model.edgeCurve(edge, vertexOf(edge.from), vertexOf(edge.to)), p = curve.at(side === "from" ? Math.min(0.3, 24 / curve.length) : 1 - Math.min(0.3, 24 / curve.length));
        const free = model.nextVertexId(changed);
        changed = model.addVertex(changed, { id: free, x: Math.round(curve.length ? p.x : vertex.x + 24), y: Math.round(p.y), marker: "none" });
        changed = model.updateEdge(changed, edge.id, { [side]: free });
        made.push({ kind: "vertex", id: free });
      }
      commit(changed, made);
    }
    function reverseSelected() {
      const edges = selected.filter(s => s.kind === "edge");
      if (edges.length) commit(edges.reduce((d, e) => model.reverseEdge(d, e.id), diagram));
    }
    /** A point in the middle of the selected line. */
    function splitSelected() {
      if (selected.length !== 1 || selected[0].kind !== "edge") return;
      const { diagram: changed, vertexId } = model.splitEdge(diagram, selected[0].id, 0.5);
      commit(changed, [{ kind: "vertex", id: vertexId }]);
    }
    function deleteSelection() {
      if (!selected.length) return false;
      cancel();
      let changed = diagram;
      const has = (list, id) => list?.some(item => item.id === id);
      for (const { kind, id } of selected) if (kind === "note") changed = model.removeNote(changed, id);
      for (const { kind, id } of selected) if (kind === "edge" && has(changed.edges, id)) changed = model.removeEdge(changed, id);
      for (const { kind, id } of selected) if (kind === "vertex" && has(changed.vertices, id)) changed = model.removeVertex(changed, id);
      commit(changed, []);
      return true;
    }

    // ---- Copies ----
    function part() {
      const ids = new Set(selected.map(key));
      const edges = diagram.edges.filter(e => ids.has("edge:" + e.id) || (ids.has("vertex:" + e.from) && ids.has("vertex:" + e.to)));
      const ends = new Set(edges.flatMap(e => [e.from, e.to]));
      return { vertices: diagram.vertices.filter(v => ids.has("vertex:" + v.id) || ends.has(v.id)), edges, notes: (diagram.notes ?? []).filter(n => ids.has("note:" + n.id)) };
    }
    function copy() {
      if (!selected.length) return false;
      clipboard = { part: part(), times: 0 };
      notify();
      return true;
    }
    function paste() {
      if (!clipboard) return false;
      cancel();
      clipboard.times += 1;
      const offset = 30 * clipboard.times, { diagram: changed, added } = model.insert(diagram, clipboard.part, { x: offset, y: offset });
      tool = "select";
      commit(changed, added);
      return true;
    }
    function duplicate() {
      if (!selected.length) return false;
      const { diagram: changed, added } = model.insert(diagram, part(), { x: 30, y: 30 });
      commit(changed, added);
      return true;
    }

    // ---- Moving and arranging ----
    /** Ids that move together: selected points and notes, and the ends of selected lines. */
    function moving(items = selected) {
      const vertices = new Set(), notes = new Set();
      for (const { kind, id } of items) {
        if (kind === "vertex") vertices.add(id);
        else if (kind === "note") notes.add(id);
        else { const e = edgeOf(id); vertices.add(e.from); vertices.add(e.to); }
      }
      return { vertices, notes };
    }
    function shifted(base, { vertices, notes }, dx, dy) {
      return {
        ...base, vertices: base.vertices.map(v => vertices.has(v.id) ? { ...v, x: v.x + dx, y: v.y + dy } : v),
        ...(base.notes ? { notes: base.notes.map(n => notes.has(n.id) ? { ...n, x: n.x + dx, y: n.y + dy, ...(n.x2 === undefined ? {} : { x2: n.x2 + dx, y2: n.y2 + dy }) } : n) } : {})
      };
    }
    function nudge(dx, dy) {
      if (!selected.length) return false;
      commit(shifted(diagram, moving(), dx, dy), selected, "nudge");
      return true;
    }
    /** "flip-x", "flip-y" or "turn", for the selection or the whole diagram. */
    function transform(change) {
      const all = !selected.length || selected.length === 1;
      const { vertices, notes } = all ? moving([...diagram.vertices.map(v => ({ kind: "vertex", id: v.id })), ...(diagram.notes ?? []).map(n => ({ kind: "note", id: n.id }))]) : moving();
      if (!vertices.size && !notes.size) return;
      const box = spanOf({ vertices: diagram.vertices.filter(v => vertices.has(v.id)), notes: (diagram.notes ?? []).filter(n => notes.has(n.id)) });
      const cx = (box.left + box.right) / 2, cy = (box.top + box.bottom) / 2;
      const ids = new Set([...[...vertices].map(id => "vertex:" + id), ...[...notes].map(id => "note:" + id),
        ...diagram.edges.filter(e => vertices.has(e.from) && vertices.has(e.to)).map(e => "edge:" + e.id)]);
      const tidy = v => Math.round(v * 100) / 100;
      const maps = {
        "flip-x": [p => ({ x: tidy(2 * cx - p.x), y: p.y }), { mirrored: true }],
        "flip-y": [p => ({ x: p.x, y: tidy(2 * cy - p.y) }), { mirrored: true }],
        turn: [p => ({ x: tidy(cx - (p.y - cy)), y: tidy(cy + (p.x - cx)) }), { turn: 90 }]
      };
      const [map, options] = maps[change];
      commit(model.transform(diagram, map, { ...options, ids }));
    }
    /** Selected points on one row ("y") or one column ("x"), or evenly spaced along it ("space"). */
    function align(how) {
      const points = diagram.vertices.filter(v => moving().vertices.has(v.id));
      if (points.length < 2) return;
      const place = new Map(points.map(v => [v.id, { x: v.x, y: v.y }]));
      if (how === "space") {
        const { left, right, top, bottom } = spanOf({ vertices: points }), axis = right - left >= bottom - top ? "x" : "y";
        const sorted = [...points].sort((a, b) => a[axis] - b[axis]), first = sorted[0][axis], gap = (sorted.at(-1)[axis] - first) / (sorted.length - 1);
        sorted.forEach((v, i) => { place.get(v.id)[axis] = first + gap * i; });
      } else {
        const mean = points.reduce((sum, v) => sum + v[how], 0) / points.length;
        for (const p of place.values()) p[how] = snap ? Math.round(mean / 15) * 15 : mean;
      }
      commit({ ...diagram, vertices: diagram.vertices.map(v => place.has(v.id) ? { ...v, ...place.get(v.id) } : v) });
    }

    /**
     * Turn straight lines to the nearest of 0, 30, 45, 60 and 90 degrees ("angle"), give them one length ("length"), or "both".
     * Returns false when a closed shape makes that impossible.
     */
    function tidyLayout(mode = "angle") {
      const points = diagram.vertices.map(v => ({ ...v })), byId = new Map(points.map(v => [v.id, v]));
      const constraints = [];
      for (const edge of diagram.edges) {
        if (edge.from === edge.to || edge.bend) continue;
        const a = byId.get(edge.from), b = byId.get(edge.to), dx = b.x - a.x, dy = b.y - a.y;
        if (!dx && !dy) continue;
        const angle = Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI;
        const closest = [0, 30, 45, 60, 90].reduce((best, v) => Math.abs(angle - v) < Math.abs(angle - best) ? v : best);
        const rad = (mode === "length" ? angle : closest) * Math.PI / 180;
        constraints.push({ a, b, ux: (Math.sign(dx) || 1) * Math.cos(rad), uy: (Math.sign(dy) || 1) * Math.sin(rad), length: Math.hypot(dx, dy) });
      }
      if (!constraints.length) return true;
      const lengths = constraints.map(e => e.length).sort((a, b) => a - b), middle = lengths.length / 2;
      const commonLength = (lengths[Math.floor(middle)] + lengths[Math.ceil(middle) - 1]) / 2;
      // A tree can keep every line length. Around a cycle the ends must also meet, so lengths may change.
      const adjacency = new Map(points.map(v => [v, []]));
      for (const edge of constraints) { adjacency.get(edge.a).push(edge); adjacency.get(edge.b).push(edge); }
      const seen = new Set();
      for (const root of points) {
        if (seen.has(root) || !adjacency.get(root).length) continue;
        const queue = [root], edges = new Set(), positions = new Map([[root, { x: root.x, y: root.y }]]);
        seen.add(root);
        for (const current of queue) {
          const position = positions.get(current);
          for (const edge of adjacency.get(current)) {
            edges.add(edge);
            const forward = edge.a === current, other = forward ? edge.b : edge.a;
            if (seen.has(other)) continue;
            const reach = (forward ? 1 : -1) * (mode === "angle" ? edge.length : commonLength);
            positions.set(other, { x: position.x + edge.ux * reach, y: position.y + edge.uy * reach });
            seen.add(other);
            queue.push(other);
          }
        }
        if (edges.size === queue.length - 1 || mode === "both") {
          const shift = axis => queue.reduce((sum, v) => sum + v[axis] - positions.get(v)[axis], 0) / queue.length;
          const tx = shift("x"), ty = shift("y");
          for (const v of queue) { v.x = positions.get(v).x + tx; v.y = positions.get(v).y + ty; }
          continue;
        }
        for (let pass = 0; pass < 1000; pass += 1) {
          let worst = 0;
          for (const { a, b, ux, uy } of edges) {
            const dx = b.x - a.x, dy = b.y - a.y;
            let cx, cy, error;
            if (mode === "length") {
              const distance = Math.hypot(dx, dy);
              error = distance - commonLength;
              cx = (distance ? dx / distance : ux) * error / 2; cy = (distance ? dy / distance : uy) * error / 2;
            } else {
              error = dy * ux - dx * uy;
              cx = -uy * error / 2; cy = ux * error / 2;
            }
            worst = Math.max(worst, Math.abs(error));
            a.x += cx; a.y += cy; b.x -= cx; b.y -= cy;
          }
          if (worst < 0.00001) break;
        }
      }
      // Directions that do not fit together can force a line to collapse.
      if (constraints.some(({ a, b, ux, uy, length }) =>
        (mode !== "angle" && Math.abs(near(a, b) - commonLength) > 0.001) ||
        (mode !== "length" && ((b.x - a.x) * ux + (b.y - a.y) * uy < Math.min(4, length / 2) ||
          Math.abs((b.y - a.y) * ux - (b.x - a.x) * uy) > 0.001)))) return false;
      if (points.some((v, i) => near(v, diagram.vertices[i]) > 0.0001)) commit({ ...diagram, vertices: points });
      return true;
    }

    // ---- Pointer ----
    // hints: {labels, reach, extend, free}. reach: diagram units per screen pixel, for hit distances.
    const snapped = (point, { free } = {}) => viewport.snapPoint(point, free ? !snap : snap);
    const closeEnough = (point, { reach = 1 } = {}) => viewport.hitTest({ ...diagram, edges: [], notes: [] }, point, { reach });
    /** Where a line would start or end: a vertex, a point on a line, or the grid. */
    function landing(point, hints, from) {
      const vertex = closeEnough(point, hints);
      if (vertex) { const { x, y } = vertexOf(vertex.id); return { kind: "vertex", id: vertex.id, x, y }; }
      const edge = viewport.nearestEdge(diagram, point, 9 * (hints.reach ?? 1));
      if (edge && edge.s > 0.03 && edge.s < 0.97) return edge;
      if (!from || !hints.extend) return { kind: "free", ...snapped(point, hints) };
      // Shift: steps of 15 degrees.
      const length = near(from, point), angle = Math.round(Math.atan2(point.y - from.y, point.x - from.x) * 12 / Math.PI) * Math.PI / 12;
      return { kind: "free", x: from.x + length * Math.cos(angle), y: from.y + length * Math.sin(angle) };
    }
    // Make the landing real. Returns the diagram and the id of the vertex.
    function settle(d, place) {
      if (place.kind === "vertex") return { diagram: d, id: place.id };
      if (place.kind === "edge") { const r = model.splitEdge(d, place.id, place.s); return { diagram: r.diagram, id: r.vertexId }; }
      const id = model.nextVertexId(d);
      return { diagram: model.addVertex(d, { id, x: place.x, y: place.y, marker: "none" }), id };
    }
    const markOf = place => place.kind === "free" ? null : place;

    function pointerDown(point, hints = {}) {
      const { reach = 1, extend = false } = hints;
      mergeKey = null;
      if (tool === "line") {
        // The second click of a line. Like points and text it counts on release, so that a second finger can still turn it into a pinch.
        if (action?.type === "line" && action.clicked) { action.last = true; return true; }
        const start = landing(point, hints);
        action = { type: "line", start, far: start, moved: false };
        target = markOf(start);
        notify();
        return true;
      }
      if (tool === "vertex" || tool === "text") { action = { type: "place" }; return true; }
      if (tool !== "select") {
        action = { type: "note", kind: tool, start: snapped(point, hints), before: diagram };
        return true;
      }

      const handle = handles().find(h => near(h, point) <= 11 * reach);
      if (handle) { action = { type: "handle", handle, before: diagram, origin: point }; notify(); return true; }
      const hit = viewport.hitTest(diagram, point, hints);
      if (!hit) {
        action = { type: "marquee", origin: point, kept: extend ? selected : [] };
        return true;
      }
      const item = { kind: hit.kind, id: hit.id };
      if (extend) {
        selected = isSelected(item) ? selected.filter(s => key(s) !== key(item)) : [...selected, item];
        notify();
        return false;
      }
      const group = isSelected(item) && selected.length > 1;
      if (!group) selected = [item];
      const before = { before: diagram, origin: point, reach };
      if (group) action = { type: "move", ...before, ids: moving(), single: null, clicked: item };
      else if (hit.label && !hit.label.tip && hit.label.role === "name" && !(item.kind === "note" && noteOf(item.id).kind === "text")) {
        // The name of a line or a vertex moves on its own. The name of a note moves with the note.
        const owner = item.kind === "edge" ? edgeOf(item.id) : item.kind === "vertex" ? vertexOf(item.id) : null;
        action = owner ? { type: "label", ...before, item, offset: owner.labelOffset ?? { x: 0, y: 0 } } : { type: "move", ...before, ids: moving([item]), single: null };
      } else if (item.kind === "edge" && !hit.label?.tip) {
        const edge = edgeOf(item.id);
        action = { type: "handle", ...before, handle: { type: edge.from === edge.to ? "loop" : "bend", id: edge.id } };
      } else {
        const id = hit.label?.tip ?? (item.kind === "vertex" ? item.id : null);
        action = { type: "move", ...before, ids: id ? { vertices: new Set([id]), notes: new Set() } : moving([item]), single: id };
      }
      hover = null;
      notify();
      return true;
    }
    function setToolQuietly(name) { tool = name; target = null; notify(); }
    /** Put a point or a text where the pointer was released. */
    function placeThing(point, hints) {
      const kind = tool;
      tool = "select";
      target = null;
      if (kind === "text") {
        const changed = model.addNote(diagram, { kind, ...snapped(point, hints), text: I18N.t("note.sample") });
        return commit(changed, [{ kind: "note", id: changed.notes.at(-1).id }]);
      }
      const made = settle(diagram, landing(point, hints));
      commit(model.updateVertex(made.diagram, made.id, { marker: nextMarker }), [{ kind: "vertex", id: made.id }]);
    }

    function pointerMove(point, hints = {}) {
      const { reach = 1 } = hints;
      if (!action) {
        if (tool === "line" || tool === "vertex") {
          const found = markOf(landing(point, hints));
          if (key(found ?? { kind: "", id: "" }) !== key(target ?? { kind: "", id: "" }) || found?.x !== target?.x || found?.y !== target?.y) { target = found; notify(); }
          return;
        }
        const handle = tool === "select" && handles().some(h => near(h, point) <= 11 * reach);
        const found = tool === "select" ? handle ? { kind: "handle", id: "" } : viewport.hitTest(diagram, point, hints) : null;
        if ((found && key(found)) !== (hover && key(hover))) { hover = found; notify(); }
        return;
      }
      if (action.type === "line") {
        const { start } = action;
        if (near(point, start) > 8 * reach) action.moved = true;
        if (near(point, start) > near(action.far, start)) action.far = { x: point.x, y: point.y };
        const end = landing(point, hints, start), loop = start.kind !== "free" && end.kind === start.kind && end.id === start.id && near(end, start) < 9 * reach;
        target = loop ? (near(action.far, start) > 40 ? start : null) : markOf(end);
        draft = loop && target ? { edge: { ...clean(next), ...loopToward(start, action.far), from: "a", to: "a" }, from: start, to: start }
          : { edge: { ...clean(next), from: "a", to: "b" }, from: start, to: end };
        notify();
        return;
      }
      if (action.type === "note") {
        const end = snapped(point, hints);
        if (near(end, action.start) < 6) return;
        diagram = model.addNote(action.before, { kind: action.kind, ...action.start, x2: end.x, y2: end.y });
        selected = [{ kind: "note", id: diagram.notes.at(-1).id }];
        notify();
        return;
      }
      if (action.type === "marquee") {
        const { origin } = action;
        if (!marquee && near(point, origin) < 4 * reach) return;
        marquee = { x: origin.x, y: origin.y, x2: point.x, y2: point.y };
        const inside = p => p.x >= Math.min(origin.x, point.x) && p.x <= Math.max(origin.x, point.x) && p.y >= Math.min(origin.y, point.y) && p.y <= Math.max(origin.y, point.y);
        const found = [
          ...diagram.vertices.filter(inside).map(v => ({ kind: "vertex", id: v.id })),
          ...diagram.edges.filter(e => inside(vertexOf(e.from)) && inside(vertexOf(e.to))).map(e => ({ kind: "edge", id: e.id })),
          ...(diagram.notes ?? []).filter(n => inside(n) && (n.kind === "text" || inside({ x: n.x2, y: n.y2 }))).map(n => ({ kind: "note", id: n.id }))
        ];
        selected = [...action.kept, ...found.filter(item => !action.kept.some(s => key(s) === key(item)))];
        notify();
        return;
      }
      if (action.type === "place") return;
      // A click that trembles is still a click.
      if (!action.moved && near(point, action.origin) < 4 * reach) return;
      action.moved = true;
      const dx = point.x - action.origin.x, dy = point.y - action.origin.y;
      if (action.type === "label") {
        let offset = { x: Math.round(action.offset.x + dx), y: Math.round(action.offset.y + dy) };
        if (Math.hypot(offset.x, offset.y) < 5) offset = undefined;
        const update = action.item.kind === "edge" ? model.updateEdge : model.updateVertex;
        diagram = update(action.before, action.item.id, { labelOffset: offset });
      } else if (action.type === "move") moveTo(point, dx, dy, hints);
      else shape(point, hints);
      notify();
    }
    function moveTo(point, dx, dy, hints) {
      const { before, ids, single } = action;
      target = null;
      if (!single) {
        const shift = snapped({ x: dx, y: dy }, hints);
        diagram = shifted(before, ids, shift.x, shift.y);
        return;
      }
      const start = before.vertices.find(v => v.id === single), raw = { x: start.x + dx, y: start.y + dy }, reach = hints.reach ?? 1;
      let to = snapped(raw, hints), best = 12 * reach;
      for (const v of before.vertices) {
        if (v.id === single || near(v, raw) >= best) continue;
        best = near(v, raw);
        target = { kind: "vertex", id: v.id, x: v.x, y: v.y };
      }
      if (!target) {
        const edge = viewport.nearestEdge(before, raw, 8 * reach, e => e.from === single || e.to === single);
        if (edge && edge.s > 0.04 && edge.s < 0.96) target = edge;
      }
      if (target) to = target;
      diagram = model.moveVertex(before, single, to.x, to.y);
    }
    function shape(point, hints) {
      const { before, handle } = action;
      if (handle.type === "bend") {
        const edge = before.edges.find(e => e.id === handle.id), from = vertexOf(edge.from), to = vertexOf(edge.to);
        let bend = model.bendThrough(from, point, to);
        // Straight lines and half circles are easy to hit.
        const chord = near(from, to), off = Math.abs(bend) * 0.255 * chord;
        if (!hints.free) {
          if (off < 7 * (hints.reach ?? 1)) bend = 0;
          else if (Math.abs(Math.abs(bend) - model.halfCircle) < 0.16) bend = Math.sign(bend) * model.halfCircle;
        }
        diagram = model.updateEdge(before, edge.id, { bend: Math.round(bend * 1000) / 1000 });
      } else if (handle.type === "loop") {
        const edge = before.edges.find(e => e.id === handle.id);
        diagram = model.updateEdge(before, edge.id, loopToward(vertexOf(edge.from), point, hints));
      } else if (handle.type === "size") {
        const vertex = vertexOf(handle.id), { rx, ry } = model.markerRadii(before.vertices.find(v => v.id === handle.id));
        const grow = Math.hypot((point.x - vertex.x) / rx, (point.y - vertex.y) / ry);
        diagram = model.updateVertex(before, vertex.id, { size: Math.round(Math.min(200, Math.max(4, Math.sqrt(rx * ry) * grow))) });
      } else {
        const { x, y } = snapped(point, hints);
        diagram = model.updateNote(before, handle.id, handle.type === "start" ? { x, y } : { x2: x, y2: y });
      }
    }
    // A loop from the vertex whose far side is at the point, turned in steps of 15 degrees.
    function loopToward(vertex, point, { free } = {}) {
      const step = free ? 1 : 15, angle = Math.round(Math.atan2(point.y - vertex.y, point.x - vertex.x) * 180 / Math.PI / step) * step;
      return { loopAngle: angle, loopSize: Math.round(Math.min(200, Math.max(12, near(vertex, point) / 2))) };
    }

    function finishLine(point, hints) {
      const { start, far } = action, reach = hints.reach ?? 1;
      const end = landing(point, hints, start);
      const loop = start.kind !== "free" && end.kind === start.kind && end.id === start.id && near(end, start) < 9 * reach;
      const before = diagram;
      action = draft = target = null;
      if (loop ? near(far, start) <= 40 : near(end, start) < 12 * Math.min(1, reach)) { notify(); return false; }
      const first = settle(diagram, start);
      let second = first;
      if (!loop) {
        // The line under the end may just have been cut by the start.
        const place = end.kind === "edge" && end.id === start.id && start.kind === "edge" ? viewport.nearestEdge(first.diagram, end, 9) ?? { kind: "free", x: end.x, y: end.y } : end;
        second = settle(first.diagram, place);
      }
      const id = model.nextEdgeId(second.diagram);
      const spec = { ...clean(next), id, from: first.id, to: second.id, ...(loop ? { ...loopToward(start, far), bend: undefined } : {}) };
      diagram = before;
      commit(aim(model.addEdge(second.diagram, spec), id), [{ kind: "edge", id }]);
      return true;
    }

    function pointerUp(point, hints = {}) {
      if (!action) return;
      if (action.type === "line") {
        if (action.clicked && !action.last) return;
        if (action.moved || action.last) finishLine(point, hints);
        else { action.clicked = true; notify(); }
        return;
      }
      const { type, before, moved, single, clicked } = action, to = target;
      action = target = null;
      if (type === "marquee") {
        if (!marquee) selected = [];
        marquee = null;
        notify();
        return;
      }
      if (type === "note") {
        if (diagram === before) {
          const { x, y } = snapped(point, hints);
          const size = { brace: [0, 90], arrow: [60, 0], cut: [0, 120], box: [120, 90], cone: [90, 0] };
          // Undone below as one step.
          diagram = model.addNote(before, { kind: tool, x, y, x2: x + size[tool][0], y2: y + size[tool][1] });
          selected = [{ kind: "note", id: diagram.notes.at(-1).id }];
        }
        remember(before);
        setToolQuietly("select");
        return;
      }
      if (type === "place") { placeThing(point, hints); return; }
      if (!moved) {
        // Clicking one of several selected items picks it.
        if (type === "move" && clicked) selected = [clicked];
        notify();
        return;
      }
      if (single && to) {
        if (to.kind === "vertex") diagram = model.mergeVertices(diagram, single, to.id);
        else { const cut = model.splitEdge(before, to.id, to.s); diagram = model.mergeVertices(model.moveVertex(cut.diagram, single, to.x, to.y), cut.vertexId, single); }
        if (model.validateDiagram(diagram).length) diagram = before;
        selected = selected.filter(exists);
        if (!selected.length) selected = [{ kind: "vertex", id: to.kind === "vertex" ? to.id : single }];
      }
      hover = null;
      if (diagram !== before) remember(before);
      notify();
    }
    function cancel() {
      if (!action && !draft && !target) return false;
      if (action?.before) diagram = action.before;
      const wasActive = Boolean(action);
      action = draft = target = marquee = null;
      selected = selected.filter(exists);
      notify();
      return wasActive;
    }
    function pointerLeave() {
      if (action || (!hover && !target)) return;
      hover = target = null;
      notify();
    }
    /** Double click on an empty place or on a line adds a point. */
    function doubleClick(point, hints = {}) {
      if (tool !== "select") return false;
      const hit = viewport.hitTest(diagram, point, hints);
      if (hit && (hit.kind !== "edge" || hit.label)) return false;
      const made = settle(diagram, hit ? landing(point, hints) : { kind: "free", ...snapped(point, hints) });
      commit(made.diagram, [{ kind: "vertex", id: made.id }]);
      return true;
    }

    return Object.freeze({
      getState, subscribe, setTool, setSnap, setNext, setNextMarker, setTitle, updateSettings, replaceDiagram, insertDiagram,
      select, selectAll, undo, redo, addVertexAt, updateVertex, addEdgeBetween, updateEdge, updateNote, updateSelected, addLoop, detach,
      reverseSelected, splitSelected, deleteSelection, copy, paste, duplicate, nudge, transform, align, tidyLayout,
      cancel, pointerDown, pointerMove, pointerUp, pointerLeave, doubleClick
    });
  }

  Object.assign(globalThis.FeynmanDrawingBoard, { createSampleDiagram, createEditor });
})();
