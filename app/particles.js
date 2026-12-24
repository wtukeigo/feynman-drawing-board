(() => {
  "use strict";

  const groups = Object.freeze({
    leptons: T("group.leptons"),
    quarks: T("group.quarks"),
    bosons: T("group.bosons"),
    mesons: T("group.mesons"),
    generic: T("group.generic"),
    virtual: T("group.virtual")
  });

  const definitions = Object.freeze([
    ...[
      ["electron", "e⁻", "e^{-}", "fermion"],
      ["positron", "e⁺", "e^{+}", "antifermion"],
      ["muon", "μ⁻", "\\mu^{-}", "fermion"],
      ["antimuon", "μ⁺", "\\mu^{+}", "antifermion"],
      ["tau", "τ⁻", "\\tau^{-}", "fermion"],
      ["antitau", "τ⁺", "\\tau^{+}", "antifermion"],
      ["nu-e", "νₑ", "\\nu_{e}", "fermion"],
      ["antinu-e", "ν̄ₑ", "\\bar{\\nu}_{e}", "antifermion"],
      ["nu-mu", "ν", "\\nu_{\\mu}", "fermion", "μ"],
      ["antinu-mu", "ν̄", "\\bar{\\nu}_{\\mu}", "antifermion", "μ"],
      ["nu-tau", "ν", "\\nu_{\\tau}", "fermion", "τ"],
      ["antinu-tau", "ν̄", "\\bar{\\nu}_{\\tau}", "antifermion", "τ"],
      ["lepton", "ℓ", "\\ell", "fermion"],
      ["lepton-minus", "ℓ⁻", "\\ell^{-}", "fermion"],
      ["lepton-plus", "ℓ⁺", "\\ell^{+}", "antifermion"]
    ].map(([id, displayName, latexLabel, lineKind, subscript]) => ({ id, displayName, latexLabel, lineKind, subscript, group: "leptons" })),
    ...["u", "d", "s", "c", "b", "t", "q"].flatMap((flavor) => [
      { id: flavor, displayName: flavor, latexLabel: flavor, lineKind: "fermion", group: "quarks" },
      { id: `anti-${flavor}`, displayName: `${flavor}̄`, latexLabel: `\\bar{${flavor}}`, lineKind: "antifermion", group: "quarks" }
    ]),
    ...[
      ["photon", "γ", "\\gamma", "boson"],
      ["gluon", "g", "g", "gluon"],
      ["w-plus", "W⁺", "W^{+}", "boson"],
      ["w-minus", "W⁻", "W^{-}", "boson"],
      ["z", "Z⁰", "Z^{0}", "boson"],
      ["higgs", "H", "H", "scalar"]
    ].map(([id, displayName, latexLabel, lineKind]) => ({ id, displayName, latexLabel, lineKind, group: "bosons" })),
    ...[
      ["pi-plus", "π⁺", "\\pi^{+}"],
      ["pi-minus", "π⁻", "\\pi^{-}"],
      ["pi-zero", "π⁰", "\\pi^{0}"],
      ["k-plus", "K⁺", "K^{+}"],
      ["k-minus", "K⁻", "K^{-}"],
      ["k-zero", "K⁰", "K^{0}"],
      ["anti-k-zero", "K̄⁰", "\\bar{K}^{0}"],
      ["k-short", "K⁰ₛ", "K_{S}^{0}"],
      ["k-long", "K⁰ₗ", "K_{L}^{0}"],
      ["eta", "η", "\\eta"],
      ["eta-prime", "η′", "\\eta^{\\prime}"],
      ["d-plus", "D⁺", "D^{+}"],
      ["d-minus", "D⁻", "D^{-}"],
      ["d-zero", "D⁰", "D^{0}"],
      ["anti-d-zero", "D̄⁰", "\\bar{D}^{0}"],
      ["ds-plus", "Dₛ⁺", "D_{s}^{+}"],
      ["ds-minus", "Dₛ⁻", "D_{s}^{-}"],
      ["b-plus", "B⁺", "B^{+}"],
      ["b-minus", "B⁻", "B^{-}"],
      ["b-zero", "B⁰", "B^{0}"],
      ["anti-b-zero", "B̄⁰", "\\bar{B}^{0}"],
      ["bs-zero", "Bₛ⁰", "B_{s}^{0}"],
      ["anti-bs-zero", "B̄ₛ⁰", "\\bar{B}_{s}^{0}"],
      ["bc-plus", "B_c⁺", "B_{c}^{+}"],
      ["bc-minus", "B_c⁻", "B_{c}^{-}"],
      ["rho-plus", "ρ⁺", "\\rho^{+}", "boson"],
      ["rho-minus", "ρ⁻", "\\rho^{-}", "boson"],
      ["rho-zero", "ρ⁰", "\\rho^{0}", "boson"],
      ["omega", "ω", "\\omega", "boson"],
      ["phi", "ϕ", "\\phi", "boson"],
      ["k-star-zero", "K*(892)⁰", "K^{*}(892)^{0}", "boson"],
      ["j-psi", "J/ψ", "J/\\psi", "boson"],
      ["upsilon", "Υ", "\\Upsilon", "boson"]
    ].map(([id, displayName, latexLabel, lineKind = "scalar"]) => ({ id, displayName, latexLabel, lineKind, group: "mesons" })),
    ...[
      ["virtual-photon", "γ*", "\\gamma^{*}", "boson"],
      ["virtual-gluon", "g*", "g^{*}", "gluon"],
      ["virtual-w-plus", "W⁺*", "W^{+*}", "boson"],
      ["virtual-w-minus", "W⁻*", "W^{-*}", "boson"],
      ["virtual-z", "Z⁰*", "Z^{0*}", "boson"],
      ["virtual-higgs", "H*", "H^{*}", "scalar"],
      ["virtual-fermion", "f*", "f^{*}", "fermion"],
      ["virtual-generic", "X*", "X^{*}", "plain"]
    ].map(([id, displayName, latexLabel, lineKind]) => ({ id, displayName, latexLabel, lineKind, group: "virtual" })),
    { id: "fermion", displayName: "f", latexLabel: "f", lineKind: "fermion", group: "generic" }
  ].map(Object.freeze));

  const byId = new Map(definitions.map((definition) => [definition.id, definition]));
  globalThis.FeynmanDrawingBoard ??= {};
  globalThis.FeynmanDrawingBoard.particles = Object.freeze({
    groups,
    definitions,
    get: (id) => byId.get(id)
  });
})();
