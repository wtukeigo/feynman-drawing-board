(() => {
  const { model, createSampleDiagram } = FeynmanDrawingBoard;
  const preset = id => ({ kind: "preset", id });
  const examples = [];
  // title: a string, or {ja, en}. A diagram takes the title in the language of the moment it is opened.
  function register(group, diagram, keywords, title = diagram.title) {
    examples.push({ group, diagram, title, keywords, number: String(examples.length + 1).padStart(2, "0"),
      open: () => ({ ...diagram, title: I18N.say(title) }) });
  }

  function build(title, points, links) {
    let d = model.createDiagram(title.en ?? title);
    for (const [id, [x, y]] of Object.entries(points)) d = model.addVertex(d, { id, x, y });
    for (const [from, to, species, bend, external] of links) {
      const particle = species === "φ" ? { kind: "custom", name: "φ" } : preset(species);
      d = model.addEdge(d, { from, to, particle, bend,
        lineKind: species === "φ" ? "scalar" : undefined });
      if (external) d = model.updateVertex(d, external, { marker: "none" });
    }
    return d;
  }

  const pair = { a:[90,90], b:[90,270], c:[630,90], d:[630,270] };
  const horizontal = { ...pair, l:[270,180], r:[450,180] };
  const vertical = { ...pair, l:[360,90], r:[360,270] };
  const legs = (p,q,s,t,across=false) => [
    ["a","l",p,0,"a"], ["b",across?"r":"l",q,0,"b"],
    [across?"l":"r","c",s,0,"c"], ["r","d",t,0,"d"]
  ];
  const scatter = T("ex.scatter"), decay = T("ex.decay"), loop = T("ex.loop");
  register(scatter, createSampleDiagram(), T("words.mumu"));
  register(scatter, build("e⁻ e⁺ → τ⁻ τ⁺", horizontal, [
    ...legs("electron","positron","tau","antitau"), ["l","r","virtual-photon"]
  ]), T("words.tautau"));
  for (const [target,name] of [["muon","μ⁻"],["electron","e⁻"]]) {
    const title = T("ex.t", {process: "e⁻ "+name+" → e⁻ "+name});
    register(scatter, build(title, vertical, [
      ...legs("electron",target,"electron",target,true), ["l","r","virtual-photon"]
    ]), T(target==="muon"?"words.emu":"words.moller"), title);
  }
  register(scatter, build(T("ex.compton"), horizontal, [
    ...legs("electron","photon","electron","photon"), ["l","r","electron"]
  ]), T("words.compton"), T("ex.compton"));
  register(scatter, build(T("ex.gluon"), vertical, [
    ...legs("u","d","u","d",true), ["l","r","virtual-gluon"]
  ]), T("words.gluon"), T("ex.gluon"));
  for (const [parent,p,q,title,keywords] of [
    ["z","muon","antimuon","Z → μ⁻ μ⁺",T("words.zmumu")],
    ["w-minus","electron","antinu-e","W⁻ → e⁻ ν̄ₑ",T("words.wenu")],
    ["higgs","b","anti-b","H → b b̄",T("words.hbb")]
  ]) {
    register(decay, build(title, {a:[120,180],j:[330,180],b:[600,75],c:[600,285]}, [
      ["a","j",parent,0,"a"], ["j","b",p,0,"b"], ["j","c",q,0,"c"]
    ]), keywords);
  }
  const two = { a:[90,180], l:[240,180], r:[480,180], b:[630,180] };
  const ends = p => [["a","l",p,0,"a"], ["r","b",p,0,"b"]];
  register(loop, build(T("ex.vacuum"), two, [
    ...ends("photon"), ["l","r","electron",-1], ["r","l","electron",-1]
  ]), T("words.vacuum"), T("ex.vacuum"));
  register(loop, build(T("ex.self"), two, [
    ...ends("electron"), ["l","r","electron"], ["l","r","photon",-2]
  ]), T("words.self"), T("ex.self"));
  const scalar = legs("φ","φ","φ","φ");
  register(scatter, build(T("ex.phi3"), horizontal, [...scalar, ["l","r","φ"]]), T("words.scalar"), T("ex.phi3"));
  register(loop, build(T("ex.bubble"), horizontal, [
    ...scalar, ["l","r","φ",-1], ["l","r","φ",1]
  ]), T("words.bubble"), T("ex.bubble"));
  register(loop, build(T("ex.tadpole"), {a:[120,210],j:[360,210],b:[600,210]}, [
    ["a","j","φ",0,"a"], ["j","b","φ",0,"b"], ["j","j","φ",1]
  ]), T("words.tadpole"), T("ex.tadpole"));
  register(loop, build(T("ex.sunset"), two, [
    ...ends("φ"), ...[-1,0,1].map(bend=>["l","r","φ",bend])
  ]), T("words.sunset"), T("ex.sunset"));
  FeynmanDrawingBoard.examples = examples;
})();
