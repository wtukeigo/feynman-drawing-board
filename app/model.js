/** @typedef {{kind: "preset", id: string} | {kind: "custom", name: string}} Particle */
/** @typedef {{kind: "text", text: string} | {kind: "particle", particle: Particle}} Label */
/** @typedef {{x: number, y: number}} Point */
/** @typedef {"above" | "below" | "left" | "right" | "center"} Side */
/** @typedef {{id: string, x: number, y: number, marker: string, size?: number, aspect?: number, color?: string, label?: Label, labelSide?: Side, labelOffset?: Point}} Vertex */
/** @typedef {{text: string, flip?: boolean, reverse?: boolean}} Momentum */
/** @typedef {{id: string, from: string, to: string, particle?: Particle, lineKind?: string, arrow?: 0 | 1 | -1 | "in" | "out", bend?: number, loopAngle?: number, loopSize?: number, loopReversed?: boolean, color?: string, over?: boolean, label?: Label | null, labelSide?: Side, labelOffset?: Point, momentum?: Momentum}} Edge */
/** @typedef {{id: string, kind: "text" | "brace" | "arrow" | "cut" | "box" | "cone", x: number, y: number, x2?: number, y2?: number, text?: string, color?: string}} Note */
/** @typedef {{schemaVersion: 1, title: string, vertices: Vertex[], edges: Edge[], notes?: Note[], fontScale?: number, colorByKind?: boolean}} Diagram */

(() => {
  "use strict";

  const { particles, mathtext } = globalThis.FeynmanDrawingBoard;
  const schemaVersion = 1;

  // arrow: 1 along the line, -1 against it, "in" and "out" for two facing or parting arrows (Majorana).
  const kinds = {
    plain: ["straight", 0], fermion: ["straight", 1], antifermion: ["straight", -1],
    majorana: ["straight", "in"], "anti-majorana": ["straight", "out"],
    boson: ["wave", 0], gluon: ["coil", 0],
    scalar: ["dashed", 0], "charged-scalar": ["dashed", 1], "anti-charged-scalar": ["dashed", -1],
    ghost: ["dotted", 1], antighost: ["dotted", -1], dotted: ["dotted", 0],
    double: ["double", 0], "double-fermion": ["double", 1], "double-antifermion": ["double", -1], triple: ["triple", 0],
    zigzag: ["zigzag", 0], graviton: ["doublewave", 0], gaugino: ["wavestraight", 0], gluino: ["coilstraight", 0]
  };
  const lineKinds = Object.freeze(Object.fromEntries(Object.entries(kinds).map(([kind, [pattern, arrow]]) =>
    [kind, Object.freeze({ pattern, arrow })])));
  // What the style buttons offer, and the kind each one stands for.
  const patterns = Object.freeze({
    straight: "plain", wave: "boson", coil: "gluon", dashed: "scalar", dotted: "dotted", double: "double",
    triple: "triple", zigzag: "zigzag", doublewave: "graviton", wavestraight: "gaugino", coilstraight: "gluino"
  });
  const arrows = Object.freeze([0, 1, -1, "in", "out"]);

  // Markers. "dot" is the joint of older diagrams: visible only while nothing is attached.
  const markers = Object.freeze({
    none: { size: 0 }, dot: { size: 0 }, bullet: { size: 4.5 }, open: { size: 5.5, hollow: true },
    square: { size: 5 }, times: { size: 6 }, cross: { size: 9, hollow: true },
    blob: { size: 24, hollow: true, sizable: true }, gray: { size: 24, hollow: true, sizable: true },
    white: { size: 24, hollow: true, sizable: true }, black: { size: 12, sizable: true }
  });
  const colors = Object.freeze({
    red: "#c62828", orange: "#c75b00", green: "#1b7a4b", blue: "#1f5fbf", purple: "#7b3fa0", gray: "#7a7f8c"
  });
  const kindColors = Object.freeze({
    wave: "#a4482d", doublewave: "#a4482d", wavestraight: "#a4482d", coil: "#246b60", coilstraight: "#246b60",
    dashed: "#43568a", zigzag: "#7b3fa0"
  });
  const noteKinds = Object.freeze(["text", "brace", "arrow", "cut", "box", "cone"]);
  const fontScales = Object.freeze([1, 1.2, 1.44]);
  const fontSize = 21; // 10 pt at 60 px per cm
  const sides = ["above", "below", "left", "right", "center"];

  /** @returns {Diagram} */
  function createDiagram(title = I18N.t("untitled")) {
    return { schemaVersion, title, vertices: [], edges: [] };
  }

  // ---- Validation ----
  const isRecord = value => typeof value === "object" && value !== null && !Array.isArray(value);
  const hasText = value => typeof value === "string" && value.trim().length > 0;
  const isParticle = value => isRecord(value) && (
    (value.kind === "preset" && particles.get(value.id) !== undefined) ||
    (value.kind === "custom" && hasText(value.name)));
  const isLabel = value => isRecord(value) && (
    (value.kind === "text" && hasText(value.text)) ||
    (value.kind === "particle" && isParticle(value.particle)));
  const isPoint = value => isRecord(value) && Number.isFinite(value.x) && Number.isFinite(value.y);
  const optional = check => value => value === undefined || check(value);
  const within = (low, high) => value => Number.isFinite(value) && value >= low && value <= high;
  const oneOf = list => value => list.includes(value);
  const isBoolean = value => typeof value === "boolean";
  const isColor = oneOf(Object.keys(colors));
  const placement = { labelSide: optional(oneOf(sides)), labelOffset: optional(isPoint), color: optional(isColor) };
  const vertexRules = {
    x: Number.isFinite, y: Number.isFinite, marker: oneOf(Object.keys(markers)),
    size: optional(within(3, 200)), aspect: optional(within(0.2, 5)), label: optional(isLabel), ...placement
  };
  const edgeRules = {
    lineKind: optional(value => typeof value === "string" && Object.hasOwn(lineKinds, value)),
    arrow: optional(oneOf(arrows)), bend: optional(within(-20, 20)), loopAngle: optional(within(-720, 720)),
    loopSize: optional(within(6, 400)), loopReversed: optional(isBoolean), over: optional(isBoolean), particle: optional(isParticle),
    label: value => value === undefined || value === null || isLabel(value),
    momentum: optional(value => isRecord(value) && typeof value.text === "string" && optional(isBoolean)(value.flip) && optional(isBoolean)(value.reverse)),
    ...placement
  };
  const noteRules = {
    kind: oneOf(noteKinds), x: Number.isFinite, y: Number.isFinite, x2: optional(Number.isFinite), y2: optional(Number.isFinite),
    text: optional(value => typeof value === "string"), color: optional(isColor)
  };

  /** @param {unknown} diagram @returns {string[]} Invalid field paths, or an empty array. */
  function validateDiagram(diagram) {
    if (!isRecord(diagram)) return ["diagram"];
    const errors = [];
    if (diagram.schemaVersion !== schemaVersion) errors.push("schemaVersion");
    if (!hasText(diagram.title)) errors.push("title");
    if (!Array.isArray(diagram.vertices)) errors.push("vertices");
    if (!Array.isArray(diagram.edges)) errors.push("edges");
    if (diagram.notes !== undefined && !Array.isArray(diagram.notes)) errors.push("notes");
    if (!optional(within(0.5, 3))(diagram.fontScale)) errors.push("fontScale");
    if (!optional(isBoolean)(diagram.colorByKind)) errors.push("colorByKind");
    if (["vertices", "edges", "notes"].some(name => errors.includes(name))) return errors;

    const ids = {};
    for (const [name, rules] of [["vertices", vertexRules], ["edges", edgeRules], ["notes", noteRules]]) {
      const used = ids[name] = new Set();
      for (const [index, entry] of (diagram[name] ?? []).entries()) {
        const field = `${name}[${index}]`;
        if (!isRecord(entry)) { errors.push(field); continue; }
        if (!hasText(entry.id) || used.has(entry.id)) errors.push(`${field}.id`);
        else used.add(entry.id);
        for (const [key, check] of Object.entries(rules)) if (!check(entry[key])) errors.push(`${field}.${key}`);
        if (name === "edges") for (const end of ["from", "to"]) if (!ids.vertices.has(entry[end])) errors.push(`${field}.${end}`);
        if (name === "notes" && entry.kind !== "text" && !(Number.isFinite(entry.x2) && Number.isFinite(entry.y2))) errors.push(`${field}.x2`);
      }
    }
    return errors;
  }

  // ---- Changes. Each returns a new diagram and throws when the result would be invalid. ----
  function nextId(items, prefix) {
    const used = new Set(items.map(item => item.id));
    let n = 1;
    while (used.has(`${prefix}${n}`)) n += 1;
    return `${prefix}${n}`;
  }
  const nextVertexId = diagram => nextId(diagram.vertices, "v");
  const nextEdgeId = diagram => nextId(diagram.edges, "e");
  const nextNoteId = diagram => nextId(diagram.notes ?? [], "n");

  function check(name, rules, entry) {
    for (const [key, valid] of Object.entries(rules)) if (!valid(entry[key])) throw new RangeError(`Invalid ${name} ${key}.`);
    return entry;
  }
  // undefined removes a field. label: null on an edge means "no label" and stays.
  function patched(entry, patch) {
    const next = { ...entry };
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined || (value === null && !(key === "label" && "from" in entry))) delete next[key];
      else next[key] = value;
    }
    return next;
  }
  function replaceIn(diagram, name, id, change) {
    const list = diagram[name] ?? [];
    const index = list.findIndex(item => item.id === id);
    if (index < 0) throw new RangeError(`Unknown ${name}: ${id}`);
    const next = list.slice();
    next[index] = change(list[index]);
    return { ...diagram, [name]: next };
  }

  function updateTitle(diagram, title) {
    const trimmed = typeof title === "string" ? title.trim() : "";
    if (!trimmed) throw new RangeError("Diagram title must be non-empty.");
    return { ...diagram, title: trimmed };
  }
  function addVertex(diagram, spec) {
    const vertex = check("vertex", vertexRules, patched({ marker: "none" }, { id: nextVertexId(diagram), ...spec }));
    if (diagram.vertices.some(v => v.id === vertex.id)) throw new RangeError(`Duplicate vertex id: ${vertex.id}`);
    return { ...diagram, vertices: [...diagram.vertices, vertex] };
  }
  const updateVertex = (diagram, id, patch) =>
    replaceIn(diagram, "vertices", id, vertex => check("vertex", vertexRules, patched(vertex, patch)));
  const moveVertex = (diagram, id, x, y) => updateVertex(diagram, id, { x, y });

  function addEdge(diagram, spec) {
    const edge = check("edge", edgeRules, patched({ from: spec.from, to: spec.to }, { id: nextEdgeId(diagram), ...spec }));
    if (!edge.bend) delete edge.bend;
    if (diagram.edges.some(e => e.id === edge.id)) throw new RangeError(`Duplicate edge id: ${edge.id}`);
    checkEnds(diagram, edge);
    return { ...diagram, edges: [...diagram.edges, edge] };
  }
  function checkEnds(diagram, edge) {
    for (const end of [edge.from, edge.to]) {
      if (!diagram.vertices.some(v => v.id === end)) throw new RangeError("Edge endpoints must reference existing vertices.");
    }
  }
  function updateEdge(diagram, id, patch) {
    return replaceIn(diagram, "edges", id, edge => {
      const next = check("edge", edgeRules, patched(edge, patch));
      if (!next.bend) delete next.bend;
      checkEnds(diagram, next);
      return next;
    });
  }
  function addNote(diagram, spec) {
    const note = check("note", noteRules, patched({}, { id: nextNoteId(diagram), ...spec }));
    return { ...diagram, notes: [...(diagram.notes ?? []), note] };
  }
  const updateNote = (diagram, id, patch) =>
    replaceIn(diagram, "notes", id, note => check("note", noteRules, patched(note, patch)));
  function removeNote(diagram, id) {
    return { ...diagram, notes: (diagram.notes ?? []).filter(note => note.id !== id) };
  }

  /** Swap the ends. The line stays where it is; its arrow turns round. */
  function reverseEdge(diagram, id) {
    const edge = diagram.edges.find(item => item.id === id);
    if (!edge) throw new RangeError(`Unknown edge: ${id}`);
    if (edge.from === edge.to) return updateEdge(diagram, id, { loopReversed: !edge.loopReversed });
    return updateEdge(diagram, id, { from: edge.to, to: edge.from, bend: edge.bend ? -edge.bend : undefined });
  }

  function degrees(diagram) {
    const degree = new Map(diagram.vertices.map(v => [v.id, 0]));
    for (const e of diagram.edges) {
      degree.set(e.from, degree.get(e.from) + 1);
      degree.set(e.to, degree.get(e.to) + 1);
    }
    return degree;
  }
  // Ends left behind by a removed line go too, unless they show something of their own.
  function pruneLoose(diagram, candidates) {
    const degree = degrees(diagram);
    return { ...diagram, vertices: diagram.vertices.filter(v => !candidates.has(v.id) || degree.get(v.id) ||
      v.label || !["none", "dot"].includes(v.marker)) };
  }
  function removeEdge(diagram, id) {
    const edge = diagram.edges.find(item => item.id === id);
    if (!edge) throw new RangeError(`Unknown edge: ${id}`);
    return pruneLoose({ ...diagram, edges: diagram.edges.filter(e => e !== edge) }, new Set([edge.from, edge.to]));
  }
  function removeVertex(diagram, id) {
    if (!diagram.vertices.some(vertex => vertex.id === id)) throw new RangeError(`Unknown vertex: ${id}`);
    const attached = diagram.edges.filter(e => e.from === id || e.to === id);
    const ends = new Set(attached.flatMap(e => [e.from, e.to]));
    const rest = { ...diagram, vertices: diagram.vertices.filter(v => v.id !== id), edges: diagram.edges.filter(e => !attached.includes(e)) };
    // A point in the middle of one line: take the point away and keep the line.
    if (attached.length === 2 && ends.size === 3) {
      const a = attached.find(e => e.to === id), b = attached.find(e => e.from === id);
      if (a && b && sameLook(a, b)) {
        const place = key => diagram.vertices.find(v => v.id === key);
        const joined = { ...a, to: b.to, bend: bendThrough(place(a.from), place(id), place(b.to)) };
        if (a.label === null && b.label === undefined) delete joined.label;
        if (!joined.bend) delete joined.bend;
        return { ...rest, edges: diagram.edges.filter(e => e !== b).map(e => e === a ? joined : e) };
      }
    }
    ends.delete(id);
    return pruneLoose(rest, ends);
  }
  const sameLook = (a, b) => JSON.stringify([a.particle, a.lineKind, a.arrow, a.color]) === JSON.stringify([b.particle, b.lineKind, b.arrow, b.color]);

  /** Put a new vertex on a line, a fraction s along it. Both halves keep the style; the name stays on one. */
  function splitEdge(diagram, id, s, spec = {}) {
    const edge = diagram.edges.find(item => item.id === id);
    if (!edge) throw new RangeError(`Unknown edge: ${id}`);
    const geometry = edgeGeometry(diagram, edge, false);
    // Near the root of a loop a piece would be almost a full circle.
    const margin = edge.from === edge.to ? 0.1 : 0.05;
    s = Math.min(1 - margin, Math.max(margin, s));
    const point = geometry.at(s);
    const vertexId = spec.id ?? nextVertexId(diagram);
    let next = addVertex(diagram, { ...spec, id: vertexId, x: point.x, y: point.y });
    const bendOf = part => geometry.kind === "line" ? undefined :
      -Math.sign(geometry.sweep) * Math.tan(Math.abs(geometry.sweep) * part / 4) / (2 * sagitta);
    const degree = degrees(diagram);
    const { labelOffset, loopAngle, loopSize, loopReversed, momentum, bend, ...look } = edge;
    const first = { ...look, to: vertexId }, second = { ...look, id: nextEdgeId(next), from: vertexId };
    if (bendOf(s)) { first.bend = bendOf(s); second.bend = bendOf(1 - s); }
    // An outer line keeps its name at the free end, an inner one on the first half.
    if (degree.get(edge.to) === 1 && degree.get(edge.from) !== 1) first.label = null;
    else second.label = null;
    if (momentum) first.momentum = momentum;
    next = { ...next, edges: next.edges.flatMap(e => e === edge ? [first, second] : [e]) };
    return { diagram: next, vertexId };
  }

  /** Drop one vertex on another: lines follow, the target's name wins. */
  function mergeVertices(diagram, sourceId, targetId) {
    const source = diagram.vertices.find(v => v.id === sourceId), target = diagram.vertices.find(v => v.id === targetId);
    const merged = { ...target };
    if (!target.label && source.label) Object.assign(merged, { label: source.label, labelSide: source.labelSide });
    if (!merged.labelSide) delete merged.labelSide;
    if (["none", "dot"].includes(target.marker) && source.marker !== "none") {
      Object.assign(merged, { marker: source.marker }, source.size ? { size: source.size } : {});
    }
    const moved = id => id === sourceId ? targetId : id;
    return {
      ...diagram,
      vertices: diagram.vertices.filter(v => v !== source).map(v => v === target ? merged : v),
      edges: diagram.edges.map(e => e.from === sourceId || e.to === sourceId ? { ...e, from: moved(e.from), to: moved(e.to) } : e)
    };
  }

  /** Move, flip or turn whole diagrams or some items. change maps a point; mirrored says it turns left into right. */
  function transform(diagram, change, { mirrored = false, turn = 0, ids } = {}) {
    const has = (kind, id) => !ids || ids.has(kind + ":" + id);
    const vertices = diagram.vertices.map(v => has("vertex", v.id) ? { ...v, ...change(v) } : v);
    const edges = diagram.edges.map(e => {
      if (!has("edge", e.id)) return e;
      const next = { ...e };
      delete next.labelOffset; delete next.labelSide;
      if (mirrored && next.bend) next.bend = -next.bend;
      if (e.from === e.to && (mirrored || turn)) {
        const unit = { x: Math.cos(loopAngleOf(e) * Math.PI / 180), y: Math.sin(loopAngleOf(e) * Math.PI / 180) };
        const o = change({ x: 0, y: 0 }), p = change(unit);
        next.loopAngle = Math.round(Math.atan2(p.y - o.y, p.x - o.x) * 180 / Math.PI);
        if (mirrored) next.loopReversed = !e.loopReversed;
        if (mirrored && e.bend) next.bend = e.bend;
      }
      return next;
    });
    const notes = diagram.notes?.map(n => {
      if (!has("note", n.id)) return n;
      const next = { ...n, ...change(n) };
      if (n.kind !== "text") {
        const end = change({ x: n.x2, y: n.y2 });
        next.x2 = end.x; next.y2 = end.y;
        // A brace opens to one side, so a mirror image needs its ends swapped.
        if (mirrored && n.kind === "brace") Object.assign(next, { x: end.x, y: end.y, x2: next.x, y2: next.y });
      }
      return next;
    });
    return { ...diagram, vertices, edges, ...(notes ? { notes } : {}) };
  }

  /** Add the items of another diagram, with new ids. Returns the diagram and the ids that were added. */
  function insert(diagram, part, offset = { x: 0, y: 0 }) {
    const names = new Map(), added = [];
    let next = diagram;
    for (const v of part.vertices) {
      const id = nextVertexId(next);
      names.set(v.id, id);
      next = addVertex(next, { ...v, id, x: v.x + offset.x, y: v.y + offset.y });
      added.push({ kind: "vertex", id });
    }
    for (const e of part.edges) {
      const id = nextEdgeId(next);
      next = addEdge(next, { ...e, id, from: names.get(e.from), to: names.get(e.to) });
      added.push({ kind: "edge", id });
    }
    for (const n of part.notes ?? []) {
      const id = nextNoteId(next);
      next = addNote(next, { ...n, id, x: n.x + offset.x, y: n.y + offset.y,
        ...(n.x2 === undefined ? {} : { x2: n.x2 + offset.x, y2: n.y2 + offset.y }) });
      added.push({ kind: "note", id });
    }
    return { diagram: next, added };
  }

  // ---- Shape of a line ----
  // bend b puts the middle of the arc 0.255 b chord lengths off the chord; 1.96 is a half circle.
  const sagitta = 0.255;
  const halfCircle = 0.5 / sagitta;
  const loopAngleOf = edge => edge.loopAngle ?? ((edge.bend ?? 1) < 0 ? 90 : -90);

  function line(from, to) {
    const dx = to.x - from.x, dy = to.y - from.y, length = Math.hypot(dx, dy);
    const tx = length ? dx / length : 1, ty = length ? dy / length : 0;
    return {
      kind: "line", from, to, length, closed: false,
      at: s => ({ x: from.x + dx * s, y: from.y + dy * s, tx, ty, nx: -ty, ny: tx }),
      part: (a, b) => line({ x: from.x + dx * a, y: from.y + dy * a }, { x: from.x + dx * b, y: from.y + dy * b })
    };
  }
  function arc(cx, cy, r, start, sweep) {
    const turn = Math.sign(sweep);
    return {
      kind: "arc", cx, cy, r, start, sweep, length: Math.abs(sweep) * r, closed: Math.abs(sweep) > 2 * Math.PI - 1e-6,
      at(s) {
        const a = start + sweep * s, c = Math.cos(a), d = Math.sin(a);
        const tx = -d * turn, ty = c * turn;
        return { x: cx + r * c, y: cy + r * d, tx, ty, nx: -ty, ny: tx };
      },
      part: (a, b) => arc(cx, cy, r, start + sweep * a, sweep * (b - a)),
      // Cubic pieces of at most a quarter circle, for LaTeX.
      pieces() {
        const n = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2) - 1e-9)), step = sweep / n;
        const k = 4 / 3 * Math.tan(step / 4) * r;
        const on = a => ({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
        return Array.from({ length: n }, (_, i) => {
          const a = start + step * i, b = a + step, p = on(a), q = on(b);
          return [{ x: p.x - k * Math.sin(a), y: p.y + k * Math.cos(a) }, { x: q.x + k * Math.sin(b), y: q.y - k * Math.cos(b) }, q];
        });
      }
    };
  }
  /** The curve of an edge between two points. */
  function edgeCurve(edge, from, to) {
    if (edge.from === edge.to) {
      const r = edge.loopSize ?? 36, angle = loopAngleOf(edge) * Math.PI / 180;
      const turn = ((edge.bend ?? 1) < 0 ? 1 : -1) * (edge.loopReversed ? -1 : 1);
      return arc(from.x + r * Math.cos(angle), from.y + r * Math.sin(angle), r, angle + Math.PI, turn * 2 * Math.PI);
    }
    const dx = to.x - from.x, dy = to.y - from.y, chord = Math.hypot(dx, dy);
    const h = sagitta * (edge.bend ?? 0) * chord;
    if (!chord || Math.abs(h) < 0.4) return line(from, to);
    const nx = -dy / chord, ny = dx / chord, r = (chord * chord / 4 + h * h) / (2 * Math.abs(h));
    const back = h - Math.sign(h) * r;
    const cx = (from.x + to.x) / 2 + nx * back, cy = (from.y + to.y) / 2 + ny * back;
    return arc(cx, cy, r, Math.atan2(from.y - cy, from.x - cx), -Math.sign(h) * 4 * Math.atan(2 * Math.abs(h) / chord));
  }
  /** The bend that leads an arc through a point, 0 for a straight line. */
  function bendThrough(from, via, to) {
    const dx = to.x - from.x, dy = to.y - from.y, chord = Math.hypot(dx, dy);
    if (!chord) return 0;
    const u = ((via.x - from.x) * dx + (via.y - from.y) * dy) / chord;
    const v = (-(via.x - from.x) * dy + (via.y - from.y) * dx) / chord;
    if (Math.abs(v) < 1) return 0;
    // Circle through (0,0), (chord,0) and (u,v): centre height c, then the sagitta on the side of v.
    const c = (u * u + v * v - u * chord) / (2 * v), r = Math.hypot(chord / 2, c);
    const h = c + Math.sign(v) * r;
    return Math.max(-20, Math.min(20, h / (sagitta * chord)));
  }

  function markerRadii(vertex) {
    const marker = markers[vertex.marker];
    const size = vertex.size ?? marker.size, aspect = Math.sqrt(vertex.aspect ?? 1);
    return { rx: size * aspect, ry: size / aspect };
  }
  /** The visible curve: it stops at the rim of circles and blobs. */
  function edgeGeometry(diagram, edge, trim = true) {
    const from = diagram.vertices.find(v => v.id === edge.from), to = diagram.vertices.find(v => v.id === edge.to);
    const curve = edgeCurve(edge, from, to);
    if (!trim || !curve.length) return curve;
    function exit(vertex, along) {
      if (!markers[vertex.marker].hollow) return 0;
      const { rx, ry } = markerRadii(vertex);
      const outside = s => { const p = curve.at(along(s)); return ((p.x - vertex.x) / rx) ** 2 + ((p.y - vertex.y) / ry) ** 2 >= 1; };
      let high = 0;
      while (high < 0.48 && !outside(high)) high += 0.02;
      let low = Math.max(0, high - 0.02);
      for (let i = 0; i < 12; i += 1) { const mid = (low + high) / 2; if (outside(mid)) high = mid; else low = mid; }
      return high;
    }
    const a = exit(from, s => s), b = exit(to, s => 1 - s);
    return a || b ? curve.part(a, 1 - b) : curve;
  }
  function edgeLength(diagram, edge) {
    return edgeGeometry(diagram, edge, false).length;
  }

  // ---- Style and names ----
  function resolveEdgeStyle(edge) {
    const definition = edge.particle?.kind === "preset" ? particles.get(edge.particle.id) : undefined;
    const lineKind = edge.lineKind ?? definition?.lineKind ?? "plain";
    const label = edge.label === undefined && edge.particle ? { kind: "particle", particle: edge.particle } : edge.label;
    return {
      lineKind, pattern: lineKinds[lineKind].pattern, arrow: edge.arrow ?? lineKinds[lineKind].arrow,
      label: label ? labelText(label) : null
    };
  }
  /** What the user would type to get this label. */
  function labelText(label) {
    if (!label) return "";
    if (label.kind === "text") return label.text;
    return label.particle.kind === "custom" ? label.particle.name : particles.get(label.particle.id).latexLabel;
  }
  function edgeColor(diagram, edge) {
    return edge.color ? colors[edge.color] : diagram.colorByKind ? kindColors[resolveEdgeStyle(edge).pattern] : undefined;
  }
  /** Fields that give a line this pattern and arrow. */
  function styleFields(pattern, arrow) {
    if (pattern === "straight") {
      if (arrow === 1) return { lineKind: "fermion", arrow: undefined };
      if (arrow === -1) return { lineKind: "antifermion", arrow: undefined };
    }
    const lineKind = patterns[pattern];
    return { lineKind, arrow: arrow === lineKinds[lineKind].arrow ? undefined : arrow };
  }

  /** Lines in the order they are drawn: those that pass over others come last. */
  const paintOrder = diagram => [...diagram.edges.filter(e => !e.over), ...diagram.edges.filter(e => e.over)];
  /** The white band under a line that passes over others. It stays away from the ends, where other lines are attached. */
  function gapUnder(curve, pattern) {
    const margin = Math.min(0.3, 18 / curve.length), steps = curve.kind === "line" ? 1 : 24;
    return { width: 2 * halfWidth[pattern] + 9, points: Array.from({ length: steps + 1 }, (_, i) => curve.at(margin + (1 - 2 * margin) * i / steps)) };
  }
  /** The opening of a cone: its two sides from the tip (x, y) and the rim around (x2, y2). */
  function coneOutline({ x, y, x2, y2 }) {
    const dx = x2 - x, dy = y2 - y, at = (along, across) => ({ x: x2 + dx * along - dy * across, y: y2 + dy * along + dx * across });
    const rim = Array.from({ length: 33 }, (_, i) => { const a = i * Math.PI / 16; return at(0.07 * Math.cos(a), 0.24 * Math.sin(a)); });
    return { rim, sides: [at(0, 0.24), at(0, -0.24)] };
  }

  // ---- Where labels go ----
  // Each place is a point and the part of the label that touches it, so it does not depend on the font.
  const halfWidth = { straight: 3, wave: 5, coil: 7, dashed: 3, dotted: 3, double: 5, triple: 7, zigzag: 5, doublewave: 7, wavestraight: 5, coilstraight: 7 };
  function anchorFor(nx, ny) {
    if (Math.abs(nx) < 0.3) return ny < 0 ? "south" : "north";
    if (Math.abs(ny) < 0.3) return nx < 0 ? "east" : "west";
    return (ny < 0 ? "south" : "north") + (nx < 0 ? " east" : " west");
  }
  const directions = { above: [0, -1], below: [0, 1], left: [-1, 0], right: [1, 0] };
  const shifted = (spot, offset) => offset ? { ...spot, x: spot.x + offset.x, y: spot.y + offset.y } : spot;

  /**
   * Every label of the diagram with its place, and every momentum arrow with its points.
   * @param {Diagram} diagram
   */
  function layoutLabels(diagram) {
    const degree = degrees(diagram), places = new Map(diagram.vertices.map(v => [v.id, v]));
    const labels = [], momenta = [];
    const geometry = new Map(diagram.edges.map(e => [e.id, edgeGeometry(diagram, e)]));
    const samples = new Map(diagram.edges.map(e => [e.id, [0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9].map(geometry.get(e.id).at)]));
    // How far a point is from every other line.
    const clearance = (x, y, self) => {
      let best = 1e9;
      for (const [id, points] of samples) if (id !== self) {
        for (let i = 1; i < points.length; i += 1) best = Math.min(best, distanceToSegment({ x, y }, points[i - 1], points[i]).distance);
      }
      return best;
    };

    // A jet or a text on the end of a line takes the place of the name; the name goes beside the line.
    const jets = (diagram.notes ?? []).filter(note => note.kind === "cone");
    for (const edge of diagram.edges) {
      const style = resolveEdgeStyle(edge), curve = geometry.get(edge.id);
      const color = edgeColor(diagram, edge), owner = { kind: "edge", id: edge.id };
      const middle = curve.at(0.5), reach = halfWidth[style.pattern] + 5;
      // Side of the line for its name: outside a curve, above a flat line, right of a steep one.
      let side = curve.kind === "arc" ? -Math.sign(curve.sweep)
        : Math.abs(middle.ny) > 0.25 ? -Math.sign(middle.ny) : Math.sign(middle.nx) || 1;
      if (curve.kind === "line") {
        const room = k => clearance(middle.x + k * middle.nx * (reach + 13), middle.y + k * middle.ny * (reach + 13), edge.id);
        if (room(side) < 15 && room(-side) > room(side) + 4) side = -side;
      }

      const tips = [edge.from, edge.to].filter(id => degree.get(id) === 1).map(id => places.get(id))
        .filter(({ x, y, label }) => !jets.some(jet => Math.hypot(jet.x - x, jet.y - y) < 8) && (!label || edge.labelSide || edge.labelOffset || labelText(label) === style.label));
      const tip = tips.sort((a, b) => a.x - b.x || a.y - b.y)[0];
      const atTip = tip && ["none", "dot"].includes(tip.marker) && curve.length > 0;
      if (style.label) {
        let spot;
        if (edge.labelSide && edge.labelSide !== "center") {
          const [nx, ny] = directions[edge.labelSide];
          const at = atTip ? tip : middle, gap = atTip ? 7 : reach;
          spot = { x: at.x + nx * gap, y: at.y + ny * gap, anchor: anchorFor(nx, ny) };
        } else if (atTip) {
          // Beyond the free end, in the direction of the line.
          const end = curve.at(tip.id === edge.from ? 0 : 1), sign = tip.id === edge.from ? -1 : 1;
          const ux = end.tx * sign, uy = end.ty * sign;
          spot = Math.abs(ux) >= 0.5
            ? { x: tip.x + Math.sign(ux) * 7, y: tip.y + uy * 5, anchor: ux < 0 ? "east" : "west" }
            : { x: tip.x + ux * 5, y: tip.y + Math.sign(uy) * 7, anchor: uy < 0 ? "south" : "north" };
          // A name already written on the vertex itself is not repeated.
          if (tip.label && labelText(tip.label) === style.label) spot = null;
        } else {
          const nx = middle.nx * side, ny = middle.ny * side;
          spot = { x: middle.x + nx * reach, y: middle.y + ny * reach, anchor: anchorFor(nx, ny) };
        }
        if (spot) labels.push({ owner, role: "name", text: style.label, color, tip: atTip ? tip.id : undefined, ...shifted(spot, edge.labelOffset) });
      }
      if (edge.momentum && curve.length > 12) {
        const { text, flip, reverse } = edge.momentum;
        const k = (style.label && !atTip ? -side : side) * (flip ? -1 : 1);
        const half = Math.min(0.4, Math.max(13, Math.min(32, curve.length * 0.27)) / curve.length);
        const away = halfWidth[style.pattern] + 8;
        const points = (curve.kind === "line" ? [0, 1] : Array.from({ length: 9 }, (_, i) => i / 8)).map(t => {
          const p = curve.at(0.5 - half + 2 * half * (reverse ? 1 - t : t));
          return { x: p.x + k * p.nx * away, y: p.y + k * p.ny * away };
        });
        momenta.push({ owner, points, color });
        const nx = middle.nx * k, ny = middle.ny * k;
        if (text.trim()) labels.push({ owner, role: "momentum", text, color, anchor: anchorFor(nx, ny), x: middle.x + nx * (away + 6), y: middle.y + ny * (away + 6) });
      }
    }

    for (const vertex of diagram.vertices) {
      if (!vertex.label) continue;
      const { rx, ry } = markerRadii(vertex), text = labelText(vertex.label);
      const inside = vertex.labelSide === "center" || (!vertex.labelSide && ["white", "gray"].includes(vertex.marker));
      let spot;
      if (inside) spot = { x: vertex.x, y: vertex.y, anchor: "center" };
      else {
        let direction = directions[vertex.labelSide];
        if (!direction) {
          // The widest gap between the attached lines; straight up when nothing is attached.
          const angles = diagram.edges.flatMap(e => [e.from === vertex.id && [0, 1], e.to === vertex.id && [1, -1]].filter(Boolean)
            .map(([s, sign]) => { const p = edgeCurve(e, places.get(e.from), places.get(e.to)).at(s); return Math.atan2(p.ty * sign, p.tx * sign); }));
          let best = { gap: 0, angle: -Math.PI / 2 };
          const sorted = angles.sort((a, b) => a - b);
          sorted.forEach((a, i) => {
            const gap = (i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + 2 * Math.PI) - a;
            const angle = a + gap / 2;
            // Prefer above among gaps of nearly the same width.
            if (gap > best.gap + 0.2 || (gap > best.gap - 0.2 && Math.sin(angle) < Math.sin(best.angle) - 0.1)) best = { gap, angle };
          });
          direction = [Math.cos(best.angle), Math.sin(best.angle)];
        }
        const [nx, ny] = direction;
        spot = { x: vertex.x + nx * (rx + 6), y: vertex.y + ny * (ry + 6), anchor: anchorFor(nx, ny) };
      }
      labels.push({ owner: { kind: "vertex", id: vertex.id }, role: "name", text, color: vertex.color && colors[vertex.color], ...shifted(spot, vertex.labelOffset) });
    }

    for (const note of diagram.notes ?? []) {
      if (!note.text?.trim()) continue;
      const owner = { kind: "note", id: note.id }, color = note.color && colors[note.color];
      if (note.kind === "text") { labels.push({ owner, role: "name", text: note.text, color, x: note.x, y: note.y, anchor: "center" }); continue; }
      if (note.kind === "box") { labels.push({ owner, role: "name", text: note.text, color, x: (note.x + note.x2) / 2, y: Math.min(note.y, note.y2) - 5, anchor: "south" }); continue; }
      if (note.kind === "cone") {
        // Named beyond the opening.
        const length = Math.hypot(note.x2 - note.x, note.y2 - note.y) || 1, nx = (note.x2 - note.x) / length, ny = (note.y2 - note.y) / length;
        labels.push({ owner, role: "name", text: note.text, color, x: note.x2 + nx * (0.07 * length + 7), y: note.y2 + ny * (0.07 * length + 7), anchor: anchorFor(nx, ny) });
        continue;
      }
      const p = line({ x: note.x, y: note.y }, { x: note.x2, y: note.y2 }).at(0.5);
      const away = note.kind === "brace" ? 16 : 7;
      // A brace points to the left of its direction; an arrow is named on its upper side.
      const k = note.kind === "brace" ? -1 : p.ny > 0.01 || (Math.abs(p.ny) <= 0.01 && p.nx < 0) ? -1 : 1;
      if (note.kind === "cut") {
        const top = note.y <= note.y2 ? note : { x: note.x2, y: note.y2 };
        labels.push({ owner, role: "name", text: note.text, color, x: top.x, y: top.y - 5, anchor: "south" });
      } else labels.push({ owner, role: "name", text: note.text, color, x: p.x + k * p.nx * away, y: p.y + k * p.ny * away, anchor: anchorFor(k * p.nx, k * p.ny) });
    }
    return { labels, momenta, geometry, degree };
  }

  function distanceToSegment(point, from, to) {
    const dx = to.x - from.x, dy = to.y - from.y, square = dx * dx + dy * dy;
    const t = square ? Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy) / square)) : 0;
    return { distance: Math.hypot(point.x - from.x - t * dx, point.y - from.y - t * dy), t };
  }

  globalThis.FeynmanDrawingBoard.model = Object.freeze({
    schemaVersion, lineKinds, patterns, arrows, markers, colors, noteKinds, fontScales, fontSize, halfCircle,
    createDiagram, validateDiagram, nextVertexId, nextEdgeId, updateTitle,
    addVertex, updateVertex, moveVertex, removeVertex, mergeVertices,
    addEdge, updateEdge, reverseEdge, removeEdge, splitEdge, edgeLength,
    paintOrder, gapUnder, coneOutline, addNote, updateNote, removeNote, transform, insert, pruneLoose,
    edgeCurve, edgeGeometry, bendThrough, markerRadii, loopAngleOf,
    resolveEdgeStyle, styleFields, edgeColor, labelText, layoutLabels, degrees, distanceToSegment,
    readLabel: mathtext.parse
  });
})();
