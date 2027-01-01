// TikZ-Feynman source. Positions, curves and label places come from the model, so the PDF matches the screen.
(() => {
  "use strict";

  const { model, mathtext } = globalThis.FeynmanDrawingBoard;
  const PX_PER_CM = 60;

  const sanitizeComment = raw => String(raw).replace(/[\u0000-\u001F\u007F\u2028\u2029\\]+/g, " ").replace(/\s+/g, " ").trim();
  const formatCoord = value => {
    const rounded = Math.round(value * 1000) / 1000;
    return Object.is(rounded, -0) ? "0" : String(rounded);
  };

  // TikZ-Feynman's own names where it has them, and the names defined below where it does not.
  const straight = { 0: "plain", 1: "fermion", "-1": "anti fermion", in: "majorana", out: "anti majorana" };
  const styles = {
    wave: ["boson"], coil: ["gluon"], dashed: ["scalar"], dotted: ["ghost"], double: ["double line"], triple: ["wide double line", "plain"],
    zigzag: ["zigzag line"], doublewave: ["graviton"], wavestraight: ["boson", "plain"], coilstraight: ["gluon", "plain"]
  };
  const sines = "decorate, decoration={complete sines, meta-amplitude=1.5mm, segment length=2.5mm}";
  const definitions = {
    boson: `/tikzfeynman/boson/.style={/tikz/draw, /tikz/decorate, /tikz/decoration={complete sines, meta-amplitude=1.5mm, segment length=2.5mm}}`,
    "double line": "double line/.style={draw, double, double distance=2pt}",
    "wide double line": "wide double line/.style={draw, double, double distance=4pt}",
    "zigzag line": "zigzag line/.style={draw, decorate, decoration={zigzag, amplitude=0.75mm, segment length=#1}}",
    graviton: `graviton/.style={draw, double, double distance=1.2pt, ${sines}}`
  };
  const arrowStyles = { 1: ["with arrow=0.5"], "-1": ["with reversed arrow=0.5"], in: ["with arrow=0.3", "with reversed arrow=0.7"], out: ["with reversed arrow=0.3", "with arrow=0.7"] };

  const colorOption = hex => `color={rgb,255:red,${parseInt(hex.slice(1, 3), 16)};green,${parseInt(hex.slice(3, 5), 16)};blue,${parseInt(hex.slice(5, 7), 16)}}`;
  const anchors = { east: "mid east", west: "mid west", center: "mid" };
  const fonts = { 1.2: "\\large", 1.44: "\\Large" };

  /**
   * The tikzpicture of a diagram, without a document around it.
   * @param {Diagram} diagram
   * @returns {string}
   */
  function generatePicture(diagram) {
    const errors = model.validateDiagram(diagram);
    if (errors.length) throw new Problem("tex.invalid", { errors: errors.join(", ") });
    if (!diagram.vertices.length && !diagram.notes?.length) throw new Problem("tex.empty");

    const notes = diagram.notes ?? [];
    const points = [...diagram.vertices, ...notes];
    const originX = Math.min(...points.map(p => p.x)), originY = Math.max(...points.map(p => p.y));
    const at = ({ x, y }) => `(${formatCoord((x - originX) / PX_PER_CM)}, ${formatCoord((originY - y) / PX_PER_CM)})`;
    const names = new Map(diagram.vertices.map((v, i) => [v.id, `v${i + 1}`]));
    const places = new Map(diagram.vertices.map(v => [v.id, v]));
    const { labels, momenta, geometry, degree } = model.layoutLabels(diagram);
    const cm = px => `${formatCoord(px / PX_PER_CM)}cm`;
    const used = new Set(), body = [];
    const draw = (options, path) => body.push(`    \\draw[${options.filter(Boolean).join(", ")}] ${path};`);

    for (const v of diagram.vertices) body.push(`    \\vertex (${names.get(v.id)}) at ${at(v)};`);

    const noteColor = note => note.color && colorOption(model.colors[note.color]);
    for (const n of notes) if (n.kind === "box") draw([noteColor(n), "dashed", "rounded corners=4pt", "line width=0.75pt"], `${at(n)} rectangle ${at({ x: n.x2, y: n.y2 })}`);

    for (const edge of model.paintOrder(diagram)) {
      const curve = geometry.get(edge.id);
      if (!curve.length) continue;
      // Waves and coils need some length; TeX stops on a shorter one.
      const { pattern, arrow } = curve.length < 6 ? { pattern: "straight", arrow: 0 } : model.resolveEdgeStyle(edge);
      if (edge.over) {
        const { points: p, width } = model.gapUnder(curve, pattern);
        draw(["white", `line width=${formatCoord(width / 2.1)}pt`], p.length === 2 ? `${at(p[0])} -- ${at(p[1])}` : `plot[smooth] coordinates {${p.map(at).join(" ")}}`);
      }
      // A name where the line reaches the vertex, a position where a blob cuts it short.
      const end = (id, p) => { const v = places.get(id); return Math.hypot(v.x - p.x, v.y - p.y) < 0.05 ? `(${names.get(id)})` : at(p); };
      const first = end(edge.from, curve.at(0)), last = end(edge.to, curve.at(1));
      const path = curve.kind === "line" ? `${first} -- ${last}`
        : first + curve.pieces().map(([a, b, p], i, all) => ` .. controls ${at(a)} and ${at(b)} .. ${i === all.length - 1 ? last : at(p)}`).join("");
      const hex = model.edgeColor(diagram, edge), color = hex && colorOption(hex);
      // A wave has at least one period.
      const waves = pattern.includes("wave");
      for (const style of pattern === "straight" ? [straight[arrow]] : styles[pattern]) {
        if (definitions[style]) used.add(style);
        // Whole teeth only, so that the line ends on its axis.
        draw([style === "zigzag line" ? `zigzag line=${cm(curve.length / Math.max(1, Math.round(curve.length / 12)) - 0.06)}` : style, color, waves && curve.length < 15.5 && `decoration={segment length=${cm(curve.length * 0.95)}}`], path);
      }
      if (pattern !== "straight" && arrow) for (const style of arrowStyles[arrow]) body.push(`    \\path[${[color, style].filter(Boolean).join(", ")}] ${path};`);
    }

    for (const { points: p, color } of momenta) {
      draw(["-Stealth", "line width=0.7pt", color && colorOption(color)], p.length === 2 ? `${at(p[0])} -- ${at(p[1])}` : `plot[smooth] coordinates {${p.map(at).join(" ")}}`);
    }

    for (const v of diagram.vertices) {
      const marker = v.marker === "dot" ? (degree.get(v.id) ? "none" : "bullet") : v.marker;
      if (marker === "none") continue;
      const { rx, ry } = v.marker === "dot" ? { rx: 2.6, ry: 2.6 } : model.markerRadii(v);
      const where = `(${names.get(v.id)})`, color = v.color && colorOption(model.colors[v.color]);
      const shape = rx === ry ? `circle[radius=${cm(rx)}]` : `ellipse[x radius=${cm(rx)}, y radius=${cm(ry)}]`;
      const cross = k => [1, -1].map(s => `${at({ x: v.x - rx * k, y: v.y - s * ry * k })} -- ${at({ x: v.x + rx * k, y: v.y + s * ry * k })}`).join(" ");
      if (marker === "bullet" || marker === "black") body.push(`    \\fill[${color ?? ""}] ${where} ${shape};`);
      else if (marker === "square") body.push(`    \\fill[${color ?? ""}] ${at({ x: v.x - rx, y: v.y - ry })} rectangle ${at({ x: v.x + rx, y: v.y + ry })};`);
      else if (marker === "times") draw([color], cross(1));
      else {
        draw([color, marker === "blob" ? "preaction={fill=white}, pattern=north west lines" + (color ? `, pattern ${color}` : "") : marker === "gray" ? "fill=black!18" : "fill=white"], `${where} ${shape}`);
        if (marker === "cross") draw([color], cross(Math.SQRT1_2));
      }
    }

    for (const n of notes) {
      // Drawn without a length these would stop TeX.
      const length = n.kind === "text" ? 0 : Math.hypot(n.x2 - n.x, n.y2 - n.y);
      if (length < 1) continue;
      if (n.kind === "cone") {
        const { rim, sides } = model.coneOutline(n);
        draw([noteColor(n), "line width=0.75pt"], `${sides.map(p => `${at(n)} -- ${at(p)}`).join(" ")} ${rim.slice(0, -1).map(at).join(" -- ")} -- cycle`);
      }
      const line = `${at(n)} -- ${n.kind === "text" ? "" : at({ x: n.x2, y: n.y2 })}`;
      if (n.kind === "brace") draw([noteColor(n), `decorate, decoration={brace, amplitude=${formatCoord(Math.min(5, length / 8.4))}pt}`, "line width=0.75pt"], line);
      if (n.kind === "arrow") draw([noteColor(n), "-Stealth", "line width=0.75pt"], line);
      if (n.kind === "cut") draw([noteColor(n), "dash pattern=on 4.5pt off 3pt", "line width=0.75pt"], line);
    }

    const font = fonts[diagram.fontScale];
    for (const label of labels) {
      const tex = mathtext.toTex(model.readLabel(label.text));
      if (!tex) continue;
      body.push(`    \\node[label text, anchor=${anchors[label.anchor] ?? label.anchor}${label.color ? ", " + colorOption(label.color) : ""}] at ${at(label)} {${tex}};`);
    }
    const options = ["line width=1pt", `label text/.style={inner sep=1pt, outer sep=0pt${font ? ", font=" + font : ""}}`, ...[...used].map(name => definitions[name])];
    return [
      `\\begin{tikzpicture}[${options.join(",\n    ")}]`,
      "  \\begin{feynman}",
      ...body,
      "  \\end{feynman}",
      "\\end{tikzpicture}"
    ].join("\n");
  }

  const needsJapanese = diagram => mathtext.hasCjk(JSON.stringify([diagram.vertices, diagram.edges, diagram.notes ?? []]));
  /** Packages a document needs for the picture. */
  function preamble(diagram) {
    return ["\\usepackage{amsmath,amssymb}", "\\usepackage[compat=1.1.0]{tikz-feynman}", "\\usetikzlibrary{arrows.meta,patterns,decorations.pathreplacing,decorations.pathmorphing}",
      ...(needsJapanese(diagram) ? ["\\ifdefined\\directlua\\IfFileExists{luatexja.sty}{\\usepackage{luatexja}}{}\\fi"] : [])];
  }

  /** A complete standalone document. */
  function generateTex(diagram) {
    const picture = generatePicture(diagram);
    return [
      `% Generated by Feynman Drawing Board: ${sanitizeComment(diagram.title)}`,
      "\\documentclass[border=10pt]{standalone}",
      ...preamble(diagram),
      "\\begin{document}",
      picture,
      "\\end{document}",
      ""
    ].join("\n");
  }
  /** What to paste into a paper. */
  function generateSnippet(diagram) {
    const picture = generatePicture(diagram);
    return [...preamble(diagram).map(line => "% " + line), picture, ""].join("\n");
  }

  /** Build a safe base filename from the diagram title. */
  function buildFileStem(title) {
    const normalized = String(title ?? "")
      .trim()
      .replace(/[\\/:*?"<>|\u0000-\u001F\u007F]+/g, "_")
      .replace(/\s+/g, "-")
      .replace(/^[-_.]+|[-_.]+$/g, "")
      .slice(0, 64);
    return normalized || "feynman-diagram";
  }

  globalThis.FeynmanDrawingBoard.latex = Object.freeze({ generateTex, generatePicture, generateSnippet, buildFileStem });
})();
