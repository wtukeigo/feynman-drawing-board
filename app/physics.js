(() => {
  const masses = { electron: 0.000510999, positron: 0.000510999, muon: 0.1056583755,
    antimuon: 0.1056583755, tau: 1.77686, antitau: 1.77686, z: 91.1876, photon: 0 };
  const pb = 3.89379372e8;
  function inspect(diagram) {
    const degree = new Map(diagram.vertices.map(v => [v.id, 0]));
    const neighbors = new Map(diagram.vertices.map(v => [v.id, []]));
    for (const e of diagram.edges) {
      degree.set(e.from, degree.get(e.from)+1);
      degree.set(e.to, degree.get(e.to)+1);
      neighbors.get(e.from).push(e.to);
      neighbors.get(e.to).push(e.from);
    }
    const visited = new Set();
    let components = 0, isolated = 0;
    for (const vertex of diagram.vertices) {
      if (visited.has(vertex.id)) continue;
      if (!degree.get(vertex.id)) isolated++;
      components++;
      const queue = [vertex.id];
      while (queue.length) {
        const id = queue.pop();
        if (visited.has(id)) continue;
        visited.add(id);
        queue.push(...neighbors.get(id));
      }
    }
    const legs = [], internal = [];
    for (const e of diagram.edges) {
      const tip = [e.from,e.to].find(id=>degree.get(id)===1);
      if (!tip) { internal.push(e); continue; }
      const particle = e.particle ?? diagram.vertices.find(v=>v.id===tip)?.label?.particle;
      const def = FeynmanDrawingBoard.particles.get(particle?.id);
      legs.push({id:e.id, tip, joint:e.from===tip?e.to:e.from, species:particle?.id,
        name:def ? def.displayName+(def.subscript??'') : particle?.name || e.id});
    }
    const loops = diagram.edges.length - degree.size + components;
    return {legs, internal, components, isolated, loops, tree:components===1 && loops===0};
  }
  function number(value, label, positive=false) {
    const n=Number(value);
    if (value==null || String(value).trim()==='' || !Number.isFinite(n) || (positive?n<=0:n<0))
      throw new Problem('calc.badValue',{label});
    return n;
  }
  function velocity(E,a,b) {
    if (E<=a+b) return 0;
    return Math.sqrt((1-((a+b)/E)**2)*(1-((a-b)/E)**2));
  }
  function calculate(graph, initial, settings) {
    if (!graph.tree) throw new Problem('calc.needTree');
    const incoming=graph.legs.filter(l=>initial.has(l.id)), outgoing=graph.legs.filter(l=>!initial.has(l.id));
    const decay=settings.mode==='decay';
    if (incoming.length!==(decay?1:2) || outgoing.length!==2)
      throw new Problem(decay?'calc.needDecay':'calc.needScatter');
    const pair=legs=>legs.map(l=>l.species).sort().join(',');
    const mass=l=>number((settings.model==='general' ? settings.masses?.[l.id] : undefined) ?? masses[l.species],T('calc.massOf',{name:l.name}));
    if (decay && settings.model==='auto' && masses[incoming[0].species]===undefined) throw new Problem('calc.unknown');
    const E=decay?number(mass(incoming[0]),T('quantity.parent'),true):number(settings.energy,T('quantity.energy'),true);
    let value, model;
    if (settings.model==='vector') {
      if (decay || pair(incoming)!=='electron,positron' || !['antimuon,muon','antitau,tau'].includes(pair(outgoing)) ||
          graph.internal.length!==1 || incoming[0].joint!==incoming[1].joint || outgoing[0].joint!==outgoing[1].joint)
        throw new Problem('calc.vectorOnly');
      const M=number(settings.M,T('quantity.M')), width=number(settings.width,T('quantity.width'));
      const gi=number(settings.gi,T('quantity.gi')), gf=number(settings.gf,T('quantity.gf'));
      const s=E**2, m=mass(outgoing[0]), denominator=(s-M*M)**2+(M*width)**2;
      if (!denominator) throw new Problem('calc.onPeak');
      value=pb*(gi*gf)**2*s*velocity(E,m,m)*(1+2*m*m/s)/(12*Math.PI*denominator);
      model=T('model.vector');
    } else if (settings.model==='general') {
      const [a,b]=outgoing.map(mass);
      const symmetry=settings.identical?2:1;
      const amplitude=number(settings.amplitude,T('quantity.amplitude'));
      const beta=velocity(E,a,b);
      if (decay) value=1000*amplitude*beta/(16*Math.PI*E*symmetry);
      else {
        const flux=velocity(E,...incoming.map(mass));
        if (!flux) throw new Problem('calc.threshold');
        value=pb*amplitude*beta/(16*Math.PI*E**2*flux*symmetry);
      }
      model=T('model.general');
    } else {
      const finalMass=masses[outgoing[0].species];
      const leptonPair=['antimuon,muon','antitau,tau'];
      if (decay && incoming[0].species==='z' && [...leptonPair,'electron,positron'].includes(pair(outgoing)) && !graph.internal.length) {
        const r=(finalMass/E)**2, v=-0.5+2*0.23122;
        value=1000*1.1663787e-5*E**3/(6*Math.SQRT2*Math.PI)*Math.sqrt(1-4*r)*(v*v*(1+2*r)+0.25*(1-4*r));
        model=T('model.z');
      } else if (!decay && pair(incoming)==='electron,positron' && leptonPair.includes(pair(outgoing)) &&
        incoming[0].joint===incoming[1].joint && outgoing[0].joint===outgoing[1].joint &&
        graph.internal.length===1 && ['photon','virtual-photon'].includes(graph.internal[0].particle?.id)) {
        const r=(finalMass/E)**2;
        value=E<=2*finalMass?0:pb*4*Math.PI/(3*137.035999084**2*E**2)*Math.sqrt(1-4*r)*(1+2*r);
        model=T('model.photon');
      } else throw new Problem('calc.unknown');
    }
    if (!Number.isFinite(value)) throw new Problem('calc.range');
    return {value, unit:decay?'MeV':'pb', model};
  }
  FeynmanDrawingBoard.physics={inspect,calculate,masses};
})();
