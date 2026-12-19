/* ===== Faire une recette =====
   1. Préparer : quantités, parts ou dimensions de chaque recette (une ou plusieurs, mélangées), pesées.
   2. Étapes une par une, validées au fur et à mesure.
   3. Valider : le stock est déduit une seule fois par recette.
   Plusieurs recettes : les étapes de même titre (« Biscuit », « Cuisson », « Montage »…) sont regroupées dans l'ordre de chaque recette ;
   dans une étape commune, les phrases identiques sont données une fois, les différences sont attribuées à leur recette.
   La progression est gardée sur l'appareil : on peut fermer l'appli et reprendre. */
let FAB = null, wake = null, tick = null;
const FABK = spaceKey('grameo.fabrication'), FAB_COL = ['var(--go)', 'var(--sa)', 'var(--am)', 'var(--rd)', 'var(--nv)'];
const fabSave = () => { try { if (!FAB) localStorage.removeItem(FABK); else localStorage.setItem(FABK, JSON.stringify({ parts: FAB.parts, fills:FAB.fills, doses:FAB.doses, phase: FAB.phase, step: FAB.step, done: FAB.done, sub: FAB.sub, ck: FAB.ck, actual: FAB.actual, started: FAB.started, splits:FAB.splits, signature:FAB.signature })); return true; } catch (e) { toast('Progression non sauvegardée. Garde cet écran ouvert.');return false; } };
const fabSaved = () => { try { const o = JSON.parse(localStorage.getItem(FABK) || 'null'); return o && Array.isArray(o.parts) && o.parts.length ? o : null; } catch (e) { return null; } };

/* ---- étapes : titre, découpage en phrases, fusion ---- */
function stepSplit(t) {
  t = String(t || '').trim(); const i = t.indexOf('\n'), l1 = i > 0 ? t.slice(0, i).trim() : '';
  return l1 && l1.length <= 60 && !/[.!?:;]$/.test(l1) ? { head: l1, body: t.slice(i + 1).trim() } : { head: '', body: t };
}
const sentences = t => String(t || '').replace(/([.!?])\s+(?=[A-ZÀÂÄÉÈÊËÎÏÔÖÛÜÇŒ0-9«(])/g, '$1\n').split(/\n+/).map(s => s.trim()).filter(Boolean);
// étapes de même titre = même étape ; les textes différents restent attribués à leur recette
/* une recette d'un projet tient compte des remplacements choisis pour ce projet */
function partNeeds(p, opt) { const n = E.expand(S, p.recipeId, p.factor, null, {...opt,raw:p.kind==="item"}); return p.kind === 'item' && P(p.projectId) ? E.applySubs(S, P(p.projectId), n) : n; }
function subsNote(f) {
  const seen = new Map(); for (const ni of f.per || []) for (const x of ni.subbed || []) seen.set(x.from, x);
  if (!seen.size) return '';
  const nm = id => esc((E.ing(S, id) || {}).name || '?');
  return `<div class="note a" style="margin-top:10px"><b>Remplacé pour ce projet</b> : ${[...seen.values()].map(x => `${nm(x.from)} → ${x.to.map(t => nm(t.id)).join(' + ')}`).join(' · ')}. Les pesées en tiennent compte ; le texte des étapes reste celui de la recette.</div>`;
}
function partSteps(p, ni, part) {
  const remaining={...ni.preps};
  const out = [], add = (rid, f, depth) => { const x = E.rec(S, rid); if (!x) return;
    for(const l of x.lines) if(l.type==='r' && depth<4 && E.rec(S,l.id)){
      const need=l.qty*f,take=Math.min(remaining[l.id]||0,need);
      remaining[l.id]=(remaining[l.id]||0)-take;
      if(need-take>1e-6)add(l.id,(need-take)/(E.effYield(E.rec(S,l.id))||E.rec(S,l.id).yield||1),depth+1);
    }
    for (const s of x.steps || []) { const sp = stepSplit(s.t), sub = depth ? x.name : ''; out.push({ part, rid, sub, head: sp.head, body: sp.body, t: s.t, min: s.min || 0, img: s.img, key: E.norm(sub + '|' + (sp.head || sp.body)) + (/cuisson|cuire|enfourner|\d\s*°/i.test(s.t)?'|four'+part:'') }); }
  };
  for(const t of ni.tints||[]){
    const head='Coloration · '+t.shade,body='Prélève '+Number(t.qty.toFixed(2))+' g de pâte à sucre blanche. Ajoute le colorant '+t.shade+' goutte à goutte et malaxe jusqu’à la teinte souhaitée.';
    out.push({part,rid:p.recipeId,sub:'',head,body,t:head+'\n'+body,min:0,key:'coloration|'+part+'|'+t.from,tint:t.color});
  }
  add(p.recipeId, p.factor, 0); return out;
}
function mergeSteps(lists) {
  let merged = (lists[0] || []).map(s => ({ key: s.key, items: [s] }));
  for (let li = 1; li < lists.length; li++) {
    const A = merged, B = lists[li], n = A.length, m = B.length, dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i].key === B[j].key && !A[i].items.some(x => x.part === B[j].part) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    const pairs = []; for (let i = 0, j = 0; i < n && j < m;) { if (A[i].key === B[j].key && !A[i].items.some(x => x.part === B[j].part) && dp[i][j] === dp[i + 1][j + 1] + 1) { pairs.push([i, j]); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++; }
    const res = []; let ai = 0, bj = 0;
    for (const [x, y] of pairs) { while (ai < x) res.push(A[ai++]); while (bj < y) res.push({ key: B[bj].key, items: [B[bj++]] }); A[ai].items.push(B[bj]); res.push(A[ai]); ai++; bj++; }
    while (ai < n) res.push(A[ai++]); while (bj < m) res.push({ key: B[bj].key, items: [B[bj++]] });
    merged = res;
  }
  return merged.map(g => Object.assign(g, { head: g.items[0].head, sub: g.items[0].sub, blocks: stepBlocks(g.items) }));
}
function stepBlocks(items) {
  const all = items.map(x => x.part);
  if (items.length === 1) return [{ who: all, text: items[0].body, min: items[0].min, rid: items[0].rid }];
  if (items.every(x => E.norm(x.body) === E.norm(items[0].body))) return [{ who: all, text: items[0].body, min: items[0].min, rid: items[0].rid }];
  const ss = items.map(x => sentences(x.body)), N = s => E.norm(s), anchors = []; let pos = items.map(() => 0);
  for (const s of ss[0]) { const idx = ss.map((l, k) => l.findIndex((x, j) => j >= pos[k] && N(x) === N(s))); if (idx.every(i => i >= 0)) { anchors.push(idx); pos = idx.map(i => i + 1); } }
  const out = [], prev = items.map(() => 0);
  const spec = upto => items.forEach((it, k) => { const sl = ss[k].slice(prev[k], upto ? upto[k] : undefined); if (sl.length) out.push({ who: [it.part], text: sl.join(' '), min: 0, rid: it.rid }); });
  for (const a of anchors) {
    const before = out.length; spec(a);
    const last = out[out.length - 1], txt = ss[0][a[0]];
    if (last && out.length === before && last.who.length === all.length) last.text += ' ' + txt; else out.push({ who: all, text: txt, min: 0, rid: items[0].rid });
    a.forEach((v, k) => prev[k] = v + 1);
  }
  spec(null);
  return out;
}

/* ---- calcul de la fabrication (une ou plusieurs recettes) ---- */
function partFactor(p) { if (p.kind === 'item') { const pr = P(p.projectId), it = pr && pr.items.find(i => i.id === p.itemId); return it ? it.factor : p.factor; } return p.factor; }
function shortNames(names) { if (names.length < 2) return names; let k = 0; const a = names[0]; while (k < a.length && names.every(x => x[k] === a[k])) k++; while (k && !/[\s•·:,-]/.test(a[k - 1])) k--; return names.map(x => (x.slice(k).replace(/^[\s•·:,-]+/, '') || x)); }
function fabSignature(f){
  const seen=new Set(),recipes=[];
  function walk(id){
    if(seen.has(id))return;seen.add(id);
    const r=E.rec(S,id);if(!r)return;
    recipes.push([id,r.lines,r.steps,r.yield,r.loss,E.effYield(r)]);
    for(const l of r.lines)if(l.type==='r')walk(l.id);
  }
  f.parts.forEach(p=>walk(p.recipeId));
  return JSON.stringify([recipes,f.parts.map(p=>[p.recipeId,partFactor(p),p.kind==='item'?P(p.projectId)?.items.find(x=>x.id===p.itemId)?.done:null,
    p.kind==='item'?P(p.projectId)?.subs:null,
    p.kind==='item'?P(p.projectId)?.items.find(x=>x.id===p.itemId)?.recipeId:null,
    Object.entries(partNeeds(p,{}).ing).map(([id,v])=>[E.ing(S,id)?.ind?E.norm(E.ing(S,id).name):id,v])])]);
}
function resetWeights(){
  if((FAB.fills?.length||Object.keys(FAB.doses||{}).length||Object.keys(FAB.actual).length||Object.values(FAB.ck).some(Boolean)||Object.keys(FAB.done).length)&&!confirm('Modifier la fabrication efface les pesées et les étapes cochées. Continuer ?'))return false;
  Object.assign(FAB,{actual:{},fills:[],doses:{},splits:{},ck:{},done:{},sub:{},step:0,signature:null,phase:'prep'});return true;
}
function fabCalc() {
  const f = FAB, avail = E.prepAvail(S), n = { ing: {}, preps: {}, errors: [] }; f.per = [];
  f.parts = f.parts.filter(p => E.rec(S, p.recipeId));
  f.parts.forEach(p => { p.factor = partFactor(p);
    const ni = partNeeds(p, p.kind === 'base' ? {} : { prepAvail: avail });
    for (const k in ni.ing) n.ing[k] = (n.ing[k] || 0) + ni.ing[k]; for (const k in ni.preps) n.preps[k] = (n.preps[k] || 0) + ni.preps[k]; n.errors.push(...ni.errors); f.per.push(ni); });
  f.n = n; f.r = E.rec(S, f.parts[0].recipeId); f.factor = f.parts[0].factor; f.kind = f.parts.length === 1 ? f.parts[0].kind : 'mix';
  f.recipeId = f.parts[0].recipeId; f.projectId = f.parts[0].projectId; f.itemId = f.parts[0].itemId;
  const c=E.costOf(S,Object.fromEntries(Object.entries(n.ing).filter(([id,v])=>v||!E.ing(S,id)?.ind)));
  const pc=Object.entries(n.preps).map(([id,v])=>{const u=E.prepCostInStock(S,id,E.today(),v);return u==null?null:u*v;});
  f.est=n.errors.length||c.missing.length||pc.includes(null)?null:pc.reduce((a,b)=>a+b,c.total);
  f.doses ||= {};
  f.names = shortNames(f.parts.map(p => E.rec(S, p.recipeId).name));
  f.steps = mergeSteps(f.parts.map((p, i) => partSteps(p, f.per[i], i)));
  f.step = Math.max(0, Math.min(f.step || 0, Math.max(0, f.steps.length - 1)));
}

/* ---- démarrer, reprendre, quitter ---- */
function startFab(o) {
  if(fabSaved()&&!confirm('Remplacer la fabrication en attente ? Sa progression sera perdue.'))return;
  closeSheet();
  const parts = o.parts || [o.kind === 'item' ? { kind: 'item', projectId: o.projectId, itemId: o.itemId, recipeId: P(o.projectId).items.find(i => i.id === o.itemId).recipeId, factor: 1 } : { kind: o.kind, recipeId: o.recipeId, factor: o.factor || 1 }];
  FAB = { parts, phase: 'prep', step: 0, done: {}, sub: {}, ck: {}, actual: {}, started: new Date().toISOString() };
  openFab();
}
function openFab() {
  let el = $('#fabv'); if (!el) { el = document.createElement('div'); el.id = 'fabv'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Fabrication'); document.body.appendChild(el); }
  try { navigator.wakeLock && navigator.wakeLock.request('screen').then(w => { wake = w; }).catch(() => { }); } catch (e) { }
  renderFab();
}
function fabEnd() { FAB = null; fabSave(); try { wake && wake.release(); } catch (e) { } wake = null; renderFab(); render(); }
ACT.fabClose = () => {
  const f = FAB; if (!f) return;
  const progress = f.fills?.length || Object.keys(f.actual).length || f.phase !== 'prep' || Object.keys(f.done).length || Object.values(f.ck).some(Boolean);
  if (!progress) return fabEnd();
  sheet('Quitter la fabrication ?', () => `<p class="muted">Ta progression est gardée sur cet appareil : tu pourras reprendre à l’étape ${f.step + 1} depuis l’accueil.</p>
   <div class="btns" style="margin-top:12px"><button class="btn p" data-act="fabLater">Reprendre plus tard</button><button class="btn" data-act="sclose">Continuer</button></div>
   <button class="btn w" style="margin-top:14px;color:var(--rd)" data-act="fabDrop">Abandonner cette fabrication</button><p class="xs muted">Abandonner ne déduit rien du stock.</p>`);
};
ACT.fabRestart=()=>{if(resetWeights())renderFab(true)};
ACT.fabLater = () => { if(!fabSave())return;closeSheet(); const el = $('#fabv'); if (el) el.remove(); FAB = null; try { wake && wake.release(); } catch (e) { } wake = null; render(); toast('Fabrication gardée : reprends-la depuis l’accueil.'); };
ACT.fabDrop = () => { closeSheet(); fabEnd(); toast('Fabrication abandonnée, stock inchangé.'); };
ACT.fabResume = () => { const o = fabSaved(); if (!o) return toast('Aucune fabrication en cours.'); FAB = Object.assign({ done: {}, sub: {}, ck: {}, actual: {} }, o); if (!FAB.parts.every(p => E.rec(S, p.recipeId))) { FAB = null; return toast("Recette introuvable. Progression conservée."); } openFab(); };
ACT.fabForget = () => ask('Abandonner la fabrication en cours ?', 'Rien n’est déduit du stock.', 'Abandonner', () => { localStorage.removeItem(FABK); render(); }, true);
/* bandeau « reprendre » sur l'accueil */
if (typeof VIEWS !== 'undefined' && VIEWS.home) { const homeV = VIEWS.home; VIEWS.home = () => { const o = !FAB && fabSaved(); let b = '';
  if (o) { const ns = o.parts.map(p => (E.rec(S, p.recipeId) || {}).name).filter(Boolean); if (ns.length) b = `<div class="panel" style="padding:14px 16px;margin-bottom:14px;border-color:var(--go)"><b>Fabrication en cours</b><div class="sm muted" style="margin:2px 0 10px">${esc(ns.join(' + '))} · ${o.phase === 'prep' ? 'préparation' : o.phase === 'end' ? 'étapes terminées' : 'étape ' + ((o.step || 0) + 1)}</div><div class="btns"><button class="btn p" data-act="fabResume">${ico('play')} Reprendre</button><button class="btn" data-act="fabForget">Abandonner</button></div></div>`; }
  return b + homeV(); }; }

/* ---- choisir une ou plusieurs recettes ---- */
const FCH = { sel: [] };
ACT.fabChoose = el => {
  const adding = !!(el && el.dataset && el.dataset.add) && FAB; FCH.sel = [];
  const its = []; for (const p of E.activeProjects(S)) for (const it of p.items) if (!it.done && !(FAB && FAB.parts.some(x => x.itemId === it.id))) its.push({ p, it });
  const recs = S.recipes.filter(r => !r.archived && r.kind !== 'methode' && !(adding && (r.base || FAB.parts.some(x => x.recipeId === r.id && x.kind !== 'item'))));
  sheet(adding ? 'Mélanger avec…' : 'Faire une recette', () => `<p class="sm muted" style="margin-top:0">${adding ? 'Choisis la recette à faire en même temps : les quantités s’additionnent et les étapes communes sont regroupées.' : 'Coche une recette, ou plusieurs à faire en même temps (ex. deux gâteaux qui partagent biscuit et crème).'}</p>
   <input class="i" id="fchQ" placeholder="Rechercher une recette" autocomplete="off" style="margin-bottom:10px">
   ${its.length ? `<div class="sec" style="margin-top:4px"><h2 style="font-size:17px">Projets en cours</h2></div><div class="list">${its.map(({ p, it }) => `<label class="row fchr" style="cursor:pointer" data-n="${esc(E.norm(recName(it.recipeId) + ' ' + p.name))}"><input type="checkbox" data-fch="item:${p.id}:${it.id}" style="width:22px;height:22px;accent-color:var(--ch)"><span class="t"><b>${esc(recName(it.recipeId))}</b><span>${esc(p.name)} · ${fdd(p.date)} · × ${nf(it.factor, 2)}</span></span></label>`).join('')}</div>` : ''}
   <div class="sec" style="margin-top:12px"><h2 style="font-size:17px">Recettes</h2></div><div class="list">${recs.map(r => `<label class="row fchr" style="cursor:pointer" data-n="${esc(E.norm(r.name + ' ' + r.cat))}"><input type="checkbox" data-fch="${r.base ? 'base' : 'free'}:${r.id}" style="width:22px;height:22px;accent-color:var(--ch)"><span class="av" style="overflow:hidden;padding:0">${recArt(r)}</span><span class="t"><b>${esc(r.name)}</b><span>${r.base ? 'Préparation de base, pour le stock' : r.portions ? r.portions + ' ' + PU(r) : q(r.yield, 'g')}</span></span></label>`).join('') || '<div class="empty">Aucune recette.</div>'}</div>
   <div style="position:sticky;bottom:0;background:var(--sf);padding-top:10px"><button class="btn p w" id="fchGo" disabled>${adding ? 'Ajouter' : 'Commencer'}</button></div>`,
  { mount: b => {
    const go = $('#fchGo', b), upd = () => { FCH.sel = $$('[data-fch]', b).filter(x => x.checked).map(x => x.dataset.fch); go.disabled = !FCH.sel.length; go.textContent = (adding ? 'Ajouter' : 'Commencer') + (FCH.sel.length > 1 ? ' (' + FCH.sel.length + ' recettes)' : ''); };
    $$('[data-fch]', b).forEach(x => x.onchange = upd);
    $('#fchQ', b).oninput = e => { const t = E.norm(e.target.value); $$('.fchr', b).forEach(r => { r.style.display = !t || r.dataset.n.includes(t) ? '' : 'none'; }); };
    go.onclick = () => {
      const parts = FCH.sel.map(s => { const [k, a, c] = s.split(':'); return k === 'item' ? { kind: 'item', projectId: a, itemId: c, recipeId: P(a).items.find(i => i.id === c).recipeId, factor: 1 } : { kind: k, recipeId: a, factor: 1 }; });
      if ((adding || parts.length > 1) && parts.some(p => p.kind === 'base')) return toast('Une préparation de base pour le stock se fait seule : décoche-la ou fais-la à part.');
      if (adding) { if(!resetWeights())return; FAB.parts.push(...parts); closeSheet(); FAB.done = {}; FAB.sub = {}; fabSave(); renderFab(); toast('Recettes mélangées : quantités additionnées, étapes regroupées.'); }
      else startFab({ parts });
    };
  } });
};

/* ---- actions ---- */
ACT.fabRecipe = el => { const r = E.rec(S, el.dataset.id); startFab({ kind: r.base ? 'base' : 'free', recipeId: r.id, factor: (typeof RF !== 'undefined' && RF[r.id]) || 1 }); };
ACT.fab = el => startFab({ kind: 'item', projectId: el.dataset.p, itemId: el.dataset.i });
ACT.fabScale = el => { const i = +el.dataset.i, p = FAB.parts[i]; scaleSheet(p.recipeId, p.factor, f => { if(!resetWeights())return; p.factor = f; FAB.done = {}; FAB.sub = {}; fabSave(); renderFab(); }); };
ACT.fabRm = el => { if(!resetWeights())return; FAB.parts.splice(+el.dataset.i, 1); FAB.done = {}; FAB.sub = {}; FAB.step = 0; fabSave(); renderFab(); };
ACT.fck = el => { FAB.ck[el.dataset.id] = !FAB.ck[el.dataset.id]; fabSave(); renderFab(); };
ACT.fabSteps = () => { FAB.phase = FAB.steps.length ? 'steps' : 'end'; FAB.step = FAB.steps.findIndex((g, i) => !FAB.done[i]); if (FAB.step < 0) FAB.step = 0; fabSave(); renderFab(true); };
ACT.fabPrep = () => { FAB.phase = 'prep'; fabSave(); renderFab(true); };
ACT.fstep = el => { FAB.step = Math.max(0, Math.min(FAB.steps.length - 1, FAB.step + +el.dataset.d)); FAB.phase = 'steps'; fabSave(); renderFab(true); };
ACT.fgo = el => { FAB.step = +el.dataset.i; FAB.phase = 'steps'; fabSave(); renderFab(true); };
ACT.fsub = el => { const k = el.dataset.k; FAB.sub[k] = !FAB.sub[k]; fabSave(); renderFab(); };
ACT.fdone = () => { const f = FAB; f.done[f.step] = true; f.steps[f.step].blocks.forEach((b, j) => { f.sub[f.step + ':' + j] = true; });
  const next = f.steps.findIndex((g, i) => i > f.step && !f.done[i]), any = f.steps.findIndex((g, i) => !f.done[i]);
  if (next >= 0) f.step = next; else if (any >= 0) { f.step = any; toast('Il reste une étape non validée plus haut.'); } else f.phase = 'end';
  fabSave(); renderFab(true); };
ACT.fundo = () => { delete FAB.done[FAB.step]; FAB.steps[FAB.step].blocks.forEach((b, j) => { delete FAB.sub[FAB.step + ':' + j]; }); fabSave(); renderFab(); };
ACT.fabEndNow = () => { FAB.phase = 'end'; fabSave(); renderFab(true); };

/* ---- validation : déduction du stock, une fois par recette, tout ou rien ---- */
function runFab(f, provisional) {
  if(f.signature && f.signature!==fabSignature(f))throw Error('Recette modifiée. Reprends la fabrication.');
  const available=E.prepAvail(S);
  for(const [i,p] of f.parts.entries()){
    const n=partNeeds(p,p.kind==='base'?{}:{prepAvail:available});
    if(JSON.stringify(n.ing)!==JSON.stringify(f.per[i].ing))throw Error('Ingrédients modifiés. Reprends les pesées.');
    if(JSON.stringify(n.preps)!==JSON.stringify(f.per[i].preps))throw Error('Stock de préparations modifié. Revois les pesées.');
  }
  const plan=E.fillPlan(S,f);
  if(plan.stale)throw Error('Le stock ou les quantités ont changé. Vérifie les compléments.');
  const total = f.n.ing, prev = JSON.stringify(S), out = [];
  try {
    for (let i = 0; i < f.parts.length; i++) {
      const p = f.parts[i], need = f.per[i].ing, actual = {};
      for (const id in f.actual) if (need[id] > 0 && total[id] > 0) actual[id] = f.splits?.[id]?.[i] ?? (f.actual[id] * need[id] / total[id]);
      const doses=f.doses?.[i]||{};
      if(p.kind==='item'&&P(p.projectId)?.items.find(it=>it.id===p.itemId)?.recipeId!==p.recipeId)throw Error('Recette du projet modifiée. Relance depuis le projet.');
      for(const id in need)if(!need[id]&&E.ing(S,id)?.ind&&doses[id]===undefined)throw Error('Précise les gouttes ou choisis « Je n’ai pas compté » · '+E.ing(S,id).name);
      const opt = { actual, provisional, doses, fills:plan.fills[i] };
      if (p.kind === 'item') out.push(E.produceItem(S, p.projectId, p.itemId, opt));
      else if (p.kind === 'base') { E.produceBase(S, p.recipeId, p.factor, Object.assign(opt, { produced: numv('fbQ'), dlc: val('fbD'), loc: val('fbL') })); out.push(S.productions[S.productions.length - 1]); }
      else out.push(E.produceFree(S, p.recipeId, p.factor, opt));
    }
  } catch (e) { S = JSON.parse(prev); throw e; } // rien n'est déduit si une recette échoue
  if (out.length === 1) return out[0];
  const last = out[out.length - 1];
  return { id: last.id, ids: out.map(x => x.id), status: out.some(x => x.status === 'à régulariser') ? 'à régulariser' : 'validée', costKnown: out.every(x => x.costKnown), cost: out.reduce((a, x) => a + (x.cost || 0), 0), pending: [].concat(...out.map(x => x.pending || [])) };
}
function doFab(provisional) {
  const f = FAB; if (!f) return; let res; const before=JSON.stringify(S);
  try { res = runFab(f, provisional); } catch (e) { if (e.check) return shortSheet(f, e.check); return toast(e.message); }
  f.parts.forEach(p => { const r = E.rec(S, p.recipeId); if (r) r.used = E.today(); }); save(); if(!flushLocal()){S=JSON.parse(before);return toast('Stockage saturé. Fabrication non validée.');} syncDirty(); closeSheet();
  FAB = null; fabSave(); try { wake && wake.release(); } catch (e) { } wake = null; renderFab(); render();
  sheet(res.status === 'à régulariser' ? 'Fabrication à régulariser' : 'Fabrication validée', () => `<div class="kpis"><div class="kpi"><b>${eur(f.est)}</b><span>${f.per.some(n=>Object.keys(n.ing).some(id=>E.ing(S,id)?.ind))?'Prévu hors gouttes':'Coût prévu'}</span></div><div class="kpi"><b>${res.costKnown ? eur(res.cost) : '—'}</b><span>${res.costKnown ? (f.per.some(n=>Object.keys(n.ing).some(id=>E.ing(S,id)?.ind))?'Coût des lots · gouttes estimées':'Coût réel (lots)') : 'Coût non définitif'}</span></div></div>
   ${f.parts.length > 1 ? `<div class="note g" style="margin-top:10px">${f.parts.length} recettes enregistrées, chacune avec ses propres lots.</div>` : ''}
   ${res.status === 'à régulariser' ? `<div class="note a" style="margin-top:10px">Statut « À régulariser ». ${res.pending.length ? 'Manque conservé : ' + res.pending.map(pendLabel).join(', ') + '. ' : ''}${!res.costKnown && !res.pending.length ? 'Prix ou quantité à compléter. ' : ''}Aucun stock négatif n’a été créé.</div>` : ''}
   ${f.kind === 'base' ? '<div class="note g" style="margin-top:10px">Préparation ajoutée à ton stock (Stocks › Préparations).</div>' : ''}
   <div class="btns" style="margin-top:14px"><button class="btn" ${res.ids ? 'data-go="prods"' : `data-act="prod" data-id="${res.id}"`}>Voir ${res.ids ? 'les fabrications' : 'la fabrication'}</button><button class="btn p" data-act="sclose">Terminer</button></div>`);
}
ACT.fabOk = () => doFab(false);
ACT.fabProv = () => doFab(true);

/* ---- affichage ---- */
const FAB_CSS = `<style>#fabv{position:fixed;inset:0;z-index:40;background:var(--bg);overflow:auto;padding:calc(env(safe-area-inset-top) + 12px) 16px calc(40px + env(safe-area-inset-bottom));animation:vin .3s}#fabv .w{max-width:760px;margin:0 auto}
.big{font:650 28px var(--ti);font-variant-numeric:tabular-nums;letter-spacing:-.02em}.fing{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:12px;align-items:center;padding:14px 16px}.fing+.fing{border-top:1px solid var(--ln)}.fing.on .nm{color:var(--mu);text-decoration:line-through}
.fbar{height:6px;border-radius:6px;background:var(--fl);overflow:hidden;margin:10px 0 4px}.fbar i{display:block;height:100%;background:var(--go);border-radius:6px;transition:width .3s}
.fpart{display:grid;grid-template-columns:56px minmax(0,1fr);gap:12px;align-items:center;padding:12px 14px}.fpart+.fpart{border-top:1px solid var(--ln)}.fpart .av{width:56px;height:56px;border-radius:14px;overflow:hidden;padding:0}
.fdot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px;vertical-align:0}
.fstep{padding:20px;font-size:19px;line-height:1.45}.fblk{padding:12px 14px;border-radius:14px;margin-top:10px;background:var(--fl2);display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:start}.fblk.all{background:transparent;padding:4px 0;grid-template-columns:minmax(0,1fr)}
.fblk .who{display:block;font:700 12.5px system-ui,-apple-system,sans-serif;letter-spacing:.02em;text-transform:uppercase;margin-bottom:4px}.fblk.on .tx{color:var(--mu);text-decoration:line-through}
.fck{width:34px;height:34px;border-radius:50%;border:2px solid var(--ln);background:var(--sf);display:grid;place-items:center;cursor:pointer}.fck.on{background:var(--sa);border-color:var(--sa);color:#fff}.fck svg{width:18px;height:18px}
.fdone{min-height:60px;font-size:18px}.fall{padding:10px 14px;display:flex;gap:10px;align-items:center;width:100%;text-align:left;border:0;background:none;font:inherit;color:inherit;cursor:pointer}.fall+.fall{border-top:1px solid var(--ln)}.fall.cur{background:var(--fl2)}
.fall .n{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font:600 13px system-ui;background:var(--fl);flex:none}.fall.ok .n{background:var(--sa);color:#fff}</style>`;
function dosePanel(f){
  const rows=[];
  f.per.forEach((ni,i)=>{
    for(const id in ni.ing){
      if(ni.ing[id]||!E.ing(S,id)?.ind)continue;
      const d=f.doses[i]?.[id],lot=E.orderLots(S,id)[0],r=lot&&E.ref(S,lot.refId);
      const old=S.productions.slice().reverse().find(p=>p.recipeId===f.parts[i].recipeId&&p.doses?.[id]?.drops);
      const tint=(ni.tints||[]).filter(t=>t.color===id).reduce((a,t)=>a+t.qty,0);
      rows.push(`<section class="panel" style="padding:14px;margin-top:12px" data-dose="${esc(id)}" data-index="${i}">
      <b>${esc(ingName(id))}${tint?' · '+q(tint,'g')+' de pâte blanche':''}</b>
      <div class="xs muted">${esc(f.names[i])} · ${lot?esc(r?.name||'Flacon')+(lot.lotNo?' · lot '+esc(lot.lotNo):''):'Absent ou périmé'}</div>
      ${r?.bottleMl?`<div class="sm">${r.calibrated?'':'≈ '}${nf(r.dropsMl||20,2)} gouttes/ml${r.calibrated?'':' · estimation'}</div>`:''}
      ${old?`<div class="xs muted">Dernière dose · ${nf(old.doses[id].drops,0)} gouttes pour × ${nf(old.factor,2)}</div>`:''}
      ${lot?`<label class="f">Gouttes ajoutées<input class="i" inputmode="numeric" value="${esc(d??'')}" placeholder="Nombre de gouttes"></label>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin:6px 0">${[-1,-5,-10,-15,1,5,10,15].map(x=>`<button class="btn" style="padding:6px;min-height:44px" data-delta="${x}">${x>0?'+':''}${x}</button>`).join('')}</div>
      <button class="btn w" data-delta="qs">Je n’ai pas compté</button>`:''}
      ${!lot?'<button class="btn w" data-act="colorants">Ajouter les flacons</button>':r?`<button class="lnk" style="padding:10px 0" data-act="calBottle" data-id="${esc(r.id)}">Régler le flacon</button>`:''}
      <div class="note sm" aria-live="polite" style="margin-top:8px"></div></section>`);
    }
  });
  return rows.join('');
}
function bindDoses(){
  const f=FAB,rows=Array.from($('#doseBox').querySelectorAll('[data-dose]'));
  function update(){
    const sim={...S,lots:S.lots.map(l=>({...l})),moves:[]};
    let total=f.est;
    for(const el of rows){
      const id=el.dataset.dose,d=f.doses[el.dataset.index]?.[id],out=el.querySelector('.note');
      if(d==null){
        total=null;out.textContent=d===null?'Dose non comptée · lot conservé, stock à vérifier, coût incomplet.':'Ajoute progressivement jusqu’à la teinte souhaitée.';continue;
      }
      try{
        const v=E.dose(sim,id,d);
        E.consume(sim,id,v.qty);
        out.textContent='≈ '+nf(v.ml,3)+' ml · '+(v.cost==null?'Prix inconnu':nf(v.cost,4)+' €')+(v.remaining==null?'':' · reste ≈ '+nf(v.remaining,3)+' ml')+(E.stock(sim,id)<=0.2?' · Stock bas':'');
        total=v.cost==null||total==null?null:total+v.cost;
      }catch(e){total=null;out.textContent=e.message;}
    }
    const box=$('#doseTotal');if(box)box.textContent=total==null?'—':eur(total);
  }
  for(const el of rows){
    const field=el.querySelector('input');if(!field)continue;
    const i=el.dataset.index,id=el.dataset.dose;
    function set(d){
      f.doses[i]||={};
      if(d===undefined)delete f.doses[i][id];else f.doses[i][id]=d;
      update();fabSave();
    }
    field.oninput=()=>set(/^\d+$/.test(field.value)&&Number.isSafeInteger(+field.value)&&+field.value>0?+field.value:undefined);
    for(const btn of el.querySelectorAll('[data-delta]'))btn.onclick=()=>{
      if(btn.dataset.delta==='qs'){field.value='';set(null);return;}
      field.value=String(Math.max(0,(Number(field.value)||0)+Number(btn.dataset.delta)));field.oninput();
    };
  }
  update();
}
function fillPanel(f,plan){
  if(plan.stale)return `<div class="note r">Stock ou pesée modifiés. Vérifie les compléments avant de continuer.<button class="btn w" data-act="resetFill">Revoir les choix</button></div>`;
  const opts=[];
  const html=plan.rows.map(row=>{
    if(!row.options.length&&!row.chosen.length)return '';
    const u=E.ing(S,row.id).unit;
    const show=(o,chosen)=>{
      const r=E.pinned(S,o.to),al=E.prodAllergens(S,{id:'preview',taken:o.lots});
      const allergens=Object.entries(al.res).map(([k,v])=>(E.ALG.find(a=>a[0]===k)?.[1]||k)+(v==='T'?' (traces)':'')).join(', ');
      const expiry=o.lots.map(l=>l.dlc?fd(l.dlc):'non renseignée').join(', ');
      return `<div style="border-top:1px solid var(--ln);padding-top:10px;margin-top:10px">
       <b>${esc([r.name,r.brand,r.store].filter(Boolean).join(' · '))}</b>
       <div class="sm">${q(o.qty,u)} · ${o.cost==null?'Prix inconnu':eur(o.cost)} · Date limite ${esc(expiry)}</div>
       <p class="sm">Allergènes · ${esc(allergens||'aucun indiqué')}${al.unknown.length?' · Étiquette à vérifier':''}</p>
       ${chosen?'<span class="chip g">Complément choisi</span>':`<button class="btn w" data-act="useFill" data-n="${opts.push(o)-1}">Compléter avec ${q(o.qty,u)}</button>`}
       </div>`;
    };
    return `<div class="panel" style="padding:14px;margin:12px 0">
      <b>${esc(ingName(row.id))}</b>${f.parts.length>1?' · '+esc(f.names[row.k]):''}
      <p class="sm">Besoin ${q(row.qty,u)} · ${q(row.primary,u)} du produit prévu</p>
      ${row.chosen.map(x=>show(x,true)).join('')}
      <p class="note ${row.left>1e-9?'a':'g'}">${row.left>1e-9?'Il manque '+q(row.left,u):'Quantité complète · '+q(row.qty,u)}</p>
      ${row.options.length?'<div class="sm">Vérifie la composition et la compatibilité avec la recette. Ce choix vaut pour cette fabrication uniquement.</div>':''}
      ${row.options.map(x=>show(x,false)).join('')}</div>`;
  }).join('');
  f.fillOptions=opts;
  return html+(f.fills?.length?'<button class="btn w" data-act="undoFill">Annuler le dernier complément</button>':'');
}
function changeFill(fills){
  const values=['fbQ','fbD','fbL'].map(id=>[id,$('#'+id)?.value]);
  FAB.fills=fills;fabSave();renderFab();
  for(const [id,v] of values)if(v!=null&&$('#'+id))$('#'+id).value=v;
}
ACT.useFill=el=>{
  const o=FAB?.fillOptions?.[+el.dataset.n];if(!o||!el.isConnected)return;
  const fills=[...(FAB.fills||[]),{k:o.k,from:o.from,token:o.token}];
  if(E.fillPlan(S,{...FAB,fills}).stale){changeFill(FAB.fills||[]);return toast('Disponibilité modifiée. Vérifie le produit.');}
  changeFill(fills);
};
ACT.undoFill=()=>changeFill(FAB.fills.slice(0,-1));
ACT.resetFill=()=>changeFill([]);
function renderFab(top) {
  const el = $('#fabv'); if (!FAB) { el && el.remove(); return; }
  const sig=fabSignature(FAB);
  if(FAB.signature && sig!==FAB.signature){
    el.innerHTML=FAB_CSS+'<div class="w"><p>Recette ou commande modifiée depuis le début. Déduction suspendue pour éviter une erreur.</p><button class="btn" data-act="fabLater">Garder en attente</button><button class="btn" data-act="fabRestart">Recalculer et reprendre au début</button><button class="btn" data-act="fabDrop">Abandonner</button></div>';return;
  }
  FAB.signature=sig;
  fabCalc(); const f = FAB; if (!f.parts.length) return fabEnd();
  const plan=E.fillPlan(S,f);
  if(f.fills?.length){
    const costs=Object.fromEntries(Object.entries(f.n.ing).filter(([id,v])=>v||!E.ing(S,id)?.ind).map(([id,v])=>[id,f.actual[id]??v]));
    let extra=0;
    for(const row of plan.rows)if(row.chosen.length){
      costs[row.id]-=row.qty;
      extra+=row.primaryCost??NaN;
      for(const choice of row.chosen)extra+=choice.cost??NaN;
    }
    const c=E.costOf(S,Object.fromEntries(Object.entries(costs).filter(([,v])=>v>1e-9)));
    for(const [id,v] of Object.entries(f.n.preps))extra+=v*(E.prepCostInStock(S,id,E.today(),v)??NaN);
    f.est=plan.stale||plan.rows.some(r=>r.left>1e-9)||!Number.isFinite(extra)||c.missing.length||f.n.errors.length?null:c.total+extra;
  }
  const N = f.steps.length, nd = Object.keys(f.done).filter(k => f.done[k] && +k < N).length, mix = f.parts.length > 1;
  const dot = i => mix ? `<span class="fdot" style="background:${FAB_COL[i % FAB_COL.length]}"></span>` : '';
  const head = `<div style="display:flex;align-items:center;gap:8px"><button class="ib" data-act="fabClose" aria-label="Quitter">${ico('back', 2.2)}</button><span class="chip g">${f.phase === 'prep' ? 'Préparer' : f.phase === 'end' ? 'Terminer' : 'Étapes'}</span><span class="muted sm">${wake ? 'écran maintenu allumé' : ''}</span></div>
   <h1 style="font-size:clamp(26px,6vw,38px);margin:10px 0 2px">${f.parts.map((p, i) => dot(i) + esc(mix ? f.names[i] : E.rec(S, p.recipeId).name)).join('<span class="muted"> + </span>')}</h1>
   ${N ? `<div class="fbar" aria-hidden="true"><i style="width:${N ? nd / N * 100 : 0}%"></i></div><p class="xs muted" style="margin:0">Étapes faites : ${nd} sur ${N}</p>` : ''}`;
  let body = '';
  if (f.phase === 'prep') {
    const ids = Object.keys(f.n.ing).filter(id=>f.n.ing[id]||!E.ing(S,id)?.ind), done = ids.filter(id => f.ck[id]).length, common = f.steps.filter(g => g.items.length > 1).length;
    const sh = ids.filter(id=>plan.rows.some(x=>x.id===id&&x.left>1e-9));
    body = `<div class="sec"><h2>${mix ? 'Recettes mélangées' : 'Quantité'}</h2></div>
    <div class="panel">${f.parts.map((p, i) => { const r = E.rec(S, p.recipeId), pr = p.kind === 'item' ? P(p.projectId) : null; return `<div class="fpart"><span class="av">${recArt(r)}</span><span style="min-width:0"><b>${dot(i)}${esc(r.name)}</b><span class="sm muted" style="display:block">${r.portions ? nf(r.portions * p.factor, 1) + ' ' + PU(r) + ' · ' : ''}× ${nf(p.factor, 3)} · ${q(E.effYield(r) * p.factor, 'g')}${pr ? ' · projet ' + esc(pr.name) : ''}</span>
      <span class="btns" style="margin-top:8px">${p.kind === 'item' ? '<span class="xs muted">Quantité réglée par le projet</span>' : `<button class="btn" style="min-height:40px" data-act="fabScale" data-i="${i}">${ico('scale')} Parts ou dimensions</button>`}${mix ? `<button class="btn" style="min-height:40px" data-act="fabRm" data-i="${i}">Retirer</button>` : ''}</span></span></div>`; }).join('')}</div>
    ${f.kind !== 'base' ? `<button class="btn w" style="margin-top:10px" data-act="fabChoose" data-add="1">${ico('plus')} Mélanger avec une autre recette</button>` : ''}
    ${mix ? `<div class="note g" style="margin-top:10px">Quantités additionnées. ${common} étape${common > 1 ? 's' : ''} en commun regroupée${common > 1 ? 's' : ''}, ${N - common} propre${N - common > 1 ? 's' : ''} à une recette. Dans une étape commune, ce qui diffère est indiqué avec la couleur de sa recette.</div>` : ''}
    ${f.n.errors.length ? `<div class="note r" style="margin-top:10px">${f.n.errors.map(esc).join('<br>')}</div>` : ''}
    ${subsNote(f)}
    ${Object.keys(f.n.preps).length ? `<div class="note g" style="margin-top:10px">Depuis ton stock : ${Object.keys(f.n.preps).map(id => recName(id) + ' ' + q(f.n.preps[id], 'g')).join(', ')}. Leurs ingrédients ne sont pas redéduits.</div>` : ''}
    <div class="sec"><h2>Pesées${mix ? ' (total)' : ''}</h2><span class="muted sm">${done}/${ids.length}</span></div>
    <div class="list">${ids.map(id => { const ing = E.ing(S, id), v = f.actual[id] ?? f.n.ing[id], st = E.stock(S, id), parts = mix ? f.per.map((ni, i) => ni.ing[id] ? dot(i) + q(f.splits?.[id]?.[i]??ni.ing[id], ing.unit) : '').filter(Boolean).join(' · ') : ''; return `<div class="fing ${f.ck[id] ? 'on' : ''}"><button class="ck ${f.ck[id] ? 'on' : ''}" style="border:2px solid var(--ln);cursor:pointer" data-act="fck" data-id="${id}" aria-label="Pesé : ${esc(ing.name)}">${ico('check', 3)}</button><span class="nm"><b style="font-size:16.5px">${esc(ing.name)}</b><br><span class="xs muted">${parts ? parts + '<br>' : ''}stock ${q(st, ing.unit)}${sh.includes(id)?' · <span style="color:var(--rd)">insuffisant</span>':st<v?' · complété':''}</span></span><span style="text-align:right"><span class="big">${qi(v, ing)}</span><br><button class="lnk xs" data-act="fadj" data-id="${id}">quantité réelle</button></span></div>`; }).join('')}</div>
    ${sh.length ? `<div class="note a" style="margin-top:12px">Stock insuffisant pour ${sh.map(ingName).map(esc).join(', ')}. Tu pourras corriger à la validation, à la fin.</div>` : ''}
    <button class="btn p w fdone" style="margin-top:18px" data-act="fabSteps">${N ? `${nd ? 'Reprendre les étapes' : 'C’est prêt : voir les étapes'} (${N})` : 'Terminer'} ${ico('play')}</button>`;
  } else if (f.phase === 'steps' && N) {
    const g = f.steps[f.step], isDone = !!f.done[f.step], whoAll = g.items.map(x => x.part);
    const scaled = f.parts.map((p, i) => p.factor !== 1 && whoAll.includes(i) ? (mix ? f.names[i] + ' ×' + nf(p.factor, 3) : '×' + nf(p.factor, 3)) : '').filter(Boolean);
    const imgs = [...new Map(g.items.filter(x => x.img).map(x => [x.img.ref, x])).values()];
    const blockHTML = (b, j) => { const solo = mix && b.who.length < f.parts.length, k = f.step + ':' + j, on = !!f.sub[k], many = g.blocks.length > 1;
      const lab = [g.head || stepHead(b.text), b.who.length === f.parts.length && mix ? 'les ' + f.parts.length + ' recettes' : b.who.map(i => f.names[i]).join(' + ')].filter(Boolean).join(' · ');
      return `<div class="fblk ${solo || many ? '' : 'all'} ${on ? 'on' : ''}" ${solo ? `style="border-left:5px solid ${FAB_COL[b.who[0] % FAB_COL.length]}"` : ''}><div>${solo ? `<span class="who" style="color:${FAB_COL[b.who[0] % FAB_COL.length]}">${esc(b.who.map(i => f.names[i]).join(' + '))}</span>` : many && mix ? `<span class="who muted">${f.parts.length === b.who.length ? 'Pour les ' + b.who.length + ' recettes' : esc(b.who.map(i => f.names[i]).join(' + '))}</span>` : ''}<div class="tx" style="white-space:pre-line">${gloss(b.text)}</div><div style="font-size:15px">${tmChips(b.text, g.items.length === 1 ? g.items[0].min : 0, lab)}${methodBtns(b.text, b.rid)}</div></div>${many ? `<button class="fck ${on ? 'on' : ''}" data-act="fsub" data-k="${k}" aria-label="Fait">${ico('check', 3)}</button>` : ''}</div>`; };
    body = `<div class="sec" style="margin-top:14px"><h2>Étape ${f.step + 1} sur ${N}</h2>${g.sub ? `<span class="chip">${esc(g.sub)}</span>` : ''}</div>
    <div class="panel fstep">${g.head ? `<b style="display:block;font:650 26px var(--ti);margin-bottom:2px">${esc(g.head)}</b>` : ''}
     ${mix ? `<div class="sm muted" style="margin-bottom:4px">${whoAll.length === f.parts.length ? 'Pour les ' + f.parts.length + ' recettes' : 'Seulement : ' + whoAll.map(i => dot(i) + esc(f.names[i])).join(', ')}</div>` : ''}
     ${imgs.map(x => `<div style="margin:12px 0">${stepImgHTML(x, true)}</div>`).join('')}
     ${g.blocks.map(blockHTML).join('')}
     ${scaled.length ? `<div class="note a" style="margin-top:12px;font-size:14px">Les poids écrits dans les étapes sont ceux de la recette d’origine (×1). À multiplier : ${esc(scaled.join(', '))}. Les quantités de la liste des pesées sont déjà adaptées.</div>` : ''}</div>
    ${isDone ? `<div class="note g" style="margin-top:10px;display:flex;justify-content:space-between;align-items:center;gap:10px"><span>${ico('check')} Étape faite</span><button class="lnk" data-act="fundo">Annuler</button></div>` : ''}
    <div class="btns" style="margin-top:12px;display:grid;grid-template-columns:auto 1fr;gap:10px"><button class="btn" data-act="fstep" data-d="-1" ${f.step ? '' : 'disabled'} aria-label="Étape précédente">${ico('back', 2.2)}</button>${isDone ? `<button class="btn p fdone" data-act="${f.step < N - 1 ? 'fstep' : 'fabEndNow'}" data-d="1">${f.step < N - 1 ? 'Étape suivante' : 'Terminer'}</button>` : `<button class="btn s fdone" data-act="fdone">${ico('check')} Étape faite</button>`}</div>
    <details style="margin-top:18px"><summary class="sm" style="cursor:pointer;color:var(--ch);font-weight:600">Toutes les étapes</summary><div class="panel" style="margin-top:8px;padding:4px 0">${f.steps.map((s, i) => `<button class="fall ${f.done[i] ? 'ok' : ''} ${i === f.step ? 'cur' : ''}" data-act="fgo" data-i="${i}"><span class="n">${f.done[i] ? ico('check', 3) : i + 1}</span><span style="flex:1;min-width:0"><b class="sm">${esc(s.head || stepHead(s.items[0].body) || 'Étape ' + (i + 1))}</b>${mix ? `<span class="xs muted" style="display:block">${s.items.length === f.parts.length ? 'les ' + f.parts.length + ' recettes' : s.items.map(x => f.names[x.part]).map(esc).join(' + ')}</span>` : ''}</span></button>`).join('')}</div></details>
    <div class="btns" style="margin-top:10px"><button class="btn" data-act="fabPrep">${ico('scale')} Quantités et pesées</button><button class="btn" data-act="tmNew">${ico('clock')} Minuteur</button></div>`;
  } else {
    body = `<div class="sec" style="margin-top:14px"><h2>${nd<N ? 'Attention · '+(N-nd)+' étape(s) non cochée(s)' : N ? 'Toutes les étapes sont faites' : 'Valider'}</h2></div>
    ${f.kind === 'base' ? `<div class="grid2"><label class="f"><span>Quantité obtenue (g)</span><input class="i" inputmode="decimal" id="fbQ" value="${E.r2(E.effYield(f.r) * f.factor)}"></label><label class="f"><span>Date limite (renseignée par toi)</span><input class="i" type="date" id="fbD"></label><label class="f"><span>Emplacement</span><select class="i" id="fbL"><option>Réfrigérateur</option><option>Congélateur</option></select></label></div>` : ''}
    <div class="panel" style="padding:16px;margin-top:12px"><div style="display:flex;justify-content:space-between"><span class="muted">Coût estimé</span><b class="num" id="doseTotal">${eur(f.est)}</b></div>
    <button class="btn s w fdone" style="margin-top:12px" data-act="fabOk">${ico('check')} Valider et déduire le stock</button><p class="xs muted" style="margin-bottom:0">Le stock est déduit une seule fois${mix ? ', recette par recette' : ''}, par lots, avec les quantités réelles. Si un stock ou un prix manque, Graméo te propose de corriger avant d’enregistrer.</p></div>
    <div class="btns" style="margin-top:12px"><button class="btn" data-act="fabSteps">Revoir les étapes</button><button class="btn" data-act="fabPrep">Quantités et pesées</button></div>
    <button class="btn w" style="margin-top:12px" data-act="fabDrop">Terminer sans déduire le stock</button>`;
  }
  const y = el.scrollTop;
  el.innerHTML = FAB_CSS + `<div class="w">${head}${f.phase==='steps'?'':fillPanel(f,plan)}<div id="doseBox">${dosePanel(f)}</div>${body}</div>`;
  bindDoses(); hydrate(el); el.scrollTop = top ? 0 : y; fabSave();
}
function tickTimers() { } // ancien minuteur du mode fabrication : remplacé par timer.js
