(() => {
  "use strict";

  const { model } = globalThis.FeynmanDrawingBoard;
  const width = 720;
  const height = 360;
  const padding = 16;
  const gridStep = 30;
  const lineWidth = 3;
  const vertexHitRadius = 14;
  const endpointHitRadius = 26;
  const edgeHitDistance = 10;

  const colors = Object.freeze({
    ink: "#24283b",
    boson: "#a4482d",
    gluon: "#246b60",
    scalar: "#43568a",
    selection: "rgba(164, 72, 45, 0.22)",
    selectionStroke: "#a4482d",
    hoverStroke: "rgba(36, 40, 59, 0.45)",
    handleFill: "rgba(255, 255, 255, 0.92)",
    handleStroke: "rgba(36, 40, 59, 0.42)",
    draft: "rgba(164, 72, 45, 0.78)"
  });

  function colorForPattern(pattern) {
    if (pattern === "wave") return colors.boson;
    if (pattern === "coil") return colors.gluon;
    if (pattern === "dashed") return colors.scalar;
    return colors.ink;
  }

  function clampPoint(point) {
    return {
      x: Math.round(Math.min(width - padding, Math.max(padding, point.x))),
      y: Math.round(Math.min(height - padding, Math.max(padding, point.y)))
    };
  }

  function snapPoint(point, enabled) {
    if (!enabled) return clampPoint(point);
    function snap(value, limit) {
      const index = Math.max(Math.ceil(padding / gridStep),
        Math.min(Math.floor((limit - padding) / gridStep), Math.round(value / gridStep)));
      return index * gridStep;
    }
    return { x: snap(point.x, width), y: snap(point.y, height) };
  }

  function clientToDiagram(canvas, clientX, clientY) {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return { x: 0, y: 0 };
    return {
      x: ((clientX - bounds.left) / bounds.width) * width,
      y: ((clientY - bounds.top) / bounds.height) * height
    };
  }

  function distanceToSegment(point, from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) {
      return { distance: Math.hypot(point.x - from.x, point.y - from.y), t: 0 };
    }
    const rawT = ((point.x - from.x) * dx + (point.y - from.y) * dy) / lenSq;
    const t = Math.max(0, Math.min(1, rawT));
    const projX = from.x + t * dx;
    const projY = from.y + t * dy;
    return { distance: Math.hypot(point.x - projX, point.y - projY), t };
  }

  /**
   * @param {Diagram} diagram
   * @param {{x: number, y: number}} point
   * @returns {{kind: "vertex", id: string} | {kind: "endpoint", edgeId: string, vertexId: string} | {kind: "edge", id: string} | null}
   */
  function hitTest(diagram, point) {
    let bestVertex = null;
    let bestVertexDist = vertexHitRadius;
    for (const vertex of diagram.vertices) {
      const dist = Math.hypot(point.x - vertex.x, point.y - vertex.y);
      if (dist <= bestVertexDist) {
        bestVertexDist = dist;
        bestVertex = vertex;
      }
    }
    if (bestVertex) return { kind: "vertex", id: bestVertex.id };

    const byId = new Map(diagram.vertices.map((vertex) => [vertex.id, vertex]));
    let bestEdge = null;
    let bestEdgeDist = edgeHitDistance;
    let bestEndpoint = null;

    for (const edge of diagram.edges) {
      const from = byId.get(edge.from);
      const to = byId.get(edge.to);
      if (!from || !to) continue;
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      const controls = model.edgeControls(edge, from, to);
      if (controls) {
        const points = model.edgePoints(from, to, controls);
        const distance = Math.min(...points.slice(1).map((end, i) => distanceToSegment(point, points[i], end).distance));
        if (distance <= bestEdgeDist + 3) {
          bestEdgeDist = distance - 3;
          bestEdge = edge;
          bestEndpoint = null;
        }
        continue;
      }
      if (length === 0) continue;
      const { distance, t } = distanceToSegment(point, from, to);
      if (distance <= bestEdgeDist) {
        bestEdgeDist = distance;
        bestEdge = edge;
        const distFrom = t * length;
        const distTo = (1 - t) * length;
        const maxEndDist = Math.min(endpointHitRadius, length / 3);
        if (distFrom <= maxEndDist && distFrom <= distTo) {
          bestEndpoint = { kind: "endpoint", edgeId: edge.id, vertexId: edge.from };
        } else if (distTo <= maxEndDist) {
          bestEndpoint = { kind: "endpoint", edgeId: edge.id, vertexId: edge.to };
        } else {
          bestEndpoint = null;
        }
      }
    }

    if (bestEndpoint) return bestEndpoint;
    if (bestEdge) return { kind: "edge", id: bestEdge.id };
    return null;
  }

  function strokeEdgePath(context, length, pattern, mapPoint) {
    context.beginPath();
    const lineTo = mapPoint
      ? (x, y) => context.lineTo(...mapPoint(x, y))
      : (x, y) => context.lineTo(x, y);
    context.moveTo(...(mapPoint ? mapPoint(0, 0) : [0, 0]));
    if (pattern === "wave") {
      const cycles = Math.max(1, Math.round(length / 18));
      const segments = cycles * 16;
      const amplitude = Math.min(5.5, length / 8);
      for (let step = 1; step <= segments; step++) {
        const fraction = step / segments;
        const phase = fraction * cycles * 2 * Math.PI;
        lineTo(fraction * length, amplitude * Math.sin(phase));
      }
    } else if (pattern === "coil") {
      // Project a helix onto the canvas, using TikZ-Feynman's coil aspect and pitch.
      // Finish with half a turn so both ends meet the axis without a kink.
      const radius = Math.min(5.3, length / 5);
      const depth = 0.75 * radius;
      const turns = Math.max(0, Math.round((length - 2 * depth) / 9 - 0.5)) + 0.5;
      const advance = length - 2 * depth;
      const segments = turns * 32;
      for (let step = 1; step < segments; step++) {
        const fraction = step / segments;
        const phase = fraction * turns * 2 * Math.PI;
        lineTo(advance * fraction + depth * (1 - Math.cos(phase)), radius * Math.sin(phase));
      }
      lineTo(length, 0);
    } else if (mapPoint) {
      for (let i = 1; i <= 64; i++) lineTo(length * i / 64, 0);
    } else {
      lineTo(length, 0);
    }
    context.stroke();
  }

  function drawLine(context, from, to, style, label, options = {}) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    if (length === 0) return;

    const baseColor = options.overrideColor ?? colorForPattern(style.pattern);
    const angle = Math.atan2(dy, dx);

    context.save();
    context.translate(from.x, from.y);
    context.rotate(angle);

    if (options.selected || options.hovered) {
      context.save();
      context.strokeStyle = options.selected ? colors.selection : "rgba(36, 40, 59, 0.12)";
      context.lineWidth = options.selected ? 12 : 9;
      context.lineCap = "round";
      context.setLineDash([]);
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(length, 0);
      context.stroke();
      context.restore();
    }

    context.strokeStyle = baseColor;
    context.fillStyle = baseColor;
    context.lineWidth = options.lineWidth ?? lineWidth;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.setLineDash(style.pattern === "dashed" ? [8, 6] : style.pattern === "dotted" ? [0, 6] : []);
    strokeEdgePath(context, length, style.pattern);

    if (style.arrow) {
      const size = Math.min(9.5, Math.max(5, length / 4));
      context.setLineDash([]);
      context.beginPath();
      context.moveTo(length / 2 + style.arrow * size, 0);
      context.lineTo(length / 2 - style.arrow * size * 0.85, -size * 0.58);
      context.lineTo(length / 2 - style.arrow * size * 0.85, size * 0.58);
      context.closePath();
      context.fill();
    }
    context.restore();

    if (label && label.displayText) {
      let nx = -dy / length;
      let ny = dx / length;
      if (ny > 0.25 || (Math.abs(ny) <= 0.25 && nx > 0)) {
        nx = -nx;
        ny = -ny;
      }
      const offset = style.pattern === "coil" ? 24 : 20;
      const midX = (from.x + to.x) / 2 + nx * offset;
      const midY = (from.y + to.y) / 2 + ny * offset;
      context.save();
      context.fillStyle = baseColor;
      const point = options.labelSide ? model.positionedLabel(from, to, null, options.labelSide) : { x: midX, y: midY };
      drawLabel(context, label, point.x, point.y);
      context.restore();
    }
  }

  function drawLabel(context, label, x, y) {
    const parts = label.latexMath === null ? model.labelParts(label.displayText)
      : [{ text: label.displayText, sub: label.subscript }];
    if (!parts.some(part => part.sub || part.sup)) {
      context.fillText(label.displayText, x, y);
      return;
    }
    context.save();
    const baseFont = context.font;
    const scriptFont = "italic 15px Georgia, serif";
    let width = 0;
    for (const part of parts) {
      context.font = baseFont;
      part.x = width;
      width += context.measureText(part.text).width;
      part.scriptX = width;
      context.font = scriptFont;
      width += Math.max(context.measureText(part.sub ?? "").width, context.measureText(part.sup ?? "").width);
    }
    context.textAlign = "left";
    const left = x - width / 2;
    for (const part of parts) {
      context.font = baseFont;
      context.fillText(part.text, left + part.x, y);
      context.font = scriptFont;
      if (part.sub) context.fillText(part.sub, left + part.scriptX, y + 7);
      if (part.sup) context.fillText(part.sup, left + part.scriptX, y - 9);
    }
    context.restore();
  }

  function drawCurve(context, from, to, controls, style, label, selected, hovered, labelSide) {
    const points = model.edgePoints(from, to, controls);
    const distances = [0];
    for (let i = 1; i < points.length; i++) {
      distances.push(distances[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
    }
    const length = distances.at(-1);
    if (!length) return;
    function mapPoint(distance, offset) {
      distance = Math.max(0, Math.min(length, distance));
      const i = Math.max(1, distances.findIndex(value => value >= distance));
      const a = points[i - 1];
      const b = points[i];
      const step = distances[i] - distances[i - 1];
      if (!step) return [a.x, a.y];
      const t = (distance - distances[i - 1]) / step;
      return [a.x + (b.x - a.x) * t - (b.y - a.y) * offset / step,
              a.y + (b.y - a.y) * t + (b.x - a.x) * offset / step];
    }
    context.save();
    context.lineCap = context.lineJoin = "round";
    if (selected || hovered) {
      context.lineWidth = selected ? 12 : 9;
      context.strokeStyle = selected ? colors.selection : "rgba(36, 40, 59, 0.12)";
      strokeEdgePath(context, length, "straight", mapPoint);
    }
    context.strokeStyle = context.fillStyle = colorForPattern(style.pattern);
    context.lineWidth = lineWidth;
    context.setLineDash(style.pattern === "dashed" ? [8, 6] : style.pattern === "dotted" ? [0, 6] : []);
    strokeEdgePath(context, length, style.pattern, mapPoint);
    if (style.arrow) {
      const mid = length / 2;
      context.beginPath();
      context.moveTo(...mapPoint(mid + 8 * style.arrow, 0));
      context.lineTo(...mapPoint(mid - 6 * style.arrow, -5));
      context.lineTo(...mapPoint(mid - 6 * style.arrow, 5));
      context.closePath();
      context.fill();
    }
    if (label?.displayText) {
      const point = labelSide ? model.positionedLabel(from, to, controls, labelSide) : model.curveLabelPoint(from, to, controls);
      drawLabel(context, label, point.x, point.y);
    }
    context.restore();
  }

  function prepareCanvas(canvas, logicalWidth, logicalHeight) {
    const ratio = globalThis.devicePixelRatio || 1;
    const bounds = canvas.getBoundingClientRect();
    const pixelWidth = Math.round(bounds.width * ratio);
    const pixelHeight = Math.round(bounds.height * ratio);
    if (!pixelWidth || !pixelHeight) return null;
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    const context = canvas.getContext("2d");
    context.setTransform(pixelWidth / logicalWidth, 0, 0, pixelHeight / logicalHeight, 0, 0);
    context.clearRect(0, 0, logicalWidth, logicalHeight);
    return context;
  }

  /**
   * @param {HTMLCanvasElement} canvas
   * @param {Diagram} diagram
   * @param {{
   *   selection?: {kind: "vertex" | "edge", id: string} | null,
   *   hover?: {kind: "vertex" | "edge" | "endpoint", id?: string, vertexId?: string, edgeId?: string} | null,
   *   draftEdge?: {fromPoint: {x: number, y: number}, toPoint: {x: number, y: number}, lineKind: LineKind, label: {displayText: string} | null, snapVertexId?: string | null} | null,
   *   showHandles?: boolean
   * }} [overlay]
   */
  function drawPreview(canvas, diagram, overlay = {}) {
    const context = prepareCanvas(canvas, width, height);
    if (!context) return;

    context.save();
    context.strokeStyle = "#e4e3df";
    context.lineWidth = 0.65;
    context.beginPath();
    for (let x = 0; x <= width; x += gridStep) { context.moveTo(x, 0); context.lineTo(x, height); }
    for (let y = 0; y <= height; y += gridStep) { context.moveTo(0, y); context.lineTo(width, y); }
    context.stroke();
    context.restore();
    const selection = overlay.selection ?? null;
    const hover = overlay.hover ?? null;
    const draftEdge = overlay.draftEdge ?? null;
    const showHandles = Boolean(overlay.showHandles);

    context.font = "italic 23px Georgia, serif";
    context.textAlign = "center";
    context.textBaseline = "middle";

    const vertices = new Map(diagram.vertices.map((vertex) => [vertex.id, vertex]));
    const { degree, endpoints, styles } = model.labelLayout(diagram);
    for (const edge of diagram.edges) {
      const from = vertices.get(edge.from);
      const to = vertices.get(edge.to);
      if (!from || !to) continue;
      const style = styles.get(edge.id);
      const selected = selection?.kind === "edge" && selection.id === edge.id;
      const hovered =
        (hover?.kind === "edge" && hover.id === edge.id) ||
        (hover?.kind === "endpoint" && hover.edgeId === edge.id);
      const controls = model.edgeControls(edge, from, to);
      if (controls) drawCurve(context, from, to, controls, model.lineKinds[style.lineKind], style.label, selected, hovered, edge.labelSide);
      else drawLine(context, from, to, model.lineKinds[style.lineKind], style.label, { selected, hovered, labelSide: edge.labelSide });
    }

    if (draftEdge) {
      context.save();
      context.globalAlpha = 0.8;
      const controls = model.edgeControls({ from: "draft-start", to: "draft-end", bend: draftEdge.bend },
        draftEdge.fromPoint, draftEdge.toPoint);
      if (controls) {
        drawCurve(context, draftEdge.fromPoint, draftEdge.toPoint, controls,
          model.lineKinds[draftEdge.lineKind], draftEdge.label, false, false);
      } else drawLine(
        context,
        draftEdge.fromPoint,
        draftEdge.toPoint,
        model.lineKinds[draftEdge.lineKind] ?? model.lineKinds.plain,
        draftEdge.label,
        { overrideColor: colors.draft }
      );
      context.restore();
    }

    for (const vertex of diagram.vertices) {
      const isSelected = selection?.kind === "vertex" && selection.id === vertex.id;
      const isHovered =
        (hover?.kind === "vertex" && hover.id === vertex.id) ||
        (hover?.kind === "endpoint" && hover.vertexId === vertex.id);
      const isSnapTarget = draftEdge?.snapVertexId === vertex.id;

      if (overlay.mergeTarget === vertex.id) {
        context.save();
        context.beginPath();
        context.arc(vertex.x, vertex.y, 17, 0, Math.PI * 2);
        context.strokeStyle = "#168070";
        context.lineWidth = 3;
        context.stroke();
        context.restore();
      }
      if (isSelected || isSnapTarget) {
        context.save();
        context.beginPath();
        context.arc(vertex.x, vertex.y, 11, 0, Math.PI * 2);
        context.fillStyle = colors.selection;
        context.fill();
        context.lineWidth = 2;
        context.strokeStyle = colors.selectionStroke;
        context.stroke();
        context.restore();
      } else if (isHovered) {
        context.save();
        context.beginPath();
        context.arc(vertex.x, vertex.y, 10, 0, Math.PI * 2);
        context.lineWidth = 1.6;
        context.strokeStyle = colors.hoverStroke;
        context.stroke();
        context.restore();
      }

      const endpoint = degree.get(vertex.id) === 1;
      if (vertex.marker === "cross") {
        context.save();
        context.strokeStyle = colors.ink;
        context.lineWidth = 2;
        context.beginPath();
        context.arc(vertex.x, vertex.y, 7, 0, 2 * Math.PI);
        context.moveTo(vertex.x - 4.5, vertex.y - 4.5);
        context.lineTo(vertex.x + 4.5, vertex.y + 4.5);
        context.moveTo(vertex.x + 4.5, vertex.y - 4.5);
        context.lineTo(vertex.x - 4.5, vertex.y + 4.5);
        context.stroke();
        context.restore();
      } else if (!endpoint && vertex.marker === "dot") {
        context.beginPath();
        context.fillStyle = colors.ink;
        context.arc(vertex.x, vertex.y, 2.5, 0, Math.PI * 2);
        context.fill();
      } else if (!endpoint && showHandles) {
        context.save();
        context.beginPath();
        context.arc(vertex.x, vertex.y, 4.5, 0, Math.PI * 2);
        context.fillStyle = colors.handleFill;
        context.fill();
        context.lineWidth = 1.4;
        context.strokeStyle = isSelected || isHovered ? colors.selectionStroke : colors.handleStroke;
        context.stroke();
        context.restore();
      }

      const particle = endpoints.get(vertex.id);
      if (particle) {
        const { label, side } = particle;
        const half = context.measureText(label.displayText + (label.subscript ?? "")).width / 2;
        const dx = side === "left" ? -half-10 : side === "right" ? half+10 : 0;
        const dy = side === "above" ? -23 : side === "below" ? 23 : 0;
        context.fillStyle = colors.ink;
        drawLabel(context, label, Math.max(half, Math.min(width-half, vertex.x+dx)), vertex.y+dy);
      }
      if (vertex.label) {
        const labelOffset = (vertex.labelSide ?? (vertex.y < 38 ? "below" : "above")) === "below" ? 23 : -23;
        context.fillStyle = colors.ink;
        drawLabel(context, model.resolveLabel(vertex.label), vertex.x, vertex.y + labelOffset);
      }
    }
  }

  /** @param {HTMLCanvasElement} canvas @param {LineKind} lineKind */
  function drawLineSwatch(canvas, lineKind) {
    const swatchWidth = 104;
    const swatchHeight = 28;
    const context = prepareCanvas(canvas, swatchWidth, swatchHeight);
    if (!context) return;
    const style = model.lineKinds[lineKind] ?? model.lineKinds.plain;
    const y = swatchHeight / 2;
    drawLine(
      context,
      { x: 10, y },
      { x: swatchWidth - 10, y },
      style,
      null,
      { lineWidth: 2.6 }
    );
  }

  globalThis.FeynmanDrawingBoard.drawPreview = drawPreview;
  globalThis.FeynmanDrawingBoard.viewport = Object.freeze({
    width,
    height,
    padding,
    gridStep,
    clampPoint,
    snapPoint,
    clientToDiagram,
    hitTest,
    drawLineSwatch
  });
})();
