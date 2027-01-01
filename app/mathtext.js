// Labels: a small, safe part of TeX math. One parser feeds the canvas, the page and the LaTeX export,
// so a label looks the same everywhere and no raw TeX from the user reaches the compiler.
(() => {
  "use strict";

  const family = '"STIX Two Text", "STIXTwoText", "Times New Roman", "Hiragino Mincho ProN", serif';
  const greek = {
    alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ϵ", varepsilon: "ε", zeta: "ζ", eta: "η",
    theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π",
    varpi: "ϖ", rho: "ρ", varrho: "ϱ", sigma: "σ", varsigma: "ς", tau: "τ", upsilon: "υ", phi: "ϕ",
    varphi: "φ", chi: "χ", psi: "ψ", omega: "ω"
  };
  const capitals = {
    Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Upsilon: "Υ",
    Phi: "Φ", Psi: "Ψ", Omega: "Ω"
  };
  const symbols = {
    ell: "ℓ", hbar: "ℏ", partial: "∂", nabla: "∇", infty: "∞", dagger: "†", ddagger: "‡", ast: "∗", star: "⋆",
    prime: "′", circ: "∘", bullet: "•", langle: "⟨", rangle: "⟩", ldots: "…", cdots: "⋯", oplus: "⊕",
    otimes: "⊗", odot: "⊙", perp: "⊥", parallel: "∥", sum: "∑", int: "∫", forall: "∀", exists: "∃"
  };
  const relations = {
    to: "→", rightarrow: "→", leftarrow: "←", leftrightarrow: "↔", Rightarrow: "⇒", uparrow: "↑", downarrow: "↓",
    pm: "±", mp: "∓", times: "×", cdot: "⋅", approx: "≈", sim: "∼", simeq: "≃", neq: "≠", ne: "≠", le: "≤",
    leq: "≤", ge: "≥", geq: "≥", ll: "≪", gg: "≫", propto: "∝", in: "∈", equiv: "≡"
  };
  const accents = {
    bar: "̄", overline: "̅", tilde: "̃", widetilde: "̃", hat: "̂", vec: "⃗", dot: "̇", slashed: "̸"
  };
  const accentOf = { "̄": "bar", "̅": "bar", "̃": "tilde", "̂": "hat", "⃗": "vec" };
  const calligraphic = { A: "𝒜", B: "ℬ", C: "𝒞", D: "𝒟", E: "ℰ", F: "ℱ", G: "𝒢", H: "ℋ", I: "ℐ", L: "ℒ", M: "ℳ",
    N: "𝒩", O: "𝒪", P: "𝒫", Q: "𝒬", R: "ℛ", S: "𝒮", T: "𝒯", U: "𝒰", V: "𝒱", W: "𝒲" };
  const blackboard = { P: "ℙ", R: "ℝ", C: "ℂ", N: "ℕ", Z: "ℤ", Q: "ℚ", O: "𝕆" };

  const command = new Map();   // name -> {s, tex, it, rel}
  const known = new Map();     // character -> the same entry
  for (const [table, style] of [[greek, { it: true }], [capitals, {}], [symbols, {}], [relations, { rel: true }]]) {
    for (const [name, s] of Object.entries(table)) {
      const entry = { k: "ch", s, tex: "\\" + name + " ", ...style };
      command.set(name, entry);
      if (!known.has(s)) known.set(s, entry);
    }
  }
  known.set("·", command.get("cdot"));
  known.set("∗", command.get("ast"));
  known.set("𝓁", command.get("ell"));

  const superscripts = { "⁺": "+", "⁻": "-", "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6",
    "⁷": "7", "⁸": "8", "⁹": "9", "ⁿ": "n" };
  const subscripts = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8",
    "₉": "9", "₊": "+", "₋": "-", "ₑ": "e", "ₛ": "s", "ₗ": "l", "ₐ": "a", "ᵢ": "i", "ⱼ": "j", "ₖ": "k", "ₘ": "m",
    "ₙ": "n", "ₚ": "p", "ₜ": "t", "ₓ": "x" };
  const scripts = new RegExp(`[${Object.keys(superscripts).join("")}]+|[${Object.keys(subscripts).join("")}]+`, "gu");

  const cjk = /[\u3040-\u30ff\u3400-\u9fff\uff01-\uff60]/u;
  const word = /^[A-Za-z]{3,}|^[A-Z]{2,}(?![a-z])/;
  const escapes = { "\\": "\\textbackslash{}", "{": "\\{", "}": "\\}", "$": "\\$", "&": "\\&", "#": "\\#", "%": "\\%",
    "_": "\\_", "^": "\\textasciicircum{}", "~": "\\textasciitilde{}", "<": "\\textless{}", ">": "\\textgreater{}", "|": "\\textbar{}" };

  const text = s => ({ k: "txt", s });
  const row = a => a.length === 1 ? a[0] : { k: "row", a };

  // Turn characters such as ⁺, ₑ and − into the notation the parser reads.
  function normalize(raw) {
    return String(raw).replace(/[\u0000-\u001F\u007F]+/g, " ").replace(/[−–]/g, "-").slice(0, 300)
      .replace(scripts, run => run[0] in superscripts
        ? "^{" + Array.from(run, c => superscripts[c]).join("") + "}"
        : "_{" + Array.from(run, c => subscripts[c]).join("") + "}");
  }

  function parseMath(source) {
    const chars = Array.from(source);
    let at = 0;
    const rest = () => chars.slice(at).join("");

    function commandName() {
      const match = /^\\([A-Za-z]+|.)/u.exec(rest());
      at += match ? Array.from(match[0]).length : 1;
      if (/^[A-Za-z]/.test(match?.[1] ?? "")) while (chars[at] === " ") at += 1;
      return match?.[1] ?? "";
    }

    // The argument of a command or script: a group in braces, or a single item.
    function argument(depth) {
      while (chars[at] === " ") at += 1;
      if (chars[at] === "{") { at += 1; return row(list(depth + 1, true)); }
      if (at >= chars.length || chars[at] === "}") return row([]);
      return item(depth + 1) ?? row([]);
    }

    function rawArgument() {
      while (chars[at] === " ") at += 1;
      if (chars[at] !== "{") return chars[at++] ?? "";
      let level = 0, out = "";
      for (; at < chars.length; at += 1) {
        if (chars[at] === "{" && level++ === 0) continue;
        if (chars[at] === "}" && --level === 0) { at += 1; break; }
        out += chars[at];
      }
      return out;
    }

    function item(depth) {
      const c = chars[at];
      if (c === "\\") {
        const name = commandName();
        if (command.has(name)) return command.get(name);
        if (Object.hasOwn(accents, name)) return { k: "acc", kind: name, body: argument(depth) };
        if (["mathrm", "text", "textrm", "rm", "operatorname", "mathsf", "mathbf"].includes(name)) return text(rawArgument());
        if (name === "mathcal" || name === "mathbb") {
          const table = name === "mathcal" ? calligraphic : blackboard;
          return row(Array.from(rawArgument(), s => Object.hasOwn(table, s)
            ? { k: "ch", s: table[s], tex: `\\${name}{${s}}` } : text(s)));
        }
        if (name === "frac") { const num = argument(depth); return { k: "frac", num, den: argument(depth) }; }
        if ([" ", ",", ";", ":", "quad", "!"].includes(name)) return { k: "sp", em: name === "quad" ? 1 : name === "!" ? 0 : 0.25 };
        if (["left", "right", "displaystyle"].includes(name)) return { k: "sp", em: 0 };
        // Anything else is shown as typed, never run.
        return text(name.length === 1 ? name : "\\" + name);
      }
      if (c === "{") { at += 1; return row(list(depth + 1, true)); }
      if (c === " " || c === "~") {
        at += 1;
        return { k: "sp", em: 0.25 };
      }
      const match = word.exec(rest());
      if (match) { at += match[0].length; return text(match[0]); }
      at += 1;
      if (known.has(c)) return known.get(c);
      if (/[A-Za-z]/.test(c)) return { k: "ch", s: c, tex: c, it: true };
      if (/[0-9()/.,:;!?'"@`[\]]/.test(c)) return { k: "ch", s: c, tex: c };
      if (c === "-") return { k: "ch", s: "−", tex: "-", bin: true };
      if (c === "+") return { k: "ch", s: "+", tex: "+", bin: true };
      if (c === "=" || c === "<" || c === ">") return { k: "ch", s: c, tex: c, rel: true };
      if (c === "*") return command.get("ast");
      if (c === "|") return { k: "ch", s: c, tex: c };
      return text(c);
    }

    function list(depth, inBraces) {
      const out = [];
      if (depth > 12) { at = chars.length; return out; }
      while (at < chars.length) {
        const c = chars[at];
        if (c === "}") {
          at += 1;
          if (inBraces) return out;
          continue;
        }
        if (c === "^" || c === "_" || c === "'") {
          at += 1;
          const last = out.at(-1);
          const key = c === "_" ? "sub" : "sup";
          let target = last;
          if (!last || last.k === "sp" || (last.k === "scr" && last[key])) {
            target = { k: "scr", base: last?.k === "scr" && last[key] ? out.pop() : row([]) };
            out.push(target);
          } else if (last.k !== "scr") {
            target = { k: "scr", base: out.pop() };
            out.push(target);
          } else {
            target = { ...last };
            out[out.length - 1] = target;
          }
          target[key] = c === "'" ? command.get("prime") : argument(depth);
          // ' followed by ^{..}: keep both in one superscript.
          if (c === "'" && chars[at] === "^") { at += 1; target.sup = row([command.get("prime"), argument(depth)]); }
          continue;
        }
        if (Object.hasOwn(accentOf, c)) {
          at += 1;
          const last = out.pop();
          if (last?.k === "txt" && last.s.length > 1) {
            out.push(text(last.s.slice(0, -1)), { k: "acc", kind: accentOf[c], body: text(last.s.slice(-1)) });
          } else out.push({ k: "acc", kind: accentOf[c], body: last ?? row([]) });
          continue;
        }
        const next = item(depth);
        if (next) out.push(next);
      }
      return out;
    }
    return row(list(0, false));
  }

  const cache = new Map();
  /**
   * Read a label. Plain words stay upright; symbols and anything with \ ^ _ { } are math.
   * Parts between $ signs are math inside ordinary text.
   * @param {string} raw
   */
  function parse(raw) {
    const key = String(raw);
    if (cache.has(key)) return cache.get(key);
    let node;
    const source = normalize(key).trim();
    const dollars = source.split("$");
    if (dollars.length > 2 && dollars.length % 2 === 1) {
      node = row(dollars.map((part, i) => i % 2 ? parseMath(part) : text(part)).filter(part => part.k !== "txt" || part.s));
    } else if (!/[\\_^{}$̀-ͯ]/u.test(source) && (/[A-Za-z]{3,}/.test(source) || cjk.test(source))) {
      node = text(source);
    } else {
      // X+ and H- at the end are charges.
      const charge = /^([^\s+\-^=]+)([+-]{1,2})$/u.exec(source);
      node = parseMath(charge && !/[_^]$/.test(charge[1]) ? `${charge[1]}^{${charge[2]}}` : source.replaceAll("$", "\\$"));
    }
    if (cache.size > 800) cache.clear();
    cache.set(key, node);
    return node;
  }

  const escape = s => Array.from(s, c => Object.hasOwn(escapes, c) ? escapes[c] : c).join("");

  // Greek letters and signs between words: text fonts lack them.
  const textTex = s => Array.from(s, c => c > "\x7f" && known.has(c) ? `$${known.get(c).tex.trim()}$` : escape(c)).join("");

  function mathTex(node) {
    switch (node.k) {
      case "ch": return node.tex;
      case "txt": return `\\text{${textTex(node.s)}}`;
      case "sp": return node.em ? node.em >= 1 ? "\\quad " : "\\," : "";
      case "row": return node.a.map(mathTex).join("");
      case "scr": return (node.base.k === "scr" ? `{${mathTex(node.base)}}` : mathTex(node.base) || "{}") + (node.sub ? `_{${mathTex(node.sub)}}` : "") + (node.sup ? `^{${mathTex(node.sup)}}` : "");
      case "acc": return node.kind === "slashed" ? `\\not{${mathTex(node.body)}}` : `\\${node.kind}{${mathTex(node.body)}}`;
      case "frac": return `\\frac{${mathTex(node.num)}}{${mathTex(node.den)}}`;
    }
  }
  /** LaTeX for a label: only known commands and escaped text. */
  function toTex(node) {
    if (node.k === "txt") return textTex(node.s);
    const math = mathTex(node).trim();
    return math && `$${math}$`;
  }

  // ---- Layout on a canvas ----
  function measureChar(ctx, font, s, size) {
    ctx.font = font;
    const m = ctx.measureText(s);
    return {
      w: m.width,
      up: m.actualBoundingBoxAscent ?? size * 0.68,
      down: Math.max(0, m.actualBoundingBoxDescent ?? size * 0.05)
    };
  }

  function layout(ctx, node, size) {
    const upright = `${size}px ${family}`, italic = `italic ${size}px ${family}`;
    switch (node.k) {
      case "ch": case "txt": {
        const font = node.it ? italic : upright;
        const m = measureChar(ctx, font, node.s, size);
        const side = node.rel ? 0.24 * size : 0;
        return { w: m.w + 2 * side, up: m.up, down: m.down, slant: node.it ? 0.08 * size : 0,
          draw(x, y) { ctx.font = font; ctx.fillText(node.s, x + side, y); } };
      }
      case "sp": return { w: node.em * size, up: 0, down: 0, draw() {} };
      case "row": {
        const parts = node.a.map(child => layout(ctx, child, size));
        // Binary signs get space only between two items.
        const gaps = node.a.map((child, i) => child.bin && i > 0 && i < node.a.length - 1 ? 0.18 * size : 0);
        return {
          w: parts.reduce((sum, p, i) => sum + p.w + 2 * gaps[i], 0),
          up: Math.max(0, ...parts.map(p => p.up)), down: Math.max(0, ...parts.map(p => p.down)),
          slant: parts.at(-1)?.slant ?? 0,
          draw(x, y) { parts.forEach((p, i) => { p.draw(x + gaps[i], y); x += p.w + 2 * gaps[i]; }); }
        };
      }
      case "scr": {
        const base = layout(ctx, node.base, size);
        const sup = node.sup && layout(ctx, node.sup, size * 0.7);
        const sub = node.sub && layout(ctx, node.sub, size * 0.7);
        const rise = Math.max(0.38 * size, base.up - 0.3 * size), drop = Math.max(0.2 * size, base.down + 0.06 * size);
        const gap = 0.04 * size;
        return {
          w: base.w + gap + Math.max(sup ? sup.w + (base.slant ?? 0) : 0, sub ? sub.w : 0),
          up: Math.max(base.up, sup ? rise + sup.up : 0), down: Math.max(base.down, sub ? drop + sub.down : 0),
          draw(x, y) {
            base.draw(x, y);
            sup?.draw(x + base.w + gap + (base.slant ?? 0), y - rise);
            sub?.draw(x + base.w + gap, y + drop);
          }
        };
      }
      case "acc": {
        const body = layout(ctx, node.body, size);
        const lift = 0.1 * size;
        return {
          w: body.w, up: body.up + lift + 0.12 * size, down: body.down, slant: body.slant,
          draw(x, y) {
            body.draw(x, y);
            const top = y - body.up - lift, shift = body.slant ?? 0;
            const half = Math.max(0.17 * size, body.w * (["overline", "widetilde"].includes(node.kind) ? 0.5 : 0.36));
            const mid = x + body.w / 2 + shift;
            ctx.save();
            ctx.setLineDash([]);
            ctx.lineWidth = Math.max(0.8, size * 0.055);
            ctx.strokeStyle = ctx.fillStyle;
            ctx.beginPath();
            if (node.kind === "tilde" || node.kind === "widetilde") {
              for (let i = 0; i <= 12; i += 1) {
                const t = i / 12;
                ctx[i ? "lineTo" : "moveTo"](mid - half + 2 * half * t, top - 0.05 * size * Math.sin(2 * Math.PI * t));
              }
            } else if (node.kind === "hat") {
              ctx.moveTo(mid - 0.16 * size, top); ctx.lineTo(mid, top - 0.12 * size); ctx.lineTo(mid + 0.16 * size, top);
            } else if (node.kind === "dot") {
              ctx.moveTo(mid - 0.02 * size, top); ctx.lineTo(mid + 0.02 * size, top);
            } else if (node.kind === "slashed") {
              ctx.moveTo(x + body.w * 0.1, y + 0.12 * size); ctx.lineTo(x + body.w * 0.9, y - body.up);
            } else {
              ctx.moveTo(mid - half, top); ctx.lineTo(mid + half, top);
              if (node.kind === "vec") {
                ctx.moveTo(mid + half - 0.1 * size, top - 0.07 * size); ctx.lineTo(mid + half, top); ctx.lineTo(mid + half - 0.1 * size, top + 0.07 * size);
              }
            }
            ctx.stroke();
            ctx.restore();
          }
        };
      }
      case "frac": {
        const num = layout(ctx, node.num, size * 0.72), den = layout(ctx, node.den, size * 0.72);
        const w = Math.max(num.w, den.w) + 0.2 * size, axis = 0.25 * size;
        return {
          w, up: axis + 0.14 * size + num.down + num.up, down: Math.max(0, den.up + den.down + 0.14 * size - axis),
          draw(x, y) {
            num.draw(x + (w - num.w) / 2, y - axis - 0.14 * size - num.down);
            den.draw(x + (w - den.w) / 2, y - axis + 0.14 * size + den.up);
            ctx.save();
            ctx.setLineDash([]);
            ctx.lineWidth = Math.max(0.8, size * 0.05);
            ctx.strokeStyle = ctx.fillStyle;
            ctx.beginPath(); ctx.moveTo(x, y - axis); ctx.lineTo(x + w, y - axis); ctx.stroke();
            ctx.restore();
          }
        };
      }
    }
  }

  // ---- The same label as page elements, for lists and buttons ----
  function html(node, doc = document) {
    const el = (tag, ...children) => { const e = doc.createElement(tag); e.append(...children); return e; };
    switch (node.k) {
      case "ch": return node.it ? el("i", node.s) : doc.createTextNode(node.s);
      case "txt": return doc.createTextNode(node.s);
      case "sp": return doc.createTextNode(node.em ? " " : "");
      case "row": { const f = doc.createDocumentFragment(); f.append(...node.a.map(child => html(child, doc))); return f; }
      case "scr": {
        const f = doc.createDocumentFragment();
        f.append(html(node.base, doc));
        if (node.sub && node.sup) {
          const stack = el("span", el("span", html(node.sup, doc)), el("span", html(node.sub, doc)));
          stack.className = "scripts";
          f.append(stack);
        } else f.append(node.sub ? el("sub", html(node.sub, doc)) : el("sup", html(node.sup, doc)));
        return f;
      }
      case "acc": {
        if (node.body.k === "ch" || (node.body.k === "txt" && node.body.s.length === 1)) {
          const s = node.body.s + accents[node.kind];
          return node.body.it ? el("i", s) : doc.createTextNode(s);
        }
        const over = el("span", html(node.body, doc));
        over.className = "over";
        return over;
      }
      case "frac": { const f = doc.createDocumentFragment(); f.append(html(node.num, doc), "/", html(node.den, doc)); return f; }
    }
  }

  globalThis.FeynmanDrawingBoard ??= {};
  globalThis.FeynmanDrawingBoard.mathtext = Object.freeze({ family, parse, toTex, layout, html, escape, hasCjk: s => cjk.test(s) });
})();
