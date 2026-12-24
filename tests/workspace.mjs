import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";

for (const name of ["i18n","strings","particles","model","preview","editor","physics","examples","amplitude","latex-generator"]) {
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
  assert.equal(physics.inspect(diagram).loops, [10,11,13,14].includes(+number)?1:number==="15"?2:0);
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

const ed = createEditor(sample);
const a = sample.vertices[2], b = sample.vertices[3];
ed.pointerDown(a);
ed.pointerMove(b);
assert.equal(ed.getState().mergeTarget,b.id);
ed.cancelInteraction();
assert.deepEqual(ed.getState().diagram,sample);
ed.pointerDown(a);
ed.pointerMove(b);
ed.pointerUp(b);
const merged = ed.getState().diagram;
assert.equal(merged.vertices.length,5);
assert.deepEqual(model.validateDiagram(merged),[]);
assert.equal(physics.inspect(merged).loops,1);
assert.equal(merged.edges.length,5);
assert.ok(merged.edges.every(e=>e.from!==a.id && e.to!==a.id));
ed.undo();
assert.deepEqual(ed.getState().diagram,sample);
ed.redo();
assert.deepEqual(ed.getState().diagram,merged);
const split = model.addVertex(merged,{x:0,y:0});
assert.equal(physics.inspect(split).components,2);
assert.equal(physics.inspect(split).isolated,1);
assert.equal(physics.inspect(split).loops,1);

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
  // Errors reach the page in both languages.
  const refused = await request("/draft",{schemaVersion:0},400);
  assert.ok(refused.error.ja && refused.error.en);
} finally {
  process.env.HOME = oldHome;
  await rm(home,{recursive:true,force:true});
}
console.log("workspace OK");

const layout = model.labelLayout(sample);
assert.equal(layout.endpoints.size,4);
assert.equal(layout.endpoints.get("e-minus").side,"left");
assert.equal(layout.endpoints.get("mu-plus").side,"right");
assert.equal(layout.styles.get("in-e-minus").label,null);
assert.equal(layout.styles.get("exchange").label.displayText,"γ*");
const reversed = model.reverseEdge(sample,"in-e-minus");
assert.deepEqual(model.labelLayout(reversed).endpoints,layout.endpoints);
const hidden = model.updateEdge(sample,"in-e-minus",{label:null});
assert.equal(model.labelLayout(hidden).endpoints.size,3);
const text = model.updateEdge(sample,"in-e-minus",{label:{kind:"text",text:"p₁"}});
assert.equal(model.labelLayout(text).styles.get("in-e-minus").label.displayText,"p₁");
const manual = model.updateVertex(sample,"e-minus",{label:{kind:"particle",particle:sample.edges[0].particle}});
assert.equal(model.labelLayout(manual).endpoints.size,3);
const joined = createEditor(sample);
joined.pointerDown(sample.vertices[0]);
joined.pointerMove(sample.vertices[4]);
joined.pointerUp(sample.vertices[4]);
const after = model.labelLayout(joined.getState().diagram);
assert.equal(after.endpoints.size,2);
assert.equal(after.styles.get("in-e-minus").label.displayText,"e⁻");
assert.equal(after.styles.get("out-mu-minus").label.displayText,"μ⁻");
joined.undo();
assert.deepEqual(model.labelLayout(joined.getState().diagram).endpoints,layout.endpoints);
const tex = latex.generateTex(sample);
assert.equal(tex.match(/label=(left|right):/g).length,4);
assert.equal(tex.match(/edge label/g).length,1);
assert.equal(model.labelLayout(examples[13].diagram).endpoints.size,2);
console.log("particle labels OK");
const labels = new Map();
const ctx = new Proxy({
  fillText(name,x,y) {labels.set(name,[x,y]);},
  measureText() {return {width:20};}
},{get:(obj,key)=>obj[key]??(()=>{})});
FeynmanDrawingBoard.drawPreview({getBoundingClientRect:()=>({width:720,height:360}),getContext:()=>ctx},sample);
assert.deepEqual(labels.get("e⁻"),[80,93]);
assert.deepEqual(labels.get("μ⁺"),[640,273]);
assert.equal(labels.get("γ*")[0],360);
assert.equal(labels.size,5);
console.log("Canvas positions OK");
const { detectToolchain, compileDiagram } = await import("../server/compiler.mjs");
const none = {overrides:{texEngine:null, pngTool:null, svgTool:null}};
const { capabilities } = await detectToolchain(none);
for (const item of capabilities.filter(c=>c.format!=="tex")) assert.ok(!item.available && item.reason.ja && item.reason.en);
await assert.rejects(compileDiagram(sample,"pdf",none),e=>e.code==="TOOL_MISSING" && /TeX/.test(e.text.en));
await assert.rejects(compileDiagram(model.createDiagram("x"),"tex"),e=>e.code==="INVALID_DIAGRAM" && /empty/.test(e.text.en));
assert.match((await compileDiagram(sample,"tex",none)).texSource,/tikz-feynman/);
console.log("Converter messages OK");
