(() => {
  const byId = id => document.getElementById(id);
  const { library, model, examples, drawPreview, physics } = FeynmanDrawingBoard;

  const normalize = s => s.normalize("NFKC").toLowerCase().replace(/\s/g,"");
  // Search always covers both languages.
  const words = text => text.ja ? text.ja + " " + text.en : text;
  const aliases = ["electron","positron","muon","tau","photon","gluon","higgs","nu-","pi-","anti","virtual","lepton"];
  FeynmanDrawingBoard.searchParticle = choose => {
    const dialog = byId("particles-dialog"), input = byId("species-query"), list = byId("species-list");
    const {definitions,groups} = FeynmanDrawingBoard.particles;
    input.oninput = () => {
      list.replaceChildren();
      for (const particle of definitions) {
        const {id,displayName,subscript,latexLabel,group} = particle;
        const name = displayName + (subscript ?? "");
        const names = aliases.filter(key=>id.includes(key)).map(key=>words(T("alias."+key)));
        const search = normalize([name, id, latexLabel, words(groups[group]), ...names].join(" "));
        if (!input.value.trim().split(/\s+/).every(word=>search.includes(normalize(word)))) continue;
        const button = document.createElement("button");
        const hint = document.createElement("small");
        put(hint, {ja: groups[group].ja + " · " + id, en: groups[group].en + " · " + id});
        button.append(name, hint);
        button.onclick = () => { dialog.close(); choose(particle); };
        list.append(button);
      }
      if (!list.childElementCount) put(list, T("species.none"));
      list.scrollTop = 0;
    };
    input.value = "";
    dialog.showModal();
    input.oninput();
  };

  function setupGallery(editor) {
    const gallery = byId("gallery"), list = byId("examples");
    const query = byId("query"), category = byId("category");
    for (const group of new Set(examples.map(e => e.group))) category.add(option(group, group.en));
    function filter() {
      list.replaceChildren();
      for (const { group, number, diagram, title, open, keywords } of examples) {
        if (category.value && group.en !== category.value) continue;
        const badge = FeynmanDrawingBoard.amplitude.amplitude(diagram) ? T("gallery.amplitude") : null;
        const search = normalize([number, words(group), words(title), words(keywords), badge ? words(badge) : ""].join(" "));
        if (!query.value.trim().split(/\s+/).every(word => search.includes(normalize(word)))) continue;
        const button = document.createElement("button");
        const preview = document.createElement("canvas"), tag = document.createElement("small");
        const line = lang => [number, group[lang], badge?.[lang]].filter(Boolean).join(" · ");
        put(tag, {ja: line("ja"), en: line("en")});
        button.append(tag, preview, put(document.createElement("span"), title));
        button.onclick = () => {
          gallery.close();
          byId("calculator").open = false;
          editor.setTool("select");
          editor.replaceDiagram(open());
          byId("library-message").hidden = true;
        };
        list.append(button);
        drawPreview(preview, diagram);
      }
      if (!list.childElementCount) put(list, T("gallery.none"));
      list.scrollTop = 0;
    }
    byId("sample-btn").onclick = () => { gallery.showModal(); filter(); query.select(); };
    query.oninput = category.onchange = filter;
  }

  async function setupDraft(editor, report) {
    const restore = byId("restore"), status = byId("draft-status");
    let previous = editor.getState().diagram;
    try {
      const record = await library.draft();
      if (record && !model.validateDiagram(record.diagram).length) {
        restore.disabled = false;
        put(restore, T("draft.restore"));
        put(restore, stamp(record.diagram.title, record.savedAt), "title");
        restore.onclick = () => {
          editor.replaceDiagram(record.diagram);
          report(T("draft.restored"));
        };
      }
    } catch { put(status, T("draft.unavailable")); }
    let pending, writing = false;
    async function save({diagram, isDragging, isDrawingEdge}) {
      if (diagram === previous || isDragging || isDrawingEdge) return;
      previous = pending = diagram;
      if (writing) return;
      writing = true;
      while (pending) {
        const next = pending;
        pending = null;
        put(status, T("draft.saving"));
        try {
          await library.draft(next);
          put(status, T("draft.saved"));
        } catch { put(status, T("draft.failed")); }
      }
      writing = false;
    }
    editor.subscribe(save);
    save(editor.getState());
  }

  FeynmanDrawingBoard.setupWorkspace = (editor, report, download) => {
    setupGallery(editor);
    setupDraft(editor, report);
    const file = byId("json-file");
    byId("import").onclick = () => file.click();
    file.onchange = async () => {
      const input = file.files[0];
      file.value = "";
      if (!input) return;
      try {
        if (input.size > 1024 * 1024) throw new Problem("json.tooLarge");
        const data = JSON.parse(await input.text());
        const diagram = data?.diagram ?? data;
        if (model.validateDiagram(diagram).length ||
            diagram.vertices.some(v => Math.abs(v.x)>10000 || Math.abs(v.y)>10000)) {
          throw new Problem("json.notDiagram");
        }
        editor.replaceDiagram(diagram);
        report(T("saved.opened", {title: diagram.title}));
      } catch (error) { report(T("json.failed", {error: describe(error)})); }
    };
    byId("download-json").onclick = () => download({
      extension: ".json", mimeType: "application/json", bytes: JSON.stringify(editor.getState().diagram)
    });
    let last;
    function count({diagram}) {
      if (last === diagram) return;
      last = diagram;
      const {legs, internal, loops, components, isolated} = physics.inspect(diagram);
      put(byId("diagram-counts"), T("counts", {vertices: diagram.vertices.length, edges: diagram.edges.length,
        legs: legs.length, internal: internal.length, loops}));
      const badge = byId("topology");
      badge.classList.toggle("warning", components > 1 || isolated > 0);
      put(badge, !components ? T("topology.empty") :
        components > 1 && isolated ? T("topology.both", {n: components, m: isolated}) :
        components > 1 ? T("topology.split", {n: components}) :
        isolated ? T("topology.isolated", {n: isolated}) : T("topology.connected"));
    }
    editor.subscribe(count);
    count(editor.getState());
  };
})();
