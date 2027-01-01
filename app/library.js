(() => {
  const prefix = "feynman.diagram.";
  async function request(suffix = "", diagram) {
    const headers = { "X-Feynman-Library": "1" };
    const options = { headers };
    if (diagram) Object.assign(options, { method: "POST", body: JSON.stringify(diagram) });
    if (diagram && suffix === "/draft" && new Blob([options.body]).size < 64000) options.keepalive = true;
    if (diagram) headers["Content-Type"] = "application/json";
    const response = await fetch("/api/library" + suffix, options);
    if (!response.ok) throw new Problem("saved.http", { status: response.status });
    return response.json();
  }
  globalThis.FeynmanDrawingBoard.library = location.protocol !== "file:" ? {
    draft: diagram => request("/draft", diagram),
    save: diagram => request("", diagram), list: () => request(), read: id => request("/" + id)
  } : {
    draft(diagram) {
      const key = "feynman.draft";
      if (!diagram) return JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify({ diagram, savedAt: new Date().toISOString() }));
    },
    save(diagram) {
      const id = crypto.randomUUID();
      localStorage.setItem(prefix + id, JSON.stringify({ id, diagram, savedAt: new Date().toISOString() }));
    },
    list() {
      // One damaged record must not hide the others.
      return Object.keys(localStorage).filter(key => key.startsWith(prefix)).flatMap(key => {
        try {
          const { id, savedAt, diagram } = JSON.parse(localStorage.getItem(key));
          return [{ id, savedAt, title: diagram.title }];
        } catch { return []; }
      });
    },
    read(id) { return JSON.parse(localStorage.getItem(prefix + id)); }
  };
})();
