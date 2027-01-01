// Typesets every example and many generated diagrams, in four LuaLaTeX runs at once. Needs TeX; without it, nothing is checked.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

for (const name of ["i18n", "strings", "mathtext", "particles", "model", "preview", "editor", "physics", "process", "examples", "latex-generator"]) await import("../app/" + name + ".js");
const { detectToolchain } = await import("../server/compiler.mjs");
const { examples, latex, model, process: reactions } = FeynmanDrawingBoard;
// The same program as the app uses; it need not be in PATH.
const { texEngine, texEngineName, texReady } = await detectToolchain();
if (!texReady || texEngineName !== "lualatex") { console.log("LaTeX not checked: no LuaLaTeX with TikZ-Feynman on this computer"); process.exit(); }

const diagrams = examples.map(e => e.diagram);
for (const text of ["g g > g g", "p p > t t~, t > W+ b", "b > s mu+ mu-", "a b > c d e"]) diagrams.push(...reactions.generate(text).results.map(r => r.diagram));
for (const lineKind of Object.keys(model.lineKinds)) for (const curve of [0, 0.5, 1]) diagrams.push(model.updateEdge(examples[0].diagram, "exchange", { particle: null, lineKind, ...(curve && { bend: curve }) }));
// Names that are not valid LaTeX, and Japanese, still give a document.
for (const text of ["a^", "{x", "\\frac", "$5", "50%&#_", "\\foo", "\\bar\\nu_\\mu", "散乱 p^2", "é ü"]) diagrams.push(model.updateEdge(examples[0].diagram, "exchange", { label: { kind: "text", text } }));
for (const text of ["光子 γ", "photon γ → e", "散乱角 θ ≥ 30"]) diagrams.push(model.addNote(examples[0].diagram, { kind: "text", x: 300, y: 300, text }));
// Every note, also without a length; lines over others, straight and curved; a line that is hardly there.
for (const kind of model.noteKinds.filter(k => k !== "text")) for (const length of [0, 1, 12, 200]) diagrams.push(model.addNote(examples[0].diagram, { kind, x: 300, y: 300, x2: 300 + length, y2: 300, text: "x" }));
for (const bend of [0, 1]) diagrams.push(model.updateEdge(examples[0].diagram, "exchange", { over: true, bend }));
for (const length of [0.05, 7, 11, 15, 16, 22]) for (const lineKind of Object.keys(model.lineKinds)) diagrams.push(model.addEdge(model.addVertex(model.addVertex(examples[0].diagram, { id: "s", x: 300, y: 300, marker: "none" }), { id: "t", x: 300 + length, y: 300, marker: "none" }), { from: "s", to: "t", lineKind }));
// Every particle of the catalogue, twenty to a picture.
const { definitions } = FeynmanDrawingBoard.particles;
for (let i = 0; i < definitions.length; i += 20) diagrams.push(definitions.slice(i, i + 20).reduce((d, { latexLabel }, k) => model.addNote(d, { kind: "text", x: (k % 5) * 120, y: Math.floor(k / 5) * 60, text: latexLabel }), model.createDiagram("names")));
const split = tex => [tex.slice(0, tex.indexOf("\\begin{document}")), tex.slice(tex.indexOf("\\begin{document}") + 16, tex.lastIndexOf("\\end{document}"))];
const folder = await mkdtemp(join(tmpdir(), "studio-latex-"));
async function typeset(part, name) {
  const files = part.map(latex.generateTex).map(split);
  // One page for each picture, with everything that any of them loads.
  const head = [...new Set(files.flatMap(([head]) => head.trim().split("\n")))].join("\n").replace("[border=10pt]", "[tikz,border=10pt]");
  await writeFile(join(folder, name + ".tex"), head + "\n\\begin{document}\n" + files.map(([, body]) => body).join("\n") + "\n\\end{document}\n");
  await promisify(execFile)(texEngine, ["-halt-on-error", "-interaction=nonstopmode", "-no-shell-escape", name + ".tex"], { cwd: folder, maxBuffer: 1e8 })
    .catch(error => { throw new Error(error.stdout.split("\n").filter(line => /^!|^l\.\d/.test(line)).join("\n") || error.message); });
  const log = (await readFile(join(folder, name + ".log"), "utf8")).replace(/\n/g, "");
  assert.ok(log.includes(`(${part.length} page`), `${part.length} diagrams, but ${log.match(/\(\d+ pages?/)?.[0]}`);
  assert.ok(!/Missing character/.test(log), log.match(/Missing character.{80}/)?.[0]);
}
try {
  await Promise.all([0, 1, 2, 3].map(k => typeset(diagrams.filter((_, i) => i % 4 === k), "part" + k)));
  console.log("LaTeX OK:", diagrams.length, "diagrams");
} finally { await rm(folder, { recursive: true, force: true }); }
