// The page: canvas with pan and zoom, top bar, export, keyboard and the lesson.
(() => {
  "use strict";

  const { model, latex, exportContract, createExportAdapter, viewport, createSampleDiagram, createEditor, drawEditor, setupPalette, setupPanel, typingField, composing, mathtext } = FeynmanDrawingBoard;
  const $ = selector => document.querySelector(selector);
  const byId = id => document.getElementById(id);

  const editor = createEditor(createSampleDiagram());
  const canvas = byId("canvas"), title = byId("title"), hint = byId("hint");
  if (I18N.prefs.get("snap") === "off") editor.setSnap(false);

  // ---- View: screen = diagram * scale + (x, y) ----
  let view = { scale: 1, x: 0, y: 0 }, fitted = true, labels = [];
  const size = () => canvas.getBoundingClientRect();
  function setView(next) {
    view = next;
    byId("zoom-fit").textContent = Math.round(view.scale * 100) + "%";
    draw();
  }
  function fit() {
    const { width, height } = size();
    if (!width || !height) return;
    fitted = true;
    // Room for the zoom buttons and the line of help.
    setView(viewport.fitView(editor.getState().diagram, width, height, { margin: Math.min(56, width * 0.09) }));
  }
  function zoom(factor, at) {
    const { width, height } = size(), { x, y } = at ?? { x: width / 2, y: height / 2 };
    const scale = Math.min(6, Math.max(0.1, view.scale * factor)), k = scale / view.scale;
    fitted = false;
    setView({ scale, x: x - (x - view.x) * k, y: y - (y - view.y) * k });
  }
  function pan(dx, dy) { fitted = false; setView({ ...view, x: view.x + dx, y: view.y + dy }); }
  const local = event => { const { left, top } = size(); return { x: event.clientX - left, y: event.clientY - top }; };
  const pointOf = event => { const { x, y } = local(event); return { x: (x - view.x) / view.scale, y: (y - view.y) / view.scale }; };
  const hintsOf = event => ({ labels, reach: (event.pointerType === "touch" ? 1.7 : 1) / view.scale, extend: event.shiftKey || event.metaKey, free: event.altKey });
  // The panel may open or close during a press. The view waits for the release, so that nothing slips under the pointer.
  let pressed = false, waiting = false;
  new ResizeObserver(() => {
    if (fitted && !pressed) fit();
    else { waiting = fitted; draw(); }
    FeynmanDrawingBoard.drawSamples(true);
  }).observe(canvas);

  /** Show a diagram, or add it to the current one. */
  function open(diagram, append = false) {
    closeCalculation();
    if (append) editor.insertDiagram(diagram);
    else editor.replaceDiagram(diagram);
    fit();
  }

  // ---- Drawing and state ----
  const drawPalette = setupPalette(editor, byId("palette")), drawPanel = setupPanel(editor, byId("panel"));
  function draw() {
    labels = drawEditor(canvas, editor.getState(), view);
  }
  function cursor({ tool, hover, busy }) {
    if (busy === "move" || busy === "label") return "grabbing";
    if (tool !== "select") return "crosshair";
    return { vertex: "grab", note: "grab", handle: "pointer", edge: "pointer" }[hover?.kind] ?? "default";
  }
  function help(state) {
    const { tool, target, draft, selection, selected, busy } = state;
    if (draft) return draft.edge.from === draft.edge.to ? "hint.loop" : target ? "hint.join" : "hint.end";
    if (busy === "line") return "hint.end";
    if (busy === "move" && target) return "hint.join";
    if (tool === "line" && selection) return "hint.drawn";
    if (tool !== "select") return ["line", "vertex", "text"].includes(tool) ? "hint." + tool : "hint.note";
    if (calculating() && byId("calculator").open) return "hint.calc";
    if (selected.length > 1) return "hint.many";
    return { edge: "hint.edge", vertex: "hint.point" }[selection?.kind] ?? "hint.select";
  }
  function render(state) {
    if (document.activeElement !== title) title.value = state.diagram.title;
    byId("undo-btn").disabled = !state.canUndo;
    byId("redo-btn").disabled = !state.canRedo;
    byId("snap").checked = state.snap;
    byId("empty").hidden = state.diagram.vertices.length > 0 || Boolean(state.diagram.notes?.length) || state.tool !== "select";
    put(hint, T(help(state)));
    canvas.dataset.cursor = cursor(state);
    drawPalette(state);
    drawPanel(state);
    // While the whole diagram is on show, it stays so.
    if (fitted && !state.busy && shownDiagram !== state.diagram && overflows(state.diagram)) fit();
    else draw();
    if (!state.busy) shownDiagram = state.diagram;
  }
  let shownDiagram = null;
  function overflows(diagram) {
    if (!diagram.vertices.length && !diagram.notes?.length) return false;
    const { x, y, w, h } = FeynmanDrawingBoard.bounds(diagram), { width, height } = size(), edge = 8;
    return x * view.scale + view.x < edge || y * view.scale + view.y < edge || (x + w) * view.scale + view.x > width - edge || (y + h) * view.scale + view.y > height - edge;
  }

  // ---- Messages ----
  const notice = byId("notice");
  let noticeTimer;
  function report(text, details = "") {
    clearTimeout(noticeTimer);
    put(notice.querySelector("p"), text);
    const log = notice.querySelector("details");
    log.hidden = !details.trim();
    log.open = false;
    log.querySelector("pre").textContent = details.trim();
    notice.hidden = false;
    if (!details.trim()) noticeTimer = setTimeout(() => { notice.hidden = true; }, 7000);
  }
  notice.querySelector("button").onclick = () => { notice.hidden = true; };

  // ---- Pointer ----
  const touches = new Map();
  let panning = null, pinch = null, spaceHeld = false;
  const spread = () => { const [a, b] = touches.values(); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) }; };
  FeynmanDrawingBoard.hitAt = event => viewport.hitTest(editor.getState().diagram, pointOf(event), hintsOf(event));
  const closeCalculation = () => {
    byId("calc-area").hidden = true;
    byId("amp-panel").open = byId("calculator").open = false;
  };
  const calculating = () => !byId("calc-area").hidden;
  FeynmanDrawingBoard.setupAmplitude(editor);
  FeynmanDrawingBoard.setupCalculator(editor, canvas, open);

  canvas.addEventListener("pointerdown", event => {
    // A name being typed is finished first.
    if (document.activeElement !== canvas) document.activeElement?.blur?.();
    canvas.setPointerCapture?.(event.pointerId);
    pressed = true;
    delete side.dataset.settings;
    if (event.pointerType === "touch") {
      touches.set(event.pointerId, local(event));
      if (touches.size === 2) { editor.cancel(); pinch = spread(); }
      if (touches.size > 1) return;
    }
    if (event.button === 1 || (event.button === 0 && spaceHeld)) { panning = local(event); canvas.dataset.cursor = "grabbing"; return; }
    if (event.button !== 0) return;
    editor.pointerDown(pointOf(event), hintsOf(event));
  });
  canvas.addEventListener("pointermove", event => {
    if (touches.has(event.pointerId)) touches.set(event.pointerId, local(event));
    if (pinch) {
      if (touches.size < 2) return;
      const now = spread();
      pan(now.x - pinch.x, now.y - pinch.y);
      zoom(now.distance / (pinch.distance || 1), now);
      pinch = now;
      return;
    }
    if (panning) { const now = local(event); pan(now.x - panning.x, now.y - panning.y); panning = now; return; }
    editor.pointerMove(pointOf(event), hintsOf(event));
  });
  function release(event, cancelled) {
    touches.delete(event.pointerId);
    if (pinch) { if (!touches.size) pinch = null; else if (touches.size > 1) pinch = spread(); return; }
    if (panning) { panning = null; render(editor.getState()); return; }
    if (cancelled) editor.cancel();
    else {
      const writing = editor.getState().tool === "text";
      editor.pointerUp(pointOf(event), hintsOf(event));
      if (writing && editor.getState().selection) typeName();
    }
  }
  function typeName() {
    const { selection, diagram } = editor.getState();
    // On the free end of a line, the name of the line is meant.
    if (selection?.kind === "vertex") {
      const end = diagram.vertices.find(v => v.id === selection.id), lines = diagram.edges.filter(e => e.from === end.id || e.to === end.id);
      if (lines.length === 1 && lines[0].from !== lines[0].to && end.marker === "none" && !end.label) editor.select({ kind: "edge", id: lines[0].id });
    }
    const field = typingField();
    if (field) { field.focus(); field.select(); }
  }
  function lift(event, cancelled) {
    pressed = [...touches.keys()].some(id => id !== event.pointerId);
    release(event, cancelled);
    if (pressed || !waiting) return;
    waiting = false;
    if (fitted) fit();
  }
  canvas.addEventListener("pointerup", event => lift(event, false));
  canvas.addEventListener("pointercancel", event => lift(event, true));
  canvas.addEventListener("pointerleave", () => editor.pointerLeave());
  canvas.addEventListener("dblclick", event => {
    // On a name or a point: its text. Elsewhere a new point.
    if (!editor.doubleClick(pointOf(event), hintsOf(event)) && editor.getState().selection) typeName();
  });
  canvas.addEventListener("wheel", event => {
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : 1;
    if (event.ctrlKey || event.metaKey) zoom(Math.exp(-Math.max(-60, Math.min(60, event.deltaY * unit)) * 0.01), local(event));
    else pan(-event.deltaX * unit, -event.deltaY * unit);
  }, { passive: false });
  byId("zoom-in").onclick = () => zoom(1.25);
  byId("zoom-out").onclick = () => zoom(0.8);
  byId("zoom-fit").onclick = fit;

  // ---- Top bar ----
  title.onchange = () => { title.value.trim() ? editor.setTitle(title.value) : title.value = editor.getState().diagram.title; };
  title.onkeydown = event => { if (event.key === "Enter" && !composing(event)) title.blur(); };
  byId("undo-btn").onclick = () => editor.undo();
  byId("redo-btn").onclick = () => editor.redo();
  for (const item of document.querySelectorAll("[data-tidy]")) item.onclick = () => { editor.tidyLayout(item.dataset.tidy) ? fit() : report(T("tidy.failed")); };
  for (const item of document.querySelectorAll("[data-transform]")) item.onclick = () => { editor.transform(item.dataset.transform); fit(); };
  byId("snap").onchange = event => { editor.setSnap(event.target.checked); I18N.prefs.set("snap", event.target.checked ? "on" : "off"); };
  const menus = [...document.querySelectorAll(".menu")];
  const closeMenus = except => { for (const menu of menus) if (menu !== except) menu.open = false; };
  document.addEventListener("pointerdown", event => closeMenus(event.target.closest(".menu")), true);
  for (const menu of menus) {
    menu.addEventListener("toggle", () => { if (menu.open) closeMenus(menu); });
    menu.addEventListener("click", event => { if (event.target.closest(".menu-list button") && !event.target.closest("[data-language]")) menu.open = false; });
  }
  for (const item of document.querySelectorAll("[data-calc]")) {
    item.onclick = () => {
      closeCalculation();
      byId("calc-area").hidden = false;
      byId(item.dataset.calc).open = true;
      editor.setTool("select");
      editor.select(null);
    };
  }
  // A narrow screen shows the settings of the whole diagram on request.
  const side = $(".side");
  byId("settings-btn").onclick = () => { closeCalculation(); editor.setTool("select"); editor.select(null); side.dataset.settings = ""; };
  byId("calc-close").onclick = () => { closeCalculation(); render(editor.getState()); };

  function download(file) {
    const filename = file.filename || latex.buildFileStem(editor.getState().diagram.title) + file.extension;
    const url = URL.createObjectURL(new Blob([file.bytes], { type: file.mimeType }));
    const anchor = FeynmanDrawingBoard.make("a", { href: url, download: filename });
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return filename;
  }
  const showStart = FeynmanDrawingBoard.setupWorkspace(editor, { open, report, download, resume(diagram) { editor.replaceDiagram(diagram, { recordHistory: false }); fit(); } });
  byId("new-btn").onclick = byId("empty-new").onclick = showStart;

  // ---- Export ----
  const adapter = FeynmanDrawingBoard.exportAdapter ?? createExportAdapter();
  let capabilities = [], exporting = false;
  const capability = format => capabilities.find(item => item.format === format);
  async function checkCapabilities() {
    capabilities = await adapter.getCapabilities();
    for (const item of document.querySelectorAll("[data-export]")) {
      const ready = capability(item.dataset.export)?.available, drawn = item.dataset.export !== "pdf";
      put(item.querySelector("small"), ready ? T("export.vector") : drawn ? T("export.screen") : T("export.needTex"));
    }
  }
  const isEmpty = () => {
    const { diagram } = editor.getState();
    if (diagram.vertices.length || diagram.notes?.length) return false;
    report(T("tex.empty"));
    return true;
  };
  const pngOf = diagram => new Promise((resolve, reject) => FeynmanDrawingBoard.toCanvas(diagram, 5).toBlob(blob => blob ? resolve(blob) : reject(new Problem("error.unknown")), "image/png"));
  /** PDF, PNG and SVG come from LaTeX. Without TeX, PNG and SVG come from the screen drawing. */
  async function makeFile(diagram, format) {
    const { extension, mimeType } = exportContract.formats[format];
    if (capability(format)?.available || format === "pdf") {
      if (!capability(format)?.available) throw Object.assign(new Error(), { text: capability(format)?.reason ?? T("export.noAdapter") });
      return adapter.exportDiagram(diagram, format);
    }
    return { extension, mimeType, bytes: format === "png" ? await pngOf(diagram) : FeynmanDrawingBoard.toSvg(diagram, document.createElement("canvas").getContext("2d")) };
  }
  for (const item of document.querySelectorAll("[data-export]")) {
    item.onclick = async () => {
      if (exporting || isEmpty()) return;
      const format = item.dataset.export, { name } = exportContract.formats[format];
      exporting = true;
      report(T("export.running", { name }));
      clearTimeout(noticeTimer);
      try { report(T("export.done", { file: download(await makeFile(editor.getState().diagram, format)) })); }
      catch (error) { report(T("export.failed", { name, error: describe(error) }), error?.details ?? ""); }
      finally { exporting = false; }
    };
  }
  byId("export-menu").addEventListener("toggle", event => { if (event.target.open) void checkCapabilities(); });
  byId("copy-image").onclick = async () => {
    if (isEmpty()) return;
    try {
      // The item takes a promise, so the click still counts as the reason for copying.
      await navigator.clipboard.write([new ClipboardItem({ "image/png": pngOf(editor.getState().diagram) })]);
      report(T("export.imageCopied"));
    } catch (error) { report(T("export.copyFailed", { error: describe(error) })); }
  };
  // LaTeX code: the picture for a paper, or a complete file.
  let texKind = "picture";
  const texSource = () => (texKind === "picture" ? latex.generateSnippet : latex.generateTex)(editor.getState().diagram);
  function showTex(kind = texKind) {
    texKind = kind;
    for (const item of document.querySelectorAll("[data-tex]")) item.setAttribute("aria-pressed", String(item.dataset.tex === kind));
    byId("tex-code").textContent = texSource();
    put(byId("tex-note"), T("export." + kind + ".note"));
    put(byId("tex-done"), "");
  }
  // The lesson leaves the code open while the diagram changes.
  let texOf;
  editor.subscribe(({ diagram }) => {
    if (!byId("tex").open || diagram === texOf) return;
    texOf = diagram;
    byId("tex-code").textContent = diagram.vertices.length || diagram.notes?.length ? texSource() : "";
  });
  for (const item of document.querySelectorAll("[data-tex]")) item.onclick = () => showTex(item.dataset.tex);
  byId("show-tex").onclick = () => { if (isEmpty()) return; showTex(); byId("tex").showModal(); };
  byId("copy-tex").onclick = async () => {
    try { await FeynmanDrawingBoard.copyText(texSource()); put(byId("tex-done"), T("export.copied")); }
    catch (error) { put(byId("tex-done"), T("export.copyFailed", { error: describe(error) })); }
  };
  byId("save-tex").onclick = async () => put(byId("tex-done"), T("export.done", { file: download(await adapter.exportDiagram(editor.getState().diagram, "tex")) }));

  // ---- Keyboard. Everything here also has a button. ----
  // The frame around the diagram shows only when Tab brought the focus there.
  document.addEventListener("keydown", event => { if (event.key === "Tab") canvas.dataset.tab = ""; }, true);
  document.addEventListener("pointerdown", () => { delete canvas.dataset.tab; }, true);
  const typing = target => /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName) && !/^(checkbox|range)$/.test(target.type);
  document.addEventListener("keydown", event => {
    if (composing(event) || $("dialog:modal")) return;
    const { key } = event, mod = event.metaKey || event.ctrlKey, letter = key.toLowerCase();
    if (mod && letter === "s") { event.preventDefault(); document.activeElement?.blur?.(); byId("save-btn").click(); return; }
    if (key === "Escape") {
      // The lesson closes itself, and shows the LaTeX code beside the diagram.
      if (event.target.closest?.("#lesson")) return;
      if (byId("tex").open) return byId("tex").close();
      if (menus.some(menu => menu.open)) return closeMenus();
      if (typing(event.target)) return event.target.blur();
      // First the selection, so that the panel shows the next line again; then the tool.
      if (!editor.cancel()) editor.getState().tool === "select" || editor.getState().selected.length ? editor.select(null) : editor.setTool("select");
      return;
    }
    if (typing(event.target)) return;
    if (mod) {
      const action = { z: () => event.shiftKey ? editor.redo() : editor.undo(), y: editor.redo, c: editor.copy, x: () => editor.copy() && editor.deleteSelection(), v: editor.paste, d: editor.duplicate, a: () => { editor.selectAll(); return true; }, 0: () => { fit(); return true; } }[letter];
      // Text selected elsewhere on the page is copied as usual.
      if (action && !(letter === "c" && String(getSelection()))) { action(); event.preventDefault(); }
      return;
    }
    if (event.target.closest?.("button, summary, [role=region], input") && (key === " " || key === "Enter" || key.startsWith("Arrow"))) return;
    const step = event.altKey ? 1 : 15, arrows = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (arrows[key]) { if (editor.nudge(...arrows[key])) event.preventDefault(); return; }
    if (key === "Delete" || key === "Backspace") { if (editor.deleteSelection()) event.preventDefault(); return; }
    if (key === " ") { spaceHeld = true; canvas.dataset.cursor = "grab"; event.preventDefault(); return; }
    // Typing with one thing selected goes to its name.
    if (key.length === 1 && !event.altKey && (editor.getState().selection || editor.getState().tool === "line")) {
      typeName();
    }
  });
  const releaseSpace = () => { if (spaceHeld) { spaceHeld = false; render(editor.getState()); } };
  addEventListener("blur", releaseSpace);
  document.addEventListener("keyup", event => { if (event.key === " ") releaseSpace(); });

  editor.subscribe(render);
  I18N.onChange(() => render(editor.getState()));
  render(editor.getState());
  fit();
  void checkCapabilities();
  // Names are drawn again once their font is ready.
  document.fonts?.load?.("21px " + mathtext.family).then(draw, () => {});

  // ---- The lesson uses example 01. Every step can be undone, so the diagram on screen is never lost. ----
  function lesson(change) {
    return () => {
      const { diagram } = editor.getState();
      if (!diagram.edges.some(edge => edge.id === "exchange") || !diagram.vertices.some(v => v.id === "left")) open(FeynmanDrawingBoard.examples[0].open());
      closeCalculation();
      byId("tex").close();
      editor.setTool("select");
      change();
    };
  }
  const exchange = id => editor.updateEdge("exchange", { particle: { kind: "preset", id } });
  const photon = () => {
    if (editor.getState().diagram.edges.find(edge => edge.id === "exchange").particle?.id !== "virtual-photon") exchange("virtual-photon");
  };
  Lesson.mount({ button: byId("lesson-button"), steps: 5, open: false, actions: {
    1: lesson(() => editor.select(null)),
    2: lesson(() => editor.updateVertex("left", { x: 210, y: 243 })),
    3: lesson(() => exchange("virtual-z")),
    4: lesson(() => { photon(); byId("calc-area").hidden = false; editor.select(null); FeynmanDrawingBoard.showCrossSection(); }),
    5: lesson(() => { photon(); editor.select(null); showTex("picture"); byId("tex").show(); })
  } });

  Object.assign(FeynmanDrawingBoard, { editor, exportAdapter: adapter, fitDiagram: fit });
})();
