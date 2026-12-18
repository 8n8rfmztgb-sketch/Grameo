/* ===== Accueil & projets ===== */
const STATUS_CH = { 'prévu': '', 'réservé': 'a', 'en cours': 'g', 'terminé': 'g', 'annulé': 'r' };
function projFull(p) {
  const c = E.projectCost(S, p), st = S.settings;
  const energy = E.energy(2500, p.ovenH ?? 1, .6, st.kwh).cost + E.energy(1000, p.robotH ?? .5, .7, st.kwh).cost;
  const labor = (p.hours ?? 0) * (st.rate || 0);
  return Object.assign(c, { energy, labor, complete: c.total + energy + labor, perPortion: p.portions ? (c.total + energy + labor) / p.portions : null });
}
function budgetUse(p, f) {
  f = f || projFull(p);
  const m = { immédiat: E.projectSpend(S, p), conso: f.food, matières: f.total, complet: f.complete };
  return { val: m[p.budgetScope] ?? f.food, map: m };
}
const SCOPE_L = { immédiat: 'Dépenses en magasin', conso: 'Matières consommées', matières: 'Matières + fournitures', complet: 'Coût complet' };

function alerts() {
  const A = [], T = E.today(), soon = E.addDays(T, S.settings.lowDays || 3);
  const reg = S.productions.filter(p => p.status === 'à régulariser');
  if (reg.length) A.push({ l: 'r', i: 'alert', t: `${reg.length} fabrication${reg.length > 1 ? 's' : ''} à régulariser`, s: 'Stock ou prix manquant au moment de la fabrication · coût non définitif', go: ['prods', null, 'reg'] });
  const shop = E.buyList(S).filter(r => r.missing > 0);
  for(const i of S.ings.filter(i=>i.ind)){
    const v=E.stock(S,i.id);
    if(v>0&&v<=.2)A.push({l:'a',i:'alert',t:i.name+' · bientôt épuisé',s:qst(v,i),go:['ing',i.id]});
  }
  if (shop.length) A.push({ l: 'a', i: 'cart', t: `${shop.length} ingrédient${shop.length > 1 ? 's' : ''} à acheter`, s: shop.some(r => r.spend == null) ? 'Certains prix sont à compléter' : 'Environ ' + eur(shop.reduce((a, r) => a + r.spend, 0)) + ' en magasin', go: ['courses'] });
  if ((S.ings.length || S.recipes.length) && (!S.settings.lastBackup || E.daysBetween(S.settings.lastBackup, T) > 30)) A.push({ l: 'a', i: 'down', t: 'Sauvegarde conseillée', s: S.settings.lastBackup ? 'Dernière sauvegarde le ' + fd(S.settings.lastBackup) : 'Aucune sauvegarde exportée pour l’instant', go: ['settings'] });
  for (const l of S.lots) if (l.qty > 0 && l.dlc && l.dlc < T && !l.ack) A.push({ l: 'r', i: 'alert', t: `${ingName(l.ingId)} périmé`, s: q(l.qty, E.ing(S, l.ingId).unit) + ' · ' + fd(l.dlc) + ' · exclu du stock disponible', go: ['ing', l.ingId] });
  for (const l of S.lots) if (l.qty > 0 && l.dlc && l.dlc >= T && l.dlc <= soon) A.push({ l: 'a', i: 'clock', t: `${ingName(l.ingId)} à utiliser`, s: q(l.qty, E.ing(S, l.ingId).unit) + ' · limite ' + rel(l.dlc), go: ['ing', l.ingId] });
  for (const p of S.preps) if (p.qty > 0 && p.dlc && p.dlc <= soon) A.push({ l: p.dlc < T ? 'r' : 'a', i: 'snow', t: `${recName(p.recipeId)} (préparation)`, s: q(p.qty, 'g') + ' · ' + (p.dlc < T ? 'date dépassée' : 'limite ' + rel(p.dlc)), go: ['stocks', null, 'preps'] });
  { const up = S.refs.map(r => ({ r, st: E.priceStats(r) })).filter(x => x.st && x.st.evo > 0.03 && E.daysBetween(x.st.last.date, T) <= 30);
    if (up.length > 2) A.push({ l: 'a', i: 'trend', t: `${up.length} prix en hausse`, s: up.slice(0, 3).map(x => x.r.name.split(' ').slice(0, 2).join(' ') + ' ' + pct(x.st.evo)).join(', ') + '…', go: ['stocks'] });
    else for (const { r, st } of up) A.push({ l: 'a', i: 'trend', t: `${r.name} en hausse`, s: pct(st.evo) + ' · ' + eur(perKgOf(r)) + perUnitLabel(r.unit), go: ['ing', r.ingId] }); }
  for (const p of E.activeProjects(S)) {
    if (p.budget > 0) { const b = budgetUse(p); if (b.val > p.budget) A.push({ l: 'r', i: 'alert', t: `Budget dépassé · ${p.name}`, s: eur(b.val) + ' pour ' + eur(p.budget), go: ['project', p.id] }); }
    for (const t of p.tools || []) { const tool = S.tools.find(x => x.id === t.id); if (tool && tool.qty < t.qty) A.push({ l: 'a', i: 'tool', t: `Matériel manquant · ${tool.name}`, s: `${tool.qty} possédé(s), ${t.qty} nécessaires pour ${p.name}`, go: ['project', p.id] }); }
    for (const k of p.free || []) { const c = E.checkFree(S, p, k); if (!c.ok) A.push({ l: 'r', i: 'leaf', t: `Allergène à vérifier · ${p.name}`, s: `Sans ${E.ALG.find(a => a[0] === k)[1].toLowerCase()} demandé : ${c.present.length} présent, ${c.traces.length} traces, ${c.unknown.length} non documenté`, go: ['project', p.id, 'synth'] }); }
  }
  return A.sort((a, b) => (b.l === 'r') - (a.l === 'r'));
}

VIEWS.home = () => {
  const T = E.today(), np = E.activeProjects(S)[0], A = alerts();
  const fresh = !S.ings.length && !S.recipes.length && !S.projects.length;
  const tasks = []; for (const p of E.activeProjects(S)) for (const t of p.tasks) if (!t.done && t.day <= E.addDays(T, 1)) tasks.push({ p, t });
  tasks.sort((a, b) => taskSort(a.t, b.t));
  const hr = new Date().getHours(), hello = hr < 5 || hr >= 18 ? 'Bonsoir' : 'Bonjour';
  const month = T.slice(0, 7), spent = S.purchases.filter(p => p.date.slice(0, 7) === month).reduce((a, p) => a + p.total, 0);
  const preps = S.preps.filter(p => E.usable(p));
  const quick = [['newProject', 'Nouveau projet', 'proj'], ['addRecipe', 'Ajouter une recette', 'book'], ['photo', 'Photographier un produit', 'cam'], ['ticket', 'Scanner un ticket', 'receipt'], ['startProd', 'Lancer une production', 'play'], ['calcPrice', 'Calculer un prix', 'calc'], ['goStocks', 'Mes stocks', 'jar']];
  let card = '';
  if (fresh) {
    const steps = [['cam', 'Enregistre tes produits', 'Photographie un produit ou un ticket : prix, marque et conditionnement sont mémorisés une fois pour toutes.', [['photo', 'Photo'], ['ticket', 'Ticket'], ['newIng', 'Saisie']]],
      ['book', 'Compose ton livre de recettes', 'Ajoute tes recettes en photo, en texte ou à la main, ou pars d’une idée proposée par l’IA.', [['addRecipe', 'Ajouter une recette'], ['goAI', 'Idées IA']]],
      ['proj', 'Lance ton premier projet', 'Graméo calcule quantités, courses, coût et prix de vente.', [['newProject', 'Nouveau projet']]]];
    card = `<article class="panel welcome"><img src="logo.jpg" alt="Logo Graméo" class="wl"><div><span class="ey">Bienvenue</span><h2>Ton laboratoire est prêt.</h2><p class="muted">Il est vide pour l’instant : chaque information que tu ajoutes sera réutilisée partout.</p></div></article>
    <div class="steps">${steps.map(([i, t, d, b]) => `<article class="panel stp"><span class="si">${ico(i)}</span><div><h3>${t}</h3><p class="muted sm">${d}</p><div class="btns">${b.map(([a, l], k) => `<button class="btn ${k ? '' : 'p'}" data-act="${a}">${l}</button>`).join('')}</div></div></article>`).join('')}</div>`;
  } else if (np) {
    const f = projFull(np), b = budgetUse(np, f), ratio = np.budget ? Math.min(1, b.val / np.budget) : 0, n = E.daysBetween(T, np.date);
    card = `<article class="hero panel" data-go="project" data-id="${np.id}"><div class="hart">${projArt(np)}<span class="cd"><b>${n <= 0 ? 'J' : n}</b><small>${n <= 0 ? 'Jour J' : n > 1 ? 'jours' : 'jour'}</small></span></div>
     <div class="hbody"><span class="ey">Prochain projet · ${fdd(np.date)}</span><h2>${esc(np.name)}</h2>
      <div class="hk"><div><span>Coût matières</span><b>${eur(f.known ? f.food : null)}</b></div><div><span>À dépenser</span><b>${eur(b.map.immédiat)}</b></div><div><span>Par part</span><b>${eur(f.known ? f.perPortion : null)}</b></div></div>
      ${np.budget ? `<div class="bud"><div class="bar ${b.val > np.budget ? 'over' : ''}"><i style="width:${ratio * 100}%"></i></div><span class="sm muted">${SCOPE_L[np.budgetScope]} : <b style="color:var(--ink)">${eur(b.val)}</b> sur ${eur(np.budget)}</span></div>` : ''}</div></article>`;
  } else card = `<article class="panel" style="padding:22px;text-align:center"><span class="ey">Projets</span><h2 style="font-size:28px;margin:6px 0">Aucun projet à venir</h2><p class="muted">Crée un projet pour calculer quantités, courses et coûts.</p><button class="btn p" data-act="newProject">${ico('plus')} Nouveau projet</button></article>`;
  return `<style>
   .band .stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:18px;padding-top:14px;border-top:1px solid rgb(255 236 205/.3)}.band .stats b{display:block;font:600 26px var(--ti);color:#fff7ea;font-variant-numeric:lining-nums}.band .stats span{font-size:12px;color:rgb(255 247 234/.72)}
   .welcome{display:grid;grid-template-columns:96px minmax(0,1fr);gap:16px;align-items:center;padding:18px}.wl{width:96px;height:96px;border-radius:24px;box-shadow:0 10px 24px -8px rgb(60 30 10/.5)}.welcome h2{font-size:28px;margin:4px 0}.welcome p{margin:0;font-size:14.5px}
   .steps{display:grid;gap:12px;margin-top:12px}@media(min-width:760px){.steps{grid-template-columns:repeat(3,minmax(0,1fr))}}.stp{display:grid;grid-template-columns:44px minmax(0,1fr);gap:14px;padding:18px}.stp h3{font-size:23px}.stp p{margin:4px 0 12px}.stp .btns .btn{flex:0 1 auto;min-height:40px;padding:0 16px}.si{width:44px;height:44px;border-radius:14px;background:var(--nv);color:var(--cr);display:grid;place-items:center}.si svg{width:22px;height:22px}
   .hero{display:grid;grid-template-columns:minmax(0,1fr);overflow:hidden;cursor:pointer;transition:transform .2s}.hero:active{transform:scale(.99)}
   .hart{height:180px;overflow:hidden;position:relative}.cd{position:absolute;right:14px;bottom:14px;background:rgb(60 34 14/.78);backdrop-filter:blur(8px);color:#fff7ea;border:1px solid rgb(243 207 152/.45);border-radius:18px;padding:8px 14px;text-align:center;line-height:1}.cd b{display:block;font:600 34px var(--ti);color:#f3cf98}.cd small{font-size:11px;letter-spacing:.12em;text-transform:uppercase}
   .hbody{padding:16px 18px 18px}.hbody h2{font-size:30px;margin:6px 0 10px}
   .hk{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;padding:12px 0;border-top:1px solid var(--ln)}.hk span{display:block;font-size:12.5px;color:var(--mu)}.hk b{font:600 23px var(--ti);font-variant-numeric:lining-nums}
   .bud{display:grid;gap:8px;margin-top:4px}
   @media(min-width:720px){.hero{grid-template-columns:42% minmax(0,1fr)}.hart{height:auto;min-height:260px}}
   .qa{display:flex;flex-direction:column;align-items:flex-start;justify-content:space-between;gap:14px;width:136px;height:118px;padding:14px;border-radius:20px;border:1px solid var(--gl);background:var(--sf);box-shadow:var(--sh);cursor:pointer;text-align:left;font-weight:600;font-size:14px;line-height:1.25;color:var(--ink);transition:transform .15s}
   .daily{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));padding:10px 4px;margin-bottom:12px}.daily button{display:grid;justify-items:center;gap:6px;background:none;border:0;color:var(--ink);font-weight:600;font-size:13px;cursor:pointer;min-height:56px;align-content:center}.daily button+button{border-left:1px solid var(--ln)}.daily svg{width:22px;height:22px;color:var(--ca)}
   .focus{display:flex;align-items:center;gap:12px;width:100%;padding:14px 16px;margin-bottom:12px;text-align:left;cursor:pointer;color:var(--ink)}.focus .fi{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:var(--am2);color:var(--am);flex:none}.focus.r .fi{background:var(--rd2);color:var(--rd)}.focus svg{width:20px;height:20px}.focus>svg{transform:rotate(180deg);color:var(--mu)}.focus .ft{flex:1;min-width:0}.focus b{display:block;font-size:15px}.focus small{display:block;color:var(--mu);font-size:13px}
   .qa:active{transform:scale(.96)}.qa i{width:38px;height:38px;border-radius:12px;background:var(--fl);display:grid;place-items:center;color:var(--ch)}.qa i svg{width:20px;height:20px}
   .qa:first-child{background:var(--nv);color:var(--cr);border-color:var(--nv)}.qa:first-child i{background:rgb(255 247 234/.2);color:var(--cr)}
   .al .av{background:var(--am2);color:var(--am)}.al .av.r{background:var(--rd2);color:var(--rd)}
  </style>
  <section class="band"><span class="ey">${fdl(T)}${S.demo ? ' · données d’exemple' : ''}</span><h1>${hello}${S.settings.name ? ' ' + esc(S.settings.name) : ''}.</h1><p style="margin:8px 0 0">${fresh ? 'Ton savoir-faire, au gramme près.' : `${E.activeProjects(S).length} projet${E.activeProjects(S).length > 1 ? 's' : ''} en cours · ${A.length} point${A.length > 1 ? 's' : ''} à surveiller`}</p>
   ${fresh ? '' : `<div class="stats" data-go="stats" style="cursor:pointer"><div><b>${E.activeProjects(S).length}</b><span>Projets actifs</span></div><div><b>${eur(E.stockValue(S), 0)}</b><span>Valeur du stock</span></div><div><b>${eur(spent, 0)}</b><span>Achats du mois</span></div></div>`}</section>
  <div class="lift">${fresh ? '' : `<div class="daily panel">${[['courses', 'cart', 'Courses', 'go'], ['startProd', 'play', 'Produire', 'act'], ['planAll', 'clock', 'Planning', 'act'], ['market', 'pin', 'Marchés', 'go']].map(([k, i, l, t]) => `<button data-${t}="${k}">${ico(i)}<span>${l}</span></button>`).join('')}</div>${A.length ? `<button class="focus panel ${A[0].l === 'r' ? 'r' : ''}" data-go="${A[0].go[0]}" data-id="${esc(A[0].go[1] || '')}" data-sub="${esc(A[0].go[2] || '')}"><span class="fi">${ico(A[0].i)}</span><span class="ft"><b>${esc(A[0].t)}</b><small>${esc(A[0].s)}</small></span>${ico('back')}</button>` : ''}`}${card}</div>
  <div class="sec"><h2>Raccourcis</h2></div>
  <div class="hscroll">${quick.map(([a, l, i]) => `<button class="qa" data-act="${a}"><i>${ico(i)}</i>${l}</button>`).join('')}</div>
  ${fresh ? '' : `<div class="sec"><h2>Aujourd’hui et demain</h2><button class="lnk" data-act="planAll">Planning</button></div>
  ${tasks.length ? `<div class="list">${tasks.slice(0, 6).map(({ p, t }) => taskRow(p, t, true)).join('')}</div>` : `<div class="note">Rien de prévu d’ici demain. Les tâches viennent des plannings de tes projets.</div>`}
  <div class="sec"><h2>À surveiller</h2><span class="muted sm">${A.length} alerte${A.length > 1 ? 's' : ''}</span></div>
  ${A.length ? `<div class="list al">${A.slice(0, 7).map(a => `<button class="row" data-go="${a.go[0]}" data-id="${esc(a.go[1] || '')}" data-sub="${esc(a.go[2] || '')}"><span class="av ${a.l === 'r' ? 'r' : ''}">${ico(a.i)}</span><span class="t"><b>${esc(a.t)}</b><span>${esc(a.s)}</span></span></button>`).join('')}</div>${A.length > 7 ? `<p class="muted sm">+ ${A.length - 7} autres alertes, regroupées.</p>` : ''}` : `<div class="note g">Tout est en ordre.</div>`}
  ${preps.length ? `<div class="sec"><h2>Préparations prêtes</h2><button class="lnk" data-go="stocks" data-sub="preps">Tout voir</button></div><div class="list">${preps.map(p => `<button class="row" data-go="stocks" data-sub="preps"><span class="av">${ico(p.loc === 'Congélateur' ? 'snow' : 'jar')}</span><span class="t"><b>${esc(recName(p.recipeId))}</b><span>${esc(p.loc)} · limite ${fd(p.dlc)}</span></span><span class="v">${q(p.qty, 'g')}<small>${eur(p.qty * p.unitCost)}</small></span></button>`).join('')}</div>` : ''}`}`;
};
function taskRow(p, t, showProj) {
  const late = (t.day < E.today() || (t.day === E.today() && t.time && t.time < new Date().toTimeString().slice(0, 5))) && !t.done;
  const info = [showProj ? esc(p.name) : '', showProj ? fdd(t.day) : '', t.who ? esc(t.who) : '', t.dur ? fmtMin(t.dur) + (t.est ? ' (estimé)' : '') : '', t.wait ? 'puis repos ' + fmtMin(t.wait) : '', t.moved ? 'déplacée à la main' : ''].filter(Boolean).join(' · ');
  return `<div class="row ${t.done ? 'done' : ''}" data-act="task" data-p="${p.id}" data-t="${t.id}"><span class="ck ${t.done ? 'on' : ''}">${ico('check', 3)}</span><span class="t"><b style="white-space:normal">${t.time ? `<span class="num" style="color:var(--ch)">${t.time}${t.endTime && t.endTime !== t.time ? '–' + t.endTime : ''}</span> ` : ''}${esc(t.t)}</b><span>${info}${t.night ? ' · <span style="color:var(--am)">horaire de nuit : ajuste si besoin</span>' : ''}${late ? ' · <span style="color:var(--rd)">en retard</span>' : ''}</span></span><button class="ib" data-act="taskEdit" data-p="${p.id}" data-t="${t.id}" aria-label="Changer le jour ou l’heure">${ico('edit')}</button></div>`;
}

/* ---- liste des projets ---- */
VIEWS.projects = () => {
  const f = R.sub || 'actifs';
  const list = S.projects.filter(p => f === 'tous' || (f === 'actifs' ? E.ACTIVE.includes(p.status) : !E.ACTIVE.includes(p.status))).sort((a, b) => f === 'actifs' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date));
  return `<style>.pc{display:grid;grid-template-columns:88px minmax(0,1fr);gap:14px;padding:12px;align-items:center;cursor:pointer}.pc .im{height:88px;border-radius:16px;overflow:hidden}.pc h3{font-size:23px;margin:4px 0}.pc+.pc{border-top:1px solid var(--ln)}</style>
  <div class="hd"><div><h1>Projets</h1><p>Créations, commandes, budgets et devis.</p>${orn()}</div><button class="btn p" data-act="newProject">${ico('plus')} Nouveau</button></div>
  <div class="seg" style="margin-bottom:14px">${[['actifs', 'À venir'], ['passés', 'Terminés'], ['tous', 'Tous']].map(([k, l]) => `<button aria-pressed="${f === k}" data-go="projects" data-sub="${k}">${l}</button>`).join('')}</div>
  ${list.length ? '' : `<div class="panel" style="padding:24px;text-align:center"><h3 style="font-size:26px">${f === 'actifs' ? 'Aucun projet à venir' : 'Aucun projet ici'}</h3><p class="muted">Un projet réunit recettes, quantités, courses, coûts et devis.</p><button class="btn p" data-act="newProject">${ico('plus')} Créer un projet</button></div>`}<div class="list" ${list.length ? '' : 'hidden'}>${list.map(p => { const fc = projFull(p); const b = budgetUse(p, fc); return `<div class="pc" data-go="project" data-id="${p.id}"><div class="im">${projArt(p)}</div><div><span class="chip ${STATUS_CH[p.status]}">${esc(p.status)}</span> <span class="muted sm">${fdd(p.date)} · ${rel(p.date)}</span><h3>${esc(p.name)}</h3><span class="sm muted num">${p.portions ? p.portions + ' parts · ' : ''}${p.frozen ? 'Coût réel ' + eur(p.frozen.real) : 'Estimé ' + eur(fc.food)}${p.budget ? ' · budget ' + eur(p.budget) : ''}${p.budget && b.val > p.budget ? ' <span class="chip r">dépassé</span>' : ''}</span></div></div>`; }).join('') || '<div class="empty">Aucun projet ici.</div>'}</div>
  <div class="sec"><h2>Outils de projet</h2></div>
  <div class="list"><button class="row" data-go="courses"><span class="av">${ico('cart')}</span><span class="t"><b>Liste de courses</b><span>Tous les projets à venir, connectée aux stocks</span></span></button>
  <button class="row" data-act="quotes"><span class="av">${ico('doc')}</span><span class="t"><b>Devis</b><span>${S.quotes.length} devis · versions figées</span></span></button>
  <button class="row" data-act="clients"><span class="av">${ico('chat')}</span><span class="t"><b>Clients</b><span>${S.clients.length} fiche${S.clients.length > 1 ? 's' : ''} · facultatif</span></span></button>
  <button class="row" data-act="planAll"><span class="av">${ico('clock')}</span><span class="t"><b>Planning</b><span>Toutes les tâches par jour</span></span></button>
  <button class="row" data-go="prods"><span class="av">${ico('play')}</span><span class="t"><b>Fabrications</b><span>Historique, lots utilisés, régularisations${S.productions.some(x => x.status === 'à régulariser') ? ' · <b style="color:var(--rd)">à régulariser</b>' : ''}</span></span></button>
  <button class="row" data-go="market"><span class="av">${ico('pin')}</span><span class="t"><b>Marchés</b><span>Journées de vente, invendus, rentabilité</span></span></button>
  <button class="row" data-go="patterns"><span class="av">${ico('edit')}</span><span class="t"><b>Patrons</b><span>Chiffres et lettres à taille réelle</span></span></button>
  <button class="row" data-go="stats"><span class="av">${ico('trend')}</span><span class="t"><b>Statistiques</b><span>Dépenses, consommation, rentabilité</span></span></button></div>`;
};

/* ---- fiche projet ---- */
VIEWS.project = () => {
  const p = E.proj(S, R.id); if (!p) return '<div class="empty">Projet introuvable.</div>';
  const tab = R.sub || 'synth', f = projFull(p), b = budgetUse(p, f), n = E.daysBetween(E.today(), p.date);
  const tabs = [['synth', 'Synthèse'], ['recettes', 'Recettes'], ['courses', 'Courses'], ['planning', 'Planning'], ['couts', 'Coûts & prix'], ['devis', 'Devis']];
  const body = { synth: projSynth, recettes: projRecipes, courses: projCourses, planning: projPlanning, couts: projCosts, devis: projQuotes }[tab](p, f, b);
  return `<style>.ph{position:relative;margin:8px -16px 0;height:230px;overflow:hidden}.ph .ov{position:absolute;inset:auto 0 0 0;padding:80px 18px 16px;background:linear-gradient(rgb(25 14 8/0),rgb(25 14 8/.55) 40%,rgb(25 14 8/.85));color:#fff}.ph h1{font-size:clamp(32px,7vw,44px);color:#fff}.ph .bk{position:absolute;top:10px;left:10px;background:rgb(255 255 255/.85);color:#2a1c14}
  @media(min-width:820px){.ph{margin:8px 0 0;border-radius:22px}}</style>
  <div class="ph">${projArt(p)}<button class="ib bk" data-act="back" aria-label="Retour">${ico('back', 2.2)}</button><div class="ov"><span class="chip ${STATUS_CH[p.status]}">${esc(p.status)}</span> <span class="sm">Livraison ${fdd(p.date)} à ${projTime(p)} · ${n > 0 ? 'J−' + n : n === 0 ? 'Jour J' : rel(p.date)}${p.prodDate && p.prodDate !== p.date ? ' · fabrication ' + fdd(p.prodDate) : ''}</span><h1>${esc(p.name)}</h1></div></div>
  <div class="seg" style="margin:14px 0">${tabs.map(([k, l]) => `<button aria-pressed="${tab === k}" data-go="project" data-id="${p.id}" data-sub="${k}">${l}</button>`).join('')}</div>${body}`;
};
function projSynth(p, f, b) {
  const al = E.projectAllergens(S, p), checks = (p.free || []).map(k => [k, E.checkFree(S, p, k)]);
  const priceStale = staleRefs(p).length;
  return `<div class="kpis"><div class="kpi"><b>${eur(f.known ? f.food : null)}</b><span>Matières estimées${f.rows.some(x=>E.ing(S,x.id)?.ind&&!x.qty)?' · hors gouttes à doser':''}</span></div><div class="kpi"><b>${eur(b.map.immédiat)}</b><span>À dépenser en magasin</span></div><div class="kpi"><b>${eur(f.known ? f.complete : null)}</b><span>Coût complet</span></div><div class="kpi"><b>${eur(f.known ? f.perPortion : null)}</b><span>Par part (${p.portions || '—'})</span></div></div>
  ${!f.known ? `<div class="note a" style="margin-top:10px;display:flex;gap:10px;align-items:center;justify-content:space-between"><span>Coût incomplet : ${[...f.errors,...f.missing.map(ingName), ...f.missingPreps.map(recName)].map(esc).join(', ') || 'fabrication à régulariser'}.</span>${f.missing.length ? `<button class="btn" style="min-height:40px" data-act="pfProj" data-id="${p.id}">Compléter</button>` : ''}</div>` : ''}
  ${f.real || S.productions.some(x => x.projectId === p.id) ? `<div class="note ${f.realFinal ? 'g' : 'a'}" style="margin-top:10px">Coût réellement consommé à ce jour (lots) : <b>${eur(f.real)}</b>${f.realFinal ? '' : ' · <b>provisoire</b>, une fabrication est à régulariser'}${p.frozen ? ' · figé le ' + fd(p.frozen.date) : ''}</div>` : ''}
  <div class="sec"><h2>Budget</h2><button class="lnk" data-act="editProject" data-id="${p.id}">Modifier</button></div>
  <div class="panel" style="padding:16px">${p.budget ? `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px"><b style="font:650 26px var(--ti)" class="num">${eur(b.val)}</b><span class="muted">sur ${eur(p.budget)}</span></div><div class="bar ${b.val > p.budget ? 'over' : ''}" style="margin:10px 0"><i style="width:${Math.min(100, b.val / p.budget * 100)}%"></i></div>
   <div class="sm ${b.val > p.budget ? '' : 'muted'}">${b.val > p.budget ? `<b style="color:var(--rd)">Dépassement de ${eur(b.val - p.budget)}</b>. Postes les plus coûteux : ${f.rows.filter(r => r.cost).sort((x, y) => y.cost - x.cost).slice(0, 3).map(r => ingName(r.id) + ' ' + eur(r.cost)).join(', ')}.` : `Reste ${eur(p.budget - b.val)}.`}</div>` : '<span class="muted">Aucun budget défini.</span>'}
   <div class="seg" style="margin-top:12px">${Object.keys(SCOPE_L).map(k => `<button aria-pressed="${p.budgetScope === k}" data-act="scope" data-id="${p.id}" data-k="${k}">${SCOPE_L[k]} <span class="num muted">${eur(b.map[k], 0)}</span></button>`).join('')}</div></div>
  ${priceStale ? `<div class="note a" style="margin-top:12px;display:flex;gap:10px;align-items:center;justify-content:space-between"><span>${priceStale} prix à confirmer pour ce projet.</span><button class="btn" data-act="priceCheck" data-id="${p.id}">Vérifier</button></div>` : ''}
  <div class="sec"><h2>Allergènes</h2><button class="lnk" data-act="algSheet" data-id="${p.id}">Fiche</button></div>
  <div class="panel" style="padding:14px 16px">${algChips(al)}${checks.map(([k, c]) => `<div class="note ${c.ok ? 'g' : 'r'}" style="margin-top:10px"><b>Sans ${esc(E.ALG.find(a => a[0] === k)[1].toLowerCase())}</b> : ${c.ok ? 'aucun ingrédient concerné dans tes fiches. À vérifier sur les emballages et en laboratoire.' : [c.present.length ? 'présent dans ' + c.present.map(ingName).join(', ') : '', c.traces.length ? 'traces possibles : ' + c.traces.map(ingName).join(', ') : '', c.unknown.length ? c.unknown.length + ' produit(s) non vérifié(s) sur emballage' : ''].filter(Boolean).join(' · ')}</div>`).join('')}
   <p class="xs muted" style="margin:10px 0 0">Calcul à partir de tes fiches produits. Graméo ne garantit jamais l’absence d’un allergène.</p></div>
  ${p.decor && p.decor.length ? `<div class="sec"><h2>Décor</h2><span class="muted sm">${p.decor.filter(d => d.done).length}/${p.decor.length}</span></div><div class="list">${p.decor.map((d, i) => `<div class="row ${d.done ? 'done' : ''}" data-act="decor" data-id="${p.id}" data-i="${i}"><span class="ck ${d.done ? 'on' : ''}">${ico('check', 3)}</span><span class="t"><b>${esc(d.name)}</b></span><span class="v">× ${d.qty}</span></div>`).join('')}</div>` : ''}
  <div class="sec"><h2>Matériel</h2><button class="lnk" data-act="projTools" data-id="${p.id}">Gérer</button></div>
  <div class="list">${(p.tools || []).map(t => { const tool = S.tools.find(x => x.id === t.id) || {}; const okk = (tool.qty || 0) >= t.qty; return `<div class="row"><span class="av">${ico('tool')}</span><span class="t"><b>${esc(tool.name)}</b><span>${esc(tool.dims || '')}</span></span><span class="chip ${okk ? 'g' : 'r'}">${tool.qty || 0}/${t.qty}</span></div>`; }).join('') || '<div class="empty sm">Aucun matériel associé.</div>'}</div>
  ${p.client ? (() => { const c = S.clients.find(x => x.id === p.client); return c ? `<div class="sec"><h2>Client</h2></div><div class="panel" style="padding:14px 16px"><b>${esc(c.name)}</b><div class="muted sm">${esc(c.phone || '')} ${esc(c.email || '')}</div>${c.allergies ? `<div class="chip r" style="margin-top:8px">Allergies déclarées : ${esc(c.allergies)}</div>` : ''}</div>` : ''; })() : ''}
  ${p.notes ? `<div class="sec"><h2>Notes</h2></div><div class="note">${esc(p.notes)}</div>` : ''}
  <div class="sec"><h2>Statut</h2></div>
  <div class="btns">${p.status === 'prévu' ? `<button class="btn" data-act="pstatus" data-id="${p.id}" data-k="réservé">Réserver les matières</button>` : ''}${p.status === 'réservé' ? `<button class="btn" data-act="pstatus" data-id="${p.id}" data-k="prévu">Libérer la réservation</button>` : ''}
   ${E.ACTIVE.includes(p.status) ? `<button class="btn s" data-act="closeP" data-id="${p.id}">Terminer le projet</button><button class="btn d" data-act="cancelP" data-id="${p.id}">Annuler</button>` : ''}<button class="btn" data-act="dupP" data-id="${p.id}">${ico('copy')} Dupliquer</button><button class="btn" data-act="photoP" data-id="${p.id}">${ico('cam')} Photo</button></div>
  <p class="xs muted">Réserver bloque les quantités pour les autres projets. Rien n’est déduit du stock tant qu’une préparation n’est pas validée en fabrication.</p>`;
}
function algChips(al) {
  const ks = Object.keys(al.res);
  return `<div style="display:flex;flex-wrap:wrap;gap:6px">${ks.length ? ks.map(k => `<span class="chip ${al.res[k] === 'P' ? 'r' : 'a'}">${esc(E.ALG.find(a => a[0] === k)[1])}${al.res[k] === 'T' ? ' (traces)' : ''}</span>`).join('') : '<span class="muted sm">Aucun allergène déclaré dans les fiches.</span>'}</div>${al.unknown.length ? `<details style="margin-top:8px"><summary class="chip" style="cursor:pointer">${al.unknown.length} produit${al.unknown.length > 1 ? 's' : ''} non vérifié${al.unknown.length > 1 ? 's' : ''} sur emballage</summary><p class="sm muted" style="margin:8px 0 0">${al.unknown.map(ingName).map(esc).join(', ')}. Ouvre chaque fiche produit pour cocher « vérifié ».</p></details>` : ''}`;
}
function projRecipes(p) {
  return `<div class="list">${p.items.map(it => { const r = E.rec(S, it.recipeId); const c = E.recipeCost(S, it.recipeId, it.factor); return `<div class="row" style="cursor:default"><span class="av" style="overflow:hidden;padding:0">${recArt(r)}</span><span class="t"><b>${esc(r.name)}</b><span>× ${nf(it.factor, 3)}${r.portions ? ' · ' + nf(r.portions * it.factor, 1) + ' ' + PU(r) : ''} · ${q(E.effYield(r) * it.factor, 'g')} · ${c.errors.length || c.missing.length ? 'coût incomplet' : eur(c.total)}</span><span>Préparation le ${fdd(E.itemDate(p, it))}</span></span>${it.done ? (() => { const pr = S.productions.find(x => x.id === it.prodId); return `<button class="chip ${pr && pr.status === 'à régulariser' ? 'a' : 'g'}" style="border:0;cursor:pointer" data-act="prod" data-id="${it.prodId}">${pr ? esc(pr.status) : 'Validée'}</button>`; })() : `<button class="btn" style="min-height:40px;padding:0 12px" data-act="fab" data-p="${p.id}" data-i="${it.id}">${ico('play')} Fabriquer</button>`}</div>
   <div class="row" style="cursor:default;padding-top:0;min-height:0"><span class="t"></span>${it.done ? '' : `<button class="lnk" data-act="itemDate" data-p="${p.id}" data-i="${it.id}">Date</button> <button class="lnk" style="margin-left:12px" data-act="scaleItem" data-p="${p.id}" data-i="${it.id}">Adapter</button> <button class="lnk" style="color:var(--rd);margin-left:12px" data-act="rmItem" data-p="${p.id}" data-i="${it.id}">Retirer</button>`}</div>`; }).join('') || '<div class="empty">Aucune recette.</div>'}</div>
  <div class="btns" style="margin-top:10px"><button class="btn" data-act="addItem" data-id="${p.id}">${ico('plus')} Ajouter une recette</button></div>
  ${(() => { const n = E.projectNeeds(S, p, { prepAvail: E.prepAvail(S) }); return Object.keys(n.preps).length ? `<div class="note g" style="margin-top:12px">Préparations déjà en stock utilisées : ${Object.keys(n.preps).map(id => recName(id) + ' ' + q(n.preps[id], 'g')).join(', ')}. Leurs ingrédients ne sont pas recomptés.</div>` : ''; })()}
  <div class="sec"><h2>Fournitures et emballages</h2><button class="lnk" data-act="addSupply" data-id="${p.id}">Ajouter</button></div>
  <div class="list">${(p.supplies || []).map((s, i) => `<div class="row" style="cursor:default"><span class="t"><b>${esc(s.name)}</b><span>${s.qty} × ${eur(s.cost)}</span></span><span class="v">${eur(s.qty * s.cost)}</span><button class="ib" data-act="rmSupply" data-id="${p.id}" data-i="${i}" aria-label="Retirer">${ico('trash')}</button></div>`).join('') || '<div class="empty sm">Aucune fourniture.</div>'}</div>`;
}
function projCourses(p) {
  const rows = E.shopping(S, [p]);
  return `<p class="muted sm">Calcul pour ce projet seul, stock pris à la date de chaque préparation. La <a class="lnk" data-go="courses">liste globale</a> regroupe tous les projets sans compter deux fois le stock.</p>${typeof subsPanel === 'function' ? subsPanel(p) : ''}${shopTable(rows, true, p)}`;
}
function projPlanning(p) {
  const tasks = [...p.tasks].sort(taskSort), days = [...new Set(tasks.map(t => t.day))].sort(), stale = p.items.length && p.planSig !== planSig(p);
  return `<div class="panel" style="padding:14px 16px"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap"><span><span class="muted sm">${p.event === 'Marché' ? 'Marché' : 'Livraison'}</span><br><b style="font-size:18px">${fdd(p.date)} à ${projTime(p)}</b></span><span class="btns"><button class="btn" data-act="editProject" data-id="${p.id}">${ico('edit')} Date et heure</button>${p.items.length ? `<button class="btn" data-act="replan" data-id="${p.id}">${ico('clock')} Recalculer</button>` : ''}</span></div>
   <p class="xs muted" style="margin:8px 0 0">Planning calculé à rebours depuis la livraison, d’après les étapes et les temps de repos de tes recettes. Touche le crayon d’une tâche pour la déplacer : elle gardera son heure.</p></div>
  <button class="btn" data-act="planOven">Capacité du four</button>
  <p class="xs muted">Horaires estimatifs. Vérifie les repos, les fournées et les horaires de nuit avant de démarrer.</p>
  ${planWarnings(p).map(n=>`<div class="note a">${esc(n)}</div>`).join('')}
  ${stale ? `<div class="note a" style="margin-top:10px;display:flex;justify-content:space-between;gap:10px;align-items:center">Recettes ou date changées.<button class="btn" data-act="replan" data-id="${p.id}">Recalculer</button></div>` : ''}
  ${!p.items.length ? '<div class="note" style="margin-top:10px">Ajoute des recettes au projet : le planning se calcule tout seul.</div>' : ''}
  ${days.map(d => `<div class="sec"><h2 style="font-size:17px">${fdd(d)}</h2><span class="muted sm">${rel(d)}</span></div><div class="list">${tasks.filter(t => t.day === d).map(t => taskRow(p, t)).join('')}</div>`).join('') || '<div class="empty">Aucune tâche.</div>'}
  <div class="panel" style="padding:14px;margin-top:14px"><label class="f"><span>Nouvelle tâche</span><input class="i" id="ntT" placeholder="Ex. tempérer le chocolat"></label><div class="grid2"><label class="f"><span>Jour</span><input class="i" type="date" id="ntD" value="${E.addDays(p.date, -1)}"></label><label class="f"><span>Heure (facultatif)</span><input class="i" type="time" id="ntH"></label></div><button class="btn w" style="margin-top:10px" data-act="addTask" data-id="${p.id}">${ico('plus')} Ajouter</button></div>
  <p class="xs muted">Cocher une tâche ne déduit rien du stock : seule la validation d’une préparation en fabrication le fait. Une étape sans durée écrite compte 5 min (« estimé »).</p>`;
}
function projCosts(p, f) {
  const st = S.settings, top = f.rows.filter(r => r.cost != null).sort((a, b) => b.cost - a.cost);
  const max = top.length ? top[0].cost : 1;
  return `<div class="panel" style="padding:16px">${top.slice(0, 10).map(r => `<div style="margin:8px 0"><div style="display:flex;justify-content:space-between;gap:10px" class="sm"><span>${esc(ingName(r.id))} <span class="muted">${q(r.qty, E.ing(S, r.id).unit)}</span></span><b class="num">${eur(r.cost)}</b></div><div class="bar" style="height:6px;margin-top:4px"><i style="width:${r.cost / max * 100}%;background:var(--ca)"></i></div></div>`).join('')}
   ${Object.keys(f.preps).map(id => `<div class="sm" style="display:flex;justify-content:space-between;margin:8px 0"><span>${esc(recName(id))} <span class="muted">en stock, ${q(f.preps[id], 'g')}</span></span><b class="num">${eur(f.preps[id] * (E.prepCostInStock(S, id) || 0))}</b></div>`).join('')}</div>
  <table class="t" style="margin-top:12px"><tbody><tr><td>Matières</td><td class="n">${eur(f.known ? f.food : null)}</td></tr><tr><td>Fournitures et emballages</td><td class="n">${eur(f.supplies)}</td></tr>
   <tr><td>Énergie <span class="muted xs">four ${nf(p.ovenH ?? 1, 1)} h · robot ${nf(p.robotH ?? .5, 1)} h · ${eur(st.kwh, 3)}/kWh</span></td><td class="n">${eur(f.energy)}</td></tr>
   <tr><td>Main-d’œuvre <span class="muted xs">${nf(p.hours ?? 0, 1)} h × ${eur(st.rate)}</span></td><td class="n">${eur(f.labor)}</td></tr><tr><th>Coût complet</th><th class="n">${eur(f.known ? f.complete : null)}</th></tr></tbody></table>
  <div class="grid3" style="margin-top:8px"><label class="f"><span>Heures de travail</span><input class="i" inputmode="decimal" id="pH" value="${p.hours ?? 0}" data-pf="hours" data-id="${p.id}"></label><label class="f"><span>Four (h)</span><input class="i" inputmode="decimal" id="pO" value="${p.ovenH ?? 1}" data-pf="ovenH" data-id="${p.id}"></label><label class="f"><span>Robot (h)</span><input class="i" inputmode="decimal" id="pR" value="${p.robotH ?? .5}" data-pf="robotH" data-id="${p.id}"></label></div>
  <p class="xs muted">Énergie estimée : puissance × heures × taux de fonctionnement (60 % four, 70 % robot). Le temps de repos n’est pas compté comme main-d’œuvre.</p>
  <div class="sec"><h2>Prix de vente</h2></div>${f.known ? priceSim('pj', { cost: f.food + f.supplies + f.energy, hours: p.hours ?? 0, portions: p.portions || 1 }) : `<div class="note a" style="display:flex;gap:10px;align-items:center;justify-content:space-between"><span>Simulation en pause : complète les prix manquants avant de fixer un tarif.</span>${f.missing.length ? `<button class="btn" style="min-height:40px" data-act="pfProj" data-id="${p.id}">Compléter</button>` : ''}</div>`}`;
}
function projQuotes(p) {
  const qs = S.quotes.filter(x => x.projectId === p.id);
  return `${S.settings.mode !== 'pro' ? '<div class="note">Les devis sont surtout utiles en mode professionnel (bouton Perso/Pro en haut).</div>' : ''}
  <div class="list" style="margin-top:10px">${qs.map(x => { const t = E.quoteTotals(x); return `<button class="row" data-go="quote" data-id="${x.id}"><span class="av">${ico('doc')}</span><span class="t"><b>Devis ${esc(x.num)} · v${x.version}</b><span>${fd(x.date)} · ${esc(x.status)}</span></span><span class="v">${eur(t.ttc)}</span></button>`; }).join('') || '<div class="empty">Aucun devis pour ce projet.</div>'}</div>
  <button class="btn p w" style="margin-top:12px" data-act="newQuote" data-id="${p.id}">${ico('doc')} Créer le devis en un clic</button>`;
}
function staleRefs(p) {
  const freq = S.settings.priceFreq, T = E.today(); const ids = Object.keys(E.projectCost(S, p).rows.reduce((a, r) => (a[r.id] = 1, a), {}));
  return ids.map(id => E.favRef(S, id)).filter(r => r && r.id !== 'r_eau').filter(r => {
    if (freq === 'manuel') return false; const d = r.confirmedAt || (E.lastPrice(r) || {}).date || '2000-01-01';
    if (freq === 'projet') return d !== T; return E.daysBetween(d, T) > +freq;
  });
}
function shopTable(rows, showAll, proj) {
  const vis = rows.filter(r => showAll || r.missing > 0);
  return `<div class="list">${vis.map(r => { const ing = E.ing(S, r.ingId), u = ing.unit; return `<div class="row" ${ing.virtual?(ing.ind?'data-act="colorants"':'data-act="newIng"'):'data-go="ing"'} data-id="${r.ingId}"><span class="av ${r.missing > 0 ? '' : ''}" style="${r.missing > 0 ? 'background:var(--am2);color:var(--am)' : 'background:var(--sa2);color:var(--sa)'}">${ico(r.missing > 0 ? 'cart' : 'check')}</span><span class="t"><b>${esc(ing.name)}</b><span>${r.ind ? `Quelques gouttes dès le ${fd(r.date)} · ${!r.missing ? 'en stock : ' + qst(r.stock,ing) : '<b style="color:var(--am)">à acheter</b>'}` : `Besoin ${q(r.need, u)} dès le ${fd(r.date)} · stock ${q(r.stock, u)}${r.missing > 0 ? ` · <b style="color:var(--am)">manque ${q(r.missing, u)}</b>` : ''}`}</span>${r.missing > 0 && r.ref ? `<span>${r.packs} × ${esc(r.ref.name)}${r.after != null ? ' · reste ' + q(r.after, u) + ' après fabrication' : ''}</span>` : ''}</span><span class="v">${r.missing > 0 ? (r.spend == null ? 'prix ?' : eur(r.spend)) : '<span class="chip g">ok</span>'}<small>${r.ind?'À doser':E.ingUnitPrice(S, r.ingId) == null ? 'coût inconnu' : eur(r.need * E.ingUnitPrice(S, r.ingId)) + ' consommés'}</small>${proj&&!ing.virtual ? `<small><button class="lnk" data-act="subStart" data-id="${r.ingId}" data-p="${proj.id}">Remplacer</button></small>` : ''}</span></div>`; }).join('') || '<div class="empty">Rien à acheter.</div>'}</div>
  <div class="kpis" style="margin-top:10px"><div class="kpi"><b>${eur(vis.some(r => r.missing > 0 && r.spend == null) ? null : vis.reduce((a, r) => a + (r.spend || 0), 0))}</b><span>Dépense en magasin</span></div><div class="kpi"><b>${eur(rows.some(r => E.ingUnitPrice(S, r.ingId) == null) ? null : rows.reduce((a, r) => a + r.need * E.ingUnitPrice(S, r.ingId), 0))}</b><span>Coût des matières consommées</span></div></div>`;
}
/* simulateur de prix réutilisable */
function priceSim(k, d) {
  const st = S.settings; const id = s => k + s;
  afterRender.push(() => updSim(k));
  return `<div class="panel" style="padding:16px" id="${k}sim" data-cost="${d.cost}" data-hours="${d.hours}" data-port="${d.portions}">
   <div class="grid2"><label class="f"><span>Coût retenu (€)</span><input class="i" inputmode="decimal" id="${id('c')}" value="${E.r2(d.cost)}" data-sim="${k}"></label><label class="f"><span>Heures</span><input class="i" inputmode="decimal" id="${id('h')}" value="${d.hours}" data-sim="${k}"></label>
   <label class="f"><span>Taux horaire (€)</span><input class="i" inputmode="decimal" id="${id('r')}" value="${st.rate}" data-sim="${k}"></label><label class="f"><span>Frais fixes (€)</span><input class="i" inputmode="decimal" id="${id('x')}" value="0" data-sim="${k}"></label></div>
   <label class="f"><span>Taux de marque visé : <b id="${id('mv')}"></b></span><input type="range" min="0" max="70" step="1" id="${id('m')}" value="${Math.round(st.markRate * 100)}" data-sim="${k}" style="width:100%;accent-color:var(--ca);height:32px"></label>
   <div class="grid2"><label class="f"><span>Charges proportionnelles (% du CA)</span><input class="i" inputmode="decimal" id="${id('p')}" value="${nf(st.prop * 100, 1)}" data-sim="${k}"></label><label class="f"><span>Parts / pièces</span><input class="i" inputmode="numeric" id="${id('n')}" value="${d.portions}" data-sim="${k}"></label></div>
   <div id="${id('out')}" style="margin-top:14px"></div></div>`;
}
function updSim(k) {
  const g = s => numv(k + s) || 0, out = $('#' + k + 'out'); if (!out) return;
  const mr = g('m') / 100; $('#' + k + 'mv').textContent = nf(mr * 100) + ' %';
  const base = { cost: g('c'), hours: g('h'), rate: g('r'), fixed: g('x'), prop: g('p') / 100, portions: g('n') || 1 };
  const r = E.salePrice(Object.assign({ markRate: mr }, base));
  if (r.impossible) { out.innerHTML = `<div class="note r">Calcul impossible : ${esc(r.reason)}.</div>`; return; }
  const sc = [['Économique', .15], ['Standard', .3], ['Premium', .45]].map(([l, m]) => [l, E.salePrice(Object.assign({ markRate: m }, base))]);
  out.innerHTML = `<div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap"><b style="font:650 40px var(--ti);letter-spacing:-.03em" class="num">${eur(r.price)}</b><span class="muted">conseillé · ${eur(r.perPortion)} la part</span></div>
   <table class="t"><tbody><tr><td>Coût de revient (matières + travail + frais)</td><td class="n">${eur(r.base)}</td></tr><tr><td>Charges proportionnelles</td><td class="n">${eur(r.charges)}</td></tr><tr><td>Marge</td><td class="n">${eur(r.margin)}</td></tr>
   <tr><td>Taux de marge (marge / coût)</td><td class="n">${pct(r.marginRate, 1).replace('+', '')}</td></tr><tr><td>Taux de marque (marge / prix)</td><td class="n">${pct(r.markRate, 1).replace('+', '')}</td></tr><tr><td>Seuil de rentabilité</td><td class="n">${eur(r.breakEven)}</td></tr><tr><td>Rémunération horaire réelle</td><td class="n">${r.hourly == null ? '—' : eur(r.hourly)}</td></tr></tbody></table>
   ${r.hourly != null && r.hourly < S.settings.rate ? '<div class="note a">Rémunération horaire inférieure à ton taux cible.</div>' : ''}
   <div class="grid3" style="margin-top:12px">${sc.map(([l, x]) => `<div class="note" style="text-align:center"><span class="xs">${l}</span><br><b class="num" style="color:var(--ink);font-size:17px">${x.impossible ? '—' : eur(x.price)}</b></div>`).join('')}</div>
   <p class="xs muted">Prix hors TVA. Paramètres fiscaux personnalisables, sans garantie fiscale.</p>`;
}
