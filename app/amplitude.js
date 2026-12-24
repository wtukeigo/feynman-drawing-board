(() => {
  const { physics, model } = FeynmanDrawingBoard;
  const tex = String.raw;

  function scalar(diagram, graph) {
    const { legs, internal, loops } = graph;
    const joints = [...new Set(legs.map(l => l.joint))];
    if (!legs.length || joints.length > 2 || joints.length + legs.length !== diagram.vertices.length) return;
    const orders = joints.map(id => diagram.edges.reduce((n,e) => n + (e.from===id) + (e.to===id), 0));
    if (orders.some(n => n!==3 && n!==4)) return;
    const bridges = internal.filter(e => e.from !== e.to).length;
    const tadpoles = internal.length - bridges;
    const symmetry = [1,1,2,6][bridges] * 2**tadpoles;
    const factors = orders.map(n => n===3 ? "g" : "λ");
    const momenta = Array.from({length:loops}, (_,i) => "k"+(i+1));
    const propagators = momenta.slice();
    if (bridges) propagators.push(["P", ...momenta.slice(0,bridges-1)].join("−"));
    const coefficient = factors.map(f => "(−i"+f+")").join("") + (symmetry>1 ? "/"+symmetry : "");
    const integral = momenta.map(k => "∫ d⁴"+k+"/(2π)⁴").join(" ");
    const product = propagators.map(p => "Δ("+p+")").join(" ");
    const p = legs.filter(l => l.joint===joints[0]).map(l => l.id).join(", ");
    const degree = 4*loops - 2*internal.length;
    return {
      title: T(loops ? "amp.scalarLoop" : "amp.scalar", {symmetry, degree}),
      formula: ["iℳ =", coefficient, integral, product].filter(Boolean).join(" "),
      note: T("amp.scalarNote", {
        flow: bridges ? T("amp.flow", {legs: p}) : "", loop: loops ? T("amp.loop") : ""}),
      latex: tex`i\mathcal M = \frac{${factors.map(f=>f==="g"?"(-ig)":"(-i\\lambda)").join("")}}{${symmetry}}` +
        momenta.map(k=>tex`\int\frac{d^4 ${k}}{(2\pi)^4}`).join("") +
        propagators.map(q=>tex`\frac{i}{(${q.replaceAll("−","-")})^2-m^2+i\epsilon}`).join("")
    };
  }

  function amplitude(diagram) {
    const graph = physics.inspect(diagram);
    const { legs, internal, components, tree } = graph;
    if (components !== 1 || diagram.vertices.some(v => v.marker==="cross")) return;
    if (diagram.edges.every(e => e.particle?.kind==="custom" && e.particle.name==="φ" && e.lineKind==="scalar")) {
      return scalar(diagram, graph);
    }
    if (!tree || legs.length!==4 || internal.length!==1 ||
        !["virtual-photon","photon"].includes(internal[0].particle?.id) ||
        diagram.edges.some(e=>e.particle?.kind!=="preset" ||
          model.resolveEdgeStyle(e).lineKind!==FeynmanDrawingBoard.particles.get(e.particle.id).lineKind)) return;
    const pair = (a,b) => {
      const x=legs.find(l=>l.species===a), y=legs.find(l=>l.species===b);
      return x && y && x.joint===y.joint ? x.joint : null;
    };
    const start = pair("electron","positron");
    const species = pair("muon","antimuon") ? "muon" : "tau";
    const end = pair(species,"anti"+species);
    if (!start || !end || start===end) return;
    const particle = species==="muon" ? "μ" : "τ";
    return {
      title: T("amp.photon", {p: particle}),
      formula: "ℳ = (e²/s) [v̄(p₂) γᵅ u(p₁)] [ū(p₃) γ_α v(p₄)]",
      note: T("amp.photonNote", {p: particle}),
      latex: tex`\mathcal M = \frac{e^2}{s}[\bar v(p_2)\gamma^\alpha u(p_1)][\bar u(p_3)\gamma_\alpha v(p_4)]`,
      mass: physics.masses[species]
    };
  }

  function squared(mass, energy, angle) {
    if (!Number.isFinite(energy) || energy < 2*mass || !Number.isFinite(angle) || angle<0 || angle>180) return;
    const c = Math.cos(angle*Math.PI/180);
    return (4*Math.PI/137.035999084)**2 * (1+c*c+(2*mass/energy)**2*(1-c*c));
  }
  FeynmanDrawingBoard.amplitude = { amplitude, squared };

  FeynmanDrawingBoard.setupAmplitude = editor => {
    const el = id => document.getElementById("amp-"+id);
    const panel = el("panel");
    let last, result;
    function refresh() {
      if (!panel.open) return;
      const diagram = editor.getState().diagram;
      if (last===diagram) return;
      last = diagram;
      result = amplitude(diagram);
      put(el("title"), result?.title ?? T("amp.unsupported"));
      el("formula").textContent = result?.formula ?? "";
      put(el("note"), result?.note ?? "");
      el("copy").hidden = !result;
      put(el("copy"), T("amp.copy"));
      el("numbers").hidden = !result?.mass;
      update();
    }
    function update() {
      if (!result?.mass) return;
      const value = squared(result.mass, el("energy").valueAsNumber, el("angle").valueAsNumber);
      put(el("value"), value===undefined ? T("amp.range", {min: (2*result.mass).toFixed(6)}) :
        T("amp.average", {value: value.toPrecision(6)}));
    }
    panel.ontoggle = refresh;
    el("numbers").oninput = update;
    el("copy").onclick = async () => {
      const current = result;
      try {
        await FeynmanDrawingBoard.copyText(current.latex);
        if (result===current) put(el("copy"), T("amp.copied"));
      } catch {
        if (result===current) el("formula").textContent = current.latex;
      }
    };
    editor.subscribe(refresh);
  };
})();
