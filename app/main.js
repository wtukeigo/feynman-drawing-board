(() => {
  "use strict";

  const {
    model,
    particles,
    exportContract,
    latex,
    createExportAdapter,
    drawPreview,
    viewport,
    createSampleDiagram,
    createEditor
  } = globalThis.FeynmanDrawingBoard;

  const preset = (id) => ({ kind: "preset", id });
  const lineKindDescriptions = Object.freeze(Object.fromEntries(
    Object.keys(model.lineKinds).map((kind) => [kind, T("kind." + kind)])));

  function createParticlePicker(select, includeNone = false) {
    const category = document.getElementById(select.id + "-category");
    const label = document.querySelector(`label[for="${select.id}"]`);
    for (const [id, name] of Object.entries(particles.groups)) {
      category.append(option(name, id));
    }
    category.append(option(T("group.custom"), "custom"));

    function showGroup(group) {
      category.value = group;
      select.replaceChildren();
      const custom = group === "custom";
      select.hidden = label.hidden = custom;
      if (custom) {
        select.append(option(T("group.custom"), "custom"));
        return;
      }
      for (const particle of particles.definitions.filter(item => item.group === group)) {
        select.append(new Option(particle.displayName + (particle.subscript ?? ""), particle.id));
      }
      if (includeNone) select.append(option(T("particle.none"), ""));
    }

    category.addEventListener("change", () => {
      showGroup(category.value);
      select.dispatchEvent(new Event("change"));
    });
    showGroup(category.value);
    document.getElementById(select.id + "-search").onclick = () => {
      FeynmanDrawingBoard.searchParticle(particle => {
        showGroup(particle.group);
        select.value = particle.id;
        select.dispatchEvent(new Event("change"));
      });
    };
    return function syncParticle(value) {
      const group = value === "custom" ? "custom" : particles.get(value)?.group;
      if (group && group !== category.value) showGroup(group);
      if (!value && category.value === "custom") showGroup("leptons");
      select.value = value;
    };
  }

  function populateBendSelect(select, loop = false) {
    const choices = loop
      ? [[1, "bend.up"], [-1, "bend.down"]]
      : [[0, "bend.straight"], [-1, "bend.left"], [1, "bend.right"], [-2, "bend.left2"], [2, "bend.right2"]];
    select.replaceChildren(...choices.map(([value, key]) => option(T(key), String(value))));
  }

  function populateLineKindSelect(select) {
    select.replaceChildren();
    select.append(option(T("line.auto"), ""));
    for (const [key, label] of Object.entries(lineKindDescriptions)) {
      select.append(option(label, key));
    }
  }

  function renderLatexCell(element, latexMath) {
    if (latexMath === null) {
      put(element, T("latex.asText"));
    } else {
      delete element.dataset.put;
      const code = document.createElement("code");
      code.textContent = latexMath;
      element.replaceChildren(code);
    }
  }

  function isTextEditingTarget(target) {
    if (!target || typeof target.tagName !== "string") return false;
    const tag = target.tagName.toUpperCase();
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(target.isContentEditable);
  }

  const editor = createEditor(createSampleDiagram());

  const canvas = document.querySelector("#diagram-preview");
  const titleInput = document.querySelector("#diagram-title-input");
  const titleHeading = document.querySelector("#diagram-title");
  const clearBtn = document.querySelector("#clear-btn");
  const tidyBtn = document.querySelector("#tidy-btn");
  const undoBtn = document.querySelector("#undo-btn");
  const redoBtn = document.querySelector("#redo-btn");
  const deleteBtn = document.querySelector("#delete-btn");
  const snapToggle = document.querySelector("#snap-toggle");
  const toolButtons = [...document.querySelectorAll(".tool-btn")];
  const statusMessage = document.querySelector("#status-message");
  const exportStatus = document.querySelector("#export-status");
  const exportFormatSelect = document.querySelector("#export-format");
  const exportBtn = document.querySelector("#export-btn");
  const exportRefreshBtn = document.querySelector("#export-refresh-btn");
  const exportCapabilityNote = document.querySelector("#export-capability-note");
  const exportFeedback = document.querySelector("#export-feedback");
  const exportErrorBox = document.querySelector("#export-error");
  const exportErrorTitle = document.querySelector("#export-error-title");
  const exportErrorMessage = document.querySelector("#export-error-message");
  const exportErrorDetails = document.querySelector("#export-error-details");
  const exportErrorClose = document.querySelector("#export-error-close");
  const latexPreviewCode = document.querySelector("#latex-preview-code");
  const copyTexBtn = document.querySelector("#copy-tex-btn");

  const draftPanel = document.querySelector("#draft-panel");
  const draftPicker = document.querySelector("#particle-picker");
  const draftCustomField = document.querySelector("#custom-field");
  const draftCustomInput = document.querySelector("#custom-particle");
  const draftBendSelect = document.querySelector("#draft-bend");
  const edgeBendSelect = document.querySelector("#edge-bend");
  const addLoopBtn = document.querySelector("#add-loop-btn");
  const draftLineKind = document.querySelector("#draft-line-kind");
  const draftSwatch = document.querySelector("#draft-line-swatch");
  const draftName = document.querySelector("#particle-name");
  const draftLatex = document.querySelector("#particle-latex");
  const draftLineName = document.querySelector("#particle-line");

  const edgePanel = document.querySelector("#edge-panel");
  const edgeIdBadge = document.querySelector("#edge-id-badge");
  const edgePicker = document.querySelector("#edge-particle-picker");
  const edgeCustomField = document.querySelector("#edge-custom-field");
  const edgeCustomInput = document.querySelector("#edge-custom-particle");
  const edgeSide = document.querySelector("#edge-label-side");
  const vertexSide = document.querySelector("#vertex-label-side");
  const edgeLineKind = document.querySelector("#edge-line-kind");
  const edgeLabelMode = document.querySelector("#edge-label-mode");
  const edgeLabelTextField = document.querySelector("#edge-label-text-field");
  const edgeLabelText = document.querySelector("#edge-label-text");
  const edgeSwatch = document.querySelector("#edge-line-swatch");
  const edgeLengthText = document.querySelector("#edge-length");
  const edgeLatex = document.querySelector("#edge-latex");
  const edgeReverseBtn = document.querySelector("#edge-reverse-btn");
  const edgeDeleteBtn = document.querySelector("#edge-delete-btn");

  const vertexPanel = document.querySelector("#vertex-panel");
  const vertexIdBadge = document.querySelector("#vertex-id-badge");
  const vertexXInput = document.querySelector("#vertex-x");
  const vertexYInput = document.querySelector("#vertex-y");
  const vertexMarkerSelect = document.querySelector("#vertex-marker");
  const vertexLabelMode = document.querySelector("#vertex-label-mode");
  const vertexParticleField = document.querySelector("#vertex-particle-field");
  const vertexPicker = document.querySelector("#vertex-particle-picker");
  const vertexCustomField = document.querySelector("#vertex-custom-field");
  const vertexCustomInput = document.querySelector("#vertex-custom-particle");
  const vertexLabelTextField = document.querySelector("#vertex-label-text-field");
  const vertexLabelText = document.querySelector("#vertex-label-text");
  for (const input of [draftCustomInput, edgeCustomInput, vertexCustomInput, edgeLabelText, vertexLabelText]) {
    const controls = document.createElement("div");
    controls.className = "tool-group";
    for (const [symbol, title] of [["^", "superscript"], ["_", "subscript"]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn";
      put(button, T(title));
      button.onmousedown = event => event.preventDefault();
      button.onclick = () => {
        const start = input.selectionStart;
        const end = input.selectionEnd;
        const selected = input.value.slice(start, end);
        input.focus();
        input.setRangeText(symbol + "{" + selected + "}", start, end, "end");
        if (!selected) input.setSelectionRange(start + 2, start + 2);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      };
      controls.append(button);
    }
    input.after(controls);
  }
  const vertexConnections = document.querySelector("#vertex-connections");
  const vertexDeleteBtn = document.querySelector("#vertex-delete-btn");

  const legendList = document.querySelector("#line-legend-list");
  const legendEntries = [];

  const syncDraftParticle = createParticlePicker(draftPicker, true);
  const syncEdgeParticle = createParticlePicker(edgePicker, true);
  const syncVertexParticle = createParticlePicker(vertexPicker, true);
  populateBendSelect(draftBendSelect);
  populateLineKindSelect(draftLineKind);
  populateLineKindSelect(edgeLineKind);

  for (const [kind, label] of Object.entries(lineKindDescriptions)) {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "legend-item";
    button.dataset.lineKind = kind;

    const text = document.createElement("span");
    put(text, label);
    const swatch = document.createElement("canvas");
    swatch.className = "legend-swatch";
    swatch.width = 72;
    swatch.height = 22;
    swatch.setAttribute("aria-hidden", "true");

    button.append(text, swatch);
    button.addEventListener("click", () => {
      const state = editor.getState();
      if (state.selection?.kind === "edge") {
        editor.updateEdge(state.selection.id, { lineKind: kind });
      } else {
        editor.setDraftLineKind(kind);
      }
    });
    li.append(button);
    legendList.append(li);
    legendEntries.push({ kind, button, swatch });
  }

  let syncingForm = false;

  function drawAllSwatches(state) {
    for (const entry of legendEntries) {
      viewport.drawLineSwatch(entry.swatch, entry.kind);
    }
    const draftSpec = {};
    if (state.draftParticle) {
      if (state.draftParticle.kind === "preset") draftSpec.particle = state.draftParticle;
      else if (state.draftParticle.name.trim()) draftSpec.particle = state.draftParticle;
    }
    if (state.draftLineKind) draftSpec.lineKind = state.draftLineKind;
    const resolvedDraft = model.resolveEdgeStyle(draftSpec);
    viewport.drawLineSwatch(draftSwatch, resolvedDraft.lineKind);

    if (state.selection?.kind === "edge") {
      const edge = state.diagram.edges.find((item) => item.id === state.selection.id);
      if (edge) {
        const resolvedEdge = model.resolveEdgeStyle(edge);
        viewport.drawLineSwatch(edgeSwatch, resolvedEdge.lineKind);
      }
    }
  }

  function updateCursor(state) {
    if (state.isDragging) {
      canvas.dataset.cursor = "grabbing";
    } else if (state.tool === "add-vertex" || state.tool === "add-edge") {
      canvas.dataset.cursor = "crosshair";
    } else if (state.hover?.kind === "vertex" || state.hover?.kind === "endpoint") {
      canvas.dataset.cursor = "grab";
    } else if (state.hover?.kind === "edge") {
      canvas.dataset.cursor = "pointer";
    } else {
      canvas.dataset.cursor = "default";
    }
  }

  function buildStatusText(state) {
    if (state.mergeTarget) return T("status.merge", { id: state.mergeTarget });
    if (state.isDrawingEdge) {
      const { fromPoint, toPoint } = state.draftEdge;
      return T("status.drawing", { length: Math.hypot(toPoint.x - fromPoint.x, toPoint.y - fromPoint.y).toFixed(0) });
    }
    if (state.selection?.kind === "vertex") {
      const vertex = state.diagram.vertices.find((v) => v.id === state.selection.id);
      if (vertex) {
        const { id, x, y } = vertex;
        const connected = state.diagram.edges.filter((e) => e.from === id || e.to === id);
        const lengths = connected.map((e) => `${Math.round(model.edgeLength(state.diagram, e))}px`).join(" / ");
        return T(connected.length ? "status.vertexLines" : "status.vertex", { id, x, y, n: connected.length, lengths });
      }
    }
    if (state.selection?.kind === "edge") {
      const edge = state.diagram.edges.find((e) => e.id === state.selection.id);
      if (edge) return T("status.edge", { id: edge.id, length: model.edgeLength(state.diagram, edge).toFixed(1) });
    }
    if (state.tool === "add-vertex") return T("status.addVertex");
    if (state.tool === "add-edge") return T("status.addEdge");
    return T("status.idle");
  }

  function renderDraftInspector(state) {
    const particle = state.draftParticle;
    const isCustom = particle?.kind === "custom";
    syncDraftParticle(isCustom ? "custom" : (particle?.id ?? ""));
    draftCustomField.hidden = !isCustom;
    if (isCustom && document.activeElement !== draftCustomInput) {
      draftCustomInput.value = particle.name;
    }
    draftBendSelect.value = String(state.draftBend);
    draftLineKind.value = state.draftLineKind ?? "";

    const styleInput = {};
    if (isCustom) {
      const trimmed = particle.name.trim();
      if (trimmed) styleInput.particle = { kind: "custom", name: trimmed };
    } else if (particle) {
      styleInput.particle = particle;
    }
    if (state.draftLineKind) styleInput.lineKind = state.draftLineKind;

    const resolved = model.resolveEdgeStyle(styleInput);
    draftName.textContent = resolved.label ? resolved.label.displayText : "—";
    if (resolved.label?.latexMath === null) {
      draftName.replaceChildren();
      for (const part of model.labelParts(resolved.label.displayText)) {
        draftName.append(part.text);
        for (const tag of ["sub", "sup"]) {
          if (!part[tag]) continue;
          const script = document.createElement(tag);
          script.textContent = part[tag];
          draftName.append(script);
        }
      }
    }
    if (resolved.label?.subscript) {
      const subscript = document.createElement("sub");
      subscript.textContent = resolved.label.subscript;
      draftName.append(subscript);
    }
    renderLatexCell(draftLatex, resolved.label ? resolved.label.latexMath : null);
    put(draftLineName, lineKindDescriptions[resolved.lineKind]);
  }

  function renderEdgeInspector(state, edge) {
    edgeIdBadge.textContent = edge.id;
    const particle = edge.particle;
    if (!particle) {
      syncEdgeParticle("");
      edgeCustomField.hidden = true;
      edgeCustomInput.value = "";
    } else if (particle.kind === "custom") {
      syncEdgeParticle("custom");
      edgeCustomField.hidden = false;
      if (document.activeElement !== edgeCustomInput) {
        edgeCustomInput.value = particle.name;
      }
    } else {
      syncEdgeParticle(particle.id);
      edgeCustomField.hidden = true;
      edgeCustomInput.value = "";
    }

    edgeSide.value = edge.labelSide ?? "auto";
    const loop = edge.from === edge.to;
    if (edgeBendSelect.dataset.loop !== String(loop)) {
      populateBendSelect(edgeBendSelect, loop);
      edgeBendSelect.dataset.loop = String(loop);
    }
    edgeBendSelect.value = String(loop ? (edge.bend < 0 ? -1 : 1) : edge.bend ?? 0);
    edgeLineKind.value = edge.lineKind ?? "";

    if (edge.label === null) {
      edgeLabelMode.value = "hidden";
      edgeLabelTextField.hidden = true;
      edgeLabelText.value = "";
    } else if (edge.label?.kind === "text") {
      edgeLabelMode.value = "text";
      edgeLabelTextField.hidden = false;
      if (document.activeElement !== edgeLabelText) {
        edgeLabelText.value = edge.label.text;
      }
    } else {
      edgeLabelMode.value = "auto";
      edgeLabelTextField.hidden = true;
      edgeLabelText.value = "";
    }

    const style = model.resolveEdgeStyle(edge);
    edgeLengthText.textContent = `${model.edgeLength(state.diagram, edge).toFixed(1)} px`;
    renderLatexCell(edgeLatex, style.label ? style.label.latexMath : null);
  }

  function renderVertexInspector(state, vertex) {
    vertexIdBadge.textContent = vertex.id;
    if (document.activeElement !== vertexXInput) vertexXInput.value = String(vertex.x);
    if (document.activeElement !== vertexYInput) vertexYInput.value = String(vertex.y);
    vertexSide.value = vertex.labelSide ?? "auto";
    vertexMarkerSelect.value = vertex.marker;

    if (!vertex.label) {
      vertexLabelMode.value = "none";
      vertexParticleField.hidden = true;
      vertexCustomField.hidden = true;
      vertexLabelTextField.hidden = true;
      vertexCustomInput.value = "";
      vertexLabelText.value = "";
    } else if (vertex.label.kind === "particle") {
      vertexLabelMode.value = "particle";
      vertexParticleField.hidden = false;
      vertexLabelTextField.hidden = true;
      vertexLabelText.value = "";
      if (vertex.label.particle.kind === "custom") {
        syncVertexParticle("custom");
        vertexCustomField.hidden = false;
        if (document.activeElement !== vertexCustomInput) {
          vertexCustomInput.value = vertex.label.particle.name;
        }
      } else {
        syncVertexParticle(vertex.label.particle.id);
        vertexCustomField.hidden = true;
        vertexCustomInput.value = "";
      }
    } else {
      vertexLabelMode.value = "text";
      vertexParticleField.hidden = true;
      vertexCustomField.hidden = true;
      vertexLabelTextField.hidden = false;
      vertexCustomInput.value = "";
      if (document.activeElement !== vertexLabelText) {
        vertexLabelText.value = vertex.label.text;
      }
    }

    const connected = state.diagram.edges.filter((e) => e.from === vertex.id || e.to === vertex.id);
    if (!connected.length) {
      put(vertexConnections, T("vertex.noLabel"));
    } else {
      put(vertexConnections, T("vertex.linesList", { n: connected.length,
        list: connected.map((e) => `${e.id}: ${model.edgeLength(state.diagram, e).toFixed(0)}px`).join(", ") }));
    }
  }

  function render(state) {
    syncingForm = true;
    try {
      if (document.activeElement !== titleInput) {
        titleInput.value = state.diagram.title;
      }
      titleHeading.textContent = state.diagram.title;
      for (const btn of toolButtons) {
        btn.setAttribute("aria-pressed", String(btn.dataset.tool === state.tool));
      }
      tidyBtn.disabled = state.diagram.vertices.length < 2;
      undoBtn.disabled = !state.canUndo;
      redoBtn.disabled = !state.canRedo;
      deleteBtn.disabled = !state.selection;
      snapToggle.checked = state.snapToGrid;

      const selectedEdge = state.selection?.kind === "edge"
        ? state.diagram.edges.find((item) => item.id === state.selection.id) ?? null
        : null;
      const selectedVertex = state.selection?.kind === "vertex"
        ? state.diagram.vertices.find((item) => item.id === state.selection.id) ?? null
        : null;

      draftPanel.hidden = Boolean(selectedEdge || selectedVertex);
      edgePanel.hidden = !selectedEdge;
      vertexPanel.hidden = !selectedVertex;

      if (selectedEdge) {
        renderEdgeInspector(state, selectedEdge);
      } else if (selectedVertex) {
        renderVertexInspector(state, selectedVertex);
      } else {
        renderDraftInspector(state);
      }

      const activeLineKind = selectedEdge
        ? model.resolveEdgeStyle(selectedEdge).lineKind
        : model.resolveEdgeStyle({
            ...(state.draftParticle && (state.draftParticle.kind === "preset" || state.draftParticle.name.trim())
              ? { particle: state.draftParticle }
              : {}),
            ...(state.draftLineKind ? { lineKind: state.draftLineKind } : {})
          }).lineKind;

      for (const entry of legendEntries) {
        entry.button.setAttribute("aria-current", String(entry.kind === activeLineKind));
      }

      put(statusMessage, buildStatusText(state));
      updateCursor(state);

      drawPreview(canvas, state.diagram, {
        selection: state.selection,
        hover: state.hover,
        draftEdge: state.draftEdge,
        mergeTarget: state.mergeTarget,
        showHandles: true
      });
      drawAllSwatches(state);
      updateLatexPreview(state.diagram);
    } finally {
      syncingForm = false;
    }
  }

  function updateLatexPreview(diagram) {
    if (!latexPreviewCode) return;
    try {
      delete latexPreviewCode.dataset.put;
      latexPreviewCode.textContent = latex.generateTex(diagram);
    } catch (error) {
      const text = describe(error);
      put(latexPreviewCode, text.ja ? { ja: "% " + text.ja, en: "% " + text.en } : "% " + text);
    }
  }

  editor.subscribe(render);
  FeynmanDrawingBoard.setupAmplitude(editor);
  FeynmanDrawingBoard.setupCalculator(editor, canvas);

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    const point = viewport.clientToDiagram(canvas, event.clientX, event.clientY);
    const result = editor.pointerDown(point, event.pointerId ?? 0, { shiftKey: event.shiftKey });
    if (result.capture) {
      canvas.setPointerCapture?.(event.pointerId);
    }
  });

  canvas.addEventListener("pointermove", (event) => {
    const point = viewport.clientToDiagram(canvas, event.clientX, event.clientY);
    editor.pointerMove(point, event.pointerId ?? 0, { shiftKey: event.shiftKey });
  });

  canvas.addEventListener("pointerup", (event) => {
    const point = viewport.clientToDiagram(canvas, event.clientX, event.clientY);
    editor.pointerUp(point, event.pointerId ?? 0, { shiftKey: event.shiftKey });
    if (canvas.hasPointerCapture?.(event.pointerId)) {
      canvas.releasePointerCapture?.(event.pointerId);
    }
  });

  canvas.addEventListener("pointercancel", (event) => {
    editor.cancelInteraction();
    if (canvas.hasPointerCapture?.(event.pointerId)) {
      canvas.releasePointerCapture?.(event.pointerId);
    }
  });

  canvas.addEventListener("pointerleave", () => {
    editor.pointerLeave();
  });

  canvas.addEventListener("dblclick", (event) => {
    const point = viewport.clientToDiagram(canvas, event.clientX, event.clientY);
    editor.doubleClick(point, { shiftKey: event.shiftKey });
  });

  titleInput.addEventListener("change", () => {
    if (syncingForm) return;
    const trimmed = titleInput.value.trim();
    if (trimmed) {
      editor.setTitle(trimmed);
    } else {
      titleInput.value = editor.getState().diagram.title;
    }
  });

  for (const btn of toolButtons) {
    btn.addEventListener("click", () => editor.setTool(btn.dataset.tool));
  }

  tidyBtn.addEventListener("click", () => {
    const ok = editor.tidyLayout(document.querySelector("#tidy-mode").value);
    if (ok === false) report(T("tidy.failed"));
  });
  for (const [selector, kind] of [[edgeSide, "edge"], [vertexSide, "vertex"]]) {
    selector.addEventListener("change", () => {
      const { selection } = editor.getState();
      if (selection?.kind !== kind) return;
      const patch = { labelSide: selector.value === "auto" ? undefined : selector.value };
      if (kind === "edge") editor.updateEdge(selection.id, patch);
      else editor.updateVertex(selection.id, patch);
    });
  }

  const library = globalThis.FeynmanDrawingBoard.library;
  const shelf = document.querySelector("#library");
  const shelfButton = document.querySelector("#library-btn");
  const saveButton = document.querySelector("#save-btn");
  function report(message) {
    const notice = document.querySelector("#library-message");
    put(notice, message);
    notice.hidden = false;
  }
  async function refreshShelf() {
    const entries = await library.list();
    entries.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
    shelf.replaceChildren();
    if (!entries.length) shelf.append(put(document.createElement("span"), T("saved.none")));
    for (const { id, title, savedAt } of entries) {
      const button = document.createElement("button");
      button.className = "btn";
      put(button, stamp(title, savedAt));
      button.addEventListener("click", async () => {
        try {
          const record = await library.read(id);
          editor.replaceDiagram(record.diagram);
          report(T("saved.opened", { title }));
        } catch (error) { report(T("saved.openFailed", { error: describe(error) })); }
      });
      shelf.append(button);
    }
  }
  saveButton.addEventListener("click", async () => {
    saveButton.disabled = true;
    try {
      const { diagram } = editor.getState();
      await library.save(diagram);
      report(T("saved.done", { title: diagram.title }));
      if (!shelf.hidden) await refreshShelf();
    } catch (error) { report(T("saved.failed", { error: describe(error) })); }
    finally { saveButton.disabled = false; }
  });
  shelfButton.addEventListener("click", async () => {
    shelf.hidden = !shelf.hidden;
    shelfButton.setAttribute("aria-expanded", String(!shelf.hidden));
    if (!shelf.hidden) {
      try { await refreshShelf(); } catch (error) { report(T("saved.listFailed", { error: describe(error) })); }
    }
  });
  undoBtn.addEventListener("click", () => editor.undo());
  redoBtn.addEventListener("click", () => editor.redo());
  deleteBtn.addEventListener("click", () => editor.deleteSelection());
  snapToggle.addEventListener("change", () => editor.setSnapToGrid(snapToggle.checked));

  FeynmanDrawingBoard.setupWorkspace(editor, report, triggerDownload);

  clearBtn.addEventListener("click", () => {
    editor.replaceDiagram(model.createDiagram(), { recordHistory: true });
  });

  function applyDraftParticleFromControls() {
    if (syncingForm) return;
    if (draftPicker.value === "custom") {
      draftCustomField.hidden = false;
      editor.setDraftParticle({ kind: "custom", name: draftCustomInput.value });
    } else {
      draftCustomField.hidden = true;
      editor.setDraftParticle(draftPicker.value ? preset(draftPicker.value) : null);
    }
  }

  draftPicker.addEventListener("change", () => {
    applyDraftParticleFromControls();
    if (draftPicker.value === "custom") draftCustomInput.focus?.();
  });
  draftCustomInput.addEventListener("input", applyDraftParticleFromControls);
  draftLineKind.addEventListener("change", () => {
    if (syncingForm) return;
    editor.setDraftLineKind(draftLineKind.value || null);
  });

  function applyEdgeParticleFromControls(resetStyle = false) {
    if (syncingForm) return;
    const state = editor.getState();
    if (state.selection?.kind !== "edge") return;
    if (edgePicker.value === "") {
      edgeCustomField.hidden = true;
      editor.updateEdge(state.selection.id, { particle: undefined, lineKind: undefined, label: undefined });
    } else if (edgePicker.value === "custom") {
      edgeCustomField.hidden = false;
      const trimmed = edgeCustomInput.value.trim();
      if (trimmed) {
        editor.updateEdge(state.selection.id, {
          particle: { kind: "custom", name: trimmed }, ...(resetStyle === true ? { lineKind: undefined } : {})
        });
      }
    } else {
      edgeCustomField.hidden = true;
      editor.updateEdge(state.selection.id, { particle: preset(edgePicker.value), lineKind: undefined });
    }
  }

  edgePicker.addEventListener("change", () => {
    if (syncingForm) return;
    if (edgePicker.value === "custom") {
      edgeCustomField.hidden = false;
      if (!edgeCustomInput.value.trim()) {
        edgeCustomInput.value = "X";
      }
      applyEdgeParticleFromControls(true);
      edgeCustomInput.focus?.();
      return;
    }
    applyEdgeParticleFromControls(true);
  });

  edgeCustomInput.addEventListener("input", applyEdgeParticleFromControls);

  edgeLineKind.addEventListener("change", () => {
    if (syncingForm) return;
    const state = editor.getState();
    if (state.selection?.kind !== "edge") return;
    editor.updateEdge(state.selection.id, { lineKind: edgeLineKind.value || undefined });
  });

  edgeLabelMode.addEventListener("change", () => {
    if (syncingForm) return;
    const state = editor.getState();
    if (state.selection?.kind !== "edge") return;
    if (edgeLabelMode.value === "auto") {
      edgeLabelTextField.hidden = true;
      editor.updateEdge(state.selection.id, { label: undefined });
    } else if (edgeLabelMode.value === "hidden") {
      edgeLabelTextField.hidden = true;
      editor.updateEdge(state.selection.id, { label: null });
    } else {
      edgeLabelTextField.hidden = false;
      const fallback = edgeLabelText.value.trim() || "p";
      edgeLabelText.value = fallback;
      editor.updateEdge(state.selection.id, { label: { kind: "text", text: fallback } });
      edgeLabelText.focus?.();
    }
  });

  edgeLabelText.addEventListener("input", () => {
    if (syncingForm) return;
    const state = editor.getState();
    if (state.selection?.kind !== "edge") return;
    const trimmed = edgeLabelText.value.trim();
    if (trimmed) {
      editor.updateEdge(state.selection.id, { label: { kind: "text", text: trimmed } });
    }
  });

  draftBendSelect.addEventListener("change", () => editor.setDraftBend(Number(draftBendSelect.value)));
  edgeBendSelect.addEventListener("change", () => {
    const { selection } = editor.getState();
    if (selection?.kind === "edge") editor.updateEdge(selection.id, { bend: Number(edgeBendSelect.value) });
  });
  addLoopBtn.addEventListener("click", () => {
    const { selection } = editor.getState();
    if (selection?.kind === "vertex") editor.addLoop(selection.id);
  });
  edgeReverseBtn.addEventListener("click", () => editor.reverseSelectedEdge());
  edgeDeleteBtn.addEventListener("click", () => editor.deleteSelection());

  function applyVertexCoords() {
    if (syncingForm) return;
    const state = editor.getState();
    if (state.selection?.kind !== "vertex") return;
    const x = Number(vertexXInput.value);
    const y = Number(vertexYInput.value);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const clamped = viewport.clampPoint({ x, y });
    editor.updateVertex(state.selection.id, { x: clamped.x, y: clamped.y });
  }

  vertexXInput.addEventListener("change", applyVertexCoords);
  vertexYInput.addEventListener("change", applyVertexCoords);

  vertexMarkerSelect.addEventListener("change", () => {
    if (syncingForm) return;
    const state = editor.getState();
    if (state.selection?.kind !== "vertex") return;
    editor.updateVertex(state.selection.id, { marker: vertexMarkerSelect.value });
  });

  function applyVertexLabel() {
    if (syncingForm) return;
    const state = editor.getState();
    if (state.selection?.kind !== "vertex") return;
    const mode = vertexLabelMode.value;
    if (mode === "none") {
      editor.updateVertex(state.selection.id, { label: undefined });
    } else if (mode === "particle") {
      if (vertexPicker.value === "custom") {
        const trimmed = vertexCustomInput.value.trim();
        if (trimmed) {
          editor.updateVertex(state.selection.id, {
            label: { kind: "particle", particle: { kind: "custom", name: trimmed } }
          });
        }
      } else {
        const particleId = vertexPicker.value || particles.definitions[0].id;
        syncVertexParticle(particleId);
        editor.updateVertex(state.selection.id, {
          label: { kind: "particle", particle: preset(particleId) }
        });
      }
    } else if (mode === "text") {
      const trimmed = vertexLabelText.value.trim();
      if (trimmed) {
        editor.updateVertex(state.selection.id, { label: { kind: "text", text: trimmed } });
      }
    }
  }

  vertexLabelMode.addEventListener("change", () => {
    if (syncingForm) return;
    const mode = vertexLabelMode.value;
    vertexParticleField.hidden = mode !== "particle";
    vertexCustomField.hidden = !(mode === "particle" && vertexPicker.value === "custom");
    vertexLabelTextField.hidden = mode !== "text";
    if (mode === "text" && !vertexLabelText.value.trim()) {
      vertexLabelText.value = "A";
    }
    if (mode === "particle" && vertexPicker.value === "custom" && !vertexCustomInput.value.trim()) {
      vertexCustomInput.value = "X";
    }
    applyVertexLabel();
  });

  vertexPicker.addEventListener("change", () => {
    if (!vertexPicker.value && editor.getState().selection?.kind === "vertex") {
      editor.updateVertex(editor.getState().selection.id, { label: undefined });
      return;
    }
    if (syncingForm) return;
    vertexCustomField.hidden = vertexPicker.value !== "custom";
    if (vertexPicker.value === "custom" && !vertexCustomInput.value.trim()) {
      vertexCustomInput.value = "X";
    }
    applyVertexLabel();
    if (vertexPicker.value === "custom") vertexCustomInput.focus?.();
  });

  vertexCustomInput.addEventListener("input", applyVertexLabel);
  vertexLabelText.addEventListener("input", applyVertexLabel);
  vertexDeleteBtn.addEventListener("click", () => editor.deleteSelection());

  document.addEventListener("keydown", (event) => {
    if (document.querySelector("dialog[open]") || event.isComposing) return;
    const key = event.key;
    if ((event.metaKey || event.ctrlKey) && key.toLowerCase() === "s") {
      event.preventDefault();
      if (document.activeElement === titleInput) titleInput.blur();
      saveButton.click();
      return;
    }
    if (key === "Escape") {
      if (editor.cancelInteraction()) {
        event.preventDefault();
      } else if (!isTextEditingTarget(event.target)) {
        editor.select(null);
      }
      return;
    }

    if (isTextEditingTarget(event.target)) return;

    const mod = event.metaKey || event.ctrlKey;
    if (mod && key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) editor.redo();
      else editor.undo();
      return;
    }
    if (mod && key.toLowerCase() === "y") {
      event.preventDefault();
      editor.redo();
      return;
    }
    if (key === "Delete" || key === "Backspace") {
      if (editor.deleteSelection()) event.preventDefault();
    }
  });

  if (typeof ResizeObserver === "function") {
    new ResizeObserver(() => render(editor.getState())).observe(canvas);
  }

  const exportAdapter = globalThis.FeynmanDrawingBoard.exportAdapter ?? createExportAdapter();
  let exportCapabilities = [];
  let isExporting = false;

  function clearExportAlerts() {
    exportErrorBox.hidden = true;
    put(exportErrorMessage, "");
    exportErrorDetails.textContent = "";
    exportErrorDetails.hidden = true;
    exportFeedback.hidden = true;
    put(exportFeedback, "");
  }

  function showExportError(title, message, details = "") {
    exportFeedback.hidden = true;
    put(exportFeedback, "");
    put(exportErrorTitle, title);
    put(exportErrorMessage, message);
    if (details && details.trim()) {
      exportErrorDetails.textContent = details.trim();
      exportErrorDetails.hidden = false;
    } else {
      exportErrorDetails.textContent = "";
      exportErrorDetails.hidden = true;
    }
    exportErrorBox.hidden = false;
  }

  function showExportSuccess(message) {
    exportErrorBox.hidden = true;
    put(exportFeedback, message);
    exportFeedback.hidden = false;
  }

  function updateSelectedFormatNote() {
    const selected = exportFormatSelect.value;
    const cap = exportCapabilities.find((item) => item.format === selected);
    if (!cap) {
      put(exportCapabilityNote, "");
      return;
    }
    if (cap.available) {
      put(exportCapabilityNote, cap.engine ? T("export.engine", { engine: cap.engine }) : T("export.ready"));
    } else {
      put(exportCapabilityNote, cap.reason || T("export.unavailable"));
    }
  }

  function renderExportCapabilities(capabilities) {
    exportCapabilities = capabilities;
    const previous = exportFormatSelect.value;
    exportFormatSelect.replaceChildren();
    for (const [format, spec] of Object.entries(exportContract.formats)) {
      const cap = capabilities.find((item) => item.format === format);
      exportFormatSelect.append(option(cap?.available ? spec.name : T("export.disabled", { name: spec.name }), format));
    }

    if (previous && Object.hasOwn(exportContract.formats, previous)) {
      exportFormatSelect.value = previous;
    } else {
      const firstAvailable = capabilities.find((item) => item.available);
      exportFormatSelect.value = firstAvailable ? firstAvailable.format : "tex";
    }

    const available = capabilities.filter((item) => item.available).map((item) => item.format.toUpperCase());
    put(exportStatus, available.length ? T("export.formats", { list: available.join(" / ") }) : T("export.noFormats"));
    updateSelectedFormatNote();
  }

  async function refreshExportCapabilities() {
    const capabilities = await exportAdapter.getCapabilities();
    renderExportCapabilities(capabilities);
    return capabilities;
  }

  function triggerDownload(file) {
    const filename = file.filename || `${latex.buildFileStem(editor.getState().diagram.title)}${file.extension}`;
    const blob = new Blob([file.bytes], { type: file.mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return filename;
  }

  async function runExport() {
    if (isExporting) return;
    clearExportAlerts();
    const format = exportFormatSelect.value;
    const { name } = exportContract.formats[format];
    isExporting = true;
    exportBtn.disabled = true;
    put(exportBtn, T("export.running"));
    try {
      const file = await exportAdapter.exportDiagram(editor.getState().diagram, format);
      const savedName = triggerDownload(file);
      showExportSuccess(T("export.done", { name, file: savedName }));
    } catch (error) {
      showExportError(T("export.failed", { name }), describe(error), error?.details || "");
    } finally {
      isExporting = false;
      exportBtn.disabled = false;
      put(exportBtn, T("export.run"));
    }
  }

  exportFormatSelect.addEventListener("change", () => {
    clearExportAlerts();
    updateSelectedFormatNote();
  });
  exportBtn.addEventListener("click", () => {
    void runExport();
  });
  exportRefreshBtn.addEventListener("click", () => {
    clearExportAlerts();
    void refreshExportCapabilities();
  });
  exportErrorClose.addEventListener("click", clearExportAlerts);

  copyTexBtn?.addEventListener("click", async () => {
    let source;
    try { source = latex.generateTex(editor.getState().diagram); }
    catch (error) { return showExportError(T("tex.check"), describe(error)); }
    try {
      await FeynmanDrawingBoard.copyText(source);
      showExportSuccess(T("export.copied"));
    } catch (error) { showExportError(T("export.copyFailed"), describe(error)); }
  });

  void refreshExportCapabilities();

  globalThis.FeynmanDrawingBoard.editor = editor;
  globalThis.FeynmanDrawingBoard.exportAdapter = exportAdapter;
  globalThis.FeynmanDrawingBoard.refreshExportCapabilities = refreshExportCapabilities;
  render(editor.getState());

  // The lesson uses example 01. Every step can be undone, so the diagram on screen is never lost.
  function lesson(change) {
    return () => {
      const { diagram } = editor.getState();
      if (!diagram.edges.some((edge) => edge.id === "exchange") || !diagram.vertices.some((v) => v.id === "left")) {
        editor.replaceDiagram(FeynmanDrawingBoard.examples[0].open());
      }
      document.querySelector("#calculator").open = false;
      editor.setTool("select");
      change();
    };
  }
  const exchange = (id) => editor.updateEdge("exchange", { particle: preset(id) });
  const photon = () => {
    const edge = editor.getState().diagram.edges.find((item) => item.id === "exchange");
    if (edge.particle?.id !== "virtual-photon") exchange("virtual-photon");
  };
  Lesson.mount({ button: document.querySelector("#lesson-button"), steps: 5, actions: {
    1: lesson(() => { editor.select(null); }),
    2: lesson(() => { editor.updateVertex("left", { x: 210, y: 243 }); editor.select({ kind: "vertex", id: "left" }); }),
    3: lesson(() => { exchange("virtual-z"); editor.select({ kind: "edge", id: "exchange" }); }),
    4: lesson(() => { photon(); editor.select(null); FeynmanDrawingBoard.showCrossSection(); }),
    5: lesson(() => {
      photon();
      exportFormatSelect.value = "tex";
      exportFormatSelect.dispatchEvent(new Event("change"));
      document.querySelector("#latex-preview-details").open = true;
      exportBtn.scrollIntoView({ block: "center" });
    })
  } });
})();
