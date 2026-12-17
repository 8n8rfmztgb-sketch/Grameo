/* ===== Fabrication : stock insuffisant, validation provisoire, régularisation, traçabilité ===== */
function runFab(f, provisional) {
  const opt = { actual: f.actual, provisional };
  if (f.kind === 'item') return E.produceItem(S, f.projectId, f.itemId, opt);
  if (f.kind === 'base') { E.produceBase(S, f.recipeId, f.factor, Object.assign(opt, { produced: numv('fbQ'), dlc: val('fbD'), loc: val('fbL') })); return S.productions[S.productions.length - 1]; }
  return E.produceFree(S, f.recipeId, f.factor, opt);
}
function doFab(provisional) {
  const f = FAB; if (!f) return; let res;
  try { res = runFab(f, provisional); } catch (e) { if (e.check) return shortSheet(f, e.check); return toast(e.message); }
  f.r.used = E.today(); save(); closeSheet();
  FAB = null; try { wake && wake.release(); } catch (e) { } wake = null; renderFab(); render();
  sheet(res.status === 'à régulariser' ? 'Fabrication à régulariser' : 'Préparation validée', () => `<div class="kpis"><div class="kpi"><b>${eur(f.est)}</b><span>Coût prévu</span></div><div class="kpi"><b>${res.costKnown ? eur(res.cost) : '—'}</b><span>${res.costKnown ? 'Coût réel (lots)' : 'Coût non définitif'}</span></div></div>
   ${res.status === 'à régulariser' ? `<div class="note a" style="margin-top:10px">Statut « À régulariser ». ${res.pending.length ? 'Manque conservé : ' + res.pending.map(pendLabel).join(', ') + '. ' : ''}${!res.costKnown && !res.pending.length ? 'Un prix de lot est inconnu. ' : ''}Aucun stock négatif n’a été créé.</div>` : ''}
   ${f.kind === 'base' ? '<div class="note g" style="margin-top:10px">Préparation ajoutée à ton stock (Stocks › Préparations).</div>' : ''}
   <div class="btns" style="margin-top:14px"><button class="btn" data-act="prod" data-id="${res.id}">Voir la fabrication</button><button class="btn p" data-act="sclose">Terminer</button></div>`);
}
ACT.fabOk = () => doFab(false);
ACT.fabProv = () => doFab(true);
const pendLabel = x => x.kind === 'prep' ? recName(x.id) + ' ' + q(x.qty, 'g') : ingName(x.id) + ' ' + q(x.qty, (E.ing(S, x.id) || {}).unit);
function shortSheet(f, c) {
  const nameU = id => { const i = E.ing(S, id) || {}; return [i.name || id, i.unit]; };
  sheet('Avant de valider', () => `<p class="muted sm">La fabrication n’est pas encore enregistrée. Choisis comment continuer :</p>
   ${c.short.map(s => { const [n, u] = nameU(s.ingId), ref = E.favRef(S, s.ingId); return `<div class="panel" style="padding:14px;margin-top:10px"><b>${esc(n)}</b><div class="sm muted">Besoin ${q(s.need, u)} · disponible ${q(s.avail, u)} · <b style="color:var(--rd)">manque ${q(s.missing, u)}</b></div>
     <div class="btns" style="margin-top:10px"><button class="btn" data-act="fxBuy" data-id="${s.ingId}" ${ref ? '' : 'disabled'}>${ico('cart')} Achat oublié</button><button class="btn" data-act="weigh" data-id="${s.ingId}">${ico('scale')} Corriger le stock</button><button class="btn" data-act="fadj" data-id="${s.ingId}">Quantité réellement utilisée</button></div></div>`; }).join('')}
   ${c.unknown.map(id => `<div class="panel" style="padding:14px;margin-top:10px"><b>${esc(nameU(id)[0])}</b><div class="sm muted">Prix d’un lot inconnu : le coût ne peut pas être définitif.</div><div class="btns" style="margin-top:10px">${S.lots.filter(l => l.ingId === id && E.usable(l) && !Number.isFinite(l.unitCost)).map(l => `<button class="btn" data-act="lotCost" data-id="${l.id}">Renseigner le coût du lot ${l.lotNo ? esc(l.lotNo) : 'du ' + fd(l.date)}</button>`).join('')}</div></div>`).join('')}
   ${c.prep.map(p => `<div class="panel" style="padding:14px;margin-top:10px"><b>${esc(recName(p.recipeId))}</b><div class="sm muted">Préparation en stock insuffisante : manque ${q(p.missing, 'g')}.</div></div>`).join('')}
   ${c.prepUnknown.map(id => `<div class="note a" style="margin-top:10px">Coût inconnu pour la préparation ${esc(recName(id))}.</div>`).join('')}
   <div class="panel" style="padding:14px;margin-top:14px;border-color:var(--am)"><b>Valider provisoirement</b><ul class="sm" style="margin:6px 0 10px;padding-left:18px;color:var(--mu)"><li>Seul le stock disponible est déduit, jamais de stock négatif.</li><li>Les quantités manquantes sont conservées.</li><li>Statut « À régulariser », alerte sur l’accueil.</li><li>Coût non définitif, aucun prix inconnu compté à zéro.</li><li>Régularisation plus tard, sans double déduction, avec historique.</li></ul><button class="btn w" style="background:var(--am2);color:var(--am);border-color:transparent" data-act="fabProv">Valider provisoirement</button></div>`);
}
ACT.fxBuy = el => { const ref = E.favRef(S, el.dataset.id); buySheet(ref.id, 1, null, () => setTimeout(() => { closeSheet(); renderFab(); toast('Achat enregistré : tu peux valider la préparation'); }, 50)); };
ACT.lotCost = el => { const l = S.lots.find(x => x.id === el.dataset.id), i = E.ing(S, l.ingId);
  sheet('Coût du lot · ' + i.name, () => `<p class="muted sm">${q(l.init, i.unit)} reçus le ${fd(l.date)}${l.lotNo ? ' · lot ' + esc(l.lotNo) : ''}.</p><label class="f"><span>Prix ${i.unit === 'pc' ? 'par pièce' : i.unit === 'g' ? 'au kg' : 'au litre'} (€)</span><input class="i" inputmode="decimal" id="lcV"></label><button class="btn p w" style="margin-top:12px" id="lcGo">Enregistrer</button><p class="xs muted">Les fabrications qui ont utilisé ce lot sont recalculées.</p>`,
  { mount: b => $('#lcGo', b).onclick = () => { const v = numv('lcV'); if (!(v >= 0)) return toast('Prix invalide.'); commit('Coût du lot enregistré', () => E.setLotCost(S, l.id, i.unit === 'pc' ? v : v / 1000)); sheetBack(); if (FAB) renderFab(); } }); };

/* ---- liste et fiche des fabrications ---- */
const PSTAT = { 'validée': 'g', 'régularisée': 'g', 'à régulariser': 'a' };
VIEWS.prods = () => {
  const f = R.sub || 'toutes', ps = S.productions.slice().reverse().filter(p => f === 'toutes' || p.status === 'à régulariser');
  return `${backBtn()}<div class="hd" style="margin-top:0"><div><h1>Fabrications</h1><p>Historique, lots utilisés et régularisations.</p>${orn()}</div></div>
  <div class="seg" style="margin-bottom:14px"><button aria-pressed="${f === 'toutes'}" data-go="prods">Toutes</button><button aria-pressed="${f === 'reg'}" data-go="prods" data-sub="reg">À régulariser · ${S.productions.filter(p => p.status === 'à régulariser').length}</button></div>
  <div class="list">${ps.map(p => `<button class="row" data-act="prod" data-id="${p.id}"><span class="av">${ico(p.status === 'à régulariser' ? 'alert' : 'check')}</span><span class="t"><b>${esc(p.label || recName(p.recipeId))}</b><span>${fd(p.date)}${p.projectId ? ' · ' + esc((P(p.projectId) || {}).name || '') : ''}</span></span><span class="v"><span class="chip ${PSTAT[p.status] || ''}">${esc(p.status || 'validée')}</span><small>${p.costKnown === false ? 'coût non définitif' : eur(p.cost)}</small></span></button>`).join('') || '<div class="empty">Aucune fabrication.</div>'}</div>`;
};
ACT.prod = el => { const id = el.dataset.id;
  sheet('Fabrication', () => { const p = S.productions.find(x => x.id === id); if (!p) return '<div class="empty">Introuvable.</div>'; p.taken = p.taken || []; p.pending = p.pending || []; p.regs = p.regs || [];
    const AL = E.prodAllergens(S, p), alg = AL.res, unk = [...new Set(p.taken.filter(t => t.lotId && !Number.isFinite((S.lots.find(l => l.id === t.lotId) || {}).unitCost)).map(t => t.lotId))];
    return `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="chip ${PSTAT[p.status] || 'g'}">${esc(p.status || 'validée')}</span><span class="muted sm">${fdl(p.date)}</span></div><h2 style="font-size:26px;margin:8px 0">${esc(p.label || recName(p.recipeId))}</h2>
    <div class="kpis"><div class="kpi"><b>${p.costKnown === false ? '—' : eur(p.cost)}</b><span>${p.costKnown === false ? 'Coût non définitif' : 'Coût réel'}</span></div><div class="kpi"><b>× ${nf(p.factor, 3)}</b><span>${p.projectId ? esc((P(p.projectId) || {}).name || 'Projet') : 'Hors projet'}</span></div></div>
    ${p.pending.length ? `<div class="sec"><h2 style="font-size:20px">À régulariser</h2></div><div class="list">${p.pending.map((x, k) => `<div class="row" style="cursor:default;flex-wrap:wrap"><span class="t" style="flex-basis:100%"><b>${esc(pendLabel(x))} manquants</b><span>Stock actuel : ${x.kind === 'prep' ? q(E.prepAvail(S)[x.id] || 0, 'g') : q(E.stock(S, x.id), (E.ing(S, x.id) || {}).unit)}</span></span><button class="btn" style="min-height:40px" data-act="regDo" data-p="${p.id}" data-k="${k}" data-m="consume">Déduire maintenant</button><button class="btn" style="min-height:40px" data-act="regDo" data-p="${p.id}" data-k="${k}" data-m="waive">Non utilisé</button>${x.kind === 'ing' && E.favRef(S, x.id) ? `<button class="btn" style="min-height:40px" data-act="fxBuyR" data-id="${x.id}">Achat oublié</button>` : ''}</div>`).join('')}</div>` : ''}
    ${unk.length ? `<div class="note a" style="margin-top:10px">Coût de lot inconnu : ${unk.map(lid => { const l = S.lots.find(x => x.id === lid); return `<button class="lnk" data-act="lotCost" data-id="${lid}">${esc(ingName(l.ingId))}${l.lotNo ? ' (lot ' + esc(l.lotNo) + ')' : ''}</button>`; }).join(' · ')}</div>` : ''}
    <div class="sec"><h2 style="font-size:20px">Lots utilisés</h2></div>
    <div class="panel scroll"><table class="t"><thead><tr><th>Produit</th><th class="n">Quantité</th><th>Lot</th></tr></thead><tbody>${p.taken.map(t => { if (t.prepId) { const pp = S.preps.find(x => x.id === t.prepId) || {}; return `<tr><td>${esc(recName(t.recipeId || pp.recipeId))}</td><td class="n">${q(t.qty, 'g')}</td><td class="xs">préparation du ${fd(pp.date)}</td></tr>`; } const l = S.lots.find(x => x.id === t.lotId) || {}, r = E.ref(S, t.refId || l.refId); return `<tr><td>${esc(ingName(t.ingId))}<br><span class="xs muted">${esc(r ? r.name : '')}</span></td><td class="n">${q(t.qty, (E.ing(S, t.ingId) || {}).unit)}</td><td class="xs">${t.lotNo || l.lotNo ? 'n° ' + esc(t.lotNo || l.lotNo) : 'reçu le ' + fd(l.date)}</td></tr>`; }).join('') || '<tr><td colspan="3" class="muted">Aucun lot.</td></tr>'}</tbody></table></div>
    <div class="sec"><h2 style="font-size:20px">Allergènes des lots utilisés</h2></div><div class="panel" style="padding:12px 14px">${Object.keys(alg).length ? Object.entries(alg).map(([k, v]) => `<span class="chip ${v === 'P' ? 'r' : 'a'}" style="margin:2px">${esc((E.ALG.find(a => a[0] === k) || [0, k])[1])}${v === 'T' ? ' (traces)' : ''}</span>`).join('') : '<span class="muted sm">Aucun déclaré dans les fiches.</span>'}${AL.unknown.length ? `<details style="margin-top:8px"><summary class="chip a" style="cursor:pointer">${AL.unknown.length} donnée${AL.unknown.length > 1 ? 's' : ''} incertaine${AL.unknown.length > 1 ? 's' : ''}</summary><ul class="sm muted" style="margin:8px 0 0;padding-left:18px">${AL.unknown.map(x => `<li>${esc(x.label)} : ${esc(x.reason)}</li>`).join('')}</ul></details>` : ''}<p class="xs muted" style="margin:8px 0 0">Établis à partir des lots réellement utilisés, préparations comprises, tels qu’ils étaient au moment de la fabrication.</p></div>
    <button class="btn w" data-act="labelBatch" data-id="${esc(p.id)}">Étiquette de cette fabrication</button>
    ${p.regs.length ? `<div class="sec"><h2 style="font-size:20px">Historique des corrections</h2></div><div class="list">${p.regs.map(g => `<div class="row" style="cursor:default"><span class="t"><b>${esc(g.mode === 'déduit' ? 'Déduit ' : 'Non utilisé : ')}${esc(g.kind === 'prep' ? recName(g.id) : ingName(g.id))} ${q(g.qty, g.kind === 'prep' ? 'g' : (E.ing(S, g.id) || {}).unit)}</b><span>${fd(g.date)}${g.note ? ' · ' + esc(g.note) : ''}</span></span></div>`).join('')}</div>` : ''}`; });
};
ACT.fxBuyR = el => { const ref = E.favRef(S, el.dataset.id); buySheet(ref.id, 1, null, () => setTimeout(() => { sheetBack(); }, 50)); };
ACT.regDo = el => {
  const pid = el.dataset.p, k = +el.dataset.k;
  if (el.dataset.m === 'consume') return commit('Manque déduit du stock', () => E.regularize(S, pid, k, 'consume'));
  sheet('Quantité non utilisée', () => `<p class="muted sm">Tu confirmes que cette quantité n’a finalement pas été utilisée. Rien n’est déduit, la correction reste dans l’historique.</p><label class="f"><span>Note (facultatif)</span><input class="i" id="rgN" placeholder="Ex. recette faite avec moins de crème"></label><button class="btn p w" style="margin-top:12px" id="rgGo">Confirmer</button>`,
  { mount: b => $('#rgGo', b).onclick = () => { commit('Régularisation enregistrée', () => E.regularize(S, pid, k, 'waive', val('rgN').trim())); sheetBack(); } });
};
