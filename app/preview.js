// Drawing. paint() works on a canvas and on SvgContext, so the screen, copied images and SVG files agree.
(() => {
  "use strict";

  const { model, mathtext } = globalThis.FeynmanDrawingBoard;
  const lineWidth = 2.1; // 1 pt at 60 px per cm
  const gridStep = 30, snapStep = 15;
  const ink = "#1d2130", paper = "#ffffff";
  const ui = Object.freeze({
    grid: "#ecebe6", halo: "rgba(33, 86, 107, 0.20)", hover: "rgba(33, 86, 107, 0.11)", accent: "#21566b", handle: "#ffffff", target: "#168070"
  });

  const round = (value, step) => Math.round(value / step) * step;
  const snapPoint = (point, enabled) => enabled
    ? { x: round(point.x, snapStep), y: round(point.y, snapStep) }
    : { x: Math.round(point.x), y: Math.round(point.y) };

  // ---- Lines ----
  // place(d, off): the point at distance d along the curve and off to its side.
  const placer = curve => (d, off) => {
    const p = curve.at(curve.length ? d / curve.length : 0);
    return [p.x + p.nx * off, p.y + p.ny * off];
  };
  function trace(ctx, curve, off = 0) {
    const place = placer(curve), steps = curve.kind === "line" ? 1 : Math.max(12, Math.ceil(curve.length / 4));
    ctx.beginPath();
    for (let i = 0; i <= steps; i += 1) ctx[i ? "lineTo" : "moveTo"](...place(curve.length * i / steps, off));
    if (curve.closed) ctx.closePath();
    ctx.stroke();
  }
  function wave(ctx, curve, off = 0) {
    const place = placer(curve), { length } = curve;
    const cycles = Math.max(1, Math.floor(length / 15)), steps = cycles * 14, amplitude = Math.min(4.2, length / 6);
    ctx.beginPath();
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      ctx[i ? "lineTo" : "moveTo"](...place(t * length, off - amplitude * Math.sin(2 * Math.PI * cycles * t)));
    }
    ctx.stroke();
  }
  // A helix seen from the side, with the pitch and depth of TikZ-Feynman's gluon.
  function coil(ctx, curve) {
    const place = placer(curve), { length } = curve;
    const radius = Math.min(5.3, length / 5), depth = 0.75 * radius, advance = length - 2 * depth;
    const turns = Math.max(0, Math.round(advance / 9 - 0.5)) + 0.5, steps = Math.ceil(turns * 26);
    ctx.beginPath();
    ctx.moveTo(...place(0, 0));
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps, phase = 2 * Math.PI * turns * t;
      ctx.lineTo(...place(advance * t + depth * (1 - Math.cos(phase)), radius * Math.sin(phase)));
    }
    ctx.lineTo(...place(length, 0));
    ctx.stroke();
  }
  function zigzag(ctx, curve) {
    const place = placer(curve), { length } = curve;
    const teeth = Math.max(1, Math.round(length / 12)), step = length / teeth;
    ctx.beginPath();
    ctx.moveTo(...place(0, 0));
    for (let i = 0; i < teeth; i += 1) {
      ctx.lineTo(...place(step * (i + 0.25), -4.5));
      ctx.lineTo(...place(step * (i + 0.75), 4.5));
    }
    ctx.lineTo(...place(length, 0));
    ctx.stroke();
  }
  const strokes = {
    straight: trace,
    wave, coil, zigzag,
    dashed(ctx, curve) { ctx.setLineDash([7.5, 5.5]); ctx.lineCap = "butt"; trace(ctx, curve); ctx.setLineDash([]); },
    dotted(ctx, curve) { ctx.setLineDash([0.1, 5.2]); ctx.lineCap = "round"; trace(ctx, curve); ctx.setLineDash([]); },
    double(ctx, curve) { trace(ctx, curve, -3.2); trace(ctx, curve, 3.2); },
    triple(ctx, curve) { trace(ctx, curve, -5.3); trace(ctx, curve); trace(ctx, curve, 5.3); },
    doublewave(ctx, curve) { wave(ctx, curve, -2.3); wave(ctx, curve, 2.3); },
    wavestraight(ctx, curve) { wave(ctx, curve); trace(ctx, curve); },
    coilstraight(ctx, curve) { coil(ctx, curve); trace(ctx, curve); }
  };
  function arrowHead(ctx, curve, s, direction, size = 1) {
    const p = curve.at(s), k = direction * size;
    ctx.beginPath();
    ctx.moveTo(p.x + p.tx * 7 * k, p.y + p.ty * 7 * k);
    ctx.lineTo(p.x - p.tx * 5.5 * k + p.nx * 4.9 * size, p.y - p.ty * 5.5 * k + p.ny * 4.9 * size);
    ctx.lineTo(p.x - p.tx * 5.5 * k - p.nx * 4.9 * size, p.y - p.ty * 5.5 * k - p.ny * 4.9 * size);
    ctx.closePath();
    ctx.fill();
  }
  function drawEdge(ctx, curve, { pattern, arrow }, color = ink) {
    if (!curve.length) return;
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = ctx.lineJoin = "round";
    strokes[pattern](ctx, curve);
    if (arrow === "in" || arrow === "out") {
      const k = arrow === "in" ? 1 : -1;
      arrowHead(ctx, curve, 0.3, k);
      arrowHead(ctx, curve, 0.7, -k);
    } else if (arrow) arrowHead(ctx, curve, 0.5, arrow);
    ctx.restore();
  }

  /** A gap in the lines below, so that two crossing lines do not look like a vertex. */
  function drawGap(ctx, curve, pattern, halo) {
    if (!curve.length) return;
    const { points, width } = model.gapUnder(curve, pattern);
    ctx.save();
    ctx.strokeStyle = paper;
    ctx.lineWidth = width;
    ctx.lineCap = "butt";
    ctx.beginPath();
    points.forEach((p, i) => ctx[i ? "lineTo" : "moveTo"](p.x, p.y));
    ctx.stroke();
    if (halo) { ctx.strokeStyle = halo; ctx.stroke(); }
    ctx.restore();
  }

  // ---- Markers ----
  function drawMarker(ctx, vertex, loose, color = ink) {
    const marker = vertex.marker === "dot" ? (loose ? "bullet" : "none") : vertex.marker;
    if (marker === "none") return;
    const { rx, ry } = model.markerRadii(vertex.marker === "dot" ? { ...vertex, marker: "bullet", size: 2.6 } : vertex);
    const { x, y } = vertex;
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "butt";
    const outline = () => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI); };
    const cross = k => {
      ctx.beginPath();
      ctx.moveTo(x - rx * k, y - ry * k); ctx.lineTo(x + rx * k, y + ry * k);
      ctx.moveTo(x + rx * k, y - ry * k); ctx.lineTo(x - rx * k, y + ry * k);
      ctx.stroke();
    };
    if (marker === "bullet" || marker === "black") { outline(); ctx.fill(); }
    else if (marker === "square") { ctx.beginPath(); ctx.rect(x - rx, y - ry, 2 * rx, 2 * ry); ctx.fill(); }
    else if (marker === "times") cross(1);
    else {
      outline();
      ctx.fillStyle = marker === "gray" ? "#cfd2d8" : paper;
      ctx.fill();
      if (marker === "blob") {
        // Diagonal hatching, cut at the rim.
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let c = -2 * Math.SQRT1_2 * (rx + ry); c < 2 * (rx + ry); c += 6) {
          // Line Y = X + c inside the ellipse X²/rx² + Y²/ry² = 1.
          const a = 1 / rx ** 2 + 1 / ry ** 2, b = 2 * c / ry ** 2, d = b * b - 4 * a * (c * c / ry ** 2 - 1);
          if (d <= 0) continue;
          const p = (-b - Math.sqrt(d)) / (2 * a), q = (-b + Math.sqrt(d)) / (2 * a);
          ctx.moveTo(x + p, y + p + c); ctx.lineTo(x + q, y + q + c);
        }
        ctx.stroke();
        ctx.lineWidth = lineWidth;
      }
      outline();
      ctx.stroke();
      if (marker === "cross") cross(Math.SQRT1_2);
    }
    ctx.restore();
  }

  // ---- Labels and notes ----
  const pad = 2;
  /** Where the box of a label lies, given the point and the part that touches it. */
  function placeLabel(box, { x, y, anchor }, size) {
    const w = box.w + 2 * pad, h = box.up + box.down + 2 * pad;
    const left = anchor.includes("west") ? x : anchor.includes("east") ? x - w : x - w / 2;
    // Beside a point, letters are centred on their own height so that scripts do not shift them.
    const base = anchor.includes("south") ? y - pad - box.down : anchor.includes("north") ? y + pad + box.up : y + 0.225 * size;
    return { x: left + pad, base, box: { x: left, y: base - box.up - pad, w, h } };
  }
  function drawLabel(ctx, label, size) {
    const box = mathtext.layout(ctx, model.readLabel(label.text), size), place = placeLabel(box, label, size);
    ctx.save();
    ctx.fillStyle = label.color ?? ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    box.draw(place.x, place.base);
    ctx.restore();
    return place.box;
  }
  function arrowTip(ctx, from, to, size = 7) {
    const a = Math.atan2(to.y - from.y, to.x - from.x);
    ctx.beginPath();
    ctx.moveTo(to.x, to.y);
    ctx.lineTo(to.x - size * Math.cos(a - 0.42), to.y - size * Math.sin(a - 0.42));
    ctx.lineTo(to.x - 0.72 * size * Math.cos(a), to.y - 0.72 * size * Math.sin(a));
    ctx.lineTo(to.x - size * Math.cos(a + 0.42), to.y - size * Math.sin(a + 0.42));
    ctx.closePath();
    ctx.fill();
  }
  function drawNote(ctx, note) {
    if (note.kind === "text") return;
    const { x, y, x2, y2 } = note, length = Math.hypot(x2 - x, y2 - y);
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = note.color ? model.colors[note.color] : ink;
    ctx.lineWidth = 1.6;
    ctx.lineCap = ctx.lineJoin = "round";
    if (note.kind === "box") {
      ctx.setLineDash([6, 4.5]);
      const left = Math.min(x, x2), top = Math.min(y, y2), w = Math.abs(x2 - x), h = Math.abs(y2 - y), r = Math.min(9, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(left + r, top);
      for (const [cx, cy, a] of [[left + w - r, top + r, -Math.PI / 2], [left + w - r, top + h - r, 0], [left + r, top + h - r, Math.PI / 2], [left + r, top + r, Math.PI]]) {
        for (let i = 0; i <= 6; i += 1) ctx.lineTo(cx + r * Math.cos(a + i * Math.PI / 12), cy + r * Math.sin(a + i * Math.PI / 12));
      }
      ctx.closePath();
      ctx.stroke();
    } else if (length && note.kind === "cone") {
      const { rim, sides } = model.coneOutline(note);
      ctx.beginPath();
      for (const p of sides) { ctx.moveTo(x, y); ctx.lineTo(p.x, p.y); }
      rim.forEach((p, i) => ctx[i ? "lineTo" : "moveTo"](p.x, p.y));
      ctx.stroke();
    } else if (length && note.kind === "brace") {
      const ux = (x2 - x) / length, uy = (y2 - y) / length, depth = Math.min(10, length / 4);
      const at = (u, v) => [x + ux * u + uy * v, y + uy * u - ux * v];
      const mid = length / 2, half = depth / 2;
      ctx.beginPath();
      ctx.moveTo(...at(0, 0));
      ctx.bezierCurveTo(...at(half * 0.3, half), ...at(half, half), ...at(depth, half));
      ctx.lineTo(...at(mid - depth, half));
      ctx.bezierCurveTo(...at(mid - half, half), ...at(mid - half * 0.3, half), ...at(mid, depth));
      ctx.bezierCurveTo(...at(mid + half * 0.3, half), ...at(mid + half, half), ...at(mid + depth, half));
      ctx.lineTo(...at(length - depth, half));
      ctx.bezierCurveTo(...at(length - half, half), ...at(length - half * 0.3, half), ...at(length, 0));
      ctx.stroke();
    } else if (length) {
      if (note.kind === "cut") ctx.setLineDash([9, 6]);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
      if (note.kind === "arrow") arrowTip(ctx, { x, y }, { x: x2, y: y2 }, 9);
    }
    ctx.restore();
  }
  function drawMomentum(ctx, { points, color }) {
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = color ?? ink;
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    points.forEach((p, i) => ctx[i ? "lineTo" : "moveTo"](p.x, p.y));
    ctx.stroke();
    arrowTip(ctx, points.at(-2), points.at(-1), 8);
    ctx.restore();
  }

  /**
   * Draw a diagram in its own coordinates. Returns the box of every label.
   * @param {CanvasRenderingContext2D} ctx
   * @param {Diagram} diagram
   * @param {(edgeId: string) => string | null} [haloOf] The colour around a selected line.
   */
  function paint(ctx, diagram, haloOf) {
    const { labels, momenta, geometry, degree } = model.layoutLabels(diagram);
    const notes = diagram.notes ?? [], size = model.fontSize * (diagram.fontScale ?? 1);
    for (const note of notes) if (note.kind === "box") drawNote(ctx, note);
    for (const edge of model.paintOrder(diagram)) {
      const curve = geometry.get(edge.id), style = model.resolveEdgeStyle(edge);
      if (edge.over) drawGap(ctx, curve, style.pattern, haloOf?.(edge.id));
      drawEdge(ctx, curve, style, model.edgeColor(diagram, edge));
    }
    for (const momentum of momenta) drawMomentum(ctx, momentum);
    for (const vertex of diagram.vertices) drawMarker(ctx, vertex, !degree.get(vertex.id), vertex.color && model.colors[vertex.color]);
    for (const note of notes) if (note.kind !== "box") drawNote(ctx, note);
    return labels.map(label => ({ ...label, box: drawLabel(ctx, label, size) }));
  }

  // Text width without a canvas, for the converter and the tests.
  const plainMeasure = { font: "", measureText(s) {
    const size = parseFloat(/([\d.]+)px/.exec(this.font)?.[1] ?? "21");
    return { width: Array.from(s).reduce((sum, c) => sum + (/[WMmw→↔⇒]/.test(c) ? 0.85 : /[A-ZΓΔΘΛΞΠΣΥΦΨΩ]/.test(c) ? 0.68 : /[\u3000-\uffff]/.test(c) ? 1 : /[ijltf.,'′()]/.test(c) ? 0.33 : 0.52), 0) * size };
  } };
  /** The smallest box around everything that paint() draws. */
  function bounds(diagram, ctx = plainMeasure) {
    const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    const add = (x, y, r = 0) => {
      box.left = Math.min(box.left, x - r); box.right = Math.max(box.right, x + r);
      box.top = Math.min(box.top, y - r); box.bottom = Math.max(box.bottom, y + r);
    };
    const { labels, momenta, geometry } = model.layoutLabels(diagram), size = model.fontSize * (diagram.fontScale ?? 1);
    for (const curve of geometry.values()) for (let i = 0; i <= 16; i += 1) { const p = curve.at(i / 16); add(p.x, p.y, curve.kind === "line" ? 2 : 7); }
    for (const v of diagram.vertices) { const { rx, ry } = model.markerRadii(v); add(v.x, v.y); add(v.x - rx, v.y - ry, 1); add(v.x + rx, v.y + ry, 1); }
    for (const { points } of momenta) for (const p of points) add(p.x, p.y, 4);
    for (const n of diagram.notes ?? []) { add(n.x, n.y, n.kind === "brace" ? 10 : 2); if (n.kind !== "text") add(n.x2, n.y2, n.kind === "brace" ? 10 : 2); if (n.kind === "cone") for (const p of model.coneOutline(n).rim) add(p.x, p.y, 2); }
    for (const label of labels) {
      const { box: b } = placeLabel(mathtext.layout(ctx, model.readLabel(label.text), size), label, size);
      add(b.x, b.y); add(b.x + b.w, b.y + b.h);
    }
    return Number.isFinite(box.left) ? { x: box.left, y: box.top, w: box.right - box.left, h: box.bottom - box.top } : { x: 0, y: 0, w: 0, h: 0 };
  }

  // ---- SVG ----
  const xml = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  /** The part of the canvas API that paint() uses, written out as SVG. */
  class SvgContext {
    constructor(measure = plainMeasure) {
      this.out = []; this.stack = []; this.path = []; this.measure = measure;
      Object.assign(this, { strokeStyle: ink, fillStyle: ink, lineWidth: 1, lineCap: "butt", lineJoin: "miter", font: "", dash: [] });
    }
    save() { const { strokeStyle, fillStyle, lineWidth, lineCap, lineJoin, font, dash } = this; this.stack.push({ strokeStyle, fillStyle, lineWidth, lineCap, lineJoin, font, dash }); }
    restore() { Object.assign(this, this.stack.pop()); }
    setLineDash(dash) { this.dash = dash; }
    beginPath() { this.path = []; }
    n(v) { return String(Math.round(v * 100) / 100); }
    add(command, ...values) { this.path.push(command + values.map(v => this.n(v)).join(" ")); }
    moveTo(x, y) { this.add("M", x, y); }
    lineTo(x, y) { this.add("L", x, y); }
    bezierCurveTo(...v) { this.add("C", ...v); }
    rect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); }
    ellipse(x, y, rx, ry) { this.moveTo(x - rx, y); this.add("A", rx, ry, 0, 1, 1, x + rx, y); this.add("A", rx, ry, 0, 1, 1, x - rx, y); this.closePath(); }
    closePath() { this.path.push("Z"); }
    stroke() {
      const dash = this.dash.length ? ` stroke-dasharray="${this.dash.join(" ")}"` : "";
      this.out.push(`<path d="${this.path.join("")}" fill="none" stroke="${this.strokeStyle}" stroke-width="${this.n(this.lineWidth)}" stroke-linecap="${this.lineCap}" stroke-linejoin="${this.lineJoin}"${dash}/>`);
    }
    fill() { this.out.push(`<path d="${this.path.join("")}" fill="${this.fillStyle}"/>`); }
    measureText(s) { this.measure.font = this.font; return this.measure.measureText(s); }
    fillText(s, x, y) {
      const [, style = "", size, family] = /^(italic )?([\d.]+)px (.+)$/.exec(this.font) ?? [];
      this.out.push(`<text x="${this.n(x)}" y="${this.n(y)}" font-family="${xml(family)}" font-size="${this.n(size)}"${style ? ' font-style="italic"' : ""} fill="${this.fillStyle}" xml:space="preserve">${xml(s)}</text>`);
    }
  }
  /** A complete SVG file, 60 units per cm as in the LaTeX export. */
  function toSvg(diagram, measure) {
    const ctx = new SvgContext(measure), margin = 21, b = bounds(diagram, measure);
    paint(ctx, diagram);
    const [x, y, w, h] = [b.x - margin, b.y - margin, b.w + 2 * margin, b.h + 2 * margin].map(v => Math.round(v * 100) / 100);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${(w / 60).toFixed(3)}cm" height="${(h / 60).toFixed(3)}cm" viewBox="${x} ${y} ${w} ${h}">\n${ctx.out.join("\n")}\n</svg>\n`;
  }

  // ---- On screen ----
  function prepareCanvas(canvas) {
    const ratio = globalThis.devicePixelRatio || 1, { width, height } = canvas.getBoundingClientRect();
    const w = Math.round(width * ratio), h = Math.round(height * ratio);
    if (!w || !h) return null;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, ratio, width, height };
  }
  /** The view that shows a whole diagram: {scale, x, y} with screen = diagram * scale + (x, y). */
  function fitView(diagram, width, height, { margin = 40, maxScale = 1.5, minScale = 0.15 } = {}) {
    const b = bounds(diagram);
    if (!diagram.vertices.length && !diagram.notes?.length) return { scale: 1, x: round(width / 2, 1), y: round(height / 2, 1) };
    const scale = Math.max(minScale, Math.min(maxScale, (width - 2 * margin) / (b.w || 1), (height - 2 * margin) / (b.h || 1)));
    return { scale, x: width / 2 - (b.x + b.w / 2) * scale, y: height / 2 - (b.y + b.h / 2) * scale };
  }
  function drawThumbnail(canvas, diagram) {
    const target = prepareCanvas(canvas);
    if (!target) return;
    const fit = d => fitView(d, target.width, target.height, { margin: 8, maxScale: 0.75 });
    // Names stay readable in a small picture.
    diagram = { ...diagram, fontScale: (diagram.fontScale ?? 1) * Math.min(1.8, Math.max(1, 0.55 / fit(diagram).scale)) };
    const view = fit(diagram);
    target.ctx.setTransform(target.ratio * view.scale, 0, 0, target.ratio * view.scale, target.ratio * view.x, target.ratio * view.y);
    paint(target.ctx, diagram);
  }
  /** A line sample for buttons, in the colour of the button text. */
  function drawSwatch(canvas, style) {
    const target = prepareCanvas(canvas);
    if (!target) return;
    target.ctx.setTransform(target.ratio, 0, 0, target.ratio, 0, 0);
    const y = target.height / 2;
    drawEdge(target.ctx, model.edgeCurve({ from: "a", to: "b" }, { x: 3, y }, { x: target.width - 3, y }), style, getComputedStyle(canvas).color);
  }
  function drawMarkerSwatch(canvas, marker) {
    const target = prepareCanvas(canvas);
    if (!target) return;
    target.ctx.setTransform(target.ratio, 0, 0, target.ratio, 0, 0);
    const big = model.markers[marker].size > 11;
    drawMarker(target.ctx, { x: target.width / 2, y: target.height / 2, marker, size: big ? 9 : undefined }, false, getComputedStyle(canvas).color);
  }

  /**
   * The editing canvas: grid, diagram, and the marks of the editor.
   * @returns the label boxes, for clicking on names.
   */
  function drawEditor(canvas, state, view, { handles = true } = {}) {
    const target = prepareCanvas(canvas);
    if (!target) return [];
    const { ctx, ratio, width, height } = target, { diagram } = state, unit = 1 / view.scale;
    ctx.setTransform(ratio * view.scale, 0, 0, ratio * view.scale, ratio * view.x, ratio * view.y);

    if (state.showGrid) {
      const step = gridStep * (view.scale < 0.45 ? 4 : view.scale < 0.8 ? 2 : 1);
      const left = -view.x * unit, top = -view.y * unit, right = left + width * unit, bottom = top + height * unit;
      ctx.strokeStyle = ui.grid;
      ctx.lineWidth = unit;
      ctx.beginPath();
      for (let x = Math.ceil(left / step) * step; x <= right; x += step) { ctx.moveTo(x, top); ctx.lineTo(x, bottom); }
      for (let y = Math.ceil(top / step) * step; y <= bottom; y += step) { ctx.moveTo(left, y); ctx.lineTo(right, y); }
      ctx.stroke();
    }

    const places = new Map(diagram.vertices.map(v => [v.id, v]));
    const marked = new Set(state.selected.map(item => item.kind + ":" + item.id));
    const look = (kind, id) => marked.has(kind + ":" + id) ? ui.halo : state.hover?.kind === kind && state.hover.id === id ? ui.hover : null;
    ctx.lineCap = ctx.lineJoin = "round";
    for (const edge of diagram.edges) {
      const color = look("edge", edge.id);
      if (!color) continue;
      ctx.strokeStyle = color;
      ctx.lineWidth = 17;
      trace(ctx, model.edgeCurve(edge, places.get(edge.from), places.get(edge.to)));
    }
    for (const note of diagram.notes ?? []) {
      const color = look("note", note.id);
      if (!color || note.kind === "text") continue;
      ctx.strokeStyle = color;
      ctx.lineWidth = 15;
      ctx.beginPath();
      if (note.kind === "box") ctx.rect(Math.min(note.x, note.x2), Math.min(note.y, note.y2), Math.abs(note.x2 - note.x), Math.abs(note.y2 - note.y));
      else { ctx.moveTo(note.x, note.y); ctx.lineTo(note.x2, note.y2); }
      ctx.stroke();
    }

    const labels = paint(ctx, diagram, id => look("edge", id));

    for (const label of labels) {
      const color = label.owner.kind === "note" && look("note", label.owner.id);
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(label.box.x - 3, label.box.y - 3, label.box.w + 6, label.box.h + 6);
    }
    const ring = (x, y, r, color, width = 1.6, fill) => {
      ctx.beginPath(); ctx.arc(x, y, r * unit, 0, 2 * Math.PI);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      ctx.strokeStyle = color; ctx.lineWidth = width * unit; ctx.stroke();
    };
    for (const vertex of diagram.vertices) {
      const radius = Math.max(model.markerRadii(vertex).rx, model.markerRadii(vertex).ry) / unit;
      if (marked.has("vertex:" + vertex.id)) ring(vertex.x, vertex.y, radius + 9, ui.accent, 2, ui.hover);
      else if (state.hover?.kind === "vertex" && state.hover.id === vertex.id) ring(vertex.x, vertex.y, radius + 8, ui.accent, 1.4);
      else if (handles && ["none", "dot"].includes(vertex.marker)) ring(vertex.x, vertex.y, 3.6, ui.accent, 1.2, ui.handle);
      if (state.target?.kind === "vertex" && state.target.id === vertex.id) ring(vertex.x, vertex.y, radius + 13, ui.target, 3);
    }
    if (state.target?.kind === "edge") ring(state.target.x, state.target.y, 12, ui.target, 3);
    for (const handle of state.handles) {
      // The handle of a line with an arrow goes round the arrow, so its direction stays visible.
      const edge = diagram.edges.find(e => e.id === handle.id), open = edge && model.resolveEdgeStyle(edge).arrow;
      ring(handle.x, handle.y, open ? 11 : 6, ui.accent, 2, open ? undefined : ui.handle);
    }

    if (state.draft) {
      ctx.globalAlpha = 0.65;
      drawEdge(ctx, model.edgeCurve(state.draft.edge, state.draft.from, state.draft.to), model.resolveEdgeStyle(state.draft.edge), ui.accent);
      ctx.globalAlpha = 1;
    }
    if (state.marquee) {
      const { x, y, x2, y2 } = state.marquee;
      ctx.fillStyle = ui.hover; ctx.strokeStyle = ui.accent; ctx.lineWidth = unit;
      ctx.fillRect(Math.min(x, x2), Math.min(y, y2), Math.abs(x2 - x), Math.abs(y2 - y));
      ctx.strokeRect(Math.min(x, x2), Math.min(y, y2), Math.abs(x2 - x), Math.abs(y2 - y));
    }
    return labels;
  }

  /** Draw on a new white canvas cut to the diagram, as the screen shows it. */
  function toCanvas(diagram, scale = 4) {
    const canvas = document.createElement("canvas"), measure = canvas.getContext("2d"), margin = 21;
    const b = bounds(diagram, measure);
    canvas.width = Math.ceil((b.w + 2 * margin) * scale);
    canvas.height = Math.ceil((b.h + 2 * margin) * scale);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, (margin - b.x) * scale, (margin - b.y) * scale);
    paint(ctx, diagram);
    return canvas;
  }

  // ---- What is under the pointer ----
  /**
   * @param {Diagram} diagram
   * @param {{x: number, y: number}} point
   * @param {{labels?: any[], reach?: number}} [options] reach: 1 at normal zoom, larger when zoomed out
   */
  function hitTest(diagram, point, { labels = [], reach = 1 } = {}) {
    let best = null, distance = 13 * reach;
    for (const v of diagram.vertices) {
      const d = Math.hypot(point.x - v.x, point.y - v.y);
      if (d <= distance) { distance = d; best = { kind: "vertex", id: v.id }; }
    }
    if (best) return best;
    const inside = ({ box }, margin = 2) => point.x >= box.x - margin && point.x <= box.x + box.w + margin && point.y >= box.y - margin && point.y <= box.y + box.h + margin;
    for (const label of labels) if (label.owner.kind !== "vertex" && inside(label)) return { ...label.owner, label };
    for (const v of diagram.vertices) {
      const { rx, ry } = model.markerRadii(v);
      if (rx && ((point.x - v.x) / rx) ** 2 + ((point.y - v.y) / ry) ** 2 <= 1) return { kind: "vertex", id: v.id };
    }
    for (const label of labels) if (inside(label)) return { ...label.owner, label };

    const near = nearestEdge(diagram, point, 10 * reach);
    if (near) return near;
    for (const n of [...(diagram.notes ?? [])].reverse()) {
      if (n.kind === "text") continue;
      const sides = n.kind === "cone" ? [[n.x, n.y, n.x2, n.y2], ...model.coneOutline(n).sides.map(p => [n.x, n.y, p.x, p.y])] : n.kind !== "box" ? [[n.x, n.y, n.x2, n.y2]] :
        [[n.x, n.y, n.x2, n.y], [n.x2, n.y, n.x2, n.y2], [n.x2, n.y2, n.x, n.y2], [n.x, n.y2, n.x, n.y]];
      if (sides.some(([a, b, c, d]) => model.distanceToSegment(point, { x: a, y: b }, { x: c, y: d }).distance < 10 * reach)) return { kind: "note", id: n.id };
    }
    return null;
  }
  function nearestEdge(diagram, point, distance, skip = () => false) {
    const places = new Map(diagram.vertices.map(v => [v.id, v]));
    let best = null;
    for (const edge of diagram.edges) {
      if (skip(edge)) continue;
      const curve = model.edgeCurve(edge, places.get(edge.from), places.get(edge.to));
      if (!curve.length) continue;
      const n = curve.kind === "line" ? 1 : 48;
      let p = curve.at(0);
      for (let i = 1; i <= n; i += 1) {
        const q = curve.at(i / n), hit = model.distanceToSegment(point, p, q);
        if (hit.distance < distance) {
          distance = hit.distance;
          const s = (i - 1 + hit.t) / n, on = curve.at(s);
          best = { kind: "edge", id: edge.id, s, x: on.x, y: on.y };
        }
        p = q;
      }
    }
    return best;
  }

  Object.assign(globalThis.FeynmanDrawingBoard, {
    paint, bounds, toSvg, toCanvas, drawEditor, drawThumbnail, drawSwatch, drawMarkerSwatch,
    viewport: Object.freeze({ gridStep, snapStep, snapPoint, fitView, hitTest, nearestEdge })
  });
})();
