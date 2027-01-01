// Ready-made diagrams. Titles and search words are in strings.js under ex.<key> and words.<key>.
(() => {
  "use strict";

  const { model, particles, process, createSampleDiagram } = FeynmanDrawingBoard;
  const examples = [];
  const half = model.halfCircle;
  const groups = Object.fromEntries(["scatter", "decay", "loop", "qcd", "higgs", "flavour", "neutrino", "nucleon", "bsm", "parts"].map(key => [key, T("group.ex." + key)]));

  // title: {ja, en}. A diagram takes the title in the language of the moment it is opened.
  function register(group, diagram, keywords, title) {
    examples.push({ group: groups[group], diagram, title, keywords, number: String(examples.length + 1).padStart(2, "0"),
      open: () => ({ ...diagram, title: I18N.say(title) }) });
  }

  // points: {id: [x, y, marker or fields]}. links: [from, to, species, fields].
  // species: a catalogue id, "kind|label" for a custom name, or "kind|" without a name.
  function species(text) {
    if (particles.get(text)) return { particle: { kind: "preset", id: text } };
    const [lineKind, name] = text.split("|");
    return { lineKind, ...(name ? { particle: { kind: "custom", name } } : {}) };
  }
  function build(points, links, notes = []) {
    let d = model.createDiagram("-");
    for (const [id, [x, y, extra]] of Object.entries(points)) {
      const { label, ...spec } = typeof extra === "string" ? { marker: extra } : extra ?? {};
      d = model.addVertex(d, { id, x, y, ...spec, ...(label ? { label: { kind: "text", text: label } } : {}) });
    }
    for (const [from, to, kind, fields] of links) d = model.addEdge(d, { from, to, ...species(kind), ...fields });
    for (const [kind, x, y, x2, y2, text] of notes) d = model.addNote(d, kind === "text" ? { kind, x, y, text: x2 } : { kind, x, y, x2, y2, text });
    return d;
  }
  const quiet = { label: null };
  const add = (group, key, diagram) => register(group, diagram, I18N.has("words." + key) ? T("words." + key) : T("ex." + key), T("ex." + key));
  // A tree diagram made from the reaction itself; pick chooses by the exchanged particles.
  function reaction(text, pick) {
    const { results, found } = process.generate(text);
    return (pick ? results.slice(0, found).find(r => r.name.en.includes(pick)) ?? results[0] : results[0]).diagram;
  }

  const pair = { a: [90, 90], b: [90, 270], c: [630, 90], d: [630, 270] };
  const horizontal = { ...pair, l: [270, 180], r: [450, 180] };
  const vertical = { ...pair, l: [360, 120], r: [360, 240] };
  const legs = (p, q, s, t, across = false) => [["a", "l", p], ["b", across ? "r" : "l", q], [across ? "l" : "r", "c", s], ["r", "d", t]];

  // 01 to 15: the set the amplitude panel and the lesson refer to.
  const plain = s => ({ ja: s, en: s });
  register("scatter", createSampleDiagram(), T("words.mumu"), plain("e⁻ e⁺ → μ⁻ μ⁺"));
  register("scatter", build(horizontal, [...legs("electron", "positron", "tau", "antitau"), ["l", "r", "virtual-photon"]]), T("words.tautau"), plain("e⁻ e⁺ → τ⁻ τ⁺"));
  for (const [target, name] of [["muon", "μ⁻"], ["electron", "e⁻"]]) {
    register("scatter", build(vertical, [...legs("electron", target, "electron", target, true), ["l", "r", "virtual-photon"]]),
      T(target === "muon" ? "words.emu" : "words.moller"), T("ex.t", { process: `e⁻ ${name} → e⁻ ${name}` }));
  }
  add("scatter", "compton", build(horizontal, [...legs("electron", "photon", "electron", "photon"), ["l", "r", "electron"]]));
  add("qcd", "gluon", build(vertical, [...legs("u", "d", "u", "d", true), ["l", "r", "gluon"]]));
  for (const [parent, p, q, title, words] of [
    ["z", "muon", "antimuon", "Z → μ⁻ μ⁺", "words.zmumu"], ["w-minus", "electron", "antinu-e", "W⁻ → e⁻ ν̄ₑ", "words.wenu"], ["higgs", "b", "anti-b", "H → b b̄", "words.hbb"]
  ]) {
    register(parent === "higgs" ? "higgs" : "decay", build({ a: [120, 180], j: [330, 180], b: [600, 75], c: [600, 285] }, [["a", "j", parent], ["j", "b", p], ["j", "c", q]]), T(words), plain(title));
  }
  const two = { a: [90, 180], l: [240, 180], r: [420, 180], b: [570, 180] };
  const ends = p => [["a", "l", p], ["r", "b", p]];
  add("loop", "vacuum", build(two, [...ends("photon"), ["l", "r", "electron", { bend: -half }], ["r", "l", "electron", { bend: -half }]]));
  add("loop", "self", build(two, [...ends("electron"), ["l", "r", "electron"], ["l", "r", "photon", { bend: -half }]]));
  const phi = "scalar|φ";
  add("scatter", "phi3", build(horizontal, [...legs(phi, phi, phi, phi), ["l", "r", phi]]));
  add("loop", "bubble", build(horizontal, [...legs(phi, phi, phi, phi), ["l", "r", phi, { bend: -1.3 }], ["l", "r", phi, { bend: 1.3 }]]));
  add("loop", "tadpole", build({ a: [120, 210], j: [360, 210], b: [600, 210] }, [["a", "j", phi], ["j", "b", phi], ["j", "j", phi, { bend: 1 }]]));
  add("loop", "sunset", build(two, [...ends(phi), ...[-half, 0, half].map(bend => ["l", "r", phi, { bend }])]));

  // ---- Scattering ----
  add("scatter", "dis", build({
    e: [0, 0], v: [180, 50], o: [390, 0], p: [0, 250], B: [110, 250, { marker: "blob", size: 27 }], w: [220, 160], q: [390, 130],
    x1: [390, 225], x2: [390, 250], x3: [390, 275]
  }, [["e", "v", "electron"], ["v", "o", "fermion|e^-{}'"], ["v", "w", "virtual-photon"], ["p", "B", "triple|p"], ["B", "w", "q"], ["w", "q", "q"],
    ["B", "x1", "plain|"], ["B", "x2", "plain|"], ["B", "x3", "plain|"]], [["brace", 402, 222, 402, 278, "X"]]));
  add("scatter", "upc", reaction("gamma gamma > l+ l-"));
  add("scatter", "bhabha", reaction("e- e+ > W- W+", "ν"));
  add("scatter", "fourfermi", build({ a: [0, 0], b: [0, 180], c: [300, 0], d: [300, 180], v: [150, 90, { marker: "square", label: "G_F" }] },
    [["a", "v", "nu-mu"], ["b", "v", "neutron"], ["v", "c", "muon"], ["v", "d", "proton"]]));
  add("scatter", "mollercross", process.generate("e- e- > e- e-").results[1].diagram);

  // ---- Decays ----
  add("decay", "muon", reaction("mu- > nu_mu e- nu_e~"));
  add("decay", "tau", reaction("tau- > nu_tau pi-"));
  add("decay", "beta", build({
    u1: [0, 90], u2: [420, 90], d1: [0, 120], d2: [420, 120], a: [0, 150], v: [170, 150], b: [420, 150], w: [290, 220], e: [420, 190], n: [420, 260]
  }, [["u1", "u2", "u"], ["d1", "d2", "d"], ["a", "v", "d"], ["v", "b", "u"], ["v", "w", "w-minus"], ["w", "e", "electron"], ["w", "n", "antinu-e"]],
  [["brace", -28, 156, -28, 84, "n"], ["brace", 448, 84, 448, 156, "p"]]));
  add("decay", "pion", build({ a: [0, 0], b: [0, 120], v: [110, 60], w: [240, 60], c: [350, 0], d: [350, 120] },
    [["a", "v", "u"], ["b", "v", "anti-d"], ["v", "w", "w-plus"], ["w", "c", "antimuon"], ["w", "d", "nu-mu"]], [["brace", -28, 125, -28, -5, "\\pi^+"]]));
  add("decay", "top", reaction("t > b W+, W+ > l+ nu"));

  // ---- QCD and top ----
  add("qcd", "ttgg", reaction("g g > t t~", "g"));
  add("qcd", "ttggt", reaction("g g > t t~", "t"));
  add("qcd", "ttll", reaction("q q~ > t t~, t > W+ b, W+ > l+ nu, t~ > W- b~, W- > l- nu~"));
  add("qcd", "singletop", reaction("u b > d t"));
  add("qcd", "tw", reaction("g b > t W-"));
  add("qcd", "zjet", reaction("q q~ > Z g"));
  add("qcd", "threejet", reaction("e- e+ > q q~ g"));
  const beams = { p1: [0, 0], B1: [110, 0, { marker: "blob", size: 24 }], p2: [0, 240], B2: [110, 240, { marker: "blob", size: 24 }] };
  add("qcd", "drellyan", build({ ...beams, v: [210, 120], w: [320, 120], l: [430, 60], m: [430, 180], r1: [430, -14], r2: [430, 8], s1: [430, 232], s2: [430, 254] },
    [["p1", "B1", "triple|p"], ["p2", "B2", "triple|p"], ["B1", "v", "q"], ["B2", "v", "anti-q"], ["v", "w", "boson|\\gamma^*/Z"], ["w", "l", "lepton-minus"], ["w", "m", "lepton-plus"],
      ["B1", "r1", "plain|"], ["B1", "r2", "plain|"], ["B2", "s1", "plain|"], ["B2", "s2", "plain|"]]));
  add("qcd", "diffraction", build({ a: [0, 0], v: [190, 20], b: [380, 0], c: [0, 220], w: [190, 200], d: [380, 220], m: [190, 110, { marker: "blob", size: 18 }], h: [380, 110] },
    [["a", "v", "proton"], ["v", "b", "proton"], ["c", "w", "proton"], ["w", "d", "proton"], ["v", "m", "pomeron"], ["w", "m", "pomeron"], ["m", "h", "double|X"]]));
  add("qcd", "zzbox", reaction("g g > Z Z", "via q"));
  add("qcd", "diphoton", reaction("g g > gamma gamma", "via q"));
  add("qcd", "vbs", build({ a: [0, 0], v: [140, 30], c: [420, -10], b: [0, 260], w: [140, 230], d: [420, 270], m: [260, 130], x: [420, 80], y: [420, 180] },
    [["a", "v", "u"], ["v", "c", "d"], ["b", "w", "u"], ["w", "d", "d"], ["v", "m", "w"], ["w", "m", "w"], ["m", "x", "w-plus"], ["m", "y", "w-plus"]]));
  add("qcd", "dijet", build({ a: [0, 0], b: [0, 180], l: [130, 90], r: [270, 90], c: [380, 25], d: [380, 155] },
    [["a", "l", "electron"], ["b", "l", "positron"], ["l", "r", "boson|\\gamma^*/Z"], ["r", "c", "q"], ["r", "d", "anti-q"]], [["cone", 380, 25, 470, -28, "jet"], ["cone", 380, 155, 470, 208, "jet"]]));

  // ---- Higgs ----
  const triangle = { a: [0, 0], b: [0, 160], p: [140, 20], q: [140, 140], r: [250, 80] };
  add("higgs", "ggf", build({ ...triangle, h: [380, 80] }, [["a", "p", "gluon"], ["b", "q", "gluon"], ["p", "r", "t"], ["r", "q", "t", quiet], ["q", "p", "t", quiet], ["r", "h", "higgs"]]));
  add("higgs", "vbf", reaction("u d > u d H", "W, W"));
  add("higgs", "vh", reaction("q q~ > Z H"));
  add("higgs", "tth", reaction("g g > t t~ H"));
  const split = { h: [0, 80], p: [130, 80], q: [240, 20], r: [240, 140], a: [380, 0], b: [380, 160] };
  add("higgs", "hggt", build(split, [["h", "p", "higgs"], ["p", "q", "t"], ["q", "r", "t", quiet], ["r", "p", "t", quiet], ["q", "a", "photon"], ["r", "b", "photon"]]));
  add("higgs", "hggw", build(split, [["h", "p", "higgs"], ["p", "q", "w"], ["q", "r", "w"], ["r", "p", "w"], ["q", "a", "photon"], ["r", "b", "photon"]]));
  add("higgs", "hzz", reaction("H > Z Z*, Z > e+ e-, Z* > mu+ mu-"));
  add("higgs", "htautau", reaction("H > tau- tau+"));
  add("higgs", "hhtriangle", build({ ...triangle, v: [350, 80, { marker: "bullet", label: "\\kappa_\\lambda" }], c: [470, 20], d: [470, 140] },
    [["a", "p", "gluon"], ["b", "q", "gluon"], ["p", "r", "t"], ["r", "q", "t", quiet], ["q", "p", "t", quiet], ["r", "v", "higgs"], ["v", "c", "higgs"], ["v", "d", "higgs"]]));
  const box = { a: [0, 0], b: [0, 160], p: [140, 20], q: [140, 140], r: [280, 20], s: [280, 140], c: [420, 0], d: [420, 160] };
  add("higgs", "hhbox", build(box, [["a", "p", "gluon"], ["b", "q", "gluon"], ["p", "r", "t"], ["r", "s", "t", quiet], ["s", "q", "t", quiet], ["q", "p", "t", quiet], ["r", "c", "higgs"], ["s", "d", "higgs"]]));

  // ---- Flavour ----
  add("flavour", "mixing", build({
    a: [0, 0], p: [140, 0, { label: "V_{td}" }], q: [320, 0, { label: "V_{tb}^*" }], b: [460, 0],
    c: [0, 150], r: [140, 150, { label: "V_{tb}^*", labelSide: "below" }], s: [320, 150, { label: "V_{td}", labelSide: "below" }], d: [460, 150]
  }, [["a", "p", "d"], ["p", "q", "t"], ["q", "b", "b"], ["c", "r", "anti-b"], ["r", "s", "anti-t"], ["s", "d", "anti-d"], ["p", "r", "w"], ["q", "s", "w"]],
  [["brace", -30, 158, -30, -8, "B^0"], ["brace", 490, -8, 490, 158, "\\bar{B}^0"]]));
  add("flavour", "bsgamma", build({ a: [0, 0], p: [120, 0], m: [220, 0], q: [320, 0], b: [440, 0], g: [330, 110] },
    [["a", "p", "b"], ["p", "m", "t"], ["m", "q", "t"], ["q", "b", "s"], ["p", "q", "w", { bend: -1.7 }], ["m", "g", "photon"]]));
  add("flavour", "bkmumu", build({
    d1: [0, -60], d2: [460, -60], a: [0, 0], p: [120, 0], m: [210, 76], q: [300, 0], b: [460, 0], k: [320, 130], u: [460, 90], v: [460, 170]
  }, [["d1", "d2", "d"], ["a", "p", "anti-b"], ["p", "q", "anti-t"], ["q", "b", "anti-s"], ["p", "m", "w", { bend: 0.75 }], ["m", "q", "w", { bend: 0.75, label: null }], ["m", "k", "boson|\\gamma, Z"], ["k", "u", "muon"], ["k", "v", "antimuon"]],
  [["brace", -30, 8, -30, -68, "B^0"], ["brace", 490, -68, 490, 8, "K^{*0}"]]));
  add("flavour", "bsmumu", build(box, [["a", "p", "b"], ["b", "q", "anti-s"], ["p", "q", "t"], ["p", "r", "w"], ["q", "s", "w"], ["s", "r", "neutrino"], ["r", "c", "muon"], ["s", "d", "antimuon"]]));
  add("flavour", "bknunu", build({
    d1: [0, -105], d2: [460, -105], a: [0, 0], p: [120, 0], m: [210, 0], q: [300, 0], b: [460, 0], k: [300, 90], u: [460, 60], v: [460, 140]
  }, [["d1", "d2", "u"], ["a", "p", "anti-b"], ["p", "m", "anti-t"], ["m", "q", "anti-t", quiet], ["q", "b", "anti-s"], ["p", "q", "w", { bend: -0.9, labelSide: "above" }], ["m", "k", "z"], ["k", "u", "neutrino"], ["k", "v", "antineutrino"]],
  [["brace", -30, 8, -30, -113, "B^+"], ["brace", 490, -113, 490, 8, "K^+"]]));
  add("flavour", "kpinunu", build({
    d1: [0, -60], d2: [460, -60], a: [0, 0], p: [130, 0], q: [310, 0], b: [460, 0], r: [150, 110], s: [290, 110], n: [460, 190], m: [460, 100]
  }, [["d1", "d2", "u"], ["a", "p", "anti-s"], ["p", "q", "antifermion|\\bar{t}, \\bar{c}"], ["q", "b", "anti-d"], ["p", "r", "w"], ["q", "s", "w"], ["r", "s", "lepton-plus"], ["r", "n", "neutrino"], ["s", "m", "antineutrino"]],
  [["brace", -30, 8, -30, -68, "K^+"], ["brace", 490, -68, 490, 8, "\\pi^+"]]));
  add("flavour", "btaunu", build({ a: [0, 120], b: [0, 0], v: [130, 60], w: [270, 60], c: [400, 0], d: [400, 120] },
    [["a", "v", "u"], ["b", "v", "anti-b"], ["v", "w", "w-plus"], ["w", "c", "antitau"], ["w", "d", "nu-tau"]], [["brace", -28, 125, -28, -5, "B^+"]]));
  add("flavour", "semileptonic", build({
    a: [0, 90], v: [160, 90, { label: "V_{cb}^*", labelSide: "below" }], b: [420, 90], d1: [0, 150], d2: [420, 150], w: [280, 20], l: [420, -20], n: [420, 50]
  }, [["a", "v", "anti-b"], ["v", "b", "anti-c"], ["d1", "d2", "d"], ["v", "w", "w-plus"], ["w", "l", "lepton-plus"], ["w", "n", "neutrino"]],
  [["brace", -30, 158, -30, 82, "B^0"], ["brace", 450, 82, 450, 158, "D^{*-}"]]));
  add("flavour", "jpsiks", build({
    a: [0, 40], v: [150, 40], b: [440, 0], w: [280, 90], c: [440, 50], s: [440, 110], d1: [0, 160], d2: [440, 160]
  }, [["a", "v", "anti-b"], ["v", "b", "anti-c"], ["v", "w", "w-plus"], ["w", "c", "c"], ["w", "s", "anti-s"], ["d1", "d2", "d"]],
  [["brace", -30, 168, -30, 32, "B^0"], ["brace", 470, -8, 470, 58, "J/\\psi"], ["brace", 470, 102, 470, 168, "K_S^0"]]));

  // ---- Neutrinos ----
  add("neutrino", "ccqe", reaction("nu_mu n > mu- p"));
  add("neutrino", "nc", reaction("nu_mu p > nu_mu p"));
  add("neutrino", "ibd", reaction("nu_e~ p > e+ n"));
  add("neutrino", "delta", reaction("nu_mu p > mu- p pi+", "Δ"));
  add("neutrino", "ncpizero", reaction("nu_mu p > nu_mu p pi0", "Δ"));
  add("neutrino", "ccdis", build({
    e: [0, 0], v: [180, 50], o: [390, 0], p: [0, 250], B: [110, 250, { marker: "blob", size: 27 }], w: [220, 160], q: [390, 130],
    x1: [390, 225], x2: [390, 250], x3: [390, 275]
  }, [["e", "v", "nu-mu"], ["v", "o", "muon"], ["v", "w", "w-plus"], ["p", "B", "triple|N"], ["B", "w", "d"], ["w", "q", "u"],
    ["B", "x1", "plain|"], ["B", "x2", "plain|"], ["B", "x3", "plain|"]], [["brace", 418, 118, 418, 280, "X"]]));
  add("neutrino", "twoptwoh", build({
    e: [0, 0], v: [200, 40], o: [400, 0], B: [200, 180, { marker: "blob", size: 28 }], n1: [0, 165], n2: [0, 205], p1: [400, 165], p2: [400, 205]
  }, [["e", "v", "nu-mu"], ["v", "o", "muon"], ["v", "B", "w"], ["n1", "B", "neutron"], ["n2", "B", "neutron"], ["B", "p1", "proton"], ["B", "p2", "neutron"]]));
  add("neutrino", "coherent", build({ e: [0, 0], v: [190, 30], o: [390, 0], w: [190, 130], p: [390, 120], a: [0, 250], c: [190, 230], b: [390, 250] },
    [["e", "v", "nu-mu"], ["v", "o", "muon"], ["v", "w", "w"], ["w", "p", "pi-plus"], ["w", "c", "pomeron"], ["a", "c", "nucleus"], ["c", "b", "nucleus"]]));
  add("neutrino", "cevns", reaction("nu A > nu A"));
  add("neutrino", "nue", reaction("nu_e e- > nu_e e-", "W"));
  add("neutrino", "nuenc", reaction("nu_mu e- > nu_mu e-", "Z"));
  add("neutrino", "oscillation", build({
    a: [0, 60], v: [120, 60, { label: "U_{\\mu i}^*", labelSide: "below" }], m: [220, -20], w: [440, 60, { label: "U_{ei}", labelSide: "above" }], e: [560, -10], x: [440, 170], n: [320, 210], p: [560, 210]
  }, [["a", "v", "pi-plus"], ["v", "m", "antimuon"], ["v", "w", "nu-i"], ["w", "e", "electron"], ["w", "x", "w"], ["n", "x", "neutron"], ["x", "p", "proton"]], [["arrow", 180, 100, 390, 100, "L"]]));
  add("neutrino", "doublebeta", build({
    a: [0, 0], v: [150, 0], b: [420, 0], c: [0, 240], w: [150, 240], d: [420, 240], p: [260, 70], q: [260, 170], e: [420, 50], f: [420, 190]
  }, [["a", "v", "d"], ["v", "b", "u"], ["c", "w", "d"], ["w", "d", "u"], ["v", "p", "w-minus"], ["w", "q", "w-minus"], ["p", "e", "electron"], ["q", "f", "electron"], ["p", "q", "anti-majorana|\\nu_M"]]));
  add("neutrino", "seesaw", build({
    a: [0, 100], v: [140, 100], m: [230, 100, { marker: "times", label: "M_N", labelSide: "below" }], w: [320, 100], b: [460, 100],
    h: [140, 0, { marker: "times", label: "\\langle H\\rangle" }], k: [320, 0, { marker: "times", label: "\\langle H\\rangle" }]
  }, [["a", "v", "fermion|\\nu_L"], ["v", "m", "fermion|N_R"], ["w", "m", "fermion|N_R"], ["b", "w", "fermion|\\nu_L"], ["v", "h", "scalar|"], ["w", "k", "scalar|"]]));

  // ---- Nucleon decay and rare processes ----
  add("nucleon", "pepi", build({ a: [0, 0], b: [0, 60], v: [130, 30], w: [260, 30], e: [400, 0], f: [400, 60], c: [0, 110], d: [400, 110] },
    [["a", "v", "u"], ["b", "v", "u"], ["v", "w", "boson|X"], ["w", "e", "positron"], ["w", "f", "anti-d"], ["c", "d", "d"]],
    [["brace", -28, 118, -28, -8, "p"], ["brace", 428, 52, 428, 118, "\\pi^0"]]));
  add("nucleon", "pnuk", build({
    a: [0, 0], p: [130, 0], b: [0, 110], q: [130, 110], m: [300, 55, { marker: "black", size: 7 }], n: [450, 0], s: [450, 110], c: [0, 160], d: [450, 160]
  }, [["a", "p", "d"], ["b", "q", "u"], ["p", "q", "gaugino|\\tilde{\\chi}^\\pm"], ["p", "m", "charged-scalar|\\tilde{t}"], ["q", "m", "charged-scalar|\\tilde{b}"], ["m", "n", "antineutrino"], ["m", "s", "anti-s"], ["c", "d", "u"]],
  [["brace", -28, 168, -28, -8, "p"], ["brace", 478, 102, 478, 168, "K^+"]]));
  add("nucleon", "pblob", build({ a: [0, 90], B: [170, 90, { marker: "blob", size: 28 }], e: [360, 20], p: [360, 160] }, [["a", "B", "proton"], ["B", "e", "positron"], ["B", "p", "pi-zero"]]));
  add("nucleon", "muegamma", build({
    a: [0, 0], p: [120, 0], m: [220, 0, "times"], q: [320, 0], b: [440, 0], w: [220, -100], g: [360, -160]
  }, [["a", "p", "muon"], ["p", "m", "nu-mu"], ["m", "q", "nu-e"], ["q", "b", "electron"], ["p", "w", "w", { bend: -0.812 }], ["w", "q", "w", { bend: -0.812 }], ["w", "g", "photon"]]));
  add("nucleon", "muethree", build({
    a: [0, 0], p: [120, 0], m: [220, 0, "times"], q: [320, 0], b: [460, 0], w: [220, -100], g: [330, -150], c: [460, -200], d: [460, -100]
  }, [["a", "p", "muon"], ["p", "m", "nu-mu"], ["m", "q", "nu-e"], ["q", "b", "electron"], ["p", "w", "w", { bend: -0.812 }], ["w", "q", "w", { bend: -0.812 }], ["w", "g", "virtual-photon"], ["g", "c", "electron"], ["g", "d", "positron"]]));
  add("nucleon", "mueconversion", build({ a: [0, 0], B: [190, 20, { marker: "blob", size: 20 }], b: [380, 0], n: [190, 170], c: [0, 190], d: [380, 190] },
    [["a", "B", "muon"], ["B", "b", "electron"], ["B", "n", "virtual-photon"], ["c", "n", "aluminium"], ["n", "d", "aluminium"]]));
  add("nucleon", "edm", build({ a: [0, 0], p: [100, 0], q: [300, 0], b: [400, 0], w: [200, -100], g: [200, -190] },
    [["a", "p", "electron"], ["p", "q", "gaugino|\\tilde{\\chi}^0"], ["q", "b", "electron"], ["p", "w", "charged-scalar|\\tilde{e}_L", { bend: -0.812 }], ["w", "q", "charged-scalar|\\tilde{e}_R", { bend: -0.812 }], ["w", "g", "photon"]]));
  add("nucleon", "barrzee", build({ a: [0, 0], p: [100, 0], q: [320, 0], b: [420, 0], l: [150, -100], r: [270, -100], t: [210, -160], g: [210, -240] },
    [["a", "p", "electron"], ["p", "q", "electron"], ["q", "b", "electron"], ["p", "l", "scalar|H"], ["q", "r", "photon"], ["l", "t", "t", { bend: -0.6, label: null }], ["t", "r", "t", { bend: -0.6 }], ["r", "l", "t", { bend: -0.6, label: null }], ["t", "g", "photon"]]));

  // ---- More loops ----
  const vertexPart = { g: [200, 0], v: [200, 90], a: [0, 250], p: [100, 170], q: [300, 170], b: [400, 250] };
  add("loop", "vertex", build(vertexPart, [["g", "v", "photon", { momentum: { text: "q" } }], ["a", "p", "fermion|p"], ["p", "v", "fermion|"], ["v", "q", "fermion|"], ["q", "b", "fermion|p'"], ["p", "q", "photon"]]));
  add("loop", "hvp", build({ ...vertexPart, m: [200, 180, { marker: "blob", size: 20, label: "had", labelSide: "below" }] },
    [["g", "v", "photon"], ["a", "p", "muon"], ["p", "v", "fermion|"], ["v", "q", "fermion|"], ["q", "b", "muon", quiet], ["p", "m", "boson|"], ["m", "q", "boson|"]]));
  add("loop", "hlbl", build({
    g: [200, 0], B: [200, 100, { marker: "blob", size: 26, label: "had", labelSide: "right" }], a: [0, 220], p: [90, 220], q: [200, 220], r: [310, 220], b: [400, 220]
  }, [["g", "B", "photon"], ["a", "p", "muon"], ["p", "q", "fermion|"], ["q", "r", "fermion|"], ["r", "b", "muon", quiet], ["p", "B", "boson|"], ["q", "B", "boson|"], ["r", "B", "boson|"]]));
  add("loop", "lbl", build(box, [["a", "p", "photon"], ["b", "q", "photon"], ["p", "r", "electron"], ["r", "s", "electron", quiet], ["s", "q", "electron", quiet], ["q", "p", "electron", quiet], ["r", "c", "photon"], ["s", "d", "photon"]]));
  add("loop", "anomaly", build({ h: [0, 80], p: [120, 80, { marker: "bullet" }], q: [240, 10], r: [240, 150], a: [380, 0], b: [380, 160] },
    [["h", "p", "pi-zero"], ["p", "q", "fermion|u, d"], ["q", "r", "fermion|"], ["r", "p", "fermion|"], ["q", "a", "photon"], ["r", "b", "photon"]]));
  const gluonLoops = [["gluon|", "gluon|"], ["fermion|", "fermion|"], ["ghost|", "ghost|"]].map(([a, b], i) => {
    const x = i * 320, id = n => n + i;
    return { points: { [id("a")]: [x, 100], [id("l")]: [x + 80, 100], [id("r")]: [x + 180, 100], [id("b")]: [x + 260, 100] },
      links: [[id("a"), id("l"), "gluon|"], [id("r"), id("b"), "gluon|"], [id("l"), id("r"), a, { bend: -half }], [id("r"), id("l"), b, { bend: -half }]] };
  });
  add("loop", "gluonself", build(Object.assign({}, ...gluonLoops.map(l => l.points)), gluonLoops.flatMap(l => l.links), [["text", 290, 100, "+"], ["text", 610, 100, "+"]]));
  add("loop", "cut", build(two, [...ends("photon"), ["l", "r", "electron", { bend: -half }], ["r", "l", "electron", { bend: -half }]], [["cut", 372, 45, 288, 315]]));
  add("loop", "counterterm", build({ a: [0, 0], m: [160, 0, "cross"], b: [320, 0] }, [["a", "m", "photon"], ["m", "b", "photon", quiet]]));

  // ---- New physics ----
  const collision = { p1: [0, 50], p2: [0, 190], B: [130, 120, { marker: "blob", size: 30 }] };
  const protons = [["p1", "B", "double|p"], ["p2", "B", "double|p"]];
  add("bsm", "gluino", build({ ...collision, v: [270, 50], w: [270, 190], a: [430, -10], b: [430, 35], c: [430, 80], d: [430, 160], e: [430, 205], f: [430, 250] },
    [...protons, ["B", "v", "gluino"], ["B", "w", "gluino"], ["v", "a", "q"], ["v", "b", "anti-q"], ["v", "c", "neutralino"], ["w", "d", "neutralino"], ["w", "e", "q"], ["w", "f", "anti-q"]]));
  add("bsm", "stop", build({ ...collision, v: [270, 60], w: [270, 180], a: [430, 10], b: [430, 90], c: [430, 150], d: [430, 230] },
    [...protons, ["B", "v", "stop"], ["B", "w", "anti-stop"], ["v", "a", "t"], ["v", "b", "neutralino"], ["w", "c", "neutralino"], ["w", "d", "anti-t"]]));
  add("bsm", "ewkino", build({ ...collision, v: [270, 60], w: [270, 180], a: [430, 10], b: [430, 90], c: [430, 150], d: [430, 230] },
    [...protons, ["B", "v", "gaugino|\\tilde{\\chi}_1^\\pm"], ["B", "w", "neutralino-2"], ["v", "a", "boson|W^\\pm"], ["v", "b", "neutralino"], ["w", "c", "neutralino"], ["w", "d", "z"]]));
  add("bsm", "monojet", build({ a: [0, 0], v: [110, 30], w: [170, 110], b: [0, 220], g: [420, -20], x: [300, 110], c: [420, 50], d: [420, 170] },
    [["a", "v", "q"], ["v", "w", "fermion|"], ["b", "w", "anti-q"], ["v", "g", "gluon"], ["w", "x", "z-prime"], ["x", "c", "dark-matter"], ["x", "d", "anti-dark-matter"]]));
  add("bsm", "dmannihilation", reaction("chi chi~ > b b~", "Z′"));
  add("bsm", "dmnucleus", build({ a: [0, 0], v: [190, 30], b: [380, 0], n: [190, 170, { marker: "blob", size: 20 }], c: [0, 190], d: [380, 190] },
    [["a", "v", "dark-matter"], ["v", "b", "dark-matter"], ["v", "n", "boson|Z', H"], ["c", "n", "nucleus"], ["n", "d", "nucleus"]]));
  add("bsm", "dmelectron", reaction("chi e- > chi e-", "A′"));
  const resonance = (mediator, p, q) => build({ a: [0, 0], b: [0, 160], l: [140, 80], r: [280, 80], c: [420, 0], d: [420, 160] },
    [["a", "l", "q"], ["b", "l", "anti-q"], ["l", "r", mediator], ["r", "c", p], ["r", "d", q]]);
  add("bsm", "zprime", resonance("z-prime", "lepton-minus", "lepton-plus"));
  add("bsm", "graviton", resonance("graviton", "photon", "photon"));
  add("bsm", "darkphoton", build({ a: [0, 0], p: [120, 20], q: [240, 20], b: [420, 0], n: [0, 160], m: [120, 140], o: [420, 160], x: [320, 70, { marker: "times", label: "\\varepsilon" }], d: [420, 100] },
    [["a", "p", "electron"], ["p", "q", "fermion|"], ["q", "b", "electron"], ["p", "m", "virtual-photon"], ["n", "m", "nucleus"], ["m", "o", "nucleus"], ["q", "x", "photon"], ["x", "d", "dark-photon"]]));
  add("bsm", "axion", build({ a: [0, 0], v: [170, 30], b: [350, 0], m: [170, 150, { marker: "times", label: "B", labelSide: "below" }] },
    [["a", "v", "photon"], ["v", "b", "axion"], ["v", "m", "virtual-photon"]]));
  add("bsm", "leptoquark", build({ a: [0, 10], b: [0, 170], l: [110, 90], r: [220, 90], v: [330, 30], w: [330, 150], c: [450, -10], d: [450, 65], e: [450, 115], f: [450, 190] },
    [["a", "l", "gluon"], ["b", "l", "gluon"], ["l", "r", "gluon"], ["r", "v", "leptoquark"], ["r", "w", "anti-leptoquark"], ["v", "c", "b"], ["v", "d", "antitau"], ["w", "e", "tau"], ["w", "f", "anti-b"]]));
  add("bsm", "chargedhiggs", reaction("t > b H+, H+ > tau+ nu_tau"));
  add("bsm", "hnl", build({ a: [0, 20], b: [0, 180], l: [120, 100], r: [240, 100], m: [450, 10], v: [330, 160], n: [450, 90], w: [400, 220], c: [520, 170], d: [520, 270] },
    [["a", "l", "q"], ["b", "l", "anti-q-prime"], ["l", "r", "w-plus"], ["r", "m", "lepton-plus"], ["r", "v", "heavy-neutrino"], ["v", "n", "lepton-plus"], ["v", "w", "w-minus"], ["w", "c", "q-prime"], ["w", "d", "anti-q"]]));
  add("bsm", "contact", build({ a: [0, 0], b: [0, 180], c: [300, 0], d: [300, 180], v: [150, 90, { marker: "square", size: 7, label: "C/\\Lambda^2" }] },
    [["a", "v", "q"], ["b", "v", "anti-q"], ["v", "c", "lepton-minus"], ["v", "d", "lepton-plus"]]));

  // ---- Parts: every line and marker with its name ----
  const lines = [["straight", 1], ["wave", 0], ["coil", 0], ["dashed", 0], ["dotted", 1], ["straight", 0], ["double", 0], ["triple", 0], ["zigzag", 0], ["doublewave", 0], ["wavestraight", 0], ["coilstraight", 0]];
  const tex = ["f", "\\gamma, W, Z", "g", "H", "c", "", "N", "p", "\\mathbb{P}", "G", "\\tilde{\\chi}", "\\tilde{g}"];
  add("parts", "parts", build(
    Object.fromEntries([...lines.flatMap((_, i) => [["a" + i, [(i % 2) * 300, Math.floor(i / 2) * 50]], ["b" + i, [(i % 2) * 300 + 180, Math.floor(i / 2) * 50]]]),
      ...["bullet", "open", "square", "times", "cross", "black", "blob", "gray", "white"].map((marker, i) => ["m" + i, [20 + i * 58, 320, { marker, ...(i > 4 ? { size: i === 5 ? 9 : 20 } : {}) }]])]),
    lines.map(([pattern, arrow], i) => { const { lineKind, arrow: extra } = model.styleFields(pattern, arrow); return ["a" + i, "b" + i, lineKind + "|" + tex[i], extra && { arrow: extra }]; })));

  FeynmanDrawingBoard.examples = examples;
})();
