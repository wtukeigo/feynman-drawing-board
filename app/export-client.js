(() => {
  "use strict";

  const { exportContract, latex } = globalThis.FeynmanDrawingBoard;
  const { formats, ExportError } = exportContract;

  function encodeUtf8(text) {
    if (typeof TextEncoder === "function") {
      return new TextEncoder().encode(text);
    }
    const encoded = unescape(encodeURIComponent(text));
    const bytes = new Uint8Array(encoded.length);
    for (let i = 0; i < encoded.length; i += 1) {
      bytes[i] = encoded.charCodeAt(i);
    }
    return bytes;
  }

  function isLocalServerMode(locationObj) {
    const protocol = locationObj?.protocol;
    return protocol === "http:" || protocol === "https:";
  }

  /**
   * Create the browser export adapter.
   * - `tex` is always generated locally inside the browser.
   * - `pdf`, `png`, `svg` use the same-origin loopback launcher (`/api/capabilities`, `/api/export`)
   *   only when opened via `http:` / `https:`. When opened directly via `file:`, no network call is made.
   * @param {{location?: Location, fetchImpl?: typeof fetch}} [options]
   * @returns {ExportAdapter}
   */
  function createExportAdapter(options = {}) {
    const locationObj = options.location ?? globalThis.location;
    const fetchImpl = options.fetchImpl ?? globalThis.fetch?.bind(globalThis);
    const serverMode = isLocalServerMode(locationObj) && typeof fetchImpl === "function";

    async function getCapabilities() {
      if (!serverMode) {
        return [
          {
            format: "pdf",
            available: false,
            reason: T("export.needServer", { name: "PDF" })
          },
          {
            format: "png",
            available: false,
            reason: T("export.needServer", { name: "PNG" })
          },
          {
            format: "svg",
            available: false,
            reason: T("export.needServer", { name: "SVG" })
          },
          {
            format: "tex",
            available: true,
            engine: "browser"
          }
        ];
      }

      try {
        const response = await fetchImpl("/api/capabilities", {
          method: "GET",
          headers: { Accept: "application/json" }
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const data = await response.json();
        if (Array.isArray(data?.capabilities)) {
          return data.capabilities;
        }
        throw new Problem("export.badReply");
      } catch (error) {
        const reason = T("export.noConnection", { error: describe(error) });
        return [
          { format: "pdf", available: false, reason },
          { format: "png", available: false, reason },
          { format: "svg", available: false, reason },
          { format: "tex", available: true, engine: "browser" }
        ];
      }
    }

    async function exportDiagram(diagram, format) {
      if (!Object.hasOwn(formats, format)) {
        throw new ExportError(T("export.unknownFormat", { format }), {
          code: "UNSUPPORTED_FORMAT",
          format
        });
      }

      const spec = formats[format];
      const stem = latex.buildFileStem(diagram?.title);

      if (format === "tex") {
        let texSource;
        try {
          texSource = latex.generateTex(diagram);
        } catch (error) {
          throw new ExportError(describe(error), {
            code: "INVALID_DIAGRAM",
            format
          });
        }
        return {
          mimeType: spec.mimeType,
          extension: spec.extension,
          filename: `${stem}${spec.extension}`,
          bytes: encodeUtf8(texSource)
        };
      }

      if (!serverMode) {
        throw new ExportError(
          T("export.needServer", { name: spec.name }),
          { code: "SERVER_REQUIRED", format }
        );
      }

      // Validate locally first so invalid/empty diagrams fail fast with a clear message.
      try {
        latex.generateTex(diagram);
      } catch (error) {
        throw new ExportError(describe(error), {
          code: "INVALID_DIAGRAM",
          format
        });
      }

      let response;
      try {
        response = await fetchImpl("/api/export", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: `${spec.mimeType}, application/json`
          },
          body: JSON.stringify({ diagram, format })
        });
      } catch (error) {
        throw new ExportError(T("export.network", { error: error.message }), {
          code: "NETWORK_ERROR",
          format
        });
      }

      if (!response.ok) {
        let message = T("export.http", { name: spec.name, status: response.status });
        let details = "";
        let code = "COMPILE_FAILED";
        try {
          const payload = await response.json();
          if (payload?.error) message = payload.error;
          if (payload?.details) details = payload.details;
          if (payload?.code) code = payload.code;
        } catch {
          try {
            details = await response.text();
          } catch {
            details = "";
          }
        }
        throw new ExportError(message, { code, details, format });
      }

      const buffer = await response.arrayBuffer();
      return {
        mimeType: response.headers?.get?.("content-type") || spec.mimeType,
        extension: spec.extension,
        filename: `${stem}${spec.extension}`,
        bytes: new Uint8Array(buffer)
      };
    }

    return Object.freeze({ getCapabilities, exportDiagram });
  }

  // file: pages have no clipboard API in some browsers.
  async function copyText(text) {
    try { return await navigator.clipboard.writeText(text); } catch { /* use a selection instead */ }
    const area = document.createElement("textarea");
    area.value = text;
    document.body.append(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    if (!copied) throw new Problem("export.copyByHand");
  }

  globalThis.FeynmanDrawingBoard.copyText = copyText;
  globalThis.FeynmanDrawingBoard.createExportAdapter = createExportAdapter;
})();
