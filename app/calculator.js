(() => {
  FeynmanDrawingBoard.setupCalculator = (editor,canvas) => {
    const el=id=>document.getElementById('calc-'+id);
    const panel=document.getElementById('calculator');
    const {inspect,calculate,masses}=FeynmanDrawingBoard.physics;
    let graph, signature, initial=new Set(), massValues={};
    function show() {
      const general=el('model').value==='general', decay=el('mode').value==='decay';
      el('general').hidden=!general;
      el('vector').hidden=el('model').value!=='vector';
      el('beam').hidden=decay;
      el('example').hidden=!decay;
      put(el('amp-label'),T('calc.amplitude',{unit:T(decay?'calc.gev2':'calc.dimensionless')}));
      el('legs').replaceChildren();
      for (const leg of graph.legs) {
        const row=document.createElement('div'), label=document.createElement('label');
        const check=document.createElement('input');
        check.type='checkbox'; check.checked=initial.has(leg.id);
        check.onchange=()=>toggle(leg.id);
        label.append(check,' '+leg.name+' ('+leg.id+')'); row.append(label);
        if (general) {
          const field=document.createElement('input');
          field.type='number'; field.step='any';
          put(field,T('calc.mass'),'placeholder');
          put(field,T('calc.massOf',{name:leg.name}),'aria-label');
          field.value=massValues[leg.id]??masses[leg.species]??'';
          field.oninput=()=>{massValues[leg.id]=field.value;};
          row.append(put(document.createElement('span'),T('calc.mass')),field);
        }
        el('legs').append(row);
      }
      const names=selected=>graph.legs.filter(l=>initial.has(l.id)===selected).map(l=>l.name).join(' + ')||'?';
      el('process').textContent=names(true)+' → '+names(false);
      put(el('result'),'');
    }
    function toggle(id) {
      if(initial.has(id)) initial.delete(id); else initial.add(id);
      show();
    }
    function refresh() {
      const next=inspect(editor.getState().diagram), key=JSON.stringify(next);
      if(key===signature) return;
      graph=next; signature=key;
      initial.clear(); massValues={}; show();
    }
    editor.subscribe(()=>{if(panel.open) refresh();});
    panel.addEventListener('toggle',()=>{if(panel.open) refresh();});
    panel.oninput=()=>{put(el('result'),'');};
    el('mode').onchange=()=>{initial.clear();show();};
    el('model').onchange=show;
    el('example').onclick=()=>{
      const d=FeynmanDrawingBoard.model.createDiagram('Z → μ⁻ μ⁺');
      d.vertices=[{id:'joint',x:360,y:180,marker:'dot'}];
      for (const [id,x,y] of [['z',120,180],['muon',570,75],['antimuon',570,285]]) {
        const particle={kind:'preset',id};
        d.vertices.push({id,x,y,marker:'none'});
        d.edges.push({id:'leg-'+id,from:id==='z'?id:'joint',to:id==='z'?'joint':id,particle});
      }
      editor.replaceDiagram(d);
      initial=new Set(['leg-z']);
      el('model').value='auto';show();
    };
    canvas.addEventListener('pointerdown',event=>{
      if (!panel.open || event.button!==0) return;
      event.stopImmediatePropagation();
      refresh();
      const viewport=FeynmanDrawingBoard.viewport;
      const hit=viewport.hitTest(editor.getState().diagram,viewport.clientToDiagram(canvas,event.clientX,event.clientY));
      const leg=graph.legs.find(l=>hit?.kind==='vertex'?l.tip===hit.id:l.id===(hit?.edgeId??hit?.id));
      if(leg) toggle(leg.id);
    },true);
    canvas.addEventListener('dblclick',event=>{if(panel.open) event.stopImmediatePropagation();},true);
    el('run').onclick=()=>{
      try {
        const r=calculate(graph,initial,{mode:el('mode').value,model:el('model').value,energy:el('energy').value,
          M:el('M').value,width:el('width').value,gi:el('gi').value,gf:el('gf').value,
          masses:massValues,amplitude:el('amp').value,identical:el('identical').checked});
        put(el('result'),T('calc.result',{value:r.value.toPrecision(6),unit:r.unit,model:r.model}));
      } catch(error) { put(el('result'),describe(error)); }
    };
    // Lesson: the diagram on screen at 10 GeV, with the electron and positron as initial particles.
    FeynmanDrawingBoard.showCrossSection=()=>{
      panel.open=true; refresh();
      el('mode').value='scatter'; el('model').value='auto'; el('energy').value=10;
      initial=new Set(graph.legs.filter(l=>['electron','positron'].includes(l.species)).map(l=>l.id));
      show(); el('run').click(); panel.scrollIntoView({block:'center'});
    };
  };
})();
