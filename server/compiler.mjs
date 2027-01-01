import { execFile as execFileCallback } from "node:child_process";
import fs from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import vm from "node:vm";
// Shared text. Errors carry both languages; the page shows the one in use.
import "../app/i18n.js";
import "../app/strings.js";

const { T, Problem, I18N } = globalThis;

const execFile = promisify(execFileCallback);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");

const STANDARD_SEARCH_DIRS = [
  path.join(os.homedir(), "Library", "TinyTeX", "bin", "universal-darwin"),
  "/Library/TeX/texbin",
  "/usr/texbin",
  "/opt/homebrew/bin",
  "/usr/local/bin",
  "/usr/bin",
  "/bin"
];

const REQUIRED_TEX_FILES = ["tikz-feynman.sty", "standalone.cls"];

export class CompilerError extends Error {
  constructor(text, { code = "COMPILE_FAILED", status = 422, details = "" } = {}) {
    super(text.en ?? text);
    this.text = text;
    this.name = "CompilerError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

let cachedCore = null;

/**
 * Load the shared browser core modules (`particles`, `model`, `exportContract`, `latex`)
 * so server-side validation and TeX generation are guaranteed identical to the browser.
 */
export async function loadBrowserCore() {
  if (cachedCore) return cachedCore;
  const sandbox = {
    globalThis: null,
    console,
    T,
    Problem,
    I18N,
    Math,
    Number,
    String,
    Array,
    Object,
    Map,
    Set,
    RegExp,
    JSON,
    RangeError,
    Error,
    Uint8Array
  };
  sandbox.globalThis = sandbox;
  const context = vm.createContext(sandbox);

  const scripts = [
    "app/mathtext.js",
    "app/particles.js",
    "app/model.js",
    "app/export-contract.js",
    "app/latex-generator.js"
  ];
  for (const relPath of scripts) {
    const absPath = path.join(PROJECT_ROOT, relPath);
    const source = await fs.readFile(absPath, "utf8");
    vm.runInContext(source, context, { filename: absPath });
  }
  cachedCore = sandbox.FeynmanDrawingBoard;
  return cachedCore;
}

async function isExecutable(filePath) {
  try {
    await fs.access(filePath, fsConstants.X_OK);
    const stat = await fs.stat(filePath);
    return stat.isFile();
  } catch {
    return false;
  }
}

export async function findExecutable(name, extraDirs = []) {
  if (!name) return null;
  if (path.isAbsolute(name)) {
    return (await isExecutable(name)) ? name : null;
  }
  const envDirs = (process.env.PATH || "").split(path.delimiter).filter(Boolean);
  const dirs = [...new Set([...extraDirs, ...envDirs, ...STANDARD_SEARCH_DIRS])];
  for (const dir of dirs) {
    const candidate = path.join(dir, name);
    if (await isExecutable(candidate)) {
      return candidate;
    }
  }
  return null;
}

async function checkTexPackages(kpsewhichPath) {
  const missing = [];
  for (const file of REQUIRED_TEX_FILES) {
    try {
      const { stdout } = await execFile(kpsewhichPath, [file], {
        timeout: 10000,
        shell: false
      });
      if (!stdout.trim()) missing.push(file);
    } catch {
      missing.push(file);
    }
  }
  return missing;
}

/**
 * Inspect locally installed TeX and PDF conversion tools without installing anything.
 * `options.overrides` can be supplied in tests to simulate present or missing tools.
 */
export async function detectToolchain(options = {}) {
  const overrides = options.overrides ?? {};

  let texEngine = null;
  let texEngineName = null;
  if (Object.hasOwn(overrides, "texEngine")) {
    texEngine = overrides.texEngine;
    texEngineName = overrides.texEngineName ?? (texEngine ? path.basename(texEngine) : null);
  } else {
    const lualatex = await findExecutable("lualatex");
    if (lualatex) {
      texEngine = lualatex;
      texEngineName = "lualatex";
    } else {
      const pdflatex = await findExecutable("pdflatex");
      if (pdflatex) {
        texEngine = pdflatex;
        texEngineName = "pdflatex";
      }
    }
  }

  let kpsewhich = null;
  let missingPackages = [];
  if (Object.hasOwn(overrides, "missingPackages")) {
    missingPackages = [...overrides.missingPackages];
  } else if (texEngine) {
    kpsewhich = Object.hasOwn(overrides, "kpsewhich")
      ? overrides.kpsewhich
      : await findExecutable("kpsewhich", [path.dirname(texEngine)]);
    if (kpsewhich) {
      missingPackages = await checkTexPackages(kpsewhich);
    }
  }

  let pngTool = null;
  let pngToolName = null;
  if (Object.hasOwn(overrides, "pngTool")) {
    pngTool = overrides.pngTool;
    pngToolName = overrides.pngToolName ?? (pngTool ? path.basename(pngTool) : null);
  } else {
    for (const candidate of ["pdftocairo", "pdftoppm", "gs", "sips"]) {
      const found = await findExecutable(candidate);
      if (found) {
        pngTool = found;
        pngToolName = candidate;
        break;
      }
    }
  }

  let svgTool = null;
  let svgToolName = null;
  if (Object.hasOwn(overrides, "svgTool")) {
    svgTool = overrides.svgTool;
    svgToolName = overrides.svgToolName ?? (svgTool ? path.basename(svgTool) : null);
  } else {
    for (const candidate of ["pdftocairo", "pdf2svg", "dvisvgm"]) {
      const found = await findExecutable(candidate);
      if (found) {
        svgTool = found;
        svgToolName = candidate;
        break;
      }
    }
  }

  const texReady = Boolean(texEngine) && missingPackages.length === 0;
  let texUnavailableReason = "";
  if (!texEngine) {
    texUnavailableReason =
      T("tool.noTex");
  } else if (missingPackages.length > 0) {
    texUnavailableReason = T("tool.noPackages", { list: missingPackages.join(", ") });
  }

  const capabilities = [
    texReady
      ? { format: "pdf", available: true, engine: texEngineName }
      : { format: "pdf", available: false, reason: texUnavailableReason },
    texReady && pngTool
      ? { format: "png", available: true, engine: `${texEngineName} + ${pngToolName}` }
      : {
          format: "png",
          available: false,
          reason: !texReady
            ? texUnavailableReason
            : T("tool.noPng")
        },
    texReady && svgTool
      ? { format: "svg", available: true, engine: `${texEngineName} + ${svgToolName}` }
      : {
          format: "svg",
          available: false,
          reason: !texReady
            ? texUnavailableReason
            : T("tool.noSvg")
        },
    { format: "tex", available: true, engine: "feynman-drawing-board" }
  ];

  return {
    texEngine,
    texEngineName,
    kpsewhich,
    missingPackages,
    pngTool,
    pngToolName,
    svgTool,
    svgToolName,
    texReady,
    capabilities
  };
}

/**
 * Extract a concise human-readable reason and relevant excerpt from TeX compiler logs.
 */
export function extractTexError(logText, stdout = "", stderr = "") {
  const combined = [logText, stdout, stderr].filter(Boolean).join("\n");
  const lines = combined.split(/\r?\n/);

  const important = new Set();
  const fileLocation = /^(?:.+\.[a-z][\w-]*):\d+:\s*/i;
  let firstError = "";
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    const diagnostic = line.replace(fileLocation, "").replace(/^!\s+/, "");
    const isError = fileLocation.test(line) || /^!\s/.test(line)
      || /^(?:LaTeX|Package \S+|Class \S+) Error:/i.test(diagnostic);
    if (isError && !diagnostic.startsWith("==>")) {
      if (!firstError) firstError = diagnostic;
      important.add(line);
      const sourceLine = lines[i + 1]?.trim();
      if (sourceLine && /^l\.\d+/.test(sourceLine)) {
        important.add(sourceLine);
      }
    }
  }

  let summary = T("tool.compile");
  if (/File [`']tikz-feynman\.sty[''] not found/i.test(combined)) {
    summary = T("tool.noFeynman");
  } else if (/File [`']standalone\.cls[''] not found/i.test(combined)) {
    summary = T("tool.noStandalone");
  } else if (firstError) {
    summary = T("tool.compileAt", { error: firstError });
  } else if (stderr.trim()) {
    summary = T("tool.compileAt", { error: stderr.trim().split(/\r?\n/)[0] });
  }

  const detailsSource = important.size > 0
    ? [...important].slice(0, 12).join("\n")
    : lines.filter((line) => line.trim()).slice(-20).join("\n");

  return {
    summary,
    details: detailsSource.slice(0, 4000)
  };
}

async function runTool(command, args, { cwd, timeoutMs, extraEnv = {} }) {
  return execFile(command, args, {
    cwd,
    timeout: timeoutMs,
    maxBuffer: 8 * 1024 * 1024,
    shell: false,
    env: {
      ...process.env,
      ...extraEnv
    }
  });
}

async function convertPdfToPng(pdfPath, outPngPath, toolchain, tmpDir, timeoutMs) {
  const tool = toolchain.pngTool;
  const name = toolchain.pngToolName;
  if (name === "pdftocairo") {
    await runTool(tool, ["-png", "-r", "300", "-singlefile", pdfPath, path.join(tmpDir, "diagram")], {
      cwd: tmpDir,
      timeoutMs
    });
  } else if (name === "pdftoppm") {
    await runTool(tool, ["-png", "-r", "300", "-singlefile", pdfPath, path.join(tmpDir, "diagram")], {
      cwd: tmpDir,
      timeoutMs
    });
  } else if (name === "gs") {
    await runTool(
      tool,
      ["-dSAFER", "-dBATCH", "-dNOPAUSE", "-sDEVICE=png16m", "-r300", `-sOutputFile=${outPngPath}`, pdfPath],
      { cwd: tmpDir, timeoutMs }
    );
  } else if (name === "sips") {
    await runTool(tool, ["-s", "format", "png", pdfPath, "--out", outPngPath], {
      cwd: tmpDir,
      timeoutMs
    });
  } else {
    await runTool(tool, [pdfPath, outPngPath], { cwd: tmpDir, timeoutMs });
  }
}

async function convertPdfToSvg(pdfPath, outSvgPath, toolchain, tmpDir, timeoutMs) {
  const tool = toolchain.svgTool;
  const name = toolchain.svgToolName;
  if (name === "pdftocairo") {
    await runTool(tool, ["-svg", pdfPath, outSvgPath], { cwd: tmpDir, timeoutMs });
  } else if (name === "pdf2svg") {
    await runTool(tool, [pdfPath, outSvgPath], { cwd: tmpDir, timeoutMs });
  } else if (name === "dvisvgm") {
    await runTool(tool, ["--pdf", "--no-fonts", "-o", outSvgPath, pdfPath], { cwd: tmpDir, timeoutMs });
  } else {
    await runTool(tool, [pdfPath, outSvgPath], { cwd: tmpDir, timeoutMs });
  }
}

/**
 * Compile a diagram into `tex`, `pdf`, `png`, or `svg`.
 * Always generates LaTeX on the server from validated diagram JSON and disables shell-escape.
 */
export async function compileDiagram(diagram, format, options = {}) {
  const core = await loadBrowserCore();
  const { exportContract, latex } = core;
  if (!Object.hasOwn(exportContract.formats, format)) {
    throw new CompilerError(T("export.unknownFormat", { format }), {
      code: "UNSUPPORTED_FORMAT",
      status: 400
    });
  }

  let texSource;
  try {
    texSource = latex.generateTex(diagram);
  } catch (error) {
    throw new CompilerError(globalThis.describe(error), {
      code: "INVALID_DIAGRAM",
      status: 400
    });
  }

  const spec = exportContract.formats[format];
  const stem = latex.buildFileStem(diagram.title);
  const filename = `${stem}${spec.extension}`;

  if (format === "tex") {
    return {
      format,
      mimeType: spec.mimeType,
      extension: spec.extension,
      filename,
      texSource,
      bytes: Buffer.from(texSource, "utf8")
    };
  }

  const toolchain = await detectToolchain(options);
  const capability = toolchain.capabilities.find((item) => item.format === format);
  if (!capability?.available) {
    throw new CompilerError(capability?.reason || T("tool.missing", { name: spec.name }), {
      code: "TOOL_MISSING",
      status: 503
    });
  }

  const timeoutMs = options.timeoutMs ?? 30000;
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "feynman-drawing-board-"));
  const texPath = path.join(tmpDir, "diagram.tex");
  const pdfPath = path.join(tmpDir, "diagram.pdf");
  const logPath = path.join(tmpDir, "diagram.log");

  try {
    await fs.writeFile(texPath, texSource, "utf8");

    const texArgs = [
      "-no-shell-escape",
      "-interaction=nonstopmode",
      "-halt-on-error",
      "-file-line-error",
      "diagram.tex"
    ];

    try {
      await runTool(toolchain.texEngine, texArgs, {
        cwd: tmpDir,
        timeoutMs,
        extraEnv: {
          openout_any: "p",
          openin_any: "p",
          TEXMF_OUTPUT_DIRECTORY: tmpDir
        }
      });
    } catch (error) {
      const logText = await fs.readFile(logPath, "utf8").catch(() => "");
      if (error.killed || error.signal === "SIGTERM") {
        throw new CompilerError(T("tool.timeout"), {
          code: "TEX_TIMEOUT",
          status: 422,
          details: extractTexError(logText, error.stdout || "", error.stderr || "").details
        });
      }
      const parsed = extractTexError(logText, error.stdout || "", error.stderr || "");
      throw new CompilerError(parsed.summary, {
        code: "TEX_COMPILE_FAILED",
        status: 422,
        details: parsed.details
      });
    }

    let pdfBytes;
    try {
      pdfBytes = await fs.readFile(pdfPath);
    } catch {
      const logText = await fs.readFile(logPath, "utf8").catch(() => "");
      const parsed = extractTexError(logText);
      throw new CompilerError(T("tool.noPdf"), {
        code: "PDF_NOT_GENERATED",
        status: 422,
        details: parsed.details
      });
    }

    if (format === "pdf") {
      return {
        format,
        mimeType: spec.mimeType,
        extension: spec.extension,
        filename,
        texSource,
        bytes: pdfBytes
      };
    }

    if (format === "png") {
      const pngPath = path.join(tmpDir, "diagram.png");
      try {
        await convertPdfToPng(pdfPath, pngPath, toolchain, tmpDir, timeoutMs);
        const pngBytes = await fs.readFile(pngPath);
        return {
          format,
          mimeType: spec.mimeType,
          extension: spec.extension,
          filename,
          texSource,
          bytes: pngBytes
        };
      } catch (error) {
        const detail = [error.stdout, error.stderr, error.message].filter(Boolean).join("\n").slice(0, 2000);
        throw new CompilerError(T("tool.pngFailed", { tool: toolchain.pngToolName }), {
          code: "PNG_CONVERT_FAILED",
          status: 422,
          details: detail
        });
      }
    }

    if (format === "svg") {
      const svgPath = path.join(tmpDir, "diagram.svg");
      try {
        await convertPdfToSvg(pdfPath, svgPath, toolchain, tmpDir, timeoutMs);
        const svgBytes = await fs.readFile(svgPath);
        return {
          format,
          mimeType: spec.mimeType,
          extension: spec.extension,
          filename,
          texSource,
          bytes: svgBytes
        };
      } catch (error) {
        const detail = [error.stdout, error.stderr, error.message].filter(Boolean).join("\n").slice(0, 2000);
        throw new CompilerError(T("tool.svgFailed", { tool: toolchain.svgToolName }), {
          code: "SVG_CONVERT_FAILED",
          status: 422,
          details: detail
        });
      }
    }
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
