(() => {
  "use strict";

  const { model } = globalThis.FeynmanDrawingBoard;
  const DEFAULT_PX_PER_CM = 60;

  const TEX_SPECIAL_ESCAPES = Object.freeze({
    "\\": "\\textbackslash{}",
    "{": "\\{",
    "}": "\\}",
    "$": "\\$",
    "&": "\\&",
    "#": "\\#",
    "%": "\\%",
    "_": "\\_",
    "^": "\\textasciicircum{}",
    "~": "\\textasciitilde{}",
    "[": "{[}",
    "]": "{]}",
    ",": "{,}",
    "=": "{=}",
    "<": "\\textless{}",
    ">": "\\textgreater{}",
    "|": "\\textbar{}"
  });

  const UNICODE_MATH_MAP = Object.freeze({
    "⁺": "\\ensuremath{^{+}}",
    "⁻": "\\ensuremath{^{-}}",
    "⁰": "\\ensuremath{^{0}}",
    "¹": "\\ensuremath{^{1}}",
    "²": "\\ensuremath{^{2}}",
    "³": "\\ensuremath{^{3}}",
    "⁴": "\\ensuremath{^{4}}",
    "⁵": "\\ensuremath{^{5}}",
    "⁶": "\\ensuremath{^{6}}",
    "⁷": "\\ensuremath{^{7}}",
    "⁸": "\\ensuremath{^{8}}",
    "⁹": "\\ensuremath{^{9}}",
    "₀": "\\ensuremath{_{0}}",
    "₁": "\\ensuremath{_{1}}",
    "₂": "\\ensuremath{_{2}}",
    "₃": "\\ensuremath{_{3}}",
    "₄": "\\ensuremath{_{4}}",
    "₅": "\\ensuremath{_{5}}",
    "₆": "\\ensuremath{_{6}}",
    "₇": "\\ensuremath{_{7}}",
    "₈": "\\ensuremath{_{8}}",
    "₉": "\\ensuremath{_{9}}",
    "₊": "\\ensuremath{_{+}}",
    "₋": "\\ensuremath{_{-}}",
    "ₑ": "\\ensuremath{_{e}}",
    "ₛ": "\\ensuremath{_{s}}",
    "ₗ": "\\ensuremath{_{l}}",
    "ₐ": "\\ensuremath{_{a}}",
    "ᵢ": "\\ensuremath{_{i}}",
    "ⱼ": "\\ensuremath{_{j}}",
    "ₖ": "\\ensuremath{_{k}}",
    "ₘ": "\\ensuremath{_{m}}",
    "ₙ": "\\ensuremath{_{n}}",
    "ₚ": "\\ensuremath{_{p}}",
    "ₜ": "\\ensuremath{_{t}}",
    "ₓ": "\\ensuremath{_{x}}",
    "′": "\\ensuremath{^{\\prime}}",
    "∗": "\\ensuremath{^{*}}",
    "−": "\\ensuremath{-}",
    "±": "\\ensuremath{\\pm}",
    "∓": "\\ensuremath{\\mp}",
    "×": "\\ensuremath{\\times}",
    "·": "\\ensuremath{\\cdot}",
    "→": "\\ensuremath{\\to}",
    "←": "\\ensuremath{\\leftarrow}",
    "↔": "\\ensuremath{\\leftrightarrow}",
    "⇒": "\\ensuremath{\\Rightarrow}",
    "≤": "\\ensuremath{\\le}",
    "≥": "\\ensuremath{\\ge}",
    "≠": "\\ensuremath{\\ne}",
    "≈": "\\ensuremath{\\approx}",
    "∞": "\\ensuremath{\\infty}",
    "∂": "\\ensuremath{\\partial}",
    "∇": "\\ensuremath{\\nabla}",
    "ℓ": "\\ensuremath{\\ell}",
    "α": "\\ensuremath{\\alpha}",
    "β": "\\ensuremath{\\beta}",
    "γ": "\\ensuremath{\\gamma}",
    "δ": "\\ensuremath{\\delta}",
    "ε": "\\ensuremath{\\varepsilon}",
    "ζ": "\\ensuremath{\\zeta}",
    "η": "\\ensuremath{\\eta}",
    "θ": "\\ensuremath{\\theta}",
    "ϑ": "\\ensuremath{\\vartheta}",
    "ι": "\\ensuremath{\\iota}",
    "κ": "\\ensuremath{\\kappa}",
    "λ": "\\ensuremath{\\lambda}",
    "μ": "\\ensuremath{\\mu}",
    "ν": "\\ensuremath{\\nu}",
    "ξ": "\\ensuremath{\\xi}",
    "π": "\\ensuremath{\\pi}",
    "ρ": "\\ensuremath{\\rho}",
    "ϱ": "\\ensuremath{\\varrho}",
    "σ": "\\ensuremath{\\sigma}",
    "ς": "\\ensuremath{\\varsigma}",
    "τ": "\\ensuremath{\\tau}",
    "υ": "\\ensuremath{\\upsilon}",
    "φ": "\\ensuremath{\\varphi}",
    "ϕ": "\\ensuremath{\\phi}",
    "χ": "\\ensuremath{\\chi}",
    "ψ": "\\ensuremath{\\psi}",
    "ω": "\\ensuremath{\\omega}",
    "Γ": "\\ensuremath{\\Gamma}",
    "Δ": "\\ensuremath{\\Delta}",
    "Θ": "\\ensuremath{\\Theta}",
    "Λ": "\\ensuremath{\\Lambda}",
    "Ξ": "\\ensuremath{\\Xi}",
    "Π": "\\ensuremath{\\Pi}",
    "Σ": "\\ensuremath{\\Sigma}",
    "Υ": "\\ensuremath{\\Upsilon}",
    "Φ": "\\ensuremath{\\Phi}",
    "Ψ": "\\ensuremath{\\Psi}",
    "Ω": "\\ensuremath{\\Omega}"
  });

  const COMBINING_BAR = "\u0304";
  const COMBINING_BAR_LETTERS = /^[A-Za-z]$/;

  /**
   * Escape arbitrary user-supplied text so it is always rendered as inert text in LaTeX.
   * Never interprets backslashes, braces, brackets, or TeX macros.
   * @param {string} raw
   * @returns {string}
   */
  function escapeLatexText(raw) {
    const cleaned = String(raw).replace(/[\u0000-\u001F\u007F]+/g, " ").trim();
    if (!cleaned) return "";

    const chars = Array.from(cleaned);
    let out = "";
    for (let i = 0; i < chars.length; i += 1) {
      const ch = chars[i];
      if (chars[i + 1] === COMBINING_BAR && COMBINING_BAR_LETTERS.test(ch)) {
        out += `\\ensuremath{\\bar{${ch}}}`;
        i += 1;
        continue;
      }
      if (ch === COMBINING_BAR) {
        continue;
      }
      if (Object.hasOwn(TEX_SPECIAL_ESCAPES, ch)) {
        out += TEX_SPECIAL_ESCAPES[ch];
      } else if (Object.hasOwn(UNICODE_MATH_MAP, ch)) {
        out += UNICODE_MATH_MAP[ch];
      } else {
        out += ch;
      }
    }
    return out;
  }

  /** @param {string} raw @returns {string} */
  function sanitizeComment(raw) {
    return String(raw)
      .replace(/[\u0000-\u001F\u007F]+/g, " ")
      .replace(/\\/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  /** @param {number} value @returns {string} */
  function formatCoord(value) {
    const rounded = Math.round(value * 1000) / 1000;
    return Object.is(rounded, -0) ? "0" : String(rounded);
  }

  /**
   * @param {{displayText: string, latexMath: string | null}} resolvedLabel
   * @returns {string}
   */
  function formatResolvedLabel(resolvedLabel) {
    if (resolvedLabel.latexMath !== null) {
      return `$${resolvedLabel.latexMath}$`;
    }
    return model.labelParts(resolvedLabel.displayText).map(part => {
      const base = escapeLatexText(part.text);
      if (!part.sub && !part.sup) return base;
      const sub = part.sub ? `_{\\text{${escapeLatexText(part.sub)}}}` : "";
      const sup = part.sup ? `^{\\text{${escapeLatexText(part.sup)}}}` : "";
      return base + "$" + "{}" + sub + sup + "$";
    }).join("");
  }

  /**
   * Choose TikZ-Feynman edge label side (`edge label` vs `edge label'`) to match
   * the canvas preview normal-offset direction in `app/preview.js`.
   * @param {{x: number, y: number}} from
   * @param {{x: number, y: number}} to
   * @returns {"edge label" | "edge label'"}
   */
  function edgeLabelKey(from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    if (length === 0) return "edge label";

    let nx = -dy / length;
    let ny = dx / length;
    if (ny > 0.25 || (Math.abs(ny) <= 0.25 && nx > 0)) {
      nx = -nx;
      ny = -ny;
    }

    // In TikZ (y-up), `edge label` sits on the left side of the edge from -> to.
    // Converted back to screen coordinates (y-down), that left normal is (dy/len, -dx/len).
    const dot = nx * (dy / length) + ny * (-dx / length);
    return dot >= 0 ? "edge label" : "edge label'";
  }

  /**
   * Compute TeX coordinates (in cm, y-up) for every vertex, preserving exact relative layout.
   * @param {Diagram} diagram
   * @param {number} [pxPerCm]
   * @returns {{scalePxPerCm: number, originX: number, originY: number, vertices: Array<{id: string, texId: string, xCm: number, yCm: number, vertex: Vertex}>}}
   */
  function computeTexLayout(diagram, pxPerCm = DEFAULT_PX_PER_CM) {
    if (!Number.isFinite(pxPerCm) || pxPerCm <= 0) {
      throw new RangeError("pxPerCm must be a positive finite number.");
    }
    if (!diagram.vertices.length) {
      return { scalePxPerCm: pxPerCm, originX: 0, originY: 0, vertices: [] };
    }
    const minX = Math.min(...diagram.vertices.map((vertex) => vertex.x));
    const maxY = Math.max(...diagram.vertices.map((vertex) => vertex.y));

    const vertices = diagram.vertices.map((vertex, index) => ({
      id: vertex.id,
      texId: `v${index + 1}`,
      xCm: (vertex.x - minX) / pxPerCm,
      yCm: (maxY - vertex.y) / pxPerCm,
      vertex
    }));
    return { scalePxPerCm: pxPerCm, originX: minX, originY: maxY, vertices };
  }

  /**
   * Generate a complete standalone TikZ-Feynman LaTeX document from a validated Diagram.
   * @param {Diagram} diagram
   * @param {{pxPerCm?: number}} [options]
   * @returns {string}
   */
  function generateTex(diagram, options = {}) {
    const errors = model.validateDiagram(diagram);
    if (errors.length > 0) {
      throw new Problem("tex.invalid", { errors: errors.join(", ") });
    }
    if (diagram.vertices.length === 0) {
      throw new Problem("tex.empty");
    }

    const pxPerCm = options.pxPerCm ?? DEFAULT_PX_PER_CM;
    const layout = computeTexLayout(diagram, pxPerCm);
    const byId = new Map(layout.vertices.map((entry) => [entry.id, entry]));

    const lines = [
      `% Generated by Feynman Drawing Board: ${sanitizeComment(diagram.title)}`,
      `% Scale: ${pxPerCm} px = 1 cm (y-axis inverted from screen coordinates)`,
      "\\documentclass[border=10pt]{standalone}",
      "\\usepackage{amsmath,amssymb}",
      "\\usepackage[compat=1.1.0]{tikz-feynman}",
      "\\begin{document}",
      "\\begin{tikzpicture}[line width=1pt]",
      "  \\begin{feynman}"
    ];

    const { degree, endpoints, styles } = model.labelLayout(diagram);
    for (const entry of layout.vertices) {
      const { vertex, texId, xCm, yCm } = entry;
      const opts = [];
      const showDot = vertex.marker === "dot" && !degree.get(vertex.id);
      if (showDot) opts.push("dot", "inner sep=0pt", "minimum size=2pt");
      if (vertex.marker === "cross") opts.push("crossed dot");
      const particle = endpoints.get(vertex.id);
      if (particle) opts.push(`label=${particle.side}:{${formatResolvedLabel(particle.label)}}`);
      if (vertex.label) {
        const resolved = model.resolveLabel(vertex.label);
        const labelTex = formatResolvedLabel(resolved);
        if (labelTex) {
          const position = vertex.labelSide ?? (vertex.y < 38 ? "below" : "above");
          opts.push(`label=${position}:{${labelTex}}`);
        }
      }
      const optPart = opts.length > 0 ? ` [${opts.join(", ")}]` : "";
      // An explicit empty node body keeps TikZ-Feynman from resetting the dot to a coordinate.
      const body = showDot || vertex.marker === "cross" ? " {}" : "";
      lines.push(`    \\vertex${optPart} (${texId}) at (${formatCoord(xCm)}, ${formatCoord(yCm)})${body};`);
    }

    const straight = [];
    const curved = [];
    for (const edge of diagram.edges) {
      const from = byId.get(edge.from);
      const to = byId.get(edge.to);
      const controls = model.edgeControls(edge, from.vertex, to.vertex);
      if (controls) curved.push({ edge, from, to, controls });
      else straight.push(edge);
    }
    if (straight.length > 0) {
      lines.push("    \\diagram* {");
      for (const edge of straight) {
        const fromEntry = byId.get(edge.from);
        const toEntry = byId.get(edge.to);
        if (!fromEntry || !toEntry) continue;
        const style = styles.get(edge.id);
        const tikzStyle = model.lineKinds[style.lineKind].tikzStyle;
        const opts = [tikzStyle];
        if (style.label && !edge.labelSide) {
          const labelTex = formatResolvedLabel(style.label);
          if (labelTex) {
            const key = edgeLabelKey(fromEntry.vertex, toEntry.vertex);
            opts.push(`${key}={${labelTex}}`);
          }
        }
        lines.push(`      (${fromEntry.texId}) -- [${opts.join(", ")}] (${toEntry.texId}),`);
      }
      lines.push("    };");
    }

    const texPoint = ({ x, y }) =>
      `(${formatCoord((x - layout.originX) / pxPerCm)}, ${formatCoord((layout.originY - y) / pxPerCm)})`;
    for (const edge of straight) {
      if (!edge.labelSide) continue;
      const label = styles.get(edge.id).label;
      if (!label) continue;
      const point = model.positionedLabel(byId.get(edge.from).vertex, byId.get(edge.to).vertex, null, edge.labelSide);
      lines.push(`    \\node at ${texPoint(point)} {${formatResolvedLabel(label)}};`);
    }
    for (const { edge, from, to, controls } of curved) {
      const style = styles.get(edge.id);
      const [a, b] = controls.map(texPoint);
      lines.push(`    \\path[/tikzfeynman/${model.lineKinds[style.lineKind].tikzStyle}] (${from.texId}.center) .. controls ${a} and ${b} .. (${to.texId}.center);`);
      if (style.label) {
        const point = edge.labelSide ? model.positionedLabel(from.vertex, to.vertex, controls, edge.labelSide) : model.curveLabelPoint(from.vertex, to.vertex, controls);
        lines.push(`    \\node at ${texPoint(point)} {${formatResolvedLabel(style.label)}};`);
      }
    }

    lines.push(
      "  \\end{feynman}",
      "\\end{tikzpicture}",
      "\\end{document}",
      ""
    );

    return lines.join("\n");
  }

  /**
   * Build a safe base filename from diagram title.
   * @param {string} title
   * @returns {string}
   */
  function buildFileStem(title) {
    const normalized = String(title ?? "")
      .trim()
      .replace(/[\\/:*?"<>|\u0000-\u001F\u007F]+/g, "_")
      .replace(/\s+/g, "-")
      .replace(/^[-_.]+|[-_.]+$/g, "")
      .slice(0, 64);
    return normalized || "feynman-diagram";
  }

  globalThis.FeynmanDrawingBoard.latex = Object.freeze({
    DEFAULT_PX_PER_CM,
    escapeLatexText,
    computeTexLayout,
    generateTex,
    buildFileStem
  });
})();
