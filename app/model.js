/** @typedef {"plain" | "fermion" | "antifermion" | "boson" | "gluon" | "scalar" | "ghost" | "antighost"} LineKind */
/** @typedef {{kind: "preset", id: string} | {kind: "custom", name: string}} Particle */
/** @typedef {{kind: "text", text: string} | {kind: "particle", particle: Particle}} Label */
/** @typedef {{id: string, x: number, y: number, marker: "none" | "dot" | "cross", label?: Label}} Vertex */
/** @typedef {{id: string, from: string, to: string, particle?: Particle, lineKind?: LineKind, bend?: number, loopReversed?: boolean, label?: Label | null}} Edge */
/** @typedef {{schemaVersion: 1, title: string, vertices: Vertex[], edges: Edge[]}} Diagram */

(() => {
  "use strict";

  const { particles } = globalThis.FeynmanDrawingBoard;
  const schemaVersion = 1;

  const lineKinds = Object.freeze({
    plain: Object.freeze({ tikzStyle: "plain", pattern: "straight", arrow: 0 }),
    fermion: Object.freeze({ tikzStyle: "fermion", pattern: "straight", arrow: 1 }),
    antifermion: Object.freeze({ tikzStyle: "anti fermion", pattern: "straight", arrow: -1 }),
    boson: Object.freeze({ tikzStyle: "boson", pattern: "wave", arrow: 0 }),
    gluon: Object.freeze({ tikzStyle: "gluon", pattern: "coil", arrow: 0 }),
    ghost: Object.freeze({ tikzStyle: "ghost, /tikz/postaction={/tikzfeynman/with arrow=0.5}", pattern: "dotted", arrow: 1 }),
    antighost: Object.freeze({ tikzStyle: "ghost, /tikz/postaction={/tikzfeynman/with reversed arrow=0.5}", pattern: "dotted", arrow: -1 }),
    scalar: Object.freeze({ tikzStyle: "scalar", pattern: "dashed", arrow: 0 })
  });

  /** @returns {Diagram} */
  function createDiagram(title = I18N.t("untitled")) {
    return { schemaVersion, title, vertices: [], edges: [] };
  }

  const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
  const hasText = (value) => typeof value === "string" && value.trim().length > 0;
  const isParticle = (value) => isRecord(value) && (
    (value.kind === "preset" && particles.get(value.id) !== undefined) ||
    (value.kind === "custom" && hasText(value.name))
  );
  const isLabel = (value) => isRecord(value) && (
    (value.kind === "text" && hasText(value.text)) ||
    (value.kind === "particle" && isParticle(value.particle))
  );

  /** @param {unknown} diagram @returns {string[]} Invalid field paths, or an empty array. */
  function validateDiagram(diagram) {
    if (!isRecord(diagram)) return ["diagram"];

    const errors = [];
    if (diagram.schemaVersion !== schemaVersion) errors.push("schemaVersion");
    if (!hasText(diagram.title)) errors.push("title");
    if (!Array.isArray(diagram.vertices)) errors.push("vertices");
    if (!Array.isArray(diagram.edges)) errors.push("edges");
    if (errors.includes("vertices") || errors.includes("edges")) return errors;

    const vertexIds = new Set();
    for (const [index, vertex] of diagram.vertices.entries()) {
      const field = `vertices[${index}]`;
      if (!isRecord(vertex)) {
        errors.push(field);
        continue;
      }
      if (!hasText(vertex.id) || vertexIds.has(vertex.id)) errors.push(`${field}.id`);
      else vertexIds.add(vertex.id);
      if (!Number.isFinite(vertex.x)) errors.push(`${field}.x`);
      if (!Number.isFinite(vertex.y)) errors.push(`${field}.y`);
      if (!["none", "dot", "cross"].includes(vertex.marker)) errors.push(`${field}.marker`);
      if (!validLabelSide(vertex.labelSide)) errors.push(`${field}.labelSide`);
      if (vertex.label !== undefined && !isLabel(vertex.label)) errors.push(`${field}.label`);
    }

    const edgeIds = new Set();
    for (const [index, edge] of diagram.edges.entries()) {
      const field = `edges[${index}]`;
      if (!isRecord(edge)) {
        errors.push(field);
        continue;
      }
      if (!hasText(edge.id) || edgeIds.has(edge.id)) errors.push(`${field}.id`);
      else edgeIds.add(edge.id);
      if (!vertexIds.has(edge.from)) errors.push(`${field}.from`);
      if (!vertexIds.has(edge.to)) errors.push(`${field}.to`);
      if (edge.lineKind !== undefined && (typeof edge.lineKind !== "string" || !Object.hasOwn(lineKinds, edge.lineKind))) {
        errors.push(`${field}.lineKind`);
      }
      if (!validBend(edge.bend)) errors.push(`${field}.bend`);
      if (edge.loopReversed !== undefined && typeof edge.loopReversed !== "boolean") errors.push(`${field}.loopReversed`);
      if (edge.particle !== undefined && !isParticle(edge.particle)) errors.push(`${field}.particle`);
      if (!validLabelSide(edge.labelSide)) errors.push(`${field}.labelSide`);
      if (edge.label !== undefined && edge.label !== null && !isLabel(edge.label)) errors.push(`${field}.label`);
    }
    return errors;
  }

  function validLabelSide(side) {
    return side === undefined || side === "above" || side === "below";
  }

  function setLabelSide(target, patch) {
    if (!Object.hasOwn(patch, "labelSide")) return;
    if (!validLabelSide(patch.labelSide)) throw new RangeError("Invalid label position.");
    if (patch.labelSide) target.labelSide = patch.labelSide;
    else delete target.labelSide;
  }

  function positionedLabel(from, to, controls, side) {
    const mid = axis => controls
      ? (from[axis] + to[axis] + 3 * (controls[0][axis] + controls[1][axis])) / 8
      : (from[axis] + to[axis]) / 2;
    const nearVertical = from !== to && Math.abs(to.x - from.x) < 0.25 * Math.abs(to.y - from.y);
    return { x: mid("x") + (nearVertical ? 16 : 0), y: mid("y") + (side === "below" ? 22 : -22) };
  }

  function validBend(bend) {
    return bend === undefined || [-2, -1, 0, 1, 2].includes(bend);
  }

  /** @param {Diagram} diagram @returns {Diagram} */
  function moveVertex(diagram, id, x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new RangeError("Vertex coordinates must be finite.");
    const index = diagram.vertices.findIndex((vertex) => vertex.id === id);
    if (index < 0) throw new RangeError(`Unknown vertex: ${id}`);
    const vertices = diagram.vertices.slice();
    vertices[index] = { ...vertices[index], x, y };
    return { ...diagram, vertices };
  }

  /** @param {Array<{id: string}>} items @param {string} prefix @returns {string} */
  function nextId(items, prefix) {
    const used = new Set(items.map((item) => item.id));
    let n = 1;
    while (used.has(`${prefix}${n}`)) n += 1;
    return `${prefix}${n}`;
  }

  /** @param {Diagram} diagram @returns {string} */
  function nextVertexId(diagram) {
    return nextId(diagram.vertices, "v");
  }

  /** @param {Diagram} diagram @returns {string} */
  function nextEdgeId(diagram) {
    return nextId(diagram.edges, "e");
  }

  /** @param {Diagram} diagram @param {string} title @returns {Diagram} */
  function updateTitle(diagram, title) {
    const trimmed = typeof title === "string" ? title.trim() : "";
    if (!trimmed) throw new RangeError("Diagram title must be non-empty.");
    return { ...diagram, title: trimmed };
  }

  /**
   * @param {Diagram} diagram
   * @param {{id?: string, x: number, y: number, marker?: "none" | "dot" | "cross", label?: Label}} spec
   * @returns {Diagram}
   */
  function addVertex(diagram, spec) {
    if (!Number.isFinite(spec.x) || !Number.isFinite(spec.y)) {
      throw new RangeError("Vertex coordinates must be finite.");
    }
    const id = spec.id ?? nextVertexId(diagram);
    if (!hasText(id) || diagram.vertices.some((v) => v.id === id)) {
      throw new RangeError(`Invalid or duplicate vertex id: ${id}`);
    }
    const marker = spec.marker ?? "dot";
    if (!["none", "dot", "cross"].includes(marker)) {
      throw new RangeError(`Invalid vertex marker: ${marker}`);
    }
    if (spec.label !== undefined && !isLabel(spec.label)) {
      throw new RangeError("Invalid vertex label.");
    }
    /** @type {Vertex} */
    const vertex = { id, x: spec.x, y: spec.y, marker };
    setLabelSide(vertex, spec);
    if (spec.label !== undefined) vertex.label = spec.label;
    return { ...diagram, vertices: [...diagram.vertices, vertex] };
  }

  /**
   * @param {Diagram} diagram
   * @param {string} id
   * @param {{x?: number, y?: number, marker?: "none" | "dot" | "cross", label?: Label | undefined}} patch
   * @returns {Diagram}
   */
  function updateVertex(diagram, id, patch) {
    const index = diagram.vertices.findIndex((vertex) => vertex.id === id);
    if (index < 0) throw new RangeError(`Unknown vertex: ${id}`);
    const current = diagram.vertices[index];
    const next = { ...current };
    setLabelSide(next, patch);
    if (Object.hasOwn(patch, "x")) {
      if (!Number.isFinite(patch.x)) throw new RangeError("Vertex x must be finite.");
      next.x = patch.x;
    }
    if (Object.hasOwn(patch, "y")) {
      if (!Number.isFinite(patch.y)) throw new RangeError("Vertex y must be finite.");
      next.y = patch.y;
    }
    if (Object.hasOwn(patch, "marker")) {
      if (!["none", "dot", "cross"].includes(patch.marker)) {
        throw new RangeError(`Invalid vertex marker: ${patch.marker}`);
      }
      next.marker = patch.marker;
    }
    if (Object.hasOwn(patch, "label")) {
      if (patch.label === undefined || patch.label === null) {
        delete next.label;
      } else if (!isLabel(patch.label)) {
        throw new RangeError("Invalid vertex label.");
      } else {
        next.label = patch.label;
      }
    }
    const vertices = diagram.vertices.slice();
    vertices[index] = next;
    return { ...diagram, vertices };
  }

  /** @param {Diagram} diagram @param {string} id @returns {Diagram} */
  function removeVertex(diagram, id) {
    if (!diagram.vertices.some((vertex) => vertex.id === id)) {
      throw new RangeError(`Unknown vertex: ${id}`);
    }
    return {
      ...diagram,
      vertices: diagram.vertices.filter((vertex) => vertex.id !== id),
      edges: diagram.edges.filter((edge) => edge.from !== id && edge.to !== id)
    };
  }

  /**
   * @param {Diagram} diagram
   * @param {{id?: string, from: string, to: string, particle?: Particle, lineKind?: LineKind, bend?: number, loopReversed?: boolean, label?: Label | null}} spec
   * @returns {Diagram}
   */
  function addEdge(diagram, spec) {
    const id = spec.id ?? nextEdgeId(diagram);
    if (!hasText(id) || diagram.edges.some((e) => e.id === id)) {
      throw new RangeError(`Invalid or duplicate edge id: ${id}`);
    }
    const vertexIds = new Set(diagram.vertices.map((v) => v.id));
    if (!vertexIds.has(spec.from) || !vertexIds.has(spec.to)) {
      throw new RangeError("Edge endpoints must reference existing vertices.");
    }
    if (spec.lineKind !== undefined && (typeof spec.lineKind !== "string" || !Object.hasOwn(lineKinds, spec.lineKind))) {
      throw new RangeError(`Invalid line kind: ${spec.lineKind}`);
    }
    if (spec.particle !== undefined && !isParticle(spec.particle)) {
      throw new RangeError("Invalid edge particle.");
    }
    if (spec.label !== undefined && spec.label !== null && !isLabel(spec.label)) {
      throw new RangeError("Invalid edge label.");
    }
    /** @type {Edge} */
    const edge = { id, from: spec.from, to: spec.to };
    if (spec.particle !== undefined) edge.particle = spec.particle;
    if (spec.lineKind !== undefined) edge.lineKind = spec.lineKind;
    if (!validBend(spec.bend) || (spec.loopReversed !== undefined && typeof spec.loopReversed !== "boolean")) {
      throw new RangeError("Invalid edge shape.");
    }
    if (spec.bend) edge.bend = spec.bend;
    if (spec.loopReversed) edge.loopReversed = true;
    setLabelSide(edge, spec);
    if (spec.label !== undefined) edge.label = spec.label;
    return { ...diagram, edges: [...diagram.edges, edge] };
  }

  /**
   * @param {Diagram} diagram
   * @param {string} id
   * @param {{from?: string, to?: string, particle?: Particle | undefined, lineKind?: LineKind | undefined, bend?: number, loopReversed?: boolean, label?: Label | null | undefined}} patch
   * @returns {Diagram}
   */
  function updateEdge(diagram, id, patch) {
    const index = diagram.edges.findIndex((edge) => edge.id === id);
    if (index < 0) throw new RangeError(`Unknown edge: ${id}`);
    const current = diagram.edges[index];
    const next = { ...current };
    setLabelSide(next, patch);
    const vertexIds = new Set(diagram.vertices.map((v) => v.id));
    if (Object.hasOwn(patch, "from")) next.from = patch.from;
    if (Object.hasOwn(patch, "to")) next.to = patch.to;
    if (!vertexIds.has(next.from) || !vertexIds.has(next.to)) {
      throw new RangeError("Edge endpoints must reference existing vertices.");
    }
    if (Object.hasOwn(patch, "particle")) {
      if (patch.particle === undefined || patch.particle === null) {
        delete next.particle;
      } else if (!isParticle(patch.particle)) {
        throw new RangeError("Invalid edge particle.");
      } else {
        next.particle = patch.particle;
      }
    }
    if (Object.hasOwn(patch, "lineKind")) {
      if (patch.lineKind === undefined || patch.lineKind === null) {
        delete next.lineKind;
      } else if (typeof patch.lineKind !== "string" || !Object.hasOwn(lineKinds, patch.lineKind)) {
        throw new RangeError(`Invalid line kind: ${patch.lineKind}`);
      } else {
        next.lineKind = patch.lineKind;
      }
    }
    if (Object.hasOwn(patch, "label")) {
      if (patch.label === undefined) {
        delete next.label;
      } else if (patch.label === null) {
        next.label = null;
      } else if (!isLabel(patch.label)) {
        throw new RangeError("Invalid edge label.");
      } else {
        next.label = patch.label;
      }
    }
    if (Object.hasOwn(patch, "bend")) {
      if (!validBend(patch.bend)) throw new RangeError("Invalid edge bend.");
      if (patch.bend) next.bend = patch.bend;
      else delete next.bend;
    }
    if (Object.hasOwn(patch, "loopReversed")) {
      if (typeof patch.loopReversed !== "boolean") throw new RangeError("Invalid loop direction.");
      if (patch.loopReversed) next.loopReversed = true;
      else delete next.loopReversed;
    }
    const edges = diagram.edges.slice();
    edges[index] = next;
    return { ...diagram, edges };
  }

  /** @param {Diagram} diagram @param {string} id @returns {Diagram} */
  function reverseEdge(diagram, id) {
    const edge = diagram.edges.find((item) => item.id === id);
    if (!edge) throw new RangeError(`Unknown edge: ${id}`);
    if (edge.from === edge.to) return updateEdge(diagram, id, { loopReversed: !edge.loopReversed });
    return updateEdge(diagram, id, { from: edge.to, to: edge.from, bend: -(edge.bend ?? 0) });
  }

  /** @param {Diagram} diagram @param {string} id @returns {Diagram} */
  function removeEdge(diagram, id) {
    if (!diagram.edges.some((edge) => edge.id === id)) {
      throw new RangeError(`Unknown edge: ${id}`);
    }
    return {
      ...diagram,
      edges: diagram.edges.filter((edge) => edge.id !== id)
    };
  }

  function edgeControls(edge, from, to) {
    if (edge.from === edge.to) {
      const side = (edge.bend ?? 1) < 0 ? 1 : -1;
      const direction = edge.loopReversed ? -1 : 1;
      return [
        { x: from.x + direction * 62, y: from.y + side * 104 },
        { x: from.x - direction * 62, y: from.y + side * 104 }
      ];
    }
    if (!edge.bend) return null;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const bend = 0.34 * edge.bend;
    return [
      { x: from.x - dy * bend, y: from.y + dx * bend },
      { x: to.x - dy * bend, y: to.y + dx * bend }
    ];
  }

  function curveLabelPoint(from, to, [a, b]) {
    const x = (from.x + to.x) / 2;
    const y = (from.y + to.y) / 2;
    const dx = 0.75 * ((a.x + b.x) / 2 - x);
    const dy = 0.75 * ((a.y + b.y) / 2 - y);
    const scale = 1 + 22 / (Math.hypot(dx, dy) || 1);
    return { x: x + dx * scale, y: y + dy * scale };
  }

  function edgePoints(from, to, controls) {
    if (!controls) return [from, to];
    const [a, b] = controls;
    return Array.from({ length: 65 }, (_, i) => {
      const t = i / 64;
      const u = 1 - t;
      return {
        x: u ** 3 * from.x + 3 * u ** 2 * t * a.x + 3 * u * t ** 2 * b.x + t ** 3 * to.x,
        y: u ** 3 * from.y + 3 * u ** 2 * t * a.y + 3 * u * t ** 2 * b.y + t ** 3 * to.y
      };
    });
  }

  /** @param {Diagram} diagram @param {Edge} edge @returns {number} */
  function edgeLength(diagram, edge) {
    const from = diagram.vertices.find((v) => v.id === edge.from);
    const to = diagram.vertices.find((v) => v.id === edge.to);
    if (!from || !to) return 0;
    const points = edgePoints(from, to, edgeControls(edge, from, to));
    return points.slice(1).reduce((length, point, i) =>
      length + Math.hypot(point.x - points[i].x, point.y - points[i].y), 0);
  }

  // Only explicitly braced scripts are markup. Ordinary underscores stay literal.
  function labelParts(text) {
    const parts = [];
    let end = 0;
    for (const match of text.matchAll(/([_^])\{([^{}]+)\}/gu)) {
      const key = match[1] === "_" ? "sub" : "sup";
      if (!parts.length || match.index > end || parts.at(-1)[key]) {
        parts.push({ text: text.slice(end, match.index) });
      }
      parts.at(-1)[key] = match[2];
      end = match.index + match[0].length;
    }
    if (end < text.length) parts.push({ text: text.slice(end) });
    return parts;
  }

  /** @param {Label} label @returns {{displayText: string, latexMath: string | null, subscript?: string}} */
  function resolveLabel(label) {
    if (label.kind === "text") return { displayText: label.text, latexMath: null };
    if (label.particle.kind === "custom") return { displayText: label.particle.name, latexMath: null };
    const definition = particles.get(label.particle.id);
    return { displayText: definition.displayName, latexMath: definition.latexLabel, subscript: definition.subscript };
  }

  // Compute labels for this frame only. Connecting a free end must not leave a stale vertex label.
  function labelLayout(diagram) {
    const vertices = new Map(diagram.vertices.map(v => [v.id, v]));
    const degree = new Map(diagram.vertices.map(v => [v.id, 0]));
    for (const e of diagram.edges) {
      degree.set(e.from, degree.get(e.from) + 1);
      degree.set(e.to, degree.get(e.to) + 1);
    }
    const endpoints = new Map(), styles = new Map();
    for (const e of diagram.edges) {
      const style = resolveEdgeStyle(e);
      styles.set(e.id, style);
      if (!style.label || e.label?.kind === "text") continue;
      const tips = [e.from, e.to].filter(id => degree.get(id) === 1).map(id => vertices.get(id));
      if (!tips.length) continue;
      // A single unconnected segment gets one label, independent of arrow direction.
      const tip = tips.sort((a,b) => a.x-b.x || a.y-b.y)[0];
      const other = vertices.get(tip.id === e.from ? e.to : e.from);
      const label = style.label;
      style.label = null;
      if (tip.label) {
        const manual = resolveLabel(tip.label);
        if (manual.displayText === label.displayText && manual.subscript === label.subscript) continue;
      }
      const controls = edgeControls(e, vertices.get(e.from), vertices.get(e.to));
      const neighbor = controls ? controls[tip.id === e.from ? 0 : 1] : other;
      const dx = tip.x - neighbor.x, dy = tip.y - neighbor.y;
      const horizontal = dx < 0 ? "left" : "right";
      const vertical = tip.y < 38 ? "below" : tip.y > 322 || dy <= 0 ? "above" : "below";
      let side = e.labelSide ?? tip.labelSide;
      if (!side) {
        const space = dx < 0 ? tip.x : 720 - tip.x;
        side = Math.abs(dx) >= Math.abs(dy) && space >= 18 + 14*label.displayText.length
          ? horizontal : vertical;
        if (Math.abs(dy) > Math.abs(dx) && (tip.y < 38 || tip.y > 322)) {
          side = tip.x < 360 ? "right" : "left";
        }
      }
      if (tip.label && side === (tip.labelSide ?? (tip.y < 38 ? "below" : "above"))) {
        side = tip.x < 60 ? "right" : tip.x > 660 ? "left" : horizontal;
      }
      endpoints.set(tip.id, { label, side });
    }
    return { degree, endpoints, styles };
  }

  /** @param {Edge} edge */
  function resolveEdgeStyle(edge) {
    const definition = edge.particle?.kind === "preset" ? particles.get(edge.particle.id) : undefined;
    /** @type {Label | null | undefined} */
    const label = edge.label === undefined && edge.particle ? { kind: "particle", particle: edge.particle } : edge.label;
    return {
      lineKind: edge.lineKind ?? definition?.lineKind ?? "plain",
      label: label ? resolveLabel(label) : null
    };
  }

  globalThis.FeynmanDrawingBoard.model = Object.freeze({
    schemaVersion,
    lineKinds,
    createDiagram,
    validateDiagram,
    moveVertex,
    nextVertexId,
    nextEdgeId,
    updateTitle,
    addVertex,
    updateVertex,
    removeVertex,
    addEdge,
    updateEdge,
    reverseEdge,
    removeEdge,
    edgeLength,
    edgeControls,
    edgePoints,
    curveLabelPoint,
    positionedLabel,
    labelParts,
    resolveLabel,
    labelLayout,
    resolveEdgeStyle
  });
})();
