// The left list (what to draw) and the right panel (settings of the selected thing, or of the next line).
(() => {
  "use strict";

  const { model, particles, mathtext, drawSwatch, drawMarkerSwatch } = FeynmanDrawingBoard;

  /** make("button", {type: "button", onclick}, child, ...): an element in one call. */
  function make(tag, props = {}, ...children) {
    const element = Object.assign(document.createElement(tag), props);
    element.append(...children);
    return element;
  }
  const button = (text, onclick, className = "btn") => put(make("button", { type: "button", className, onclick }), text);
  const show = (element, on) => { element.hidden = !on; };
  const press = (element, on) => element.setAttribute("aria-pressed", String(on));
  // Safari ends a Japanese conversion before the key event, which then has code 229.
  const composing = event => event.isComposing || event.keyCode === 229;
  /** A particle name or label as page text. */
  const math = text => make("span", { className: "math" }, mathtext.html(mathtext.parse(text)));

  // Samples are drawn once they are visible, and again when the window changes.
  const samples = new Set();
  function sample(draw, className = "swatch") {
    const canvas = make("canvas", { className });
    canvas.setAttribute("aria-hidden", "true");
    samples.add({ canvas, draw, done: false });
    return canvas;
  }
  function drawSamples(again = false) {
    for (const item of samples) {
      if (!item.canvas.isConnected) { if (item.done) samples.delete(item); continue; }
      if ((item.done && !again) || !item.canvas.offsetWidth) continue;
      item.draw(item.canvas);
      item.done = true;
    }
  }
  function iconButton(text, draw, onclick) {
    const element = make("button", { type: "button", className: "icon", onclick }, sample(draw));
    put(element, text, "aria-label");
    return put(element, text, "title");
  }

  // ---- Left: what to draw ----
  const mainLines = ["fermion", "boson", "gluon", "scalar"];
  const moreLines = ["plain", "charged-scalar", "ghost", "majorana", "double", "triple", "zigzag", "graviton", "gaugino", "gluino"];
  const markerList = ["bullet", "open", "square", "times", "cross", "blob", "gray", "white", "black"];

  function setupPalette(editor, root) {
    const lines = new Map(), markers = new Map(), notes = new Map();
    const select = button(T("palette.select"), () => editor.setTool("select"), "tool");
    const lineButton = kind => {
      const element = make("button", { type: "button", className: "tool", onclick() { editor.setNext({ lineKind: kind }); editor.setTool("line"); } },
        sample(canvas => drawSwatch(canvas, model.lineKinds[kind])), put(make("span"), T("draw." + kind)));
      lines.set(kind, element);
      return element;
    };
    for (const marker of markerList) {
      markers.set(marker, iconButton(T("marker." + marker), canvas => drawMarkerSwatch(canvas, marker), () => { editor.setNextMarker(marker); editor.setTool("vertex"); }));
    }
    for (const kind of ["text", "brace", "arrow", "box", "cut", "cone"]) notes.set(kind, button(T("note." + kind), () => editor.setTool(kind), "tool"));
    const more = make("details", { ontoggle: () => drawSamples() }, put(make("summary"), T("palette.more")), ...moreLines.map(lineButton));
    root.replaceChildren(
      select,
      put(make("h2"), T("palette.lines")), ...mainLines.map(lineButton), more,
      put(make("h2"), T("palette.points")), make("div", { className: "icons" }, ...markers.values()),
      put(make("h2"), T("palette.notes")), make("div", { className: "pair" }, ...notes.values())
    );
    return state => {
      press(select, state.tool === "select");
      const kind = state.next.lineKind ?? particles.get(state.next.particle?.id)?.lineKind ?? "plain";
      for (const [name, element] of lines) press(element, state.tool === "line" && name === kind);
      for (const [name, element] of markers) press(element, state.tool === "vertex" && name === state.nextMarker);
      for (const [name, element] of notes) press(element, state.tool === name);
      drawSamples();
    };
  }

  // ---- Names of particles ----
  const common = ["electron", "positron", "muon", "antimuon", "neutrino", "antineutrino", "q", "anti-q", "t", "anti-t", "b", "anti-b", "photon", "w", "z", "gluon", "higgs", "proton", "neutron", "pi-plus"];
  const aliases = ["virtual", "anti", "electron", "positron", "muon", "tau", "photon", "gluon", "higgs", "nu-", "pi-", "lepton", "proton", "neutron", "neutrino"];
  const normalize = s => s.normalize("NFKC").toLowerCase().replace(/\s/g, "");
  const shownName = p => p.displayName + (p.subscript ?? "");
  const searchText = new Map(particles.definitions.map(p => [p, normalize([shownName(p), p.id, p.latexLabel, ...p.names,
    ...aliases.filter(key => p.id.includes(key)).flatMap(key => I18N.entries.get("alias." + key)), ...I18N.entries.get("group." + p.group)].join(" "))]));
  /** Particles that fit what has been typed so far, the best first. */
  function suggest(text) {
    const key = normalize(text);
    if (!key) return [];
    const exact = particles.find(text);
    const rank = p => p === exact ? 0 : p.names.some(name => normalize(name) === key) ? 1 : [shownName(p), ...p.names].some(name => normalize(name).startsWith(key)) ? 2 : 3;
    return particles.definitions.filter(p => p === exact || searchText.get(p).includes(key)).sort((a, b) => rank(a) - rank(b)).slice(0, 8);
  }
  function particleButton(particle, pick) {
    const element = make("button", { type: "button", className: "chip", onclick: () => pick(particle) }, math(particle.latexLabel));
    element.dataset.particle = particle.id;
    // Keep the name field until the click: leaving it would settle the typed name first.
    element.onmousedown = event => event.preventDefault();
    element.title = particle.id;
    return element;
  }

  // ---- Right: settings ----
  function setupPanel(editor, root) {
    let state = editor.getState();
    const edges = () => state.selected.filter(s => s.kind === "edge").map(s => state.diagram.edges.find(e => e.id === s.id));
    const vertex = () => state.selection?.kind === "vertex" ? state.diagram.vertices.find(v => v.id === state.selection.id) : null;
    const swappable = ["brace", "arrow", "cone"];
    const note = () => state.selection?.kind === "note" ? state.diagram.notes.find(n => n.id === state.selection.id) : null;
    const key = name => name + ":" + state.selected.map(s => s.id).join();
    /** Change the selected lines, or the next one when nothing is selected. patch may depend on the line. */
    function change(patch, merge) {
      if (edges().length) editor.updateSelected(patch, merge);
      else {
        const next = { ...state.next, ...(typeof patch === "function" ? patch(state.next) : patch) };
        for (const name of Object.keys(next)) if (next[name] === undefined) delete next[name];
        editor.setNext(next);
      }
    }
    /** Change the selected point, line or note. */
    function patchOne(patch, merge) {
      if (!state.selection) return;
      const { kind, id } = state.selection;
      ({ vertex: editor.updateVertex, edge: editor.updateEdge, note: editor.updateNote })[kind](id, patch, merge);
    }
    const field = (text, ...children) => make("div", { className: "field" }, put(make("h3"), text), ...children);
    const row = (text, control) => make("label", { className: "row" }, put(make("span"), text), control);
    function choices(items, onpick, className) {
      const map = new Map(items.map(([value, element]) => [value, element]));
      for (const [value, element] of map) element.onclick = () => onpick(value);
      const box = make("div", { className, role: "group" }, ...map.values());
      return { box, set: value => { for (const [v, element] of map) press(element, v === value); } };
    }
    const range = (min, max, step, oninput) => { const input = make("input", { type: "range", min, max, step }); input.oninput = () => oninput(Number(input.value)); return input; };

    const heading = make("h2");
    const basics = make("div", { className: "line" }, button(T("act.duplicate"), () => editor.duplicate()), button(T("act.delete"), () => editor.deleteSelection(), "btn danger"));
    const head = make("div", { className: "panel-head" }, heading, basics);

    // Name of a line
    const name = make("input", { type: "text", id: "name", autocomplete: "off", spellcheck: false });
    name.autocapitalize = "off";
    put(name, T("name"), "aria-label"); put(name, T("name.hint"), "placeholder");
    const list = make("div", { className: "chips suggestions", hidden: true });
    const styleOf = line => { const s = model.resolveEdgeStyle(line); return { lineKind: s.lineKind, arrow: s.arrow === model.lineKinds[s.lineKind].arrow ? undefined : s.arrow }; };
    const assign = (particle, merge) => {
      change({ particle: { kind: "preset", id: particle.id }, label: undefined, lineKind: undefined, arrow: undefined }, merge);
      name.value = shownName(particle);
    };
    const pick = particle => { assign(particle); show(list, false); };
    name.oninput = () => {
      const text = name.value.trim(), found = suggest(text);
      change(line => ({ particle: text ? { kind: "custom", name: text } : undefined, label: undefined, ...styleOf(line) }), key("name"));
      // Choosing a suggestion is part of typing: one step back for both.
      list.replaceChildren(...found.map(p => particleButton(p, () => { assign(p, key("name")); name.blur(); show(list, false); })));
      show(list, found.length > 0);
    };
    // A known name also sets the line style. The suggestions stay, as the focus may be on its way to them.
    name.onchange = () => {
      const text = name.value.trim(), known = text && particles.find(text), current = (edges()[0] ?? state.next).particle;
      if (known && !(current?.kind === "preset" && current.id === known.id)) assign(known, key("name"));
    };
    name.onkeydown = event => {
      if (composing(event)) return;
      if (event.key === "Enter") { name.blur(); event.preventDefault(); }
      if (event.key === "ArrowDown") { list.querySelector("button")?.focus(); event.preventDefault(); }
    };
    // A press on a suggestion must not end the typing first: that would settle the name and close the list.
    list.onmousedown = event => event.preventDefault();
    list.onkeydown = event => { if (event.key === "Backspace") { name.focus(); event.stopPropagation(); } };
    name.onblur = () => setTimeout(() => { if (!list.contains(document.activeElement)) show(list, false); }, 150);
    const chips = make("div", { className: "chips" }, ...common.map(id => particleButton(particles.get(id), pick)));
    const everything = make("details", {}, put(make("summary"), T("name.all")));
    everything.ontoggle = () => {
      if (everything.childElementCount > 1) return;
      for (const [id, text] of Object.entries(particles.groups)) {
        everything.append(put(make("h4"), text), make("div", { className: "chips" }, ...particles.definitions.filter(p => p.group === id).map(p => particleButton(p, pick))));
      }
    };
    const nameBox = field(T("name"), name, list, chips, everything);

    // Style of a line
    const style = choices(Object.keys(model.patterns).map(pattern => [pattern, iconButton(T("pattern." + pattern), canvas => drawSwatch(canvas, { pattern, arrow: 0 }))]),
      pattern => change(line => model.styleFields(pattern, model.resolveEdgeStyle(line).arrow)), "icons four");
    const styleBox = field(T("style"), style.box);
    const arrow = choices([["none", 0], ["one", 1], ["in", "in"], ["out", "out"]].map(([id, value]) => [value, iconButton(T("arrow." + id), canvas => drawSwatch(canvas, { pattern: "straight", arrow: value }))]),
      value => change(line => {
        const { pattern, arrow: now } = model.resolveEdgeStyle(line);
        // An arrow that is there keeps its direction.
        return value === 1 && Math.abs(now) === 1 ? {} : model.styleFields(pattern, value);
      }), "icons four");
    const arrowBox = field(T("arrow"), arrow.box);

    const bend = range(-4, 4, 0.05, value => change({ bend: Math.abs(value) < 0.1 ? 0 : value }, key("bend")));
    put(bend, T("bend"), "aria-label");
    const bendBox = field(T("bend"), make("div", { className: "line" }, bend, button(T("bend.zero"), () => change({ bend: undefined }))));
    const angle = range(-180, 180, 15, value => patchOne({ loopAngle: value }, key("angle")));
    const loopSize = range(12, 150, 1, value => patchOne({ loopSize: value }, key("loop")));
    const loopBox = make("div", { className: "field" }, row(T("loop.angle"), angle), row(T("loop.size"), loopSize));

    // Symbol of a point
    const marker = choices([["none", button(T("marker.none"), null, "icon")], ...markerList.map(id => [id, iconButton(T("marker." + id), canvas => drawMarkerSwatch(canvas, id))])],
      value => patchOne({ marker: value, size: undefined, aspect: undefined }), "icons five");
    const size = range(4, 100, 1, value => patchOne({ size: value }, key("size")));
    const aspect = range(-1, 1, 0.05, value => patchOne({ aspect: Math.abs(value) < 0.06 ? undefined : Math.round(100 * 4 ** value) / 100 }, key("aspect")));
    const sizeBox = make("div", { className: "sub" }, row(T("size"), size), row(T("aspect"), aspect));
    const markerBox = field(T("marker"), marker.box, sizeBox);

    // Text of a point or a note
    const text = make("input", { type: "text", id: "text", autocomplete: "off", spellcheck: false });
    put(text, T("text"), "aria-label"); put(text, T("text.hint"), "placeholder");
    text.oninput = () => {
      const value = text.value.trim();
      patchOne(state.selection?.kind === "note" ? { text: value } : { label: value ? { kind: "text", text: value } : undefined }, key("text"));
    };
    text.onkeydown = event => { if (event.key === "Enter" && !composing(event)) text.blur(); };
    const textBox = field(T("text"), text);

    // Where the text goes
    const side = make("select");
    for (const value of ["auto", "above", "below", "left", "right", "center"]) side.append(option(T("side." + value), value));
    side.onchange = () => patchOne({ labelSide: side.value === "auto" ? undefined : side.value, labelOffset: undefined });
    const reset = button(T("side.reset"), () => patchOne({ labelOffset: undefined, labelSide: undefined }));
    const sideBox = make("div", { className: "sub" }, row(T("side"), side), reset);

    const shown = make("input", { type: "checkbox" });
    shown.onchange = () => patchOne({ label: shown.checked ? undefined : null });
    const over = make("input", { type: "checkbox" });
    over.onchange = () => patchOne({ over: over.checked || undefined });
    const momentum = make("input", { type: "text", autocomplete: "off", spellcheck: false });
    put(momentum, T("momentum.hint"), "placeholder");
    const withMomentum = (patch, merge) => patchOne({ momentum: { text: "", ...edges()[0]?.momentum, ...patch } }, merge);
    momentum.oninput = () => momentum.value.trim() ? withMomentum({ text: momentum.value.trim() }, key("momentum")) : patchOne({ momentum: undefined }, key("momentum"));
    const flip = button(T("momentum.flip"), () => withMomentum({ flip: !edges()[0].momentum?.flip }));
    const turn = button(T("momentum.reverse"), () => withMomentum({ reverse: !edges()[0].momentum?.reverse }));
    const momentumActions = make("div", { className: "line" }, flip, turn);
    const edgeSide = make("div");
    const detail = make("details", {}, put(make("summary"), T("detail.edge")), make("div", { className: "fields" },
      make("label", { className: "check" }, shown, put(make("span"), T("label.show"))), edgeSide, row(T("momentum"), momentum), momentumActions,
      make("label", { className: "check" }, over, put(make("span"), T("edge.over")))));

    const x = make("input", { type: "number", step: 1 }), y = make("input", { type: "number", step: 1 });
    x.onchange = y.onchange = () => { if (x.value !== "" && y.value !== "") patchOne({ x: Number(x.value), y: Number(y.value) }); };
    const coords = make("details", {}, put(make("summary"), T("detail.vertex")), make("div", { className: "fields" }, row(T("vertex.x"), x), row(T("vertex.y"), y)));

    const color = choices([["black", "#1d2130"], ...Object.entries(model.colors)].map(([id, value]) => {
      const element = make("button", { type: "button", className: "color" });
      element.style.setProperty("--swatch", value);
      put(element, T("color." + id), "aria-label");
      return [id, put(element, T("color." + id), "title")];
    }), id => { const patch = { color: id === "black" ? undefined : id }; if (state.selected.length) editor.updateSelected(patch); else change(patch); }, "colors");
    const colorBox = field(T("color"), color.box);

    const arrange = make("div", { className: "actions" }, button(T("align.y"), () => editor.align("y")), button(T("align.x"), () => editor.align("x")), button(T("align.space"), () => editor.align("space")),
      button(T("flip.x"), () => editor.transform("flip-x")), button(T("flip.y"), () => editor.transform("flip-y")), button(T("flip.turn"), () => editor.transform("turn")));

    const reverse = button(T("act.reverse"), () => editor.reverseSelected());
    const splitLine = button(T("act.split"), () => editor.splitSelected());
    const loop = button(T("act.loop"), () => editor.addLoop(state.selection.id));
    const detach = button(T("act.detach"), () => editor.detach(state.selection.id));
    const swap = button(T("act.swap"), () => { const n = note(); patchOne({ x: n.x2, y: n.y2, x2: n.x, y2: n.y }); });
    const actions = make("div", { className: "actions" }, reverse, splitLine, loop, detach, swap);

    const font = choices(model.fontScales.map((value, i) => [value, button(T("font." + (i + 1)), null, "")]), value => editor.updateSettings({ fontScale: value === 1 ? undefined : value }), "segments");
    const byKind = make("input", { type: "checkbox" });
    byKind.onchange = () => editor.updateSettings({ colorByKind: byKind.checked || undefined });
    const settings = make("div", { className: "fields" }, field(T("font"), font.box), make("label", { className: "check" }, byKind, put(make("span"), T("colorByKind"))));

    root.replaceChildren(head, nameBox, textBox, markerBox, styleBox, arrowBox, bendBox, loopBox, detail, colorBox, settings, arrange, actions, coords);

    const write = (input, value) => { if (document.activeElement !== input) input.value = value; };
    return next => {
      state = next;
      const lines = edges(), point = vertex(), remark = note(), one = state.selection;
      const many = state.selected.length > 1, drawing = !state.selected.length && state.tool === "line";
      const allLines = lines.length > 0 && lines.length === state.selected.length;
      const line = lines[0] ?? (drawing ? state.next : null), single = one?.kind === "edge" ? lines[0] : null, isLoop = single && single.from === single.to;
      put(heading, drawing ? T("panel.next") : many ? T("panel.many", { n: state.selected.length }) : one ? T("panel." + one.kind) : T("panel.diagram"));
      // A narrow screen opens the panel only when there is something to set.
      root.parentElement.dataset.empty = String(!drawing && !state.selected.length);

      show(nameBox, drawing || allLines);
      show(styleBox, line); show(arrowBox, line);
      show(bendBox, line && !isLoop); show(loopBox, isLoop);
      show(detail, single);
      show(markerBox, point); show(coords, point);
      show(textBox, point || remark);
      show(colorBox, state.selected.length || drawing);
      show(settings, !state.selected.length && !drawing);
      show(arrange, many); show(basics, state.selected.length); show(actions, lines.length || point || (remark && swappable.includes(remark.kind)));
      show(reverse, lines.length); show(splitLine, single && !isLoop); show(loop, point); show(swap, remark && swappable.includes(remark.kind));

      if (line) {
        const resolved = model.resolveEdgeStyle(line), preset = line.particle?.kind === "preset" ? particles.get(line.particle.id) : null;
        write(name, line.label?.kind === "text" ? line.label.text : preset ? shownName(preset) : line.particle?.name ?? "");
        for (const chip of nameBox.querySelectorAll("[data-particle]")) press(chip, chip.dataset.particle === preset?.id);
        style.set(resolved.pattern);
        arrow.set(resolved.arrow === -1 ? 1 : resolved.arrow);
        bend.value = line.bend ?? 0;
      }
      if (single) {
        edgeSide.append(sideBox);
        shown.checked = single.label !== null;
        over.checked = Boolean(single.over);
        write(momentum, single.momentum?.text ?? "");
        show(momentumActions, single.momentum);
      }
      if (isLoop) { angle.value = model.loopAngleOf(single); loopSize.value = single.loopSize ?? 36; }
      if (point) {
        markerBox.after(sideBox);
        marker.set(point.marker === "dot" ? "none" : point.marker);
        const { sizable, size: usual } = model.markers[point.marker];
        show(sizeBox, sizable);
        size.value = point.size ?? usual;
        aspect.value = Math.log(point.aspect ?? 1) / Math.log(4);
        write(text, model.labelText(point.label));
        write(x, Math.round(point.x * 10) / 10); write(y, Math.round(point.y * 10) / 10);
        show(detach, state.diagram.edges.reduce((n, e) => n + (e.from === point.id) + (e.to === point.id), 0) > 1);
      } else show(detach, false);
      if (remark) write(text, remark.text ?? "");
      const placed = single ?? point;
      show(sideBox, placed && (single ? single.label !== null && single.particle : point.label));
      // Only a point can have its text in the middle.
      side.querySelector("[value=center]").hidden = Boolean(single);
      if (placed) { side.value = placed.labelSide ?? "auto"; show(reset, placed.labelOffset); }
      const first = state.selected[0];
      const colored = first ? (first.kind === "edge" ? lines[0] : first.kind === "vertex" ? state.diagram.vertices.find(v => v.id === first.id) : state.diagram.notes.find(n => n.id === first.id)) : state.next;
      color.set(colored.color ?? "black");
      font.set(state.diagram.fontScale ?? 1);
      byKind.checked = Boolean(state.diagram.colorByKind);
      drawSamples();
    };
  }
  /** The field for typing straight away, when one thing is selected. */
  const typingField = () => ["name", "text"].map(id => document.getElementById(id)).find(input => input?.offsetParent);

  Object.assign(FeynmanDrawingBoard, { make, math, composing, setupPalette, setupPanel, drawSamples, typingField });
})();
