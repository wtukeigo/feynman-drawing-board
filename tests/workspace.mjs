import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";

for (const name of ["i18n","strings","mathtext","particles","model","preview","editor","physics","process","examples","amplitude","latex-generator"]) {
  await import("../app/"+name+".js");
}
const { examples, model, physics, createEditor, amplitude: { amplitude, squared }, latex } = FeynmanDrawingBoard;
const sample = examples[0].diagram;
for (const {open,diagram,title} of examples) {
  for (const lang of ["en","ja"]) {
    I18N.lang = lang;
    assert.equal(open().title, title[lang] ?? title);
    assert.deepEqual({...open(), title:""}, {...diagram, title:""});
  }
}
for (const {diagram,number} of examples) {
  assert.deepEqual(model.validateDiagram(diagram), []);
  assert.ok(latex.generateTex(diagram).includes("tikzpicture"));
  const { loops, components } = physics.inspect(diagram);
  // Later examples may have spectator quarks, which stand apart.
  if (+number > 15) continue;
  assert.equal(components, 1);
  assert.equal(loops, [10,11,13,14].includes(+number) ? 1 : number === "15" ? 2 : 0);
  assert.equal(!!amplitude(diagram), [1,2,12,13,14,15].includes(+number));
}
assert.match(amplitude(examples[14].diagram).title.ja,/1\/6.*D = 2/);
assert.match(amplitude(examples[12].diagram).title.en,/1\/2.*D = 0/);
assert.equal(amplitude(model.updateEdge(sample,"exchange",{particle:{kind:"preset",id:"z"}})),undefined);
assert.equal(squared(physics.masses.tau,2,90),undefined);
assert.equal(squared(0,10,0),2*squared(0,10,90));
const m = physics.masses.muon;
const average = (squared(m,10,0)+2*squared(m,10,90))/3;
const crossSection = average*Math.sqrt(1-4*m*m/100)/(16*Math.PI*100)*3.89379372e8;
const result = physics.calculate(physics.inspect(sample), new Set(["in-e-minus","in-e-plus"]),{mode:"scatter",model:"auto",energy:10});
assert.ok(Math.abs(result.value-crossSection)<1e-9);
console.log("QED 10 GeV",crossSection,"pb");

// ---- Drawing and editing, as the pointer does it ----
const near = (a, b, tolerance = 1e-6) => Math.hypot(a.x - b.x, a.y - b.y) <= tolerance;
const at = (x, y) => ({ x, y });
const valid = d => assert.deepEqual(model.validateDiagram(d), []);
/** One drag: press, two moves, release. */
function drag(editor, from, to, hints) {
  editor.pointerDown(from, hints);
  editor.pointerMove(at((from.x + to.x) / 2, (from.y + to.y) / 2), hints);
  editor.pointerMove(to, hints);
  editor.pointerUp(to, hints);
}
const ed = createEditor(sample), now = () => ed.getState().diagram;
const a = sample.vertices[2], b = sample.vertices[3];
// Dropping a vertex on another joins them; Escape takes the move back.
ed.pointerDown(a);
ed.pointerMove(b);
assert.equal(ed.getState().target?.id, b.id);
ed.cancel();
assert.deepEqual(now(), sample);
drag(ed, a, b);
const merged = now();
assert.equal(merged.vertices.length, 5);
valid(merged);
assert.equal(physics.inspect(merged).loops, 1);
assert.equal(merged.edges.length, 5);
ed.undo();
assert.deepEqual(now(), sample);
ed.redo();
assert.deepEqual(now(), merged);
const split = model.addVertex(merged, at(0, 0));
const loose = split.diagram ?? split;
assert.equal(physics.inspect(loose).components, 2);
assert.equal(physics.inspect(loose).isolated, 1);

// Line tool: blank to blank, then from the middle of a line, then back onto the same point for a loop.
const draw = createEditor(model.createDiagram()), drawn = () => draw.getState().diagram;
draw.setTool("line");
draw.setNext({ lineKind: "fermion" });
drag(draw, at(60, 60), at(300, 60));
assert.equal(drawn().vertices.length, 2);
assert.equal(draw.getState().selection.kind, "edge");
draw.setNext({ lineKind: "gluon" });
drag(draw, at(180, 60), at(180, 210));
assert.equal(drawn().edges.length, 3, "a line starting on a line splits it");
assert.equal(model.resolveEdgeStyle(drawn().edges.at(-1)).pattern, "coil");
valid(drawn());
draw.undo();
assert.equal(drawn().edges.length, 1, "drawing and splitting undo together");
draw.redo();
draw.addLoop(drawn().edges.at(-1).to);
assert.equal(physics.inspect(drawn()).loops, 1);
valid(drawn());

// Dragging a line bends it, and the bend stays on the pointer.
const bend = createEditor(sample);
const mid = at((a.x + b.x) / 2, (a.y + b.y) / 2);
drag(bend, mid, at(mid.x, mid.y + 50), { free: true });
const arc = bend.getState().diagram, exchanged = arc.edges.find(e => e.id === "exchange");
assert.ok(near(model.edgeGeometry(arc, exchanged).at(0.5), at(mid.x, mid.y + 50), 1.5));
valid(arc);

// However a line was drawn, an antiparticle's arrow points to the left and a particle keeps the drawn direction.
const arrowOf = d => { const e = d.edges[0], s = model.resolveEdgeStyle(e).arrow, x = id => d.vertices.find(v => v.id === id).x; return Math.sign(x(e.to) - x(e.from)) * s; };
for (const [from, to] of [[at(60, 60), at(300, 120)], [at(300, 120), at(60, 60)]]) {
  const one = createEditor(model.createDiagram());
  one.setTool("line");
  one.setNext({ lineKind: "fermion" });
  drag(one, from, to);
  const drawnWay = arrowOf(one.getState().diagram), name = text => one.updateSelected({ particle: { kind: "preset", id: FeynmanDrawingBoard.particles.find(text).id }, lineKind: undefined, arrow: undefined });
  assert.equal(drawnWay, Math.sign(to.x - from.x));
  name("b~");
  assert.equal(arrowOf(one.getState().diagram), -1);
  one.undo();
  name("b");
  assert.equal(arrowOf(one.getState().diagram), drawnWay);
}

// Selection, copy, arrange, notes and styles.
const many = createEditor(sample);
many.selectAll();
many.copy();
many.paste();
assert.equal(many.getState().diagram.vertices.length, 12);
valid(many.getState().diagram);
many.deleteSelection();
assert.deepEqual({ v: many.getState().diagram.vertices.length, e: many.getState().diagram.edges.length }, { v: 6, e: 5 });
for (const kind of ["flip-x", "flip-y", "turn"]) { many.transform(kind); valid(many.getState().diagram); }
for (const mode of ["angle", "length", "both"]) { many.replaceDiagram(sample); many.tidyLayout(mode); valid(many.getState().diagram); }
many.replaceDiagram(model.createDiagram());
for (const [i, kind] of model.noteKinds.entries()) {
  many.setTool(kind);
  kind === "text" ? (many.pointerDown(at(60, 60)), many.pointerUp(at(60, 60))) : drag(many, at(60, 90 * i), at(240, 90 * i + 60));
  assert.equal(many.getState().diagram.notes.length, i + 1, kind);
}
valid(many.getState().diagram);
for (const kind of Object.keys(model.lineKinds)) valid(model.updateEdge(sample, "exchange", { particle: null, lineKind: kind }));

// A point or a text counts on release, so a second finger can still turn the touch into a pinch.
for (const tool of ["vertex", "text"]) {
  many.replaceDiagram(sample);
  many.setTool(tool);
  many.pointerDown(at(300, 400));
  many.cancel();
  assert.deepEqual(many.getState().diagram, sample);
  many.pointerDown(at(300, 400));
  many.pointerUp(at(300, 400));
  assert.notDeepEqual(many.getState().diagram, sample);
  assert.equal(many.getState().tool, "select");
}
// Click, click draws a line; selecting everything in between leaves nothing behind.
const clicks = createEditor(model.createDiagram()), click = p => { clicks.pointerDown(p); clicks.pointerUp(p); };
clicks.setTool("line");
click(at(60, 60));
clicks.pointerMove(at(200, 60));
clicks.selectAll();
assert.equal(clicks.getState().draft, null);
clicks.setTool("line");
click(at(60, 60));
clicks.pointerMove(at(240, 60));
click(at(240, 60));
assert.equal(clicks.getState().diagram.edges.length, 1);
// Shift: the line turns in steps of 15 degrees.
clicks.replaceDiagram(model.createDiagram());
clicks.setTool("line");
drag(clicks, at(0, 0), at(200, 105), { extend: true });
const [from15, to15] = clicks.getState().diagram.vertices;
assert.ok(Math.abs(Math.atan2(to15.y - from15.y, to15.x - from15.x) * 180 / Math.PI - 30) < 0.01);
// A loop can be cut near its root and dragged by its line.
const tadpole = examples[13].diagram, ring = tadpole.edges.find(e => e.from === e.to);
for (const s of [0.01, 0.06, 0.5, 0.94, 0.99]) valid(model.splitEdge(tadpole, ring.id, s).diagram);
const loops = createEditor(tadpole), top = model.edgeGeometry(tadpole, ring, false).at(0.5);
drag(loops, top, at(top.x + 60, top.y + 60));
assert.notDeepEqual(loops.getState().diagram, tadpole);
valid(loops.getState().diagram);
// Fields for several lines may depend on the line.
const styles = createEditor(sample);
styles.select(["in-e-minus", "exchange"].map(id => ({ kind: "edge", id })));
styles.updateSelected(line => model.styleFields(model.resolveEdgeStyle(line).pattern, 0));
assert.deepEqual(["in-e-minus", "exchange"].map(id => { const { pattern, arrow } = model.resolveEdgeStyle(styles.getState().diagram.edges.find(e => e.id === id)); return [pattern, arrow]; }), [["straight", 0], ["wave", 0]]);
// A line that passes over others is drawn last and keeps them apart.
const over = model.updateEdge(sample, "in-e-minus", { over: true });
valid(over);
assert.equal(model.paintOrder(over).at(-1).id, "in-e-minus");
assert.match(latex.generateTex(over), /\\draw\[white, line width/);
// A jet at the end of a line moves the name beside the line.
const end = sample.vertices.find(v => v.id === sample.edges.find(e => e.id === "in-e-minus").from), nameAt = d => model.layoutLabels(d).labels.find(l => l.owner.id === "in-e-minus");
assert.equal(nameAt(sample).tip, end.id);
assert.equal(nameAt(model.addNote(sample, { kind: "cone", x: end.x, y: end.y, x2: end.x - 60, y2: end.y - 30, text: "" })).tip, undefined);
// Notes without a length would stop TeX.
const flat = model.addNote(sample, { kind: "brace", x: 60, y: 60, x2: 60, y2: 60, text: "" });
assert.ok(!latex.generateTex(flat).includes("decoration={brace"));
console.log("editor OK");

// ---- Reactions ----
const { generate, isProcess } = FeynmanDrawingBoard.process;
for (const [text, count] of [["e+ e- > mu+ mu-", 2], ["g g > t t~", 4], ["u u~ > t t~", 3], ["mu- > e- nu_e~ nu_mu", 1], ["nu_mu n > mu- p", 1], ["e- e+ > W+ W-", 3]]) {
  const { found, results } = generate(text);
  assert.equal(found, count, text);
  for (const { diagram, name } of results) {
    valid(diagram);
    assert.ok(name.ja && name.en);
    assert.equal(physics.inspect(diagram).components, 1, text);
  }
}
// Along a line of fermions every arrow follows the one before.
const flows = d => d.vertices.every(v => {
  let into = 0, out = 0;
  for (const e of d.edges) {
    const { pattern, arrow } = model.resolveEdgeStyle(e);
    if (!["straight", "double"].includes(pattern) || Math.abs(arrow) !== 1) continue;
    if (e.to === v.id) arrow > 0 ? into += 1 : out += 1;
    if (e.from === v.id) arrow > 0 ? out += 1 : into += 1;
  }
  return into + out < 2 || into === out;
});
for (const text of ["g g > t t~", "Z > b s~", "b > s gamma", "b~ > s~ mu+ mu-", "b s~ > mu+ mu-", "e- e- > e- e-", "u d > u d H", "nu_mu p > mu- p pi+", "pi+ p > pi+ p", "nu_mu N > mu- N",
  "p p > t W-", "p p > Z j", "g g > H H", "e+ e- > t t~ H", "K+ > pi+ nu nu~", "nu_mu Ar > nu_mu Ar", "chi chi~ > b b~", "g g > LQ LQ~, LQ > b tau+", "gamma* > mu+ mu-", "H > Z Z*, Z > e+ e-, Z* > mu+ mu-"]) {
  const { found, results } = generate(text);
  assert.ok(found, text);
  for (const { diagram, name } of results.slice(0, found)) { valid(diagram); assert.ok(flows(diagram), `${text}: ${name.en}`); }
}
// Proton decay and a Majorana mass do not conserve the number of fermions.
for (const { diagram, title } of examples) if (!/Proton decay|Seesaw/.test(title.en ?? "")) assert.ok(flows(diagram), title.en);
const ways = text => generate(text).results.slice(0, generate(text).found).map(r => r.name.en);
assert.ok(ways("H > gamma gamma").some(w => /W/.test(w)) && ways("H > gamma gamma").some(w => /t/.test(w)));
assert.ok(ways("B+ > K+ gamma").every(w => !/one vertex/.test(w)), "a real photon does not join two spin-0 mesons");
assert.ok(ways("e+ e- > mu+ mu-").every(w => !/′/.test(w)), "new particles stay out of Standard Model reactions");
assert.ok(ways("g g > g g").some(w => /2 loops/.test(w)));
// No two drawings of one reaction are the same.
for (const text of ["e- e- > e- e-", "X Y > Z Z", "g g > g g", "p p > j j"]) {
  const drawings = generate(text).results.map(({ diagram: d }) => JSON.stringify([d.vertices.map(v => [v.x, v.y, v.marker]), d.edges.map(e => [e.from, e.to, e.particle])]));
  assert.equal(new Set(drawings).size, drawings.length, text);
}
// A decay written once holds for both gluinos.
assert.equal(generate("g g > ~g ~g, ~g > q q~ ~chi10").results[0].diagram.edges.filter(e => e.particle?.id === "neutralino").length, 2);
// Any set of particles gives something to start from.
for (const text of ["p p > chi chi~ j", "X > Y Z", "a b > c d e f"]) assert.ok(generate(text).results.length, text);
assert.equal(isProcess("top"), false);
for (const text of ["e+ e- >", "> e+ e-", "e- > e- > e-"]) assert.throws(() => generate(text), Problem, text);
// "Resonance" means that the boson makes the Delta, which then decays.
for (const text of ["nu_mu p > nu_mu p pi0","nu_mu n > nu_mu n pi0","nu_mu p > mu- p pi+","e- p > e- p pi0"]) {
  const { edges } = generate(text).results[0].diagram, delta = edges.find(e => /^delta/.test(e.particle.id));
  assert.equal(edges.filter(e => e.from === delta.to).length,2,text);
}
console.log("reactions OK");

// A click without a drag puts every note down in its usual size.
for (const kind of model.noteKinds) {
  const editor = createEditor(model.createDiagram("note"));
  editor.setTool(kind);
  editor.pointerDown({x:100,y:100},{});
  editor.pointerUp({x:100,y:100},{});
  const { diagram, tool } = editor.getState();
  assert.equal(diagram.notes?.[0]?.kind,kind);
  assert.deepEqual(model.validateDiagram(diagram),[]);
  assert.equal(tool,"select");
}

const home = await mkdtemp(join(tmpdir(),"studio-test-"));
const oldHome = process.env.HOME;
try {
  process.env.HOME = home;
  delete process.env.FEYNMAN_DRAWING_BOARD_DATA;
  const {createRequestHandler} = await import("../server.mjs");
  const handler = createRequestHandler();
  async function request(suffix, data, expected=200) {
    const req = Readable.from(data?[Buffer.from(JSON.stringify(data))]:[]);
    Object.assign(req, {url:"/api/library"+suffix,method:data?"POST":"GET",
      headers:{host:"127.0.0.1","x-feynman-library":"1","content-type":"application/json"}});
    let status, body;
    await handler(req, { writeHead(code){status=code;}, end(value){body=JSON.parse(value);} });
    assert.equal(status,expected,JSON.stringify(body));
    return body;
  }
  assert.equal(await request("/draft"),null);
  await request("",sample,201);
  await request("/draft",sample,201);
  await request("/draft",merged,201);
  await request("/draft",{schemaVersion:0},400);
  assert.deepEqual((await request("/draft")).diagram,merged);
  assert.equal((await request("")).length,1);
  // One damaged file must not hide the others.
  const [file] = (await readdir(home,{recursive:true})).filter(name => /[0-9a-f-]{36}\.json$/.test(name));
  for (const text of ["{}","{"]) {
    await writeFile(join(home,dirname(file),"11111111-1111-1111-1111-111111111111.json"),text);
    assert.equal((await request("")).length,1);
  }
  // Another web site can neither read nor start anything.
  for (const url of ["/api/library","/api/capabilities","/api/export"]) for (const headers of [{host:"evil.example"},{host:"127.0.0.1:3141",origin:"https://evil.example"},{host:"127.0.0.1:3141",origin:"null"}]) {
    let status;
    await handler({url,method:"GET",headers:{...headers,"x-feynman-library":"1"}}, { writeHead(code){status=code;}, end(){} });
    assert.equal(status,403,url);
  }
  // Errors reach the page in both languages.
  const refused = await request("/draft",{schemaVersion:0},400);
  assert.ok(refused.error.ja && refused.error.en);
} finally {
  process.env.HOME = oldHome;
  await rm(home,{recursive:true,force:true});
}
console.log("workspace OK");

// ---- Names and their places ----
const namesOf = d => model.layoutLabels(d).labels;
const named = (d, id) => namesOf(d).find(l => l.owner.id === id && l.role === "name");
assert.equal(namesOf(sample).length, 5);
assert.equal(named(sample, "in-e-minus").anchor, "east");
assert.equal(named(sample, "out-mu-plus").anchor, "west");
assert.equal(named(sample, "exchange").tip, undefined);
const spot = l => ({ x: l.x, y: l.y, text: l.text });
assert.deepEqual(namesOf(model.reverseEdge(sample, "in-e-minus")).map(spot), namesOf(sample).map(spot));
assert.equal(namesOf(model.updateEdge(sample, "in-e-minus", { label: null })).length, 4);
assert.equal(named(model.updateEdge(sample, "in-e-minus", { label: { kind: "text", text: "p_1" } }), "in-e-minus").text, "p_1");
// A free end that gets joined: the name moves from the end to the line.
const joined = createEditor(sample);
drag(joined, sample.vertices[0], sample.vertices[4]);
assert.equal(named(joined.getState().diagram, "in-e-minus").tip, undefined);
joined.undo();
assert.deepEqual(namesOf(joined.getState().diagram), namesOf(sample));
const { parse, toTex } = FeynmanDrawingBoard.mathtext;
assert.match(toTex(parse("B_s^0")), /^\$B_\{s\}\^\{0\}\$$|^\$B\^\{0\}_\{s\}\$$/);
assert.match(toTex(parse("\\bar\\nu_\\mu")), /\\(bar|overline)/);
for (const broken of ["a^", "{", "\\frac", "$", "%&#", ""]) assert.ok(!/NaN|undefined/.test(toTex(parse(broken))), broken);
const { find, definitions, anti } = FeynmanDrawingBoard.particles;
for (const [text, id] of Object.entries({ "e-": "electron", "e^+": "positron", "nubar_e": "antinu-e", "nu_mu~": "antinu-mu", "\\bar\\nu_\\mu": "antinu-mu", "D_s+": "ds-plus", "K_S": "k-short", "B_s": "bs-zero", "b": "b", "B+": "b-plus", "B0": "b-zero",
  "T~": "anti-vectorlike-top", "t~": "anti-t", "\\tilde{\\chi}_1^0": "neutralino", "~t1": "stop", "Ar": "argon", "C": "c", "N": "nucleon", "a": "photon", "W*": "virtual-w", "j": "jet", "nu_L": "nu-L", "nu_l": "nu-l" })) assert.equal(find(text)?.id, id, text);
assert.equal(find("Y"), undefined);
for (const { id, latexLabel } of definitions) {
  assert.equal(anti(anti(id)), id, id);
  assert.ok(!/NaN|undefined/.test(toTex(parse(latexLabel))), id);
}
assert.equal(toTex(parse("光子 γ")), "光子 $\\gamma$");
console.log("names OK");

// ---- The screen and the diagram use the same coordinates at every zoom ----
const { viewport } = FeynmanDrawingBoard;
for (const [w, h] of [[816, 716], [390, 620], [320, 300]]) {
  for (const { diagram, number } of examples) {
    const view = viewport.fitView(diagram, w, h), box = FeynmanDrawingBoard.bounds(diagram);
    const left = box.x * view.scale + view.x, top = box.y * view.scale + view.y;
    assert.ok(left >= 0 && top >= 0 && left + box.w * view.scale <= w && top + box.h * view.scale <= h, `${number} fits ${w}x${h}`);
  }
}
for (const vertex of sample.vertices) assert.deepEqual(viewport.hitTest(sample, vertex), { kind: "vertex", id: vertex.id });
assert.equal(viewport.hitTest(sample, mid).id, "exchange");
for (const { diagram, number } of examples) {
  const svg = FeynmanDrawingBoard.toSvg(diagram);
  assert.ok(svg.startsWith("<svg") && !/NaN|undefined/.test(svg), number);
}
console.log("positions OK");

// ---- The page has every element, script and word the code asks for ----
const read = name => readFile(new URL("../" + name, import.meta.url), "utf8");
const page = await read("index.html"), ids = new Set([...page.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
for (const name of await readdir(new URL("../app/", import.meta.url))) if (name.endsWith(".js")) {
  assert.ok(page.includes(`src="app/${name}"`), name + " is loaded by the page");
  for (const [, id] of (await read("app/" + name)).matchAll(/byId\("([^"]+)"\)/g)) assert.ok(ids.has(id), `${name}: #${id}`);
}
const words = { pattern: Object.keys(model.patterns), arrow: ["none", "one", "in", "out"], marker: Object.keys(model.markers).filter(k => k !== "dot"),
  note: model.noteKinds, color: ["black", ...Object.keys(model.colors)], draw: ["fermion", "boson", "gluon", "scalar"], side: ["above", "below", "left", "right", "center"],
  font: model.fontScales.map((_, i) => i + 1), panel: ["edge", "vertex", "note"] };
for (const [group, keys] of Object.entries(words)) for (const key of keys) assert.ok(T(group + "." + key).en, group + "." + key);
console.log("page OK");
const { detectToolchain, compileDiagram } = await import("../server/compiler.mjs");
const none = {overrides:{texEngine:null, pngTool:null, svgTool:null}};
const { capabilities } = await detectToolchain(none);
for (const item of capabilities.filter(c=>c.format!=="tex")) assert.ok(!item.available && item.reason.ja && item.reason.en);
await assert.rejects(compileDiagram(sample,"pdf",none),e=>e.code==="TOOL_MISSING" && /TeX/.test(e.text.en));
await assert.rejects(compileDiagram(model.createDiagram("x"),"tex"),e=>e.code==="INVALID_DIAGRAM" && /empty/.test(e.text.en));
assert.match((await compileDiagram(sample,"tex",none)).texSource,/tikz-feynman/);
console.log("Converter messages OK");
