// The "New diagram" window, saved diagrams, autosave and the counts below the diagram.
(() => {
  "use strict";

  const byId = id => document.getElementById(id);
  const { library, model, examples, process, physics, drawThumbnail, make, composing } = FeynmanDrawingBoard;
  const normalize = s => s.normalize("NFKC").toLowerCase().replace(/\s/g, "");
  // Search always covers both languages.
  const words = text => text.ja ? text.ja + " " + text.en : text;
  const reactions = ["e+ e- > mu+ mu-", "g g > t t~", "p p > t t~, t > W+ b", "nu_mu n > mu- p", "H > gamma gamma", "b > s mu+ mu-"];

  // ---- New diagram: a reaction, an example or a blank page ----
  function setupStart(open) {
    const dialog = byId("start"), cards = byId("cards"), query = byId("query"), note = byId("start-note"), append = byId("append");
    let group = null;
    const thumbnails = new IntersectionObserver(entries => {
      for (const { isIntersecting, target } of entries) if (isIntersecting) { thumbnails.unobserve(target); drawThumbnail(target, target.diagram); }
    }, { root: cards, rootMargin: "300px" });
    function card(title, diagram, choose, number) {
      const canvas = make("canvas", { diagram });
      const name = put(make("span"), title);
      cards.append(make("button", { type: "button", className: "card", onclick() { dialog.close(); choose(); } }, canvas, number ? make("span", {}, make("small", {}, number), " ", name) : name));
      if (diagram) thumbnails.observe(canvas);
    }
    function list() {
      const text = query.value.trim();
      cards.replaceChildren();
      put(note, "");
      groups.hidden = Boolean(text);
      samples.hidden = Boolean(text);
      if (process.isProcess(text)) {
        try {
          const { results, found, total, unused } = process.generate(text);
          put(note, unused.length ? T("start.unused", { list: unused.join(", ") }) : !found ? T("start.general") : total > found ? T("start.first", { n: found, total }) : T("start.found", { n: found }));
          for (const { diagram, name } of results) card(name, diagram, () => open(diagram, append.checked));
        } catch (error) { put(note, describe(error)); }
      } else {
        if (!text && !group && !append.checked) card(T("start.blank"), null, () => open(model.createDiagram(), false));
        for (const { group: kind, number, diagram, title, open: make, keywords } of examples) {
          if (!text && group && kind !== group) continue;
          const search = normalize([number, words(kind), words(title), words(keywords)].join(" "));
          if (!text.split(/\s+/).every(word => search.includes(normalize(word)))) continue;
          card(title, diagram, () => open(make(), append.checked), number);
        }
        if (!cards.childElementCount) put(note, T("start.none"));
      }
      cards.scrollTop = 0;
    }
    const groups = byId("groups"), samples = byId("samples");
    samples.append(...reactions.map(text => make("button", { type: "button", className: "chip", onclick() { query.value = text; query.focus(); list(); } }, make("code", {}, text))));
    const chips = [null, ...new Set(examples.map(e => e.group))].map(kind => {
      const chip = put(make("button", { type: "button", className: "chip", onclick() { group = kind; for (const c of chips) c.setAttribute("aria-pressed", String(c === chip)); list(); } }), kind ?? T("start.all"));
      chip.setAttribute("aria-pressed", String(!kind));
      return chip;
    });
    groups.append(...chips);
    query.oninput = append.onchange = list;
    query.onkeydown = event => {
      if (event.key !== "Enter" || composing(event)) return;
      // Otherwise the same key press would reach the button that opened the window.
      event.preventDefault();
      cards.querySelector("button")?.click();
    };
    return () => {
      query.value = "";
      append.checked = false;
      dialog.showModal();
      list();
    };
  }

  // ---- Autosave. The app starts with the last diagram. ----
  async function setupDraft(editor, resume, report) {
    const status = byId("draft-status"), first = editor.getState().diagram;
    let previous = first;
    try {
      const record = await library.draft();
      if ((record?.diagram?.vertices?.length || record?.diagram?.notes?.length) && !model.validateDiagram(record.diagram).length && editor.getState().diagram === first) {
        previous = record.diagram;
        resume(record.diagram);
        previous = editor.getState().diagram;
      }
    } catch { put(status, T("draft.unavailable")); }
    let pending, writing = false, failed = false;
    async function save({ diagram, busy }) {
      if (diagram === previous || busy) return;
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
          failed = false;
        } catch {
          put(status, T("draft.failed"));
          // The status line is hidden on a narrow screen, so say it once in a message too.
          if (!failed) report(T("draft.failed"));
          failed = true;
        }
      }
      writing = false;
    }
    editor.subscribe(save);
    save(editor.getState());
  }

  // ---- Saved diagrams and JSON files ----
  /** Whether something lies so far out that the view could not show it. */
  const isFar = ({ vertices, edges, notes = [] }) =>
    [...vertices, ...notes, ...[...vertices, ...edges].map(item => item.labelOffset ?? {})]
      .some(({ x = 0, y = 0, x2 = 0, y2 = 0 }) => [x, y, x2, y2].some(v => Math.abs(v) > 10000));
  function setupFiles(editor, open, report, download) {
    const saveButton = byId("save-btn"), list = byId("saved-list"), file = byId("json-file");
    saveButton.onclick = async () => {
      saveButton.disabled = true;
      try {
        const { diagram } = editor.getState();
        await library.save(diagram);
        report(T("saved.done", { title: diagram.title }));
      } catch (error) { report(T("saved.failed", { error: describe(error) })); } finally { saveButton.disabled = false; }
    };
    byId("open-menu").addEventListener("toggle", async event => {
      if (!event.target.open) return;
      try {
        const entries = [...await library.list()].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
        list.replaceChildren(...entries.map(({ id, title, savedAt }) => {
          const at = lang => new Date(savedAt).toLocaleString(lang, { dateStyle: "medium", timeStyle: "short" });
          return make("button", { type: "button", async onclick() {
            try {
              const record = await library.read(id);
              open(record.diagram);
              report(T("saved.opened", { title }));
            } catch (error) { report(T("saved.openFailed", { error: describe(error) })); }
          } }, make("span", {}, title), put(make("small"), { ja: at("ja"), en: at("en") }));
        }));
        if (!entries.length) list.append(put(make("p", { className: "muted" }), T("saved.none")));
      } catch (error) { list.replaceChildren(put(make("p", { className: "muted" }), T("saved.listFailed", { error: describe(error) }))); }
    });
    byId("import").onclick = () => file.click();
    file.onchange = async () => {
      const input = file.files[0];
      file.value = "";
      if (!input) return;
      try {
        if (input.size > 1024 * 1024) throw new Problem("json.tooLarge");
        const data = JSON.parse(await input.text());
        const diagram = data?.diagram ?? data;
        if (model.validateDiagram(diagram).length || isFar(diagram)) throw new Problem("json.notDiagram");
        open(diagram);
        report(T("saved.opened", { title: diagram.title }));
      } catch (error) { report(T("json.failed", { error: describe(error) })); }
    };
    byId("download-json").onclick = () => download({ extension: ".json", mimeType: "application/json", bytes: JSON.stringify(editor.getState().diagram) });
  }

  function setupCounts(editor) {
    let last;
    function count({ diagram }) {
      if (last === diagram) return;
      last = diagram;
      const { legs, internal, loops, components, isolated } = physics.inspect(diagram);
      put(byId("counts"), T("counts", { vertices: diagram.vertices.length, edges: diagram.edges.length, legs: legs.length, internal: internal.length, loops }));
      put(byId("topology"), components > 1 && isolated ? T("topology.both", { n: components, m: isolated }) :
        components > 1 ? T("topology.split", { n: components }) : isolated ? T("topology.isolated", { n: isolated }) : "");
    }
    editor.subscribe(count);
    count(editor.getState());
  }

  /** open(diagram, append) shows a diagram, resume(diagram) the one from last time; report(text) tells the user what happened. */
  FeynmanDrawingBoard.setupWorkspace = (editor, { open, resume, report, download }) => {
    setupDraft(editor, resume, report);
    setupFiles(editor, open, report, download);
    setupCounts(editor);
    return setupStart(open);
  };
})();
