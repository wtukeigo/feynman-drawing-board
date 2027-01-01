(() => {
  "use strict";

  const groups = Object.freeze({
    leptons: T("group.leptons"),
    quarks: T("group.quarks"),
    bosons: T("group.bosons"),
    mesons: T("group.mesons"),
    baryons: T("group.baryons"),
    bsm: T("group.bsm"),
    generic: T("group.generic"),
    virtual: T("group.virtual")
  });

  // id, name on lists, LaTeX, line, id of the antiparticle ("" = itself), other names one may type
  const table = {
    leptons: [
      ["electron", "e⁻", "e^{-}", "fermion", "positron", "e- e"],
      ["positron", "e⁺", "e^{+}", "antifermion", "electron", "e+ e~"],
      ["muon", "μ⁻", "\\mu^{-}", "fermion", "antimuon", "mu- mu μ"],
      ["antimuon", "μ⁺", "\\mu^{+}", "antifermion", "muon", "mu+ mu~"],
      ["tau", "τ⁻", "\\tau^{-}", "fermion", "antitau", "tau- ta- τ"],
      ["antitau", "τ⁺", "\\tau^{+}", "antifermion", "tau", "tau+ ta+ tau~"],
      ["nu-e", "νₑ", "\\nu_{e}", "fermion", "antinu-e", "nu_e nue ve"],
      ["antinu-e", "ν̄ₑ", "\\bar{\\nu}_{e}", "antifermion", "nu-e", "nu_e~ nue~ nuebar ve~ antinue"],
      ["nu-mu", "ν", "\\nu_{\\mu}", "fermion", "antinu-mu", "nu_mu numu vm v_mu νμ", "μ"],
      ["antinu-mu", "ν̄", "\\bar{\\nu}_{\\mu}", "antifermion", "nu-mu", "nu_mu~ numu~ numubar vm~ antinumu ν̄μ", "μ"],
      ["nu-tau", "ν", "\\nu_{\\tau}", "fermion", "antinu-tau", "nu_tau nutau vt v_tau ντ", "τ"],
      ["antinu-tau", "ν̄", "\\bar{\\nu}_{\\tau}", "antifermion", "nu-tau", "nu_tau~ nutau~ nutaubar vt~ ν̄τ", "τ"],
      ["neutrino", "ν", "\\nu", "fermion", "antineutrino", "nu v"],
      ["antineutrino", "ν̄", "\\bar{\\nu}", "antifermion", "neutrino", "nu~ nubar v~"],
      ["nu-l", "ν", "\\nu_{\\ell}", "fermion", "antinu-l", "nu_l vl", "ℓ"],
      ["antinu-l", "ν̄", "\\bar{\\nu}_{\\ell}", "antifermion", "nu-l", "nu_l~ vl~", "ℓ"],
      ...[["1", "₁"], ["2", "₂"], ["3", "₃"], ["i", "ᵢ"], ["L", ""], ["R", ""]].flatMap(([k, small]) => [
        [`nu-${k}`, `ν${small}`, `\\nu_{${k}}`, "fermion", `antinu-${k}`, `nu_${k} v${k}`, small ? "" : k],
        [`antinu-${k}`, `ν̄${small}`, `\\bar{\\nu}_{${k}}`, "antifermion", `nu-${k}`, `nu_${k}~ v${k}~`, small ? "" : k]
      ]),
      ["lepton", "ℓ", "\\ell", "fermion", "antilepton", "l ell"],
      ["antilepton", "ℓ̄", "\\bar{\\ell}", "antifermion", "lepton", "l~ lbar"],
      ["lepton-minus", "ℓ⁻", "\\ell^{-}", "fermion", "lepton-plus", "l- ell-"],
      ["lepton-plus", "ℓ⁺", "\\ell^{+}", "antifermion", "lepton-minus", "l+ ell+"]
    ],
    quarks: [
      ...["u", "d", "s", "c", "b", "t", "q"].flatMap(flavor => [
        [flavor, flavor, flavor, "fermion", `anti-${flavor}`, ""],
        [`anti-${flavor}`, `${flavor}̄`, `\\bar{${flavor}}`, "antifermion", flavor, `${flavor}~ ${flavor}bar`]
      ]),
      ["q-prime", "q′", "q^{\\prime}", "fermion", "anti-q-prime", "q' qprime"],
      ["anti-q-prime", "q̄′", "\\bar{q}^{\\prime}", "antifermion", "q-prime", "q'~ q~'"],
      ["jet", "j", "j", "plain", "", "j jet"],
    ],
    bosons: [
      ["photon", "γ", "\\gamma", "boson", "", "a gamma photon y"],
      ["gluon", "g", "g", "gluon", "", "gluon"],
      ["w-plus", "W⁺", "W^{+}", "boson", "w-minus", "w+"],
      ["w-minus", "W⁻", "W^{-}", "boson", "w-plus", "w-"],
      ["w", "W", "W", "boson", "", "w w± w+-"],
      ["z", "Z⁰", "Z^{0}", "boson", "", "z z0"],
      ["higgs", "H", "H", "scalar", "", "h higgs h0"],
      ["vector", "V", "V", "boson", "", "v_boson"],
      ["ghost", "c", "c", "ghost", "antighost", "ghost"],
      ["antighost", "c̄", "\\bar{c}", "antighost", "ghost", "ghost~"]
    ],
    mesons: [
      ["pi-plus", "π⁺", "\\pi^{+}", "scalar", "pi-minus", "pi+"],
      ["pi-minus", "π⁻", "\\pi^{-}", "scalar", "pi-plus", "pi-"],
      ["pi-zero", "π⁰", "\\pi^{0}", "scalar", "", "pi0 pi"],
      ["k-plus", "K⁺", "K^{+}", "scalar", "k-minus", "k+"],
      ["k-minus", "K⁻", "K^{-}", "scalar", "k-plus", "k-"],
      ["k-zero", "K⁰", "K^{0}", "scalar", "anti-k-zero", "k0"],
      ["anti-k-zero", "K̄⁰", "\\bar{K}^{0}", "scalar", "k-zero", "k0~ k0bar"],
      ["k-short", "K⁰ₛ", "K_{S}^{0}", "scalar", "", "ks k0s ks0"],
      ["k-long", "K⁰ₗ", "K_{L}^{0}", "scalar", "", "kl k0l kl0"],
      ["eta", "η", "\\eta", "scalar", "", "eta"],
      ["eta-prime", "η′", "\\eta^{\\prime}", "scalar", "", "eta'"],
      ["eta-c", "η_c", "\\eta_{c}", "scalar", "", "etac"],
      ["d-plus", "D⁺", "D^{+}", "scalar", "d-minus", "d+"],
      ["d-minus", "D⁻", "D^{-}", "scalar", "d-plus", "d-"],
      ["d-zero", "D⁰", "D^{0}", "scalar", "anti-d-zero", "d0"],
      ["anti-d-zero", "D̄⁰", "\\bar{D}^{0}", "scalar", "d-zero", "d0~ d0bar"],
      ["ds-plus", "Dₛ⁺", "D_{s}^{+}", "scalar", "ds-minus", "ds+"],
      ["ds-minus", "Dₛ⁻", "D_{s}^{-}", "scalar", "ds-plus", "ds-"],
      ["d-star-plus", "D*⁺", "D^{*+}", "boson", "d-star-minus", "d*+"],
      ["d-star-minus", "D*⁻", "D^{*-}", "boson", "d-star-plus", "d*-"],
      ["d-star-zero", "D*⁰", "D^{*0}", "boson", "anti-d-star-zero", "d*0 d0*"],
      ["anti-d-star-zero", "D̄*⁰", "\\bar{D}^{*0}", "boson", "d-star-zero", "d*0~ d0*~"],
      ["ds-star-plus", "Dₛ*⁺", "D_{s}^{*+}", "boson", "ds-star-minus", "ds*+"],
      ["ds-star-minus", "Dₛ*⁻", "D_{s}^{*-}", "boson", "ds-star-plus", "ds*-"],
      ["b-plus", "B⁺", "B^{+}", "scalar", "b-minus", "b+"],
      ["b-minus", "B⁻", "B^{-}", "scalar", "b-plus", "b-"],
      ["b-zero", "B⁰", "B^{0}", "scalar", "anti-b-zero", "b0"],
      ["anti-b-zero", "B̄⁰", "\\bar{B}^{0}", "scalar", "b-zero", "b0~ b0bar"],
      ["bs-zero", "Bₛ⁰", "B_{s}^{0}", "scalar", "anti-bs-zero", "bs bs0"],
      ["anti-bs-zero", "B̄ₛ⁰", "\\bar{B}_{s}^{0}", "scalar", "bs-zero", "bs~ bs0~"],
      ["bc-plus", "B_c⁺", "B_{c}^{+}", "scalar", "bc-minus", "bc+"],
      ["bc-minus", "B_c⁻", "B_{c}^{-}", "scalar", "bc-plus", "bc-"],
      ["rho-plus", "ρ⁺", "\\rho^{+}", "boson", "rho-minus", "rho+"],
      ["rho-minus", "ρ⁻", "\\rho^{-}", "boson", "rho-plus", "rho-"],
      ["rho-zero", "ρ⁰", "\\rho^{0}", "boson", "", "rho0 rho"],
      ["omega", "ω", "\\omega", "boson", "", "omega"],
      ["phi", "ϕ", "\\phi", "boson", "", "phi1020"],
      ["k-star-zero", "K*(892)⁰", "K^{*}(892)^{0}", "boson", "anti-k-star-zero", "k*0 k*"],
      ["anti-k-star-zero", "K̄*(892)⁰", "\\bar{K}^{*}(892)^{0}", "boson", "k-star-zero", "k*0~ k*~"],
      ["k-star-plus", "K*(892)⁺", "K^{*}(892)^{+}", "boson", "k-star-minus", "k*+"],
      ["k-star-minus", "K*(892)⁻", "K^{*}(892)^{-}", "boson", "k-star-plus", "k*-"],
      ["j-psi", "J/ψ", "J/\\psi", "boson", "", "jpsi j/psi"],
      ["psi-2s", "ψ(2S)", "\\psi(2S)", "boson", "", "psi2s psi' psi(2s)"],
      ["upsilon", "Υ", "\\Upsilon", "boson", "", "upsilon"],
      ["upsilon-4s", "Υ(4S)", "\\Upsilon(4S)", "boson", "", "upsilon4s y4s upsilon(4s)"]
    ],
    baryons: [
      ["proton", "p", "p", "fermion", "antiproton", "p p+ proton"],
      ["antiproton", "p̄", "\\bar{p}", "antifermion", "proton", "p~ pbar p-"],
      ["neutron", "n", "n", "fermion", "antineutron", "n neutron"],
      ["antineutron", "n̄", "\\bar{n}", "antifermion", "neutron", "n~ nbar"],
      ["nucleon", "N", "N", "fermion", "antinucleon", "nucleon"],
      ["antinucleon", "N̄", "\\bar{N}", "antifermion", "nucleon", "nucleon~"],
      ["delta-pp", "Δ⁺⁺", "\\Delta^{++}", "double-fermion", "anti-delta-pp", "delta++"],
      ["anti-delta-pp", "Δ̄⁻⁻", "\\bar{\\Delta}^{--}", "double-antifermion", "delta-pp", "delta++~ delta--"],
      ["delta-p", "Δ⁺", "\\Delta^{+}", "double-fermion", "anti-delta-p", "delta+"],
      ["anti-delta-p", "Δ̄⁻", "\\bar{\\Delta}^{-}", "double-antifermion", "delta-p", "delta+~"],
      ["delta-0", "Δ⁰", "\\Delta^{0}", "double-fermion", "anti-delta-0", "delta0"],
      ["anti-delta-0", "Δ̄⁰", "\\bar{\\Delta}^{0}", "double-antifermion", "delta-0", "delta0~"],
      ["delta-m", "Δ⁻", "\\Delta^{-}", "double-fermion", "anti-delta-m", "delta-"],
      ["anti-delta-m", "Δ̄⁺", "\\bar{\\Delta}^{+}", "double-antifermion", "delta-m", "delta-~"],
      ["n-star", "N*", "N^{*}", "double-fermion", "anti-n-star", "n* nres"],
      ["anti-n-star", "N̄*", "\\bar{N}^{*}", "double-antifermion", "n-star", "n*~"],
      ["lambda", "Λ", "\\Lambda", "fermion", "antilambda", "lambda lambda0"],
      ["antilambda", "Λ̄", "\\bar{\\Lambda}", "antifermion", "lambda", "lambda~"],
      ["sigma-plus", "Σ⁺", "\\Sigma^{+}", "fermion", "anti-sigma-plus", "sigma+"],
      ["anti-sigma-plus", "Σ̄⁻", "\\bar{\\Sigma}^{-}", "antifermion", "sigma-plus", "sigma+~"],
      ["sigma-zero", "Σ⁰", "\\Sigma^{0}", "fermion", "anti-sigma-zero", "sigma0"],
      ["anti-sigma-zero", "Σ̄⁰", "\\bar{\\Sigma}^{0}", "antifermion", "sigma-zero", "sigma0~"],
      ["sigma-minus", "Σ⁻", "\\Sigma^{-}", "fermion", "anti-sigma-minus", "sigma-"],
      ["anti-sigma-minus", "Σ̄⁺", "\\bar{\\Sigma}^{+}", "antifermion", "sigma-minus", "sigma-~"],
      ["xi-zero", "Ξ⁰", "\\Xi^{0}", "fermion", "anti-xi-zero", "xi0"],
      ["anti-xi-zero", "Ξ̄⁰", "\\bar{\\Xi}^{0}", "antifermion", "xi-zero", "xi0~"],
      ["xi-minus", "Ξ⁻", "\\Xi^{-}", "fermion", "anti-xi-minus", "xi-"],
      ["anti-xi-minus", "Ξ̄⁺", "\\bar{\\Xi}^{+}", "antifermion", "xi-minus", "xi-~"],
      ["omega-minus", "Ω⁻", "\\Omega^{-}", "fermion", "anti-omega-minus", "omega-"],
      ["anti-omega-minus", "Ω̄⁺", "\\bar{\\Omega}^{+}", "antifermion", "omega-minus", "omega-~"],
      ["lambda-c", "Λ_c⁺", "\\Lambda_{c}^{+}", "fermion", "anti-lambda-c", "lambdac+ lambdac lc"],
      ["anti-lambda-c", "Λ̄_c⁻", "\\bar{\\Lambda}_{c}^{-}", "antifermion", "lambda-c", "lambdac+~ lambdac~"],
      ["lambda-b", "Λ_b⁰", "\\Lambda_{b}^{0}", "fermion", "anti-lambda-b", "lambdab lambdab0 lb"],
      ["anti-lambda-b", "Λ̄_b⁰", "\\bar{\\Lambda}_{b}^{0}", "antifermion", "lambda-b", "lambdab~ lambdab0~"],
      ["nucleus", "A", "A", "double", "", "nucleus"],
      ["nucleus-prime", "A′", "A^{\\prime}", "double", "", "nucleus'"],
      ["oxygen", "¹⁶O", "{}^{16}\\text{O}", "double", "", "o16 16o oxygen"],
      ["deuteron", "d (²H)", "{}^{2}\\text{H}", "double", "", "deuteron h2 2h"],
      ["helium", "⁴He", "{}^{4}\\text{He}", "double", "", "he he4 4he"],
      ["alpha", "α", "\\alpha", "double", "", "alpha"],
      ["carbon", "¹²C", "{}^{12}\\text{C}", "double", "", "c12 12c carbon"],
      ["aluminium", "²⁷Al", "{}^{27}\\text{Al}", "double", "", "al al27 27al"],
      ["argon", "⁴⁰Ar", "{}^{40}\\text{Ar}", "double", "", "ar ar40 40ar argon"],
      ["iron", "⁵⁶Fe", "{}^{56}\\text{Fe}", "double", "", "fe fe56 56fe iron"],
      ["germanium", "⁷⁶Ge", "{}^{76}\\text{Ge}", "double", "", "ge ge76 76ge"],
      ["xenon", "¹³⁶Xe", "{}^{136}\\text{Xe}", "double", "", "xe xe136 136xe xenon"]
    ],
    bsm: [
      ["z-prime", "Z′", "Z^{\\prime}", "boson", "", "z' zp"],
      ["w-prime", "W′", "W^{\\prime}", "boson", "", "w' wp"],
      ["w-prime-plus", "W′⁺", "W^{\\prime+}", "boson", "w-prime-minus", "w'+ wp+"],
      ["w-prime-minus", "W′⁻", "W^{\\prime-}", "boson", "w-prime-plus", "w'- wp-"],
      ["dark-photon", "A′", "A^{\\prime}", "boson", "", "a' darkphoton ad gammad zd gamma'"],
      ["h-plus", "H⁺", "H^{+}", "scalar", "h-minus", "h+"],
      ["h-minus", "H⁻", "H^{-}", "scalar", "h-plus", "h-"],
      ["h-plusplus", "H⁺⁺", "H^{++}", "scalar", "h-minusminus", "h++"],
      ["h-minusminus", "H⁻⁻", "H^{--}", "scalar", "h-plusplus", "h--"],
      ["light-higgs", "h", "h", "scalar", "", ""],
      ["heavy-higgs", "H⁰", "H^{0}", "scalar", "", "heavyhiggs"],
      ["pseudoscalar", "A⁰", "A^{0}", "scalar", "", "a0 pseudoscalar"],
      ["axion", "a", "a", "scalar", "", "axion alp"],
      ["scalar", "S", "S", "scalar", "", "scalar"],
      ["scalar-phi", "φ", "\\varphi", "scalar", "", "phi φ"],
      ["dark-matter", "χ", "\\chi", "fermion", "anti-dark-matter", "chi dm χ wimp"],
      ["anti-dark-matter", "χ̄", "\\bar{\\chi}", "antifermion", "dark-matter", "chi~ chibar"],
      ["heavy-neutrino", "N", "N", "majorana", "", "hnl heavyneutrino n_r"],
      ["sterile", "ν", "\\nu_{s}", "fermion", "anti-sterile", "nu_s sterile", "s"],
      ["anti-sterile", "ν̄", "\\bar{\\nu}_{s}", "antifermion", "sterile", "nu_s~ sterile~", "s"],
      ["leptoquark", "LQ", "\\text{LQ}", "charged-scalar", "anti-leptoquark", "lq leptoquark"],
      ["anti-leptoquark", "LQ*", "\\text{LQ}^{*}", "anti-charged-scalar", "leptoquark", "lq~ lq* leptoquark~"],
      ["vectorlike-top", "T", "T", "fermion", "anti-vectorlike-top", "vlt"],
      ["anti-vectorlike-top", "T̄", "\\bar{T}", "antifermion", "vectorlike-top", "T~ vlt~"],
      ["neutralino", "χ̃⁰₁", "\\tilde{\\chi}_{1}^{0}", "gaugino", "", "n1 chi10 neutralino ~chi10 ~chi0 lsp"],
      ["neutralino-2", "χ̃⁰₂", "\\tilde{\\chi}_{2}^{0}", "gaugino", "", "n2 chi20 ~chi20"],
      ["chargino-plus", "χ̃⁺₁", "\\tilde{\\chi}_{1}^{+}", "gaugino", "chargino-minus", "x1+ chi1+ ~chi1+ ~chi+ chargino chargino+"],
      ["chargino-minus", "χ̃⁻₁", "\\tilde{\\chi}_{1}^{-}", "gaugino", "chargino-plus", "x1- chi1- ~chi1- ~chi- chargino-"],
      ["gluino", "g̃", "\\tilde{g}", "gluino", "", "go gluino ~g"],
      ["gravitino", "G̃", "\\tilde{G}", "double", "", "gravitino ~gravitino"],
      ["squark", "q̃", "\\tilde{q}", "charged-scalar", "anti-squark", "squark ~q"],
      ["anti-squark", "q̃*", "\\tilde{q}^{*}", "anti-charged-scalar", "squark", "squark~ ~q*"],
      ["stop", "t̃₁", "\\tilde{t}_{1}", "charged-scalar", "anti-stop", "t1 stop ~t ~t1"],
      ["anti-stop", "t̃₁*", "\\tilde{t}_{1}^{*}", "anti-charged-scalar", "stop", "t1~ stop~ ~t* ~t1*"],
      ["sbottom", "b̃₁", "\\tilde{b}_{1}", "charged-scalar", "anti-sbottom", "b1 sbottom ~b ~b1"],
      ["anti-sbottom", "b̃₁*", "\\tilde{b}_{1}^{*}", "anti-charged-scalar", "sbottom", "b1~ sbottom~ ~b* ~b1*"],
      ["slepton", "ℓ̃", "\\tilde{\\ell}", "charged-scalar", "anti-slepton", "sl slepton ~l"],
      ["anti-slepton", "ℓ̃*", "\\tilde{\\ell}^{*}", "anti-charged-scalar", "slepton", "sl~ slepton~ ~l*"],
      ["selectron", "ẽ", "\\tilde{e}", "charged-scalar", "anti-selectron", "selectron ~e"],
      ["anti-selectron", "ẽ*", "\\tilde{e}^{*}", "anti-charged-scalar", "selectron", "selectron~ ~e*"],
      ["smuon", "μ̃", "\\tilde{\\mu}", "charged-scalar", "anti-smuon", "smuon ~mu"],
      ["anti-smuon", "μ̃*", "\\tilde{\\mu}^{*}", "anti-charged-scalar", "smuon", "smuon~ ~mu*"],
      ["sneutrino", "ν̃", "\\tilde{\\nu}", "charged-scalar", "anti-sneutrino", "sneutrino ~nu"],
      ["anti-sneutrino", "ν̃*", "\\tilde{\\nu}^{*}", "anti-charged-scalar", "sneutrino", "sneutrino~ ~nu*"],
      ["stau", "τ̃", "\\tilde{\\tau}", "charged-scalar", "anti-stau", "stau ~tau"],
      ["anti-stau", "τ̃*", "\\tilde{\\tau}^{*}", "anti-charged-scalar", "stau", "stau~ ~tau*"],
      ["graviton", "G", "G", "graviton", "", "graviton"]
    ],
    virtual: [
      ["virtual-photon", "γ*", "\\gamma^{*}", "boson", "", "a* gamma*"],
      ["virtual-gluon", "g*", "g^{*}", "gluon", "", "g*"],
      ["virtual-w-plus", "W⁺*", "W^{+*}", "boson", "virtual-w-minus", "w+*"],
      ["virtual-w-minus", "W⁻*", "W^{-*}", "boson", "virtual-w-plus", "w-*"],
      ["virtual-w", "W*", "W^{*}", "boson", "", "w*"],
      ["virtual-z", "Z⁰*", "Z^{0*}", "boson", "", "z*"],
      ["virtual-higgs", "H*", "H^{*}", "scalar", "", "h*"],
      ["virtual-fermion", "f*", "f^{*}", "fermion", "", "f*"],
      ["virtual-generic", "X*", "X^{*}", "plain", "", "x*"]
    ],
    generic: [
      ["fermion", "f", "f", "fermion", "antifermion", "f"],
      ["antifermion", "f̄", "\\bar{f}", "antifermion", "fermion", "f~ fbar"],
      ["pomeron", "ℙ", "\\mathbb{P}", "zigzag", "", "pomeron"]
    ]
  };

  const definitions = Object.freeze(Object.entries(table).flatMap(([group, rows]) =>
    rows.map(([id, displayName, latexLabel, lineKind, anti, names = "", subscript]) =>
      Object.freeze({ id, displayName, latexLabel, lineKind, anti: anti || id, names: Object.freeze(names.split(" ").filter(Boolean)), subscript, group }))));
  const byId = new Map(definitions.map(definition => [definition.id, definition]));
  for (const { id, anti } of definitions) if (!byId.has(anti)) throw new Error(`Unknown antiparticle of ${id}: ${anti}`);

  // Typed names. Case matters first (B+ is a meson, b a quark), then not.
  const exact = new Map(), loose = new Map(), squashed = new Map();
  const clean = s => String(s).trim().normalize("NFC").replace(/[−–]/g, "-").replace(/^\$|\$$/g, "").replace(/[\s{}\\]/g, "");
  // Other spellings: D_s^+ and Ds+, nubar_e and nu_e~, \\tilde t and ~t.
  function squash(key) {
    const name = key.toLowerCase().replace(/[_^]/g, "").replace(/^(wide)?tilde/, "~");
    if (/^(bar|overline|anti)./.test(name)) return name.replace(/^(bar|overline|anti)/, "") + "~";
    return /.(bar|~)/.test(name) ? name[0] + name.slice(1).replace(/bar|~/, "") + "~" : name;
  }
  const claim = (map, key, id) => { if (key && !map.has(key)) map.set(key, id); };
  for (const d of definitions) {
    claim(exact, clean(d.displayName + (d.subscript ?? "")), d.id);
    claim(exact, clean(d.latexLabel), d.id);
    claim(exact, d.id, d.id);
  }
  for (const d of definitions) for (const name of d.names) { claim(exact, name, d.id); claim(loose, name.toLowerCase(), d.id); }
  for (const [key, id] of exact) claim(loose, key.toLowerCase(), id);
  for (const [key, id] of loose) claim(squashed, squash(key), id);
  // B+ and b, D0 and d: an upper-case letter with a charge is the meson.
  for (const [name, id] of [["a", "photon"], ["W", "w"], ["Z", "z"], ["H", "higgs"], ["B0", "b-zero"], ["Bs", "bs-zero"], ["A", "nucleus"], ["N", "nucleon"]]) exact.set(name, id);

  /** The particle meant by a typed name such as e-, nu_mu~, W+, t~ or \\mu^{-}. */
  function find(text) {
    const key = clean(text);
    // Only the small y stands for a photon; Y is often an unknown particle.
    if (key === "Y") return undefined;
    return byId.get(exact.get(key) ?? loose.get(key.toLowerCase()) ?? squashed.get(squash(key)));
  }

  globalThis.FeynmanDrawingBoard ??= {};
  globalThis.FeynmanDrawingBoard.particles = Object.freeze({
    groups,
    definitions,
    find,
    get: id => byId.get(id),
    anti: id => byId.get(id)?.anti
  });
})();
