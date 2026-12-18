/* ===== Planning automatique d'un projet =====
   Tu choisis la date et l'heure de livraison ; Graméo place les étapes de tes recettes à rebours :
   - les étapes de toutes les recettes du projet sont regroupées comme dans « Faire une recette » ;
   - elles forment des séances de travail, coupées par les temps de repos (pointage, apprêt, frigo, « réserver 12 h »…) ;
   - « La veille », « Le jour même », « pour la nuit »… fixent le jour ;
   - entre 21 h et 7 h, une séance est avancée à la veille au soir, sauf si un repos court la rend urgente (pâte qui pousse) :
     elle reste alors à son heure, signalée « horaire de nuit ».
   Les durées viennent du texte des étapes ; une étape sans durée compte 5 min (affiché « estimé »).
   Une tâche déplacée à la main garde son heure quand on recalcule. */
const PLAN = { start: 7, end: 21, dflt: 5, critical: 180 };
const WAIT_RE = /(r[ée]serv|repos|refroidi|r[ée]frig[ée]r|frigo|au froid|cong[ée]l|pointage|appr[êe]t|d[ée]tente|laisser|au moins|cristallis|durcir|figer|ressuage|mac[ée]r|infuser|pousse|fermentation)/i;
const ANCHORS = [[/avant-veille|j\s*-\s*2\b/i, -2], [/la veille|j\s*-\s*1\b|pour la nuit|le lendemain|toute la nuit/i, -1], [/le jour m[êe]me|jour j\b|le matin m[êe]me/i, 0]];
const hm = ms => { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const dayOf = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const at = (day, h, m) => { const [y, mo, d] = day.split('-').map(Number); return new Date(y, mo - 1, d, h, m || 0).getTime(); };
const projTime = p => /^\d{2}:\d{2}$/.test(p.time || '') ? p.time : '12:00';
function planSig(p){
  const seen=new Set(), source=[];
  function walk(id){
    if(seen.has(id))return;seen.add(id);
    const r=E.rec(S,id);if(!r)return;
    source.push([id,r.name,r.portions,r.yield,r.loss,r.steps,r.lines]);
    for(const l of r.lines)if(l.type==='r')walk(l.id);
  }
  p.items.forEach(x=>walk(x.recipeId));
  const raw=JSON.stringify([p.date,projTime(p),p.items.map(i=>[i.id,i.recipeId,i.factor]),source,S.settings.ovenCapacity,S.settings.ovenDelay,S.preps.map(x=>[x.id,x.qty,x.dlc])]);
  let h=2166136261;for(let i=0;i<raw.length;i++)h=Math.imul(h^raw.charCodeAt(i),16777619);
  return 'plan2-'+(h>>>0);
}
function groupTimes(g) {
  let act=0,wait=0,est=false,anchor=null;
  for(const x of g.items){
    const t=[x.head,x.body].filter(Boolean).join('\n');let a=0,w=0;
    for(const sentence of sentences(t))for(const phrase of sentence.split(/\s+puis\s+|[,;]\s*(?!\d)/i)){
      const passive=WAIT_RE.test(phrase)||WAIT_RE.test(x.head||'')&&!/cuire|cuisson|four|pétrir|mélanger/i.test(phrase);
      for(const d of stepDurations(phrase)){
        const m=Math.ceil((d.sec2||d.sec)/60);
        if(passive)w+=m;else a+=m;
      }
    }
    if(!a&&!w&&+x.min>0){if(WAIT_RE.test(t))w=+x.min;else a=+x.min;}
    if(!a){a=PLAN.dflt;est=true;} // il faut toujours un peu de travail avant un repos (préparer, filmer, ranger)
    act+=a;wait=Math.max(wait,w);
    for(const [re,v] of ANCHORS)if(re.test(t)&&(anchor==null||v<anchor))anchor=v;
  }
  return {act,wait,est,anchor};
}
function adjustSessions(groups,parts){
  let lastTemp=null;
  for(const [i,g] of groups.entries()){
    const x=g.items[0],txt=[x.head,x.body].join(' '),prev=groups[i-1];
    if(prev&&prev.items[0].part===x.part&&/rabat/i.test(txt)&&/apr[eè]s/i.test(txt)){
      const offset=stepDurations(txt)[0]?.sec/60;
      if(offset>0&&prev.wait>offset){
        const full=prev.wait;prev.wait=offset;g.act=PLAN.dflt;g.wait=Math.max(0,full-offset-g.act);g.est=true;
      }
    }
    if(/cuisson|cuire|enfourner/i.test(txt)){
      const temp=txt.match(/(\d{2,3})\s*°/), cap=S.settings.ovenCapacity||0;
      const p=parts[x.part],r=E.rec(S,p.recipeId);
      if(cap && r.portions && !x.sub){
        const batches=Math.ceil(r.portions*p.factor/cap);
        if(batches>1){g.act*=batches;g.est=true;}
      }
      if(temp && lastTemp && lastTemp!==temp[1]){g.act+=S.settings.ovenDelay||0;g.est=true;}
      if(temp)lastTemp=temp[1];
    }
  }
}
function planProject(p) {
  const old = (p.tasks || []).filter(t => t.auto), keep = (p.tasks || []).filter(t => !t.auto);
  const parts = p.items.filter(it => E.rec(S, it.recipeId)).map(it => ({ kind: 'item', recipeId: it.recipeId, factor: it.factor, itemId: it.id }));
  const T = at(p.date, ...projTime(p).split(':').map(Number));
  if (!parts.length) return { tasks: keep, first: null };
  const active=E.activeProjects(S), sim=E.simulate(S,active.some(a=>a.id===p.id)?active:[p]);
  const per=parts.map(x=>sim.per[p.id].byItem?.[x.itemId]||E.itemNeeds(S,p,x));
  const names = shortNames(parts.map(x => E.rec(S, x.recipeId).name));
  let groups = mergeSteps(parts.map((x, i) => partSteps(x, per[i], i)));
  // recette sans étapes : une séance « Préparer … » d'une heure, signalée comme estimée
  parts.forEach((x, i) => { if (!groups.some(g => g.items.some(it => it.part === i && !it.tint))) groups.push({ key: 'prep|' + x.recipeId, head: 'Préparer ' + names[i], items: [{ part: i, head: '', body: '', min: 60 }], blocks: [] }); });
  groups.forEach(g => Object.assign(g, groupTimes(g), g.head && g.head.startsWith('Préparer ') && !g.items[0].body ? { act: 60, est: true } : {}));
  adjustSessions(groups,parts);
  // séances : étapes enchaînées jusqu'au prochain temps de repos
  const sess = []; let cur = null;
  for (const g of groups) {
    if (!cur || (cur.anchor != null && g.anchor != null && g.anchor !== cur.anchor)) { cur = { gs: [], act: 0, wait: 0, anchor: null, est: false }; sess.push(cur); }
    cur.gs.push(g); cur.act += g.act; cur.est = cur.est || g.est; if (g.anchor != null) cur.anchor = cur.anchor == null ? g.anchor : Math.min(cur.anchor, g.anchor);
    if (g.wait) { cur.wait = g.wait; cur = null; }
  }
  // à rebours depuis la livraison
  // un long repos (frigo une nuit…) d'une séance datée n'empêche pas de continuer le même jour :
  // il doit seulement être fini avant la séance d'un jour suivant (« La veille » → « Le jour même »)
  let cursor = T; const out = [];
  for (let i = sess.length - 1; i >= 0; i--) {
    const s = sess[i], nx = sess[i + 1]; let end = cursor - s.wait * 60000;
    // un long repos (frigo une nuit…) d'une séance datée n'empêche pas de continuer le même jour :
    // il doit seulement être fini avant la séance d'un jour suivant (« La veille » → « Le jour même »)
    if (s.wait >= 360 && s.anchor != null && nx && (nx.anchor == null || nx.anchor === s.anchor)) {
      const tgt = sess.slice(i + 1).find(x => x.anchor != null && x.anchor > s.anchor);
      if (tgt) end = Math.min(cursor, tgt.start - s.wait * 60000);
    }
    if (s.anchor != null) { const ad = E.addDays(p.date, s.anchor); end = Math.min(end, at(ad, PLAN.end)); }
    let start = end - s.act * 60000, night = false;
    const inNight = ms => { const h = new Date(ms).getHours() + new Date(ms).getMinutes() / 60; return h < PLAN.start || h > PLAN.end; };
    if (inNight(start) || inNight(end)) {
      if (s.wait && s.wait < PLAN.critical) night = true; // pâte qui pousse : on ne décale pas
      else { const d = dayOf(new Date(end).getHours() < PLAN.start ? end - 86400000 : end); end = Math.min(end, at(d, PLAN.end)); start = end - s.act * 60000; if (inNight(start)) night = true; }
    }
    s.start = start; s.end = end; s.night = night; cursor = start; out.unshift(s);
  }
  const who = s => { const ps = [...new Set(s.gs.flatMap(g => g.items.map(x => x.part)))]; return ps.length === parts.length && parts.length > 1 ? 'toutes les recettes' : ps.map(i => names[i]).join(' + '); };
  const title = s => { const hs = s.gs.map(g => g.head || stepHead(g.items[0].body)).filter(Boolean); const u = [...new Set(hs)]; const subs = [...new Set(s.gs.map(g => g.sub || ''))], pre = subs.length === 1 && subs[0] ? subs[0] + ' — ' : ''; return pre + (u.length > 3 ? u.slice(0, 2).join(' · ') + ' … ' + u[u.length - 1] : u.join(' · ') || 'Préparation'); };
  const occurrences=new Map(),claimed=new Set();
  // Une séance existante peut avoir reçu des étapes de coloration ou des cuissons séparées.
  function legacyKey(s){
    const groups=[];
    for(const g of s.gs){
      if(g.items[0].tint)continue;
      const key=g.key.replace(/\|four\d+$/,'');
      const ids=g.items.map(v=>parts[v.part].itemId);
      const last=groups[groups.length-1];
      if(g.key!==key&&last?.[0]===key&&!last[1].some(id=>ids.includes(id)))last[1].push(...ids);
      else groups.push([key,ids]);
    }
    return 'auto|'+JSON.stringify(groups);
  }
  const tasks = out.map(s => { const base='auto|'+JSON.stringify(s.gs.map(g=>[g.key,g.items.map(v=>parts[v.part].itemId)])),occ=occurrences.get(base)||0;occurrences.set(base,occ+1);
    const key=base+'#'+occ, legacy=legacyKey(s)+'#'+occ;
    const o = old.find(x=>x.key===key&&!claimed.has(x))||old.find(x=>x.key===legacy&&!claimed.has(x));
    if(o)claimed.add(o);
    const t = { id: o ? o.id : E.uid('tk'), key, auto: true, kind: 'prod', day: dayOf(s.start), time: hm(s.start), endTime: hm(s.end), dur: Math.round(s.act), wait: Math.round(s.wait), est: s.est, night: s.night, t: title(s), who: who(s), parts: [...new Set(s.gs.flatMap(g => g.items.map(x => x.part)))].map(i => parts[i].itemId), done: o ? !!o.done : false };
    if (o && o.moved && o.time) Object.assign(t, { day: o.day, time: o.time, endTime: hm(at(o.day,...o.time.split(":").map(Number))+t.dur*60000), moved: true, night: false });
    return t; });
  const first = tasks.length ? tasks.reduce((a, b) => (a.day + a.time < b.day + b.time ? a : b)) : null;
  const shopDay = first ? E.addDays(first.day, -1) : E.addDays(p.date, -1), oc = old.find(x => x.key === 'auto|courses'), ol = old.find(x => x.key === 'auto|livraison');
  tasks.unshift({ id: oc ? oc.id : E.uid('tk'), key: 'auto|courses', auto: true, kind: 'achats', day: oc && oc.moved ? oc.day : shopDay, time: oc && oc.moved ? oc.time : '10:00', moved: oc && oc.moved, t: 'Courses et vérification des prix', who: 'liste de courses du projet', done: oc ? !!oc.done : false });
  tasks.push({ id: ol ? ol.id : E.uid('tk'), key: 'auto|livraison', auto: true, kind: 'livraison', day: p.date, time: projTime(p), t: (p.event === 'Marché' ? 'Marché' : 'Livraison') + ' · ' + p.name, who: '', done: ol ? !!ol.done : false });
  return { tasks: keep.concat(tasks), first, parts, out };
}
/* applique le planning au projet : tâches, date de chaque préparation, date de fabrication */
function applyPlan(p) {
  const r = planProject(p); p.tasks = r.tasks; p.planSig = planSig(p);
  for (const it of p.items) { const ts = r.tasks.filter(t => t.kind === 'prod' && (t.parts || []).includes(it.id)).map(t => t.day).sort(); if (ts.length && !it.done) it.date = ts[0] <= p.date ? ts[0] : p.date; }
  const pd = p.items.map(it => it.date).filter(Boolean).sort()[0]; p.prodDate = pd && pd <= p.date ? pd : p.date;
  return r;
}
const taskSort = (a, b) => (a.day + (a.time || '99:99')).localeCompare(b.day + (b.time || '99:99'));

/* ---- écrans ---- */
ACT.replan = el => { const p = P(el.dataset.id); commit('Planning recalculé', () => applyPlan(p)); };
ACT.taskEdit = el => { const p = P(el.dataset.p), t = p.tasks.find(x => x.id === el.dataset.t); if (!t) return;
  sheet('Modifier la tâche', () => `<label class="f"><span>Tâche</span><input class="i" id="teT" value="${esc(t.t)}"></label><div class="grid2"><label class="f"><span>Jour</span><input class="i" type="date" id="teD" value="${t.day}"></label><label class="f"><span>Heure</span><input class="i" type="time" id="teH" value="${t.time || ''}"></label></div>
   ${t.auto ? '<p class="xs muted">Une tâche déplacée à la main garde son jour et son heure quand le planning est recalculé.</p>' : ''}
   <div class="btns" style="margin-top:12px"><button class="btn p" id="teGo">Enregistrer</button>${t.auto ? '' : `<button class="btn" style="color:var(--rd)" id="teDel">Supprimer</button>`}</div>`,
  { mount: b => { $('#teGo', b).onclick = () => { const d = val('teD'), h = val('teH'), nm = val('teT').trim(); if (!d || (t.auto&&!h)) return toast('Choisis un jour et une heure.');
      commit('Tâche mise à jour', () => { if (t.auto && (d !== t.day || h !== (t.time || ''))) { t.moved = true; t.night = false; if (t.endTime && t.time && h) { const dm = (at(d, ...h.split(':').map(Number)) - at(t.day, ...t.time.split(':').map(Number))); t.endTime = hm(at(t.day, ...t.endTime.split(':').map(Number)) + dm); } } t.day = d; t.time = h; if (nm) t.t = nm; if(t.kind==='prod'&&t.auto)applyPlan(p); }); closeSheet(); };
    const del = $('#teDel', b); if (del) del.onclick = () => { commit('Tâche supprimée', () => { p.tasks = p.tasks.filter(x => x !== t); }); closeSheet(); }; } }); };

/* recettes, quantités, date ou heure changées : le planning suit tout seul */
function autoReplan() { for (const p of S.projects || []) if (p.planSig?.startsWith('plan2-') && ['prévu', 'réservé'].includes(p.status) && p.planSig !== planSig(p)) applyPlan(p); }

function planWarnings(p){
  const notes=new Set(),start=t=>at(t.day,...t.time.split(':').map(Number)),end=t=>start(t)+(t.dur||0)*60000;
  const tasks=p.tasks.filter(t=>t.auto&&t.kind==='prod'&&t.time), due=at(p.date,...projTime(p).split(':').map(Number));
  const others=E.activeProjects(S).filter(q=>q.id!==p.id).flatMap(q=>(q.tasks||[]).filter(t=>t.time&&t.kind==='prod'&&!t.done));
  for(const [i,t] of tasks.entries()){
    const next=tasks[i+1],limit=next?start(next):due,ready=end(t)+(t.wait||0)*60000;
    if(ready>limit)notes.add('Chevauchement, repos trop court ou livraison dépassée après « '+t.t+' ».');
    if(t.wait&&limit-ready>24*3600000)notes.add('Repos de plus de 24 h au-delà du temps prévu après « '+t.t+' ». Vérifie que la préparation le supporte.');
    if(!t.done&&others.some(o=>start(t)<end(o)&&end(t)>start(o)))notes.add('Autre projet en même temps que « '+t.t+' ».');
    if(i===0&&p.tasks.some(o=>o.kind==='achats'&&o.time&&start(o)>start(t)))notes.add('Courses prévues après le début de la fabrication.');
  }
  if(p.planSig&&!p.planSig.startsWith('plan2-')&&p.tasks.some(x=>x.moved||x.done))notes.add('Ancien planning. Note les déplacements et validations avant de recalculer.');
  return [...notes];
}
ACT.planOven=el=>sheet('Four du laboratoire',()=>`<label class="f">Portions par fournée (0 pour désactiver)<input class="i" id="ovenCap" type="number" value="${S.settings.ovenCapacity||0}"></label>
<label class="f">Minutes par changement de température<input class="i" type="number" id="ovenDelay" value="${S.settings.ovenDelay||0}"></label>
<p>Estimation par portions de la recette principale. Vérifie les moules et les plaques.</p><button id="ovenOK" class="btn p">Enregistrer</button>`,{mount:b=>$('#ovenOK',b).onclick=()=>{
 const cap=Number(val('ovenCap')),delay=Number(val('ovenDelay'));
 if(![cap,delay].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=10000))return toast('Valeurs entières positives ou nulles.');
 if(commit('Paramètres du four enregistrés',()=>{S.settings.ovenCapacity=cap;S.settings.ovenDelay=delay;}))closeSheet();
}});
