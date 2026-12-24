(() => {
  "use strict";

  /**
   * @typedef {"tex" | "pdf" | "png" | "svg"} ExportFormat
   * @typedef {{mimeType: string, extension: string, bytes: Uint8Array, filename?: string}} ExportFile
   * @typedef {{format: ExportFormat, available: boolean, reason?: string, engine?: string}} ExportCapability
   * @typedef {{
   *   getCapabilities: () => Promise<ExportCapability[]>,
   *   exportDiagram: (diagram: Diagram, format: ExportFormat) => Promise<ExportFile>
   * }} ExportAdapter
   */
  const formats = Object.freeze({
    pdf: Object.freeze({ name: "PDF", extension: ".pdf", mimeType: "application/pdf" }),
    png: Object.freeze({ name: "PNG", extension: ".png", mimeType: "image/png" }),
    svg: Object.freeze({ name: "SVG", extension: ".svg", mimeType: "image/svg+xml" }),
    tex: Object.freeze({ name: "LaTeX (.tex)", extension: ".tex", mimeType: "application/x-tex; charset=utf-8" })
  });

  class ExportError extends Error {
    /**
     * @param {string | {ja: string, en: string}} text
     * @param {{code?: string, details?: string, format?: ExportFormat}} [meta]
     */
    constructor(text, meta = {}) {
      super(text.en ?? text);
      this.text = text;
      this.name = "ExportError";
      this.code = meta.code ?? "EXPORT_FAILED";
      this.details = meta.details ?? "";
      this.format = meta.format;
    }
  }

  /** @type {ExportAdapter} */
  const unavailableAdapter = Object.freeze({
    async getCapabilities() {
      return Object.keys(formats).map((format) => ({
        format,
        available: false,
        reason: T("export.noAdapter")
      }));
    },
    async exportDiagram(_diagram, format) {
      throw new ExportError(T("export.noAdapter"), {
        code: "ADAPTER_UNAVAILABLE",
        format
      });
    }
  });

  globalThis.FeynmanDrawingBoard.exportContract = Object.freeze({
    formats,
    ExportError,
    unavailableAdapter
  });
})();
