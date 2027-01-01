#!/usr/bin/env node
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CompilerError, loadBrowserCore, compileDiagram, detectToolchain } from "./server/compiler.mjs";

import { saveDiagram, listDiagrams, readDiagram, validId } from "./server/library.mjs";

const { T } = globalThis; // app/strings.js, loaded by the compiler
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = __dirname;
const MAX_BODY_BYTES = 1024 * 1024;

const STATIC_MIME_TYPES = Object.freeze({
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
});

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store"
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) {
      throw new CompilerError(T("server.tooLarge"), {
        code: "PAYLOAD_TOO_LARGE",
        status: 413
      });
    }
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  try {
    return JSON.parse(text);
  } catch {
    throw new CompilerError(T("server.badJson"), {
      code: "INVALID_JSON",
      status: 400
    });
  }
}

async function serveStatic(res, pathname, method = "GET") {
  const targetRel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const isAllowed = targetRel === "index.html" || targetRel.startsWith("app/");
  if (!isAllowed) {
    sendJson(res, 404, { error: "Not Found", code: "NOT_FOUND" });
    return;
  }

  const resolved = path.resolve(PROJECT_ROOT, targetRel);
  if (!resolved.startsWith(PROJECT_ROOT + path.sep)) {
    sendJson(res, 403, { error: "Forbidden", code: "FORBIDDEN" });
    return;
  }

  try {
    // The distributed folder calls the page Open.html.
    const content = await fs.readFile(resolved).catch((error) => {
      if (targetRel !== "index.html") throw error;
      return fs.readFile(path.join(PROJECT_ROOT, "Open.html"));
    });
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, {
      "Content-Type": STATIC_MIME_TYPES[ext] ?? "application/octet-stream",
      "Content-Length": content.length,
      "Cache-Control": "no-store"
    });
    res.end(method === "HEAD" ? undefined : content);
  } catch {
    sendJson(res, 404, { error: "Not Found", code: "NOT_FOUND" });
  }
}

function encodeContentDisposition(filename) {
  const asciiFallback = filename.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(filename);
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

export function createRequestHandler(compilerOptions = {}) {
  return async (req, res) => {
    try {
      const url = new URL(req.url || "/", "http://127.0.0.1");
      const { pathname } = url;

      const inLibrary = pathname === "/api/library" || pathname.startsWith("/api/library/");
      if (pathname.startsWith("/api/")) {
        // Only this app's own page may use the server, not other web sites.
        const host = req.headers.host || "";
        if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host) ||
            (inLibrary && req.headers["x-feynman-library"] !== "1") ||
            (req.headers.origin && req.headers.origin !== "http://" + host)) {
          return sendJson(res, 403, { error: T("server.denied") });
        }
      }
      if (inLibrary) {
        const draft = pathname === "/api/library/draft";
        if (draft && req.method === "GET") {
          try { return sendJson(res, 200, await readDiagram("draft")); }
          catch (error) {
            if (error.code !== "ENOENT") throw error;
            return sendJson(res, 200, null);
          }
        }
        if (draft || pathname === "/api/library") {
          if (req.method === "GET") return sendJson(res, 200, await listDiagrams());
          if (req.method === "POST") {
            const diagram = await readJsonBody(req);
            const { model } = await loadBrowserCore();
            if (model.validateDiagram(diagram).length) return sendJson(res, 400, { error: T("server.badDiagram") });
            return sendJson(res, 201, { id: await saveDiagram(diagram, draft) });
          }
        } else if (req.method === "GET") {
          const id = pathname.slice("/api/library/".length);
          if (validId(id)) {
            try { return sendJson(res, 200, await readDiagram(id)); }
            catch (error) { if (error.code !== "ENOENT") throw error; }
          }
        }
        return sendJson(res, 404, { error: T("server.notFound") });
      }
      if (req.method === "GET" && pathname === "/api/capabilities") {
        const toolchain = await detectToolchain(compilerOptions);
        sendJson(res, 200, {
          capabilities: toolchain.capabilities,
          toolchain: {
            texEngine: toolchain.texEngineName,
            missingPackages: toolchain.missingPackages,
            pngTool: toolchain.pngToolName,
            svgTool: toolchain.svgToolName
          }
        });
        return;
      }

      if (req.method === "POST" && pathname === "/api/export") {
        const payload = await readJsonBody(req);
        const result = await compileDiagram(payload?.diagram, payload?.format, compilerOptions);
        res.writeHead(200, {
          "Content-Type": result.mimeType,
          "Content-Length": result.bytes.length,
          "Content-Disposition": encodeContentDisposition(result.filename),
          "Cache-Control": "no-store"
        });
        res.end(result.bytes);
        return;
      }

      if (req.method === "GET" || req.method === "HEAD") {
        await serveStatic(res, pathname, req.method);
        return;
      }

      sendJson(res, 405, { error: "Method Not Allowed", code: "METHOD_NOT_ALLOWED" });
    } catch (error) {
      if (error instanceof CompilerError) {
        sendJson(res, error.status, {
          error: error.text,
          details: error.details,
          code: error.code
        });
        return;
      }
      sendJson(res, 500, {
        error: T("server.internal"),
        details: error?.message || "",
        code: "INTERNAL_ERROR"
      });
    }
  };
}

export function createAppServer(compilerOptions = {}) {
  return http.createServer(createRequestHandler(compilerOptions));
}

function parsePort(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    if ((argv[i] === "--port" || argv[i] === "-p") && argv[i + 1]) {
      const parsed = Number(argv[i + 1]);
      if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 65535) return parsed;
    }
  }
  const envPort = Number(process.env.PORT);
  if (Number.isInteger(envPort) && envPort >= 0 && envPort <= 65535) return envPort;
  return 3141;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = parsePort(process.argv.slice(2));
  const server = createAppServer();
  server.listen(port, "127.0.0.1", async () => {
    const address = server.address();
    const actualPort = typeof address === "object" && address ? address.port : port;
    const toolchain = await detectToolchain();
    const available = toolchain.capabilities.filter((c) => c.available).map((c) => c.format.toUpperCase());
    // The Mac app reads the address at the end of the first line.
    const lang = /^ja/i.test(process.env.LC_ALL || process.env.LANG || Intl.DateTimeFormat().resolvedOptions().locale) ? "ja" : "en";
    console.log(T("server.started", { url: `http://127.0.0.1:${actualPort}/` })[lang]);
    console.log(T("server.formats", { list: available.join(", ") })[lang]);
    for (const { format, available: ready, reason } of toolchain.capabilities) {
      if (!ready) console.log(T("server.missing", { format: format.toUpperCase(), reason })[lang]);
    }
  });
}
