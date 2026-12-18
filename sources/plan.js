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
const planSig = p => JSON.stringify([p.date, projTime(p), p.items.map(i => [i.recipeId, i.factor])]);
function groupTimes(g) {
  let act = 0, wait = 0, est = true; const txt = g.items.map(x => (x.head ? x.head + '\n' : '') + x.body);
  const per = txt.map(t => { let a = 0, w = 0, f = false; const head = (t.split('\n')[0] || '');
    for (const s of sentences(t)) for (const d of stepDurations(s)) { f = true; const m = (d.sec2 || d.sec) / 60; if (WAIT_RE.test(s) || WAIT_RE.test(head) && !/cuire|cuisson|four/i.test(s)) w += m; else a += m; }
    return { a, w, f }; });
  for (const x of per) { act = Math.max(act, x.a); wait = Math.max(wait, x.w); if (x.f) est = false; }
  if (!act) act = PLAN.dflt;
  if (g.items.length > 1) act += 5 * (g.items.length - 1);
  let anchor = null; for (const t of txt) for (const [re, a] of ANCHORS) if (re.test(t) && (anchor == null || a < anchor)) anchor = a;
  return { act, wait, est, anchor };
}
function planProject(p) {
  const old = (p.tasks || []).filter(t => t.auto), keep = (p.tasks || []).filter(t => !t.auto);
  const parts = p.items.filter(it => E.rec(S, it.recipeId)).map(it => ({ kind: 'item', recipeId: it.recipeId, factor: it.factor, itemId: it.id }));
  const T = at(p.date, ...projTime(p).split(':').map(Number));
  if (!parts.length) return { tasks: keep, first: null };
  const avail = E.prepAvail(S), per = parts.map(x => E.expand(S, x.recipeId, x.factor, null, { prepAvail: avail }));
  const names = shortNames(parts.map(x => E.rec(S, x.recipeId).name));
  let groups = mergeSteps(parts.map((x, i) => partSteps(x, per[i], i)));
  // recette sans étapes : une séance « Préparer … » d'une heure, signalée comme estimée
  parts.forEach((x, i) => { if (!groups.some(g => g.items.some(it => it.part === i))) groups.push({ key: 'prep|' + x.recipeId, head: 'Préparer ' + names[i], items: [{ part: i, head: '', body: '', min: 60 }], blocks: [] }); });
  groups.forEach(g => Object.assign(g, groupTimes(g), g.head && g.head.startsWith('Préparer ') && !g.items[0].body ? { act: 60, est: true } : {}));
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
  const tasks = out.map(s => { const key = 'auto|' + s.gs.map(g => g.key).join('>'), o = old.find(x => x.key === key);
    const t = { id: o ? o.id : E.uid('tk'), key, auto: true, kind: 'prod', day: dayOf(s.start), time: hm(s.start), endTime: hm(s.end), dur: Math.round(s.act), wait: Math.round(s.wait), est: s.est, night: s.night, t: title(s), who: who(s), parts: [...new Set(s.gs.flatMap(g => g.items.map(x => x.part)))].map(i => parts[i].itemId), done: o ? !!o.done : false };
    if (o && o.moved) Object.assign(t, { day: o.day, time: o.time, endTime: o.endTime, moved: true, night: false });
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
  { mount: b => { $('#teGo', b).onclick = () => { const d = val('teD'), h = val('teH'), nm = val('teT').trim(); if (!d) return toast('Choisis un jour.');
      commit('Tâche mise à jour', () => { if (t.auto && (d !== t.day || h !== (t.time || ''))) { t.moved = true; t.night = false; if (t.endTime && t.time && h) { const dm = (at(d, ...h.split(':').map(Number)) - at(t.day, ...t.time.split(':').map(Number))); t.endTime = hm(at(t.day, ...t.endTime.split(':').map(Number)) + dm); } } t.day = d; t.time = h; if (nm) t.t = nm; }); closeSheet(); };
    const del = $('#teDel', b); if (del) del.onclick = () => { commit('Tâche supprimée', () => { p.tasks = p.tasks.filter(x => x !== t); }); closeSheet(); }; } }); };

/* recettes, quantités, date ou heure changées : le planning suit tout seul */
function autoReplan() { for (const p of S.projects || []) if (p.planSig && ['prévu', 'réservé'].includes(p.status) && p.planSig !== planSig(p)) applyPlan(p); }
