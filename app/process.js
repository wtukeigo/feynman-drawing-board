// From a reaction to diagrams: "g g > t t~" lists the tree diagrams of the Standard Model with positions.
// Hadrons and processes that start at one loop use effective vertices; anything else gets a general shape.
(() => {
  "use strict";

  const { particles, model } = globalThis.FeynmanDrawingBoard;
  const { get, anti } = particles;
  const isAnti = id => model.lineKinds[get(id)?.lineKind]?.arrow === -1;
  const isNew = id => get(id)?.group === "bsm";

  // ---- Vertices: three or four particles, all going out, with a cost for sorting. ----
  const vertices = [];
  const seen = new Set();
  function rule(cost, list, extra = {}) {
    for (const legs of [list, list.map(anti)]) {
      const key = [...legs, extra.loop].sort().join(" ");
      if (!seen.has(key)) { seen.add(key); vertices.push({ legs, cost, ...extra }); }
    }
  }
  const up = ["u", "c", "t"], down = ["d", "s", "b"];
  const charged = ["electron", "muon", "tau"], neutral = ["nu-e", "nu-mu", "nu-tau"];
  for (const q of [...up, ...down, "q"]) {
    rule(1, [anti(q), q, "gluon"]);
    rule(3, [anti(q), q, "photon"]);
    rule(3.2, [anti(q), q, "z"]);
  }
  // CKM: the further from the diagonal, the later in the list.
  const ckm = [[0, 2, 6], [2, 0, 4], [6, 4, 0]];
  up.forEach((u, i) => down.forEach((d, j) => rule((u === "t" ? 2.9 : 3.1) + ckm[i][j], [anti(u), d, "w-plus"])));
  rule(3.1, [anti("q"), "q-prime", "w-plus"]);
  rule(3.1, [anti("q-prime"), "q", "w-plus"]);
  charged.forEach((l, i) => {
    rule(3, [anti(l), l, "photon"]);
    rule(3.2, [anti(l), l, "z"]);
    rule(3.2, [anti(neutral[i]), neutral[i], "z"]);
    rule(3.1, [anti(neutral[i]), l, "w-plus"]);
    rule(3.1, ["antineutrino", l, "w-plus"], { nameless: true });
  });
  rule(3, ["lepton-plus", "lepton-minus", "photon"]);
  rule(3.2, ["lepton-plus", "lepton-minus", "z"]);
  rule(3.2, ["antineutrino", "neutrino", "z"]);
  rule(3.1, ["antineutrino", "lepton-minus", "w-plus"]);
  rule(3.2, ["antinu-l", "nu-l", "z"]);
  rule(3.1, ["antinu-l", "lepton-minus", "w-plus"]);
  for (const f of ["t", "b", "tau", "c", "muon"]) rule(f === "t" ? 2 : 4.5, [anti(f), f, "higgs"]);
  rule(1, ["gluon", "gluon", "gluon"]);
  rule(2, ["gluon", "gluon", "gluon", "gluon"]);
  rule(3, ["w-plus", "w-minus", "photon"]);
  rule(3.1, ["w-plus", "w-minus", "z"]);
  rule(3, ["w-plus", "w-minus", "higgs"]);
  rule(3, ["z", "z", "higgs"]);
  rule(4, ["higgs", "higgs", "higgs"]);
  for (const pair of [["photon", "photon"], ["photon", "z"], ["z", "z"], ["w-plus", "w-minus"], ["higgs", "higgs"]]) rule(6.1, ["w-plus", "w-minus", ...pair]);
  rule(6.2, ["higgs", "higgs", "z", "z"]);
  // One loop, drawn as a triangle or a box: loop names the line in it.
  rule(8, ["gluon", "gluon", "higgs"], { loop: "t" });
  for (const boson of ["photon", "z"]) {
    rule(10, ["photon", boson, "higgs"], { loop: "w" });
    rule(10.1, ["photon", boson, "higgs"], { loop: "t" });
  }
  rule(9, ["gluon", "gluon", "higgs", "higgs"], { loop: "t" });
  for (const pair of [["photon", "photon"], ["photon", "z"], ["z", "z"], ["w-plus", "w-minus"]]) rule(11, ["gluon", "gluon", ...pair], { loop: "q" });
  rule(12, ["photon", "photon", "photon", "photon"], { loop: "fermion" });
  for (const [a, b, cost] of [["b", "s", 12], ["b", "d", 14], ["s", "d", 14]]) {
    for (const boson of ["photon", "z", "gluon"]) rule(cost + (boson === "z" ? 0.3 : 0), [anti(a), b, boson], { penguin: [a, b, boson], inside: "t" });
  }
  // Hadrons as they appear in neutrino, decay and flavour physics.
  const hadron = (cost, legs, extra) => rule(cost, legs, { hadron: true, ...extra });
  hadron(3, ["antiproton", "proton", "photon"]); hadron(3.5, ["antineutron", "neutron", "photon"]); hadron(3, ["antinucleon", "nucleon", "photon"]);
  for (const n of ["proton", "neutron", "nucleon"]) hadron(3.2, [anti(n), n, "z"]);
  hadron(3.1, ["antineutron", "proton", "w-minus"]); hadron(3.1, ["antinucleon", "nucleon", "w-minus"]);
  hadron(2, ["antiproton", "proton", "pi-zero"]); hadron(2, ["antineutron", "neutron", "pi-zero"]); hadron(2, ["antineutron", "proton", "pi-minus"]);
  hadron(3, ["pi-plus", "pi-minus", "photon"]); hadron(2, ["pi-plus", "pi-minus", "rho-zero"]); hadron(3, ["pi-plus", "pi-zero", "w-minus"]);
  hadron(7, ["pi-zero", "photon", "photon"]); hadron(7, ["eta", "photon", "photon"]);
  hadron(4, ["k-minus", "pi-zero", "w-plus"]); hadron(4, ["anti-k-zero", "pi-minus", "w-plus"]);
  hadron(4, ["b-zero", "d-plus", "w-minus"]); hadron(4, ["b-zero", "d-star-plus", "w-minus"]); hadron(4, ["b-plus", "d-zero", "w-minus"]); hadron(4, ["b-plus", "d-star-zero", "w-minus"]);
  hadron(4, ["anti-d-zero", "k-minus", "w-plus"]); hadron(4, ["d-minus", "anti-k-zero", "w-plus"]);
  hadron(4, ["bs-zero", "ds-plus", "w-minus"]); hadron(4, ["k-long", "pi-minus", "w-plus"]); hadron(3, ["rho-plus", "pi-minus", "pi-zero"]);
  hadron(4, ["antilambda", "proton", "w-minus"]); hadron(4, ["anti-lambda-b", "lambda-c", "w-minus"]); hadron(4, ["anti-lambda-c", "lambda", "w-plus"]);
  hadron(2, ["antiproton", "lambda", "k-plus"]); hadron(2, ["antineutron", "lambda", "k-zero"]);
  for (const nucleus of ["nucleus", "oxygen", "deuteron", "helium", "carbon", "aluminium", "argon", "iron", "germanium", "xenon"]) { hadron(3, [nucleus, nucleus, "photon"]); hadron(3.2, [nucleus, nucleus, "z"]); }
  // Flavour-changing neutral currents. Between two spin-0 mesons a photon is always virtual.
  for (const [from, to, spin] of [["b-plus", "k-minus", 0], ["b-plus", "k-star-minus", 1], ["b-zero", "anti-k-zero", 0], ["b-zero", "anti-k-star-zero", 1], ["bs-zero", "phi", 1], ["k-minus", "pi-plus", 0]]) {
    hadron(9, [from, to, "photon"], { virtualOnly: spin === 0 });
    hadron(9.3, [from, to, "z"]);
  }
  for (const [delta, n, pion] of [["delta-pp", "proton", "pi-plus"], ["delta-p", "proton", "pi-zero"], ["delta-p", "neutron", "pi-plus"], ["delta-0", "proton", "pi-minus"], ["delta-0", "neutron", "pi-zero"], ["delta-m", "neutron", "pi-minus"]]) hadron(delta === "delta-pp" ? 0.8 : 1, [anti(delta), n, pion]);
  for (const [n, delta, boson] of [["proton", "delta-pp", "w-minus"], ["neutron", "delta-p", "w-minus"], ["proton", "delta-0", "w-plus"], ["neutron", "delta-m", "w-plus"], ["proton", "delta-p", "z"], ["neutron", "delta-0", "z"], ["proton", "delta-p", "photon"], ["neutron", "delta-0", "photon"]]) hadron(2, [anti(n), delta, boson]);
  // New physics. These lines appear inside a diagram only if a new particle is among the outer ones.
  const fermions = [...up, ...down, "q", ...charged, ...neutral].map(f => [anti(f), f]).concat([["lepton-plus", "lepton-minus"], ["antineutrino", "neutrino"]]);
  for (const pair of [...fermions, ["anti-dark-matter", "dark-matter"]]) { rule(3.3, [...pair, "z-prime"]); rule(3.6, [...pair, "dark-photon"]); }
  for (const pair of [["anti-u", "d"], ["anti-c", "s"], ["anti-t", "b"], ["anti-q", "q-prime"], ["anti-q-prime", "q"], ["antineutrino", "lepton-minus"], ["antinu-l", "lepton-minus"], ...charged.map((l, i) => [anti(neutral[i]), l])]) rule(3.3, [...pair, "w-prime-plus"]);
  rule(3.5, ["anti-dark-matter", "dark-matter", "higgs"]); rule(3.5, ["anti-dark-matter", "dark-matter", "scalar"]);
  for (const s of ["heavy-higgs", "pseudoscalar", "scalar"]) { for (const f of ["t", "b", "tau", "muon"]) rule(4, [anti(f), f, s]); rule(8, ["gluon", "gluon", s], { loop: "t" }); rule(10, ["photon", "photon", s], { loop: "t" }); }
  rule(4, ["heavy-higgs", "higgs", "higgs"]); rule(4, ["pseudoscalar", "z", "higgs"]); rule(4, ["heavy-higgs", "w-plus", "w-minus"]); rule(4, ["heavy-higgs", "z", "z"]);
  rule(3.5, ["anti-t", "b", "h-plus"]); rule(3.5, ["antinu-tau", "tau", "h-plus"]); rule(4, ["anti-c", "s", "h-plus"]);
  for (const v of ["photon", "z"]) { rule(3.2, ["h-plus", "h-minus", v]); rule(3.2, ["h-plusplus", "h-minusminus", v]); }
  for (const l of [...charged, "lepton-minus"]) rule(3.5, [l, l, "h-plusplus"]);
  rule(4, ["w-minus", "w-minus", "h-plusplus"]);
  for (const v of ["photon", "gluon", "z"]) rule(4, [v, v, "graviton"]);
  for (const pair of fermions) rule(4, [...pair, "graviton"]);
  rule(4, ["photon", "photon", "axion"]); rule(4, ["antinucleon", "nucleon", "axion"]); rule(4, ["positron", "electron", "axion"]);
  charged.forEach((l, i) => { rule(4, ["heavy-neutrino", l, "w-plus"]); rule(4.2, ["heavy-neutrino", neutral[i], "z"]); rule(4.4, ["heavy-neutrino", neutral[i], "higgs"]); });
  rule(4, ["heavy-neutrino", "lepton-minus", "w-plus"]); rule(4.2, ["heavy-neutrino", "neutrino", "z"]);
  rule(4, ["anti-vectorlike-top", "b", "w-plus"]); rule(4.1, ["anti-vectorlike-top", "t", "z"]); rule(4.2, ["anti-vectorlike-top", "t", "higgs"]); rule(1, ["anti-vectorlike-top", "vectorlike-top", "gluon"]);
  rule(3.5, ["anti-leptoquark", "b", "antitau"]); rule(3.6, ["anti-leptoquark", "t", "antinu-tau"]); rule(3.7, ["anti-leptoquark", "q", "lepton-plus"]);
  for (const s of ["leptoquark", "squark", "stop", "sbottom"]) { rule(1, [anti(s), s, "gluon"]); rule(2, [anti(s), s, "gluon", "gluon"]); }
  // Supersymmetry.
  rule(1, ["gluino", "gluino", "gluon"]);
  for (const [s, f] of [["squark", "q"], ["stop", "t"], ["sbottom", "b"], ["slepton", "lepton-minus"], ["selectron", "electron"], ["smuon", "muon"], ["stau", "tau"], ["sneutrino", "neutrino"]]) {
    const coloured = ["squark", "stop", "sbottom"].includes(s);
    if (coloured) rule(1.5, ["gluino", anti(f), s]);
    else { rule(3.2, [anti(s), s, "z"]); if (s !== "sneutrino") rule(3, [anti(s), s, "photon"]); }
    rule(3.4, [anti(s), f, "neutralino"]); rule(3.6, [anti(s), f, "neutralino-2"]);
  }
  rule(3.5, ["anti-stop", "b", "chargino-plus"]); rule(3.5, ["anti-sbottom", "t", "chargino-minus"]); rule(3.5, ["anti-squark", "q-prime", "chargino-plus"]);
  rule(3.5, ["anti-sneutrino", "lepton-minus", "chargino-plus"]); rule(3.5, ["anti-slepton", "neutrino", "chargino-minus"]);
  for (const n of ["neutralino", "neutralino-2"]) rule(3.2, ["chargino-minus", n, "w-plus"]);
  for (const v of ["z", "higgs"]) { rule(3.4, ["neutralino", "neutralino-2", v]); rule(3.6, ["neutralino", "neutralino", v]); }
  for (const v of ["photon", "z"]) rule(3.2, ["chargino-plus", "chargino-minus", v]);
  rule(4, ["neutralino", "gravitino", "photon"]); rule(4, ["neutralino", "gravitino", "z"]); rule(4, ["neutralino", "gravitino", "higgs"]); rule(4, ["anti-stau", "tau", "gravitino"]);
  // A meson that turns into a W or a photon.
  const annihilations = new Map([["pi", "w"], ["k", "w"], ["d", "w"], ["ds", "w"], ["b", "w"], ["bc", "w"], ["rho", "w"]].flatMap(([m, w]) =>
    [[`${m}-plus`, `${w}-plus`], [`${m}-minus`, `${w}-minus`]]).concat([["j-psi", "photon"], ["upsilon", "photon"], ["phi", "photon"], ["omega", "photon"], ["rho-zero", "photon"]]));

  // decays.get("a b"): every X with X -> a b (and, for four legs, X -> a b c).
  const decays = new Map();
  function decay(children, parent, entry) {
    const key = [...children].sort().join(" ");
    if (!decays.has(key)) decays.set(key, []);
    if (!decays.get(key).some(d => d.parent === parent && d.loop === entry.loop)) decays.get(key).push({ parent, ...entry });
  }
  for (const { legs, ...entry } of vertices) legs.forEach((leg, i) => decay(legs.filter((_, j) => j !== i), anti(leg), entry));

  // ---- Trees ----
  const maxLegs = 7, maxTrees = 400;
  const size = mask => { let n = 0; for (; mask; mask &= mask - 1) n += 1; return n; };
  // All ways for one particle to become the given particles. Node: {particle, leg} or {particle, children, entry}.
  function trees(legs, root) {
    const full = (1 << legs.length) - 1, currents = new Map(), withNew = [root, ...legs].some(isNew);
    const current = mask => currents.get(mask) ?? [];
    const order = Array.from({ length: full }, (_, i) => i + 1).sort((a, b) => size(a) - size(b) || a - b);
    for (const mask of order) {
      const found = [];
      if (size(mask) === 1) {
        const leg = Math.log2(mask);
        found.push({ particle: legs[leg], leg, cost: 0 });
        // A light meson made by a W or a photon: tau- > pi- nu.
        const source = annihilations.get(legs[leg]);
        if (source) found.push({ particle: source, children: [{ particle: legs[leg], leg, cost: 0 }], entry: { hadron: true }, cost: 6 });
      } else {
        const low = mask & -mask;
        const join = (parts, cost) => {
          const key = parts.map(p => p.particle).sort().join(" ");
          for (const { parent, ...entry } of decays.get(key) ?? []) {
            if (!withNew && isNew(parent)) continue;
            if (mask === full && parent !== root && annihilations.get(root) !== parent) continue;
            found.push({ particle: parent, children: parts, entry, cost: cost + entry.cost });
          }
        };
        for (let a = (mask - 1) & mask; a; a = (a - 1) & mask) {
          if (!(a & low)) continue;
          const rest = mask ^ a;
          for (const p of current(a)) for (const q of current(rest)) join([p, q], p.cost + q.cost);
          for (let b = (rest - 1) & rest; b; b = (b - 1) & rest) {
            if (b < (rest ^ b)) continue;
            for (const p of current(a)) for (const q of current(b)) for (const r of current(rest ^ b)) join([p, q, r], p.cost + q.cost + r.cost);
          }
        }
      }
      found.sort((a, b) => a.cost - b.cost);
      currents.set(mask, found.slice(0, maxTrees));
    }
    return current(full).flatMap(tree => tree.particle === root ? [tree]
      : annihilations.get(root) === tree.particle ? [{ particle: root, children: [tree], entry: { hadron: true }, cost: tree.cost + 5 }] : []);
  }

  // ---- Positions ----
  const column = 150, row = 90;
  /**
   * Incoming particles on the left, outgoing on the right, nothing crossing.
   * tree: the first incoming particle turns into everything else; leg 0 is the second incoming one if there are two.
   */
  function place(tree, incoming, title) {
    let d = model.createDiagram(title);
    const two = incoming.length === 2, secondLeg = two ? 0 : -1;
    const holds = (node, leg) => node.leg === leg || (node.children ?? []).some(child => holds(child, leg));
    const firstLeg = node => node.leg ?? Math.min(...node.children.map(firstLeg));
    // The spine runs from the first incoming particle to the second.
    const spine = [];
    for (let node = tree; node?.children; node = two && node.children.find(child => holds(child, secondLeg))) spine.push(node);
    const branches = spine.map(node => node.children.filter(child => !spine.includes(child) && child.leg !== secondLeg).sort((a, b) => firstLeg(a) - firstLeg(b)));
    const leaves = node => node.children ? [...node.children].sort((a, b) => firstLeg(a) - firstLeg(b)).flatMap(leaves) : [node];
    const depth = node => node.children ? 1 + Math.max(...node.children.map(depth)) : 0;
    const out = branches.flatMap(list => list.flatMap(leaves));
    const heights = new Map(out.map((leaf, i) => [leaf, (i - (out.length - 1) / 2) * (out.length === 2 ? 2 * row : row * 1.1)]));
    const reach = Math.max(1, ...branches.flat().map(depth).map(n => n + 1));
    const mean = list => list.reduce((sum, v) => sum + v, 0) / list.length;
    const height = node => heights.has(node) ? heights.get(node) : mean(leaves(node).map(height));
    const names = new Map();
    let n = 0;
    const point = (x, y, spec) => { const id = `p${++n}`; d = model.addVertex(d, { id, x: Math.round(x), y: Math.round(y), marker: "none", ...spec }); return id; };
    const join = (from, to, particle, patch) => { d = model.addEdge(d, { from, to, particle: particle.kind ? particle : { kind: "preset", id: particle }, ...patch }); };
    const markOf = node => node.entry?.hadron ? { marker: "bullet" } : {};

    const spread = Math.max(...heights.values(), row * 0.9);
    const spineY = spine.map((node, i) => {
      const hanging = branches[i].flatMap(leaves).map(height);
      if (spine.length === 1) return hanging.length ? mean(hanging) : 0;
      return 0.6 * (hanging.length ? mean(hanging) : (i / (spine.length - 1) * 2 - 1) * spread);
    });
    // Keep the spine in order and apart.
    for (let i = 1; i < spineY.length; i += 1) spineY[i] = Math.max(spineY[i], spineY[i - 1] + 70);
    spine.forEach((node, i) => names.set(node, point(column, spineY[i], markOf(node))));
    function grow(node, parent, x) {
      if (!node.children) {
        join(names.get(parent), point((reach + 1) * column, heights.get(node)), node.particle);
        return;
      }
      const id = point(x, height(node), markOf(node));
      names.set(node, id);
      join(names.get(parent), id, node.particle);
      for (const child of [...node.children].sort((a, b) => firstLeg(a) - firstLeg(b))) grow(child, node, x + column);
    }
    const tip = two ? spread : spineY[0];
    join(point(0, two ? -tip : tip), names.get(spine[0]), incoming[0]);
    if (two) join(point(0, tip), names.get(spine.at(-1)), incoming[1]);
    spine.forEach((node, i) => {
      // Exchanged upright: the sign of a W depends on the direction, so it is left out. Antifermions become fermions going back.
      const next = spine[i + 1], id = next?.particle.id;
      if (next && /^w-(plus|minus)$/.test(id)) join(names.get(node), names.get(next), "w");
      else if (next && isAnti(id)) join(names.get(next), names.get(node), anti(id));
      else if (next) join(names.get(node), names.get(next), next.particle);
      for (const child of branches[i]) grow(child, node, 2 * column);
    });
    for (const [node, id] of names) {
      if (node.entry?.loop || node.entry?.penguin) d = openLoop(d, id, node.entry);
    }
    return shift(d);
  }
  function shift(d) {
    const x = Math.min(...d.vertices.map(v => v.x)), y = Math.min(...d.vertices.map(v => v.y));
    return { ...d, vertices: d.vertices.map(v => ({ ...v, x: v.x - x + 90, y: v.y - y + 90 })) };
  }
  // Replace an effective vertex by its triangle or box.
  function openLoop(d, id, { loop, penguin, inside }) {
    const centre = d.vertices.find(v => v.id === id), lines = d.edges.filter(e => e.from === id || e.to === id);
    const around = lines.map(edge => {
      const far = d.vertices.find(v => v.id === (edge.from === id ? edge.to : edge.from));
      return { edge, angle: Math.atan2(far.y - centre.y, far.x - centre.x), length: Math.hypot(far.x - centre.x, far.y - centre.y) };
    }).sort((a, b) => a.angle - b.angle);
    // A regular triangle or square, turned so that its corners face the lines as well as they can.
    const step = 2 * Math.PI / around.length, r = Math.min(48, ...around.map(line => line.length * 0.4));
    const turn = Math.atan2(around.reduce((sum, { angle }, i) => sum + Math.sin(angle - i * step), 0), around.reduce((sum, { angle }, i) => sum + Math.cos(angle - i * step), 0));
    const corners = around.map(({ edge }, i) => {
      const corner = `${id}-${edge.id}`;
      d = model.addVertex(d, { id: corner, marker: "none", x: Math.round(centre.x + r * Math.cos(turn + i * step)), y: Math.round(centre.y + r * Math.sin(turn + i * step)) });
      d = model.updateEdge(d, edge.id, edge.from === id ? { from: corner } : { to: corner });
      return { corner, edge, species: edge.particle.id };
    });
    d = { ...d, vertices: d.vertices.filter(v => v.id !== id) };
    const link = (a, b, particle, patch) => { d = model.addEdge(d, { from: a.corner, to: b.corner, particle: { kind: "preset", id: particle }, ...patch }); };
    if (loop) corners.forEach((corner, i) => link(corner, corners[(i + 1) % corners.length], loop, i ? { label: null } : {}));
    else {
      const boson = corners.find(c => c.species === penguin[2]), quarks = corners.filter(c => c !== boson);
      // Follow the arrow: into the corner on one quark line, out of it on the other.
      const enters = quarks.find(c => (d.edges.find(e => e.id === c.edge.id).to === c.corner) !== isAnti(c.species)) ?? quarks[0];
      const leaves = quarks.find(c => c !== enters);
      // Two antiquarks: the same line, named as the antiquark.
      const [first, last, particle] = isAnti(enters.species) && isAnti(leaves.species) ? [leaves, enters, anti(inside)] : [enters, leaves, inside];
      link(first, boson, particle);
      link(boson, last, particle, { label: null });
      link(enters, leaves, "w");
    }
    return d;
  }

  // ---- General shapes for anything the rules do not know ----
  const custom = name => ({ kind: "custom", name });
  function general(incoming, outgoing, title, chains) {
    const two = incoming.length === 2, k = outgoing.length, results = [];
    const wrap = (node, name) => results.push({ diagram: place(extend(node, chains).tree, incoming, title), name });
    const second = two ? [{ particle: incoming[1], leg: 0, beam: true }] : [];
    const out = outgoing.map((particle, i) => ({ particle, leg: i + (two ? 1 : 0) }));
    const X = custom("X");
    if (two && k >= 2) {
      wrap({ children: [...second, { particle: X, children: out }] }, T("shape.s"));
      if (k === 2) {
        wrap({ children: [out[0], { particle: X, children: [...second, out[1]] }] }, T("shape.t"));
        if (JSON.stringify(outgoing[0]) !== JSON.stringify(outgoing[1])) wrap({ children: [out[1], { particle: X, children: [...second, out[0]] }] }, T("shape.u"));
        else if (!chains.length) results.push({ diagram: cross(results.at(-1).diagram), name: T("shape.u") });
      }
    }
    if (!two && k >= 3) wrap({ children: [out[0], { particle: X, children: out.slice(1) }] }, T("shape.cascade"));
    if (k > 1) wrap({ children: [...second, ...out] }, T("process.contact"));
    const blob = place(extend({ children: [...second, ...out] }, chains).tree, incoming, title);
    // The vertex where the incoming lines end.
    const middle = blob.vertices.find(v => v.id === blob.edges[0].to);
    results.push({ diagram: middle ? model.updateVertex(blob, middle.id, { marker: "blob", size: 30 }) : blob, name: T("shape.blob") });
    return results;
  }

  // ---- Reading what was typed ----
  const arrow = /\s*(?:-+>|=+>|→|⟶|>)\s*/;
  /** True when the text is a reaction and not a word to search for. */
  const isProcess = text => arrow.test(text);
  function side(text) {
    const words = text.trim().replace(/(^|\s)\+(?=\s|$)/g, " ").split(/\s+/).filter(Boolean);
    return words.map(word => {
      // h is the Higgs boson here, N and A stay as they are.
      const found = word === "h" ? get("higgs") : particles.find(word);
      return { name: word, particle: found ? { kind: "preset", id: found.id } : custom(word) };
    });
  }
  /** Read "a b > c d, c > e f". Returns {incoming, outgoing, chains} or throws a Problem. */
  function read(text) {
    const parts = text.replace(/[()]/g, " ").split(",").map(part => part.trim()).filter(Boolean).map(part => {
      const sides = part.split(arrow);
      if (sides.length !== 2) throw new Problem("process.arrow");
      return { incoming: side(sides[0]), outgoing: side(sides[1]) };
    });
    if (!parts.length) throw new Problem("process.arrow");
    const [{ incoming, outgoing }, ...chains] = parts;
    if (!incoming.length || !outgoing.length) throw new Problem("process.sides");
    if (incoming.length > 2) throw new Problem("process.incoming");
    if (incoming.length + outgoing.length > maxLegs + 1) throw new Problem("process.long", { n: maxLegs + 1 });
    for (const chain of chains) if (chain.incoming.length !== 1 || !chain.outgoing.length) throw new Problem("process.chain");
    return { incoming, outgoing, chains };
  }
  // Continue an outgoing particle into its decay: t t~, t > W+ b, W+ > l+ nu.
  // A decay written once holds for every such particle; written twice, each takes its own.
  function extend(tree, chains) {
    const used = new Set();
    let next = 100;
    const walk = (node, above = []) => {
      if (node.children) return { ...node, children: node.children.map(child => walk(child, above)) };
      const fitting = chains.filter(chain => !above.includes(chain) && sameParticle(chain.incoming[0].particle, node.particle));
      const chain = fitting.find(c => !used.has(c)) ?? fitting.at(-1);
      if (!chain || node.beam) return node;
      used.add(chain);
      const out = chain.outgoing.map(p => p.particle);
      const known = out.every(p => p.kind === "preset") && node.particle.kind === "preset" ? trees(out.map(p => ruleId(p.id)), ruleId(node.particle.id))[0] : null;
      const raw = known ? presets(known) : { children: out.map((particle, leg) => ({ particle, leg })) };
      // Later decays keep their place next to the particle they come from.
      const renumber = child => child.children ? { ...child, children: child.children.map(renumber) } : { ...child, leg: node.leg + (child.leg + 1) / (next *= 10) };
      const grown = { ...renumber(raw), particle: node.particle };
      return { ...grown, children: grown.children.map(child => walk(child, [...above, chain])) };
    };
    return { tree: walk(tree), unused: chains.filter(chain => !used.has(chain)) };
  }
  const sameParticle = (a, b) => a.kind === b.kind && (a.kind === "preset" ? a.id === b.id : a.name === b.name);
  const presets = node => ({ ...node, particle: typeof node.particle === "string" ? { kind: "preset", id: node.particle } : node.particle, ...(node.children ? { children: node.children.map(presets) } : {}) });

  const nameOf = p => p.kind === "preset" ? get(p.id).displayName + (get(p.id).subscript ?? "") : p.name;
  // gamma* and Z* follow the rules of the photon and the Z.
  const ruled = { "virtual-photon": "photon", "virtual-gluon": "gluon", "virtual-w": "w-plus", "virtual-w-plus": "w-plus", "virtual-w-minus": "w-minus", "virtual-z": "z", "virtual-higgs": "higgs" };
  const ruleId = id => ruled[id] ?? id;
  // What may collide inside two protons. The second list is used when the first gives nothing.
  const partons = [
    [["gluon", "gluon"], ["q", "anti-q"], ["gluon", "q"], ["u", "anti-d"], ["d", "anti-u"]],
    [["u", "d"], ["u", "b"], ["gluon", "b"], ["u", "anti-u"], ["d", "anti-d"], ["b", "anti-b"]]
  ];
  const jets = [["gluon", "q", "anti-q"], ["gluon", "u", "d", "anti-u", "anti-d"]];
  const product = lists => lists.reduce((all, list) => all.flatMap(head => list.map(item => [...head, item])), [[]]);
  /** Lines and markers only, to find equal drawings. */
  const drawing = d => JSON.stringify([d.vertices.map(v => [v.x, v.y, v.marker]), d.edges.map(e => [e.from, e.to, e.particle, e.lineKind])]);
  /** The crossed diagram of two equal outgoing particles. */
  function cross(d) {
    const [a, b] = d.vertices.filter(v => d.edges.filter(e => e.from === v.id || e.to === v.id).length === 1).sort((a, b) => b.x - a.x);
    return { ...d, vertices: d.vertices.map(v => v === a ? { ...v, y: b.y } : v === b ? { ...v, y: a.y } : v), edges: d.edges.map(e => e.to === b.id ? { ...e, over: true } : e) };
  }
  /**
   * Diagrams for a typed reaction, the most important first.
   * @param {string} text
   * @returns {{title: string, results: {diagram: Diagram, name: {ja: string, en: string}}[]}}
   */
  function generate(text, limit = 24) {
    const { incoming, outgoing, chains } = read(text);
    const ins = incoming.map(p => p.particle), outs = outgoing.map(p => p.particle);
    const title = ins.map(nameOf).join(" ") + " → " + outs.map(nameOf).join(" ");
    const results = [];
    let unused = [];
    /** All trees for these beams; outIds are the outgoing particles with every jet decided. */
    function collect(beams, outIds, beamName) {
      const two = beams.length === 2, [first, second] = beams.map(ruleId), out = outIds.map(ruleId);
      const legs = [...(two ? [anti(second)] : []), ...out];
      if (legs.length > maxLegs || (legs.length < 2 && !annihilations.has(first))) return;
      const outside = leg => two && leg === 0 ? beams[1] : outIds[leg - (two ? 1 : 0)];
      const typed = node => node.children ? { ...node, children: node.children.map(typed) } : two && node.leg === 0 ? { ...node, beam: true } : { ...node, particle: outside(node.leg) };
      const spine = node => two && (node.leg === 0 || (node.children ?? []).some(spine));
      for (const found of trees(legs, first)) {
        const inner = [];
        let loops = 0, allowed = true, { cost } = found;
        (function walk(node, top) {
          if (!node.children) return;
          const { loop, penguin, virtualOnly, nameless } = node.entry;
          // Exchanged upright, an antifermion is drawn as the fermion going back.
          if (!top) inner.push(spine(node) && isAnti(node.particle) ? anti(node.particle) : node.particle);
          // Of two equal diagrams, the one in which the Delta is a resonance comes first.
          if (!top && spine(node) && /delta/.test(node.particle)) cost += 0.1;
          if (loop || penguin) { loops += 1; inner.push(...(loop ? [loop] : ["t", "w"])); }
          if (virtualOnly && ((top && beams[0] === "photon") || node.children.some(child => !child.children && outside(child.leg) === "photon"))) allowed = false;
          // The plain neutrino is a name for an outer line; inside, it has a flavour.
          if (nameless && [...(top ? [] : [node]), ...node.children.filter(child => child.children)].some(n => /neutrino$/.test(n.particle))) allowed = false;
          node.children.forEach(child => walk(child, false));
        })(found, true);
        if (!allowed) continue;
        const grown = extend({ ...presets(typed(found)), particle: { kind: "preset", id: beams[0] } }, chains);
        unused = grown.unused;
        const names = inner.map(id => nameOf({ kind: "preset", id }).replace(/^W[⁺⁻]$/, "W")).join(", ");
        const label = lang => [beamName, loops ? T(loops > 1 ? "process.loops" : "process.loop", { n: loops })[lang] : "", names ? T("process.inner", { names })[lang] : T("process.contact")[lang]].filter(Boolean).join(" · ");
        results.push({ tree: grown.tree, beams: beams.map(id => ({ kind: "preset", id })), cost, name: { ja: label("ja"), en: label("en") } });
      }
    }
    if ([...ins, ...outs].every(p => p.kind === "preset")) {
      const beams = ins.map(p => p.id), hadronic = beams.length === 2 && beams.every(id => ["proton", "antiproton"].includes(id));
      jets.forEach((kinds, round) => {
        if (results.length) return;
        const finals = product(outs.map(p => p.id === "jet" ? kinds : [p.id])).slice(0, 125);
        if (!hadronic || outs.some(p => ["mesons", "baryons"].includes(get(p.id).group))) for (const final of finals) if (round === 0 || finals.length > 1) collect(beams, final, "");
        if (hadronic && !results.length) for (const pair of partons[round]) for (const final of finals) collect(pair, final, pair.map(id => get(id).displayName).join(" "));
      });
    }
    results.sort((a, b) => a.cost - b.cost);
    const placed = [], drawn = new Set();
    let total = 0;
    for (const { tree, beams, name } of results) {
      if (placed.length === limit) { total += 1; continue; }
      let diagram = place(tree, beams, title);
      // Two equal outgoing particles: the second way to attach them is the crossed diagram.
      if (drawn.has(drawing(diagram)) && outs.length === 2 && !chains.length) diagram = cross(diagram);
      if (drawn.has(drawing(diagram))) continue;
      drawn.add(drawing(diagram));
      total += 1;
      placed.push({ diagram, name });
    }
    const fallback = general(ins, outs, title, chains).filter(({ diagram }) => !drawn.has(drawing(diagram)));
    return { title, found: placed.length, total, unused: unused.map(c => nameOf(c.incoming[0].particle)), results: [...placed, ...fallback] };
  }

  globalThis.FeynmanDrawingBoard.process = Object.freeze({ isProcess, generate });
})();
