/* ===== Recettes, stocks, courses, devis, calculateurs, réglages ===== */
const RF = {}; // facteur d’adaptation affiché par recette
const BOOK_SVG = `<svg viewBox="0 0 160 110" aria-hidden="true" style="width:150px;height:auto"><ellipse cx="80" cy="100" rx="62" ry="7" fill="var(--ln)"/><path d="M14 24c22-8 46-8 66 4v66c-20-12-44-12-66-4z" fill="#8e5424"/><path d="M146 24c-22-8-46-8-66 4v66c20-12 44-12 66-4z" fill="#a8682f"/><path d="M22 30c18-5 38-4 54 6v54c-16-9-36-10-54-5z" fill="#fbf3e6"/><path d="M138 30c-18-5-38-4-54 6v54c16-9 36-10 54-5z" fill="#f4e9d2"/><path d="M32 44c12-2 24-1 36 4M32 54c12-2 24-1 36 4M32 64c12-2 24-1 36 4M92 48c12-5 24-6 36-4M92 58c12-5 24-6 36-4" stroke="#d39a5c" stroke-width="2.4" stroke-linecap="round"/><path d="M118 70l14-30 4 2-12 30z" fill="#d39a5c"/><circle cx="125" cy="38" r="5" fill="none" stroke="#d39a5c" stroke-width="2"/></svg>`;
function addOptions() {
  return [['newRecipe', 'edit', 'Saisie manuelle', 'Ingrédients proposés depuis tes produits'], ['phRecipe', 'cam', 'Depuis une photo', 'Recette imprimée, manuscrite, capture'], ['importRecipe', 'doc', 'Coller un texte', 'Copié depuis un site ou une note'], ['goAI', 'star', 'Idées IA', 'Recettes proposées, à vérifier']]
    .map(([a, i, t, d]) => `<button data-act="${a}">${ico(i)}${t}<span>${d}</span></button>`).join('');
}
function aiView() {
  const all = aiAll(), cat = R.aicat || 'Toutes', cats = ['Toutes', ...new Set(all.map(r => r.cat))];
  const list = all.filter(r => cat === 'Toutes' || r.cat === cat);
  return `<div class="note a" style="margin-bottom:14px">Recettes proposées par l’IA, non testées : vérifie quantités, températures et temps. Elles restent dans cet onglet, séparées de tes recettes et de tes livres.</div>
  <div class="panel" style="padding:16px;margin-bottom:16px"><span class="ey">Demander à Claude</span><div style="display:flex;gap:8px;margin-top:8px"><input class="i" id="aiQ" placeholder="Ex. tarte citron meringuée pour 10"><button class="btn p" data-act="aiGen" ${SAMPLE ? '' : 'disabled'} aria-label="Générer">${ico('send')}</button></div>
   <p class="xs muted" style="margin:8px 0 0">${SAMPLE ? 'La recette générée apparaît ici, dans les idées IA. Utilise ta limite d’utilisation de Claude.' : 'Génération indisponible dans cet environnement : le catalogue ci-dessous reste utilisable.'}</p><div id="aiBusy"></div></div>
  <div class="seg" style="margin-bottom:16px">${cats.map(c => `<button aria-pressed="${c === cat}" data-act="aicat" data-k="${esc(c)}">${esc(c)}</button>`).join('')}</div>
  <div class="rg">${list.map(r => { const own = S.recipes.find(x => x.fromAI === r.id && !x.archived); return `<div class="rcard" data-act="aiOpen" data-id="${r.id}"><div class="im">${art(kindOf(r), hueOf(r.id))}<span class="chip tag" style="background:rgb(60 34 14/.72);color:#f3cf98">${r.src === 'claude' ? 'générée par Claude' : 'idée IA'}</span></div><b>${esc(r.name)}</b><span>${r.kind === 'methode' ? 'Méthode de travail · ' : r.portions ? r.portions + ' ' + PU(r) + ' · ' : ''}${r.base ? 'préparation de base' : esc(r.cat)}${own ? ' · <span style="color:var(--sa)">utilisée</span>' : ''}</span></div>`; }).join('')}</div>`;
}
VIEWS.recipe = () => {
  const r = E.rec(S, R.id); if (!r) return '<div class="empty">Recette introuvable.</div>';
  const f = RF[r.id] || 1, c = E.recipeCost(S, r.id, f), al = E.recipeAllergens(S, r.id), per = r.portions ? c.total / (r.portions * f) : null;
  const usedIn = S.recipes.filter(x => x.lines.some(l => l.type === 'r' && l.id === r.id));
  return `<style>.rh{display:grid;gap:16px;margin-top:8px}.rh .im{height:220px;border-radius:22px;overflow:hidden;position:relative}.rh .bk{position:absolute;top:10px;left:10px;background:rgb(255 255 255/.85);color:#2a1c14}@media(min-width:760px){.rh{grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:end}}
   .ln{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:12px;align-items:center;padding:12px 16px}.ln+.ln{border-top:1px solid var(--ln)}.ln .qq{font:650 17px var(--ti);font-variant-numeric:tabular-nums;text-align:right}.ln .cc{color:var(--mu);font-size:13px;min-width:62px;text-align:right}</style>
  <div class="rh"><div class="im">${recArt(r)}<button class="ib bk" data-act="back" aria-label="Retour">${ico('back', 2.2)}</button></div>
   <div>${srcChip(r)} <span class="chip">${esc(r.cat)}</span> ${r.base ? '<span class="chip g">Préparation de base</span>' : ''} <span class="chip">v${r.version}</span><h1 style="font-size:clamp(28px,6vw,40px);margin:10px 0 6px">${esc(r.name)}</h1>
   <p class="muted" style="margin:0">${r.kind === 'methode' ? 'Méthode de travail · ' + (r.steps || []).length + ' étape(s)' : q(E.effYield(r) * f, 'g') + (r.loss ? ' utiles (pertes ' + nf(r.loss, 1) + ' %)' : '')}${r.portions ? ' · ' + nf(r.portions * f, 1) + ' ' + PU(r) : ''}${r.dims ? ' · ' + esc(r.dims) : ''}${r.temp ? ' · ' + r.temp + ' °C' : ''}${r.times && r.times.active ? ' · ' + r.times.active + ' min actives' : ''}</p>
  ${r.kind === 'methode' ? `<div class="sec"><h2>À retenir</h2><button class="lnk" data-act="editRecipe" data-id="${r.id}">Modifier</button></div>${r.notes ? `<div class="panel" style="padding:14px 16px;white-space:pre-line">${gloss(r.notes)}</div>` : ''}` : `   <div class="kpis" style="margin-top:12px"><div class="kpi"><b>${eur(c.errors.length || c.missing.length ? null : c.total)}</b><span>Coût matières${f !== 1 ? ' (×' + nf(f, 3) + ')' : ''}</span></div><div class="kpi"><b>${c.errors.length || c.missing.length ? eur(null) : per == null ? eur(c.total / (r.yield * f) * 100) : eur(per)}</b><span>${per == null ? 'Pour 100 g' : 'Par ' + PU1(r)}</span></div></div></div></div>
  ${(() => { const ys = E.yieldStats(r); return ys ? `<div class="note" style="margin-top:12px;display:flex;gap:10px;align-items:center;justify-content:space-between"><span>Rendement constaté : ${nf(ys.avg * 100)} % du théorique sur ${ys.n} fabrication${ys.n > 1 ? 's' : ''}.</span>${Math.abs((1 - ys.avg) * 100 - (r.loss || 0)) > 1 && ys.avg < 1 ? `<button class="btn" style="min-height:40px" data-act="useLoss" data-id="${r.id}" data-v="${E.r2((1 - ys.avg) * 100)}">Utiliser ${nf((1 - ys.avg) * 100)} % de pertes</button>` : ''}</div>` : ''; })()}
  ${c.missing.length ? `<div class="note a" style="margin-top:12px;display:flex;gap:10px;align-items:center;justify-content:space-between"><span>Prix manquant : ${c.missing.map(ingName).join(', ')}.</span><button class="btn" style="min-height:40px" data-act="priceFill" data-id="${r.id}">Compléter</button></div>` : ''}${c.errors.length ? `<div class="note r" style="margin-top:12px">${c.errors.map(esc).join('<br>')}</div>` : ''}
  <div class="sec"><h2>Adapter</h2>${f !== 1 ? `<button class="lnk" data-act="rf" data-id="${r.id}" data-f="1">Revenir à ×1</button>` : ''}</div>
  <div class="seg scalegrid">${[.5, 1, 1.5, 2, 3].map(x => `<button aria-pressed="${Math.abs(f - x) < 1e-9}" data-act="rf" data-id="${r.id}" data-f="${x}">×${nf(x, 1)}</button>`).join('')}<button data-act="scaleRecipe" data-id="${r.id}">Adapter ${r.pu && r.pu !== 'parts' ? 'aux ' + PU(r) : 'aux parts'} ou au moule</button></div>
  <div class="sec"><h2>Ingrédients</h2><button class="lnk" data-act="editRecipe" data-id="${r.id}">Modifier</button></div>
  ${E.batchYield(r)!==r.yield?'<p class="note">Rendement estimé sur le levain tout point. Les prélèvements des rafraîchis sont déjà compris dans les pesées.</p>':''}
  ${(E.expand(S,r.id,f).tints||[]).map(t=>`<p class="note">${q(t.qty,'g')} de pâte blanche + colorant ${esc(t.shade)} à doser progressivement. Coût estimé hors gouttes.</p>`).join('')}
  ${linesHTML(r, f)}
  <div class="sec"><h2>Allergènes</h2></div><div class="panel" style="padding:14px 16px">${algChips(al)}</div>`}
  ${r.steps && r.steps.length ? `<div class="sec"><h2>Étapes</h2><span class="muted sm">${r.steps.filter(s => s.img).length} illustrée(s)</span></div><div class="list">${r.steps.map((s, i) => `<div style="padding:14px 16px;${i ? 'border-top:1px solid var(--ln)' : ''}"><div style="display:flex;gap:12px;align-items:flex-start"><span class="av" style="width:32px;height:32px;font-size:16px">${i + 1}</span><span style="flex:1;white-space:pre-line">${gloss(s.t)}${tmChips(s.t, s.min, r.name)}${s.ded ? '<span class="xs muted" style="display:block;margin-top:4px">Légende déduite de la photo</span>' : ''}${methodBtns(s.t, r.id)}</span><button class="ib" data-act="stepImg" data-id="${r.id}" data-i="${i}" aria-label="Image de l’étape">${ico('cam')}</button></div>${s.img ? `<div style="margin:10px 0 0 44px">${stepImgHTML(s)}</div>` : ''}</div>`).join('')}</div>` : ''}
  <div class="sec"><h2>Pages ${srcOf(r).type === 'livre' ? 'du livre' : 'source'}</h2><button class="lnk" data-act="addPages" data-id="${r.id}">Ajouter</button></div>
  ${(r.pages || []).length ? `<div class="hscroll">${r.pages.map(p => `<button data-act="viewPage" data-ref="${esc(p)}" style="width:96px;aspect-ratio:3/4;border:1px solid var(--gl);border-radius:12px;overflow:hidden;padding:0;cursor:pointer">${imgHTML(p, { thumb: true })}</button>`).join('')}</div>` : '<p class="sm muted">Photographie les pages : tu pourras ensuite associer une zone de page à chaque étape, sans stocker d’image supplémentaire.</p>'}
  ${trialsHTML(r)}
  ${r.notes && r.kind !== 'methode' ? `<div class="sec"><h2>${r.ext ? 'À retenir' : 'Notes'}</h2></div><div class="note" style="white-space:pre-line">${gloss(r.notes)}</div>` : ''}
  ${unsureHTML(r)}
  ${usedIn.length ? `<div class="sec"><h2>Utilisée dans</h2></div><div class="list">${usedIn.map(x => `<button class="row" data-go="recipe" data-id="${x.id}"><span class="t"><b>${esc(x.name)}</b></span></button>`).join('')}</div>` : ''}
  <div class="sec"><h2>Actions</h2></div>
  <div class="btns"><button class="btn p" data-act="fabRecipe" data-id="${r.id}">${ico('play')} Faire cette recette${f !== 1 ? ' ×' + nf(f, 2) : ''}</button><button class="btn" data-act="toProject" data-id="${r.id}">${ico('proj')} Ajouter à un projet</button><button class="btn" data-act="favR" data-id="${r.id}">${ico('star')} ${r.fav ? 'Retirer des favoris' : 'Favori'}</button>
  <button class="btn" data-act="cmpWith" data-id="${r.id}">${ico('scale')} Comparer</button><button class="btn" data-act="versionR" data-id="${r.id}">${ico('copy')} Nouvelle version</button><button class="btn" data-act="sheetR" data-id="${r.id}">${ico('doc')} Fiche technique</button><button class="btn" data-act="labelR" data-id="${r.id}">${ico('doc')} Étiquettes</button><button class="btn" data-act="defect" data-id="${r.id}">${ico('alert')} Défaut</button><button class="btn" data-act="photoR" data-id="${r.id}">${ico('cam')} Photo</button><button class="btn d" data-act="archR" data-id="${r.id}">Archiver</button></div>
  <p class="xs muted">Coûts calculés avec le prix de ta référence favorite de chaque ingrédient. Le coût réel est calculé par lots (FIFO) au moment de la fabrication.</p>`;
};

/* ---- stocks ---- */
VIEWS.stocks = () => {
  const tab = R.sub || 'produits';
  const tabs = [['produits', 'Mes stocks'], ['catalogue','Catalogue'], ['besoins','À acheter'], ['lieux', 'Emplacements'], ['preps', 'Préparations'], ['achats', 'Achats'], ['comparer', 'Comparateur'], ['materiel', 'Matériel'], ['carnet', 'Carnet labo']];
  afterRender.push(()=>{const active=document.querySelector('[data-go="stocks"][aria-pressed="true"]');if(active){const bar=active.parentElement;bar.scrollLeft=Math.max(0,active.getBoundingClientRect().right-bar.getBoundingClientRect().right+10);}});
  const body = { produits: stProducts, catalogue:()=>stProducts(true), besoins:()=>VIEWS.courses(true), lieux: stPlaces, preps: stPreps, achats: stPurchases, comparer: stCompare, materiel: stTools, carnet: stLab }[tab]();
  return `<div class="hd"><div><h1>Stocks</h1><p>${S.ings.length ? `Valeur ${eur(E.stockValue(S))} · ${S.lots.filter(l => E.usable(l)).length} lots disponibles` : 'Produits, prix, achats et matériel'}</p>${orn()}</div><button class="btn p" data-go="shop">${ico('cam')} Mode magasin</button></div>
  <div class="seg stockTabs" style="margin-bottom:14px">${tabs.map(([k, l]) => `<button aria-pressed="${tab === k}" data-go="stocks" data-sub="${k}">${l}</button>`).join('')}</div>${body}`;
};
function stProducts(catalogue=false) {
  const idx=E.stockIndex(S), source=catalogue?idx.catalog:idx.items;
  if(catalogue&&!source.length)return '<p class="empty">Le catalogue se remplit avec tes recettes et tes produits.</p>';
  if (!source.length) return `<div class="panel" style="padding:24px;text-align:center"><span class="si" style="margin:0 auto;width:54px;height:54px;border-radius:16px;background:var(--nv);color:var(--cr);display:grid;place-items:center">${ico('jar')}</span><h2 style="font-size:28px;margin:12px 0 6px">Ton stock est vide</h2><p class="muted">Enregistre un achat ou sélectionne un ingrédient dans le catalogue. Les recettes seules ne remplissent pas ton stock.</p><button class="btn" data-go="stocks" data-sub="catalogue">Ouvrir le catalogue</button></div>
   <div class="opt" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:14px">${[['photo', 'cam', 'Photographier'], ['ticket', 'receipt', 'Importer un ticket'], ['newIng', 'edit', 'Saisie rapide'], ['barcode', 'bar', 'Code-barres']].map(([a, i, t]) => `<button class="btn" style="min-height:64px" data-act="${a}">${ico(i)} ${t}</button>`).join('')}</div>`;
  const qy = R.q || ''; const cats = [...new Set(source.map(i => i.cat))].sort((a,b)=>String(a).localeCompare(String(b),'fr'));
  const list = qy ? E.findIng(S,qy).filter(i=>source.includes(i)) : source.slice().sort((a,b)=>a.name.localeCompare(b.name,'fr'));
  afterRender.push(() => { const i = $('#sq'); if (i && R.q) { i.focus(); i.setSelectionRange(99, 99); } });
  const reserved=E.reservations(S); const row = i => { const st = E.stock(S, i.id), res = reserved[i.id]||0, av = st - res, ref = E.favRef(S, i.id), pk = ref ? perKgOf(ref) : null; const low = res > 0 && av < 0;
    const unseen=!idx.history.has(i.id), inStock=idx.tracked.has(i.id);
    const status=i.untracked?'Non suivi':unseen?(inStock?'À renseigner':'Catalogue'):st<=0?(idx.expired.has(i.id)?'Lot périmé':'Épuisé'):res>0?'Dispo '+q(av,i.unit):'Disponible';
    return `<button class="row" data-go="ing" data-id="${i.id}"><span class="av">${esc(i.name.slice(0, 2))}</span><span class="t"><b>${esc(i.name)}</b><span>${ref ? esc(ref.store) + ' · ' + eur(pk) + perUnitLabel(i.unit) : 'Aucune référence'}${res > 0 ? ' · réservé ' + q(res, i.unit) : ''}${stockAlt(i, st) ? ' · ' + stockAlt(i, st) : ''}</span></span><span class="v">${i.untracked||unseen?'':qst(st,i)}<small style="${low ? 'color:var(--rd)' : ''}">${status}</small></span></button>`; };
  return `<p class="sm muted">${catalogue?'Tous les ingrédients de tes recettes et de tes achats. Ouvre une fiche pour l’ajouter à tes stocks.':'Tes achats et les produits que tu as choisis de suivre.'}</p><input class="i" id="sq" placeholder="Rechercher (ex. sucre, choco…)" value="${esc(qy)}" data-act-in="sq" style="margin-bottom:12px">
  <div class="btns" style="margin-bottom:14px"><button class="btn" data-act="newIng">${ico('plus')} Produit</button><button class="btn" data-act="buy">${ico('cart')} Achat</button><button class="btn" data-act="inventory">${ico('check')} Inventaire</button><button class="btn" data-act="consumeQuick">${ico('scale')} Consommation</button><button class="btn" data-act="colorants">${ico('plus')} Colorants</button></div>
  ${qy ? `<div class="list">${list.map(row).join('') || '<div class="empty">Aucun résultat.</div>'}</div>` : cats.map(c => `<div class="sec" style="margin-top:16px"><h2 style="font-size:16px">${esc(c)}</h2></div><div class="list">${list.filter(i => i.cat === c).map(row).join('')}</div>`).join('')}`;
}
function stPlaces() {
  const locs = [...new Set(S.lots.filter(l => l.qty > 0 && l.refId !== 'r_eau').map(l => l.loc))].sort();
  return locs.map(loc => `<div class="sec"><h2 style="font-size:17px">${ico('pin')} ${esc(loc)}</h2></div><div class="list">${S.lots.filter(l => l.loc === loc && l.qty > 0 && l.refId !== 'r_eau').sort((a, b) => (a.dlc || '9').localeCompare(b.dlc || '9')).map(lotRow).join('')}</div>`).join('') + `<p class="xs muted">Un lot périmé reste visible pour correction mais n’est jamais proposé pour une production.</p>`;
}
function lotRow(l) {
  const ing = E.ing(S, l.ingId), ref = E.ref(S, l.refId), exp = l.dlc && l.dlc < E.today();
  return `<div class="row" data-act="lot" data-id="${l.id}"><span class="t"><b>${esc(ing.name)}</b><span>${esc(ref ? ref.name : 'Lot')}${l.offer?' · Promo '+esc(l.offer.label):''}${l.lotNo?' · lot '+esc(l.lotNo):''}${l.paidTotal!=null?' · payé '+eur(l.paidTotal):''} · acheté ${fd(l.date)}${l.opened ? ' · ouvert ' + fd(l.opened) : ''}${l.dlc ? ' · DLC ' + fd(l.dlc) : ''}</span></span><span class="v">${q(l.qty, ing.unit)}<small>${exp ? '<span class="chip r">périmé</span>' : eur(l.qty * (l.unitCost || 0))}</small></span></div>`;
}
function stPreps() {
  const ps = S.preps.filter(p => p.qty > 0);
  return `<div class="list">${ps.map(p => `<div class="row" data-act="prep" data-id="${p.id}"><span class="av">${ico(p.loc === 'Congélateur' ? 'snow' : 'jar')}</span><span class="t"><b>${esc(recName(p.recipeId))}</b><span>${esc(p.loc)} · fabriqué ${fd(p.date)} · limite ${p.dlc ? fd(p.dlc) : 'non renseignée'}</span></span><span class="v">${q(p.qty, 'g')}<small>${eur(p.qty * p.unitCost)}</small></span></div>`).join('') || '<div class="empty">Aucune préparation en stock.</div>'}</div>
  <button class="btn w" style="margin-top:12px" data-act="fabBase">${ico('play')} Fabriquer une préparation de base</button>
  <p class="xs muted">Une préparation en stock est utilisée en priorité dans les projets : ses ingrédients ne sont jamais déduits une deuxième fois. Graméo n’invente ni ne prolonge une durée de conservation.</p>`;
}
function stPurchases() {
  const ps = S.purchases.slice().sort((a, b) => b.date.localeCompare(a.date));
  return `<div class="btns" style="margin-bottom:12px"><button class="btn p" data-act="ticket">${ico('receipt')} Importer un ticket</button><button class="btn" data-act="buy">${ico('cart')} Saisir un achat</button></div>
  <div class="list">${ps.map(p => `<div class="row"><span class="av">${ico('receipt')}</span><span class="t"><b>${esc(p.store)}</b><span>${fdl(p.date)} · ${p.lines.length ? p.lines.length + ' ligne(s)' : 'détail non saisi'}${p.key ? ' · ticket' : ''}${p.lines.some(l=>l.offer)?' · Promo −'+eur(p.lines.reduce((a,l)=>a+(l.offer?.discount||0),0)):''}</span></span><span class="v">${eur(p.total)}</span></div>`).join('')}</div>`;
}
function stCompare() {
  if (!S.ings.length) return '<div class="empty">Ajoute des produits pour comparer leurs prix.</div>';
  const id = R.cmp || S.ings[0].id, ing = E.ing(S, id), refs = E.refsOf(S, id).map(r => ({ r, k: perKgOf(r), d: (E.lastPrice(r) || {}).date })).sort((a, b) => (a.k ?? 1e9) - (b.k ?? 1e9));
  const shop = E.shopping(S).filter(r => r.missing > 0), stores = {};
  for (const row of shop) for (const r of E.refsOf(S, row.ingId)) { const lp = E.lastPrice(r); if (!lp) continue; const packs = Math.ceil(row.missing / r.size - 1e-9); const c = packs * (lp.normalPrice ?? lp.price); (stores[r.store] = stores[r.store] || { tot: 0, n: 0, old: 0 }); const s = stores[r.store]; s.tot += c; s.n++; if (E.daysBetween(lp.date, E.today()) > 30) s.old++; }
  const best = {}; for (const row of shop) { const opts = E.refsOf(S, row.ingId).filter(r => E.lastPrice(r)).map(r => { const packs = Math.ceil(row.missing / r.size - 1e-9); return { r, packs, c: packs * (E.lastPrice(r).normalPrice??E.lastPrice(r).price) }; }).sort((a, b) => a.c - b.c); if (opts[0]) best[row.ingId] = opts[0]; }
  const maxK = Math.max(...refs.map(x => x.k || 0), 0.0001);
  return `<label class="f"><span>Ingrédient</span><select class="i" id="cmpSel" data-act-in="cmp">${[...S.ings].sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' })).map(i => `<option value="${i.id}" ${i.id === id ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></label>
  <div class="panel" style="padding:16px;margin-top:12px">${refs.map((x, n) => `<div style="margin:10px 0"><div style="display:flex;justify-content:space-between;gap:8px" class="sm"><span><b>${esc(x.r.name)}</b> <span class="muted">${esc(x.r.store)} · relevé ${fd(x.d)}</span>${n === 0 && refs.length > 1 ? ' <span class="chip g">le moins cher</span>' : ''}</span><b class="num">${eur(x.k)}${perUnitLabel(ing.unit)}</b></div><div class="bar" style="height:7px;margin-top:5px"><i style="width:${(x.k || 0) / maxK * 100}%;background:${n === 0 ? 'var(--sa)' : 'var(--ca)'}"></i></div></div>`).join('') || '<div class="muted">Aucune référence.</div>'}</div>
  <div class="sec"><h2>Panier le moins cher</h2></div>
  ${shop.length ? `<div class="list">${shop.map(row => { const b = best[row.ingId]; return `<div class="row" style="cursor:default"><span class="t"><b>${esc(ingName(row.ingId))}</b><span>${b ? b.packs + ' × ' + esc(b.r.name) + ' · ' + esc(b.r.store) : 'aucun prix'}</span></span><span class="v">${b ? eur(b.c) : '—'}</span></div>`; }).join('')}</div>
   <div class="kpis" style="margin-top:10px"><div class="kpi"><b>${eur(Object.values(best).reduce((a, b) => a + b.c, 0))}</b><span>En combinant les magasins</span></div>${Object.entries(stores).map(([s, v]) => `<div class="kpi"><b>${eur(v.tot)}</b><span>${esc(s)} · ${v.n}/${shop.length} articles${v.old ? ' · ' + v.old + ' prix > 30 j' : ''}</span></div>`).join('')}</div>` : '<div class="note g">Aucun achat nécessaire pour tes projets.</div>'}
  <p class="xs muted">Comparaison à partir de tes relevés et achats, avec leur date. Ce ne sont pas des prix en direct.</p>`;
}
function stTools() {
  return `<div class="list">${S.tools.map(t => `<div class="row" data-act="tool" data-id="${t.id}"><span class="av">${ico('tool')}</span><span class="t"><b>${esc(t.name)}</b><span>${esc(t.dims)}${t.reusable ? '' : ' · consommable'}</span></span><span class="v">× ${t.qty}</span></div>`).join('')}</div><button class="btn w" style="margin-top:12px" data-act="tool">${ico('plus')} Ajouter du matériel</button>`;
}

/* ---- fiche ingrédient ---- */
function stockPinButton(i){
 const idx=E.stockIndex(S);
 if(i.untracked||idx.history.has(i.id))return '';
 return `<button class="btn w" style="margin-bottom:12px" data-act="pinStock" data-id="${i.id}">${idx.tracked.has(i.id)?'Retirer de Mes stocks':'Ajouter à Mes stocks'}</button>`;
}
ACT.pinStock=el=>{
 const i=E.ing(S,el.dataset.id);if(!i||i.untracked)return;
 const tracked=E.stockIndex(S).tracked.has(i.id);
 commit(tracked?'Fiche conservée au catalogue':'Produit suivi. Quantité inchangée.',()=>{i.inventoryPinned=!tracked;});
};
VIEWS.ing = () => {
  const product=E.pinned(S,R.id);
  if(product){ R.ref=product.id; R.id=product.ingId; }
  const i = E.ing(S, R.id); if (!i) return '<div class="empty">Introuvable.</div>';
  const refs = E.refsOf(S, i.id), st = E.stock(S, i.id), res = E.reserved(S, i.id), sel = E.ref(S, R.ref) || E.favRef(S, i.id);
  const ps = sel ? E.priceStats(sel) : null, lots = S.lots.filter(l => l.ingId === i.id && l.qty > 0);
  const needs = E.aggregateNeeds(S,E.allNeeds(S).ing)[i.id] || 0, recs = S.recipes.filter(r => r.lines.some(l => l.type !== 'r' && l.id === i.id));
  if (ps) afterRender.push(() => drawChart(sel));
  return `<div style="display:flex;align-items:center;gap:6px;margin-top:8px"><button class="ib" data-act="back" aria-label="Retour">${ico('back', 2.2)}</button><span class="chip">${esc(i.cat)}</span>${i.perish ? '<span class="chip a">périssable · FEFO</span>' : '<span class="chip">FIFO</span>'}</div>
  <h1 style="font-size:clamp(30px,7vw,42px);margin:8px 0 14px">${esc(i.name)}</h1>
  ${stockPinButton(i)}
  <div class="kpis"><div class="kpi"><b>${qst(st, i)}</b><span>En stock${stockAlt(i, st) ? '<br>' + stockAlt(i, st) : ''}</span></div><div class="kpi"><b>${q(res, i.unit)}</b><span>Réservé</span></div><div class="kpi"><b style="${st - res < 0 ? 'color:var(--rd)' : ''}">${q(st - res, i.unit)}</b><span>Disponible</span></div><div class="kpi"><b>${q(needs, i.unit)}</b><span>Besoin projets à venir</span></div></div>
  <div class="sec"><h2>Références du produit</h2><button class="lnk" data-act="newRef" data-id="${i.id}">Ajouter</button></div>
  <div class="list">${refs.map(r => { const k = perKgOf(r), lp = E.lastPrice(r); return `<div class="row" data-go="ing" data-id="${i.id}" data-ref="${r.id}" style="${sel && sel.id === r.id ? 'background:var(--fl2)' : ''}"><span class="av" style="${i.fav === r.id ? 'background:var(--ch);color:var(--bg)' : ''}">${ico('star')}</span><span class="t"><b>${esc(r.name)}</b><span>${esc(r.brand)} · ${esc(r.store)} · ${q(r.size, r.unit)}${r.tag ? ' · ' + esc(r.tag) : ''}</span></span><span class="v">${lp ? eur(lp.price) : '—'}<small>${eur(k)}${perUnitLabel(r.unit)}</small></span></div>`; }).join('') || '<div class="empty">Aucune référence.</div>'}</div>
  ${sel ? `<div class="sec"><h2>Prix · ${esc(sel.name)}</h2></div>
  <div class="panel" style="padding:16px">${ps?`<div class="kpis" style="box-shadow:none;margin-bottom:12px"><div class="kpi"><b>${eur(ps.last.price)}</b><span>Dernier prix connu · ${fd(ps.last.date)}</span></div><div class="kpi"><b>${ps.lastPaid ? eur(ps.lastPaid.price) : '—'}</b><span>Dernier prix payé${ps.lastPaid ? ' · ' + fd(ps.lastPaid.date) : ''}</span></div><div class="kpi"><b>${eur(ps.avg)}</b><span>Moyenne${perUnitLabel(sel.unit)} · min ${eur(ps.min)} · max ${eur(ps.max)}</span></div><div class="kpi"><b style="color:${ps.evo > 0 ? 'var(--rd)' : ps.evo < 0 ? 'var(--sa)' : 'inherit'}">${pct(ps.evo, 1)}</b><span>Évolution depuis le relevé précédent</span></div></div>
   <svg id="chart" style="width:100%;height:170px;display:block;touch-action:none" role="img" aria-label="Historique des prix"></svg><div id="chartTip" class="sm muted" style="min-height:22px;text-align:center"></div>
`:'<p class="muted">Aucun prix renseigné. Ajoute un relevé ou enregistre ton achat.</p>'}   <div class="btns" style="margin-top:8px"><button class="btn" data-act="recPrice" data-id="${sel.id}">Nouveau relevé</button><button class="btn" data-act="buy" data-id="${sel.id}">${ico('cart')} Acheter</button>${i.fav !== sel.id ? `<button class="btn" data-act="setFav" data-id="${sel.id}">${ico('star')} Favori</button>` : ''}<button class="btn" data-act="editRef" data-id="${sel.id}">${ico('edit')} Fiche</button></div>
   <p class="xs muted" style="margin-bottom:0">Les relevés en magasin et les prix réellement payés sont distingués. Le nouveau prix sert aux futures estimations ; les projets terminés et les devis acceptés restent figés.</p></div>` : ''}
  <div class="sec"><h2>Lots</h2><span class="muted sm">${i.perish ? 'date limite la plus proche d’abord' : 'plus ancien d’abord'}</span></div>
  <div class="list">${lots.map(lotRow).join('') || '<div class="empty">Aucun lot en stock.</div>'}</div>
  <div class="btns" style="margin-top:10px"><button class="btn" data-act="weigh" data-id="${i.id}">${ico('scale')} Peser le reste</button><button class="btn" data-act="finished" data-id="${i.id}">Produit terminé</button><button class="btn" data-act="consumeQuick" data-id="${i.id}">Déclarer une utilisation</button></div>
  <div class="sec"><h2>Allergènes et caractéristiques</h2><button class="lnk" data-act="editIng" data-id="${i.id}">Modifier</button></div>
  <div class="panel" style="padding:14px 16px">${algChips(E.allergensOf(S, [i.id]))}${Object.keys(i.tech || {}).length ? `<table class="t" style="margin-top:10px"><tbody>${Object.entries(i.tech).map(([k, v]) => `<tr><td class="muted">${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>` : ''}${i.density ? `<p class="sm muted">Densité ${nf(i.density, 2)} : conversion masse ↔ volume possible.</p>` : ''}${i.pieceW ? `<p class="sm muted">Poids moyen ${i.pieceW} g par pièce (modifiable).</p>` : ''}</div>
  ${recs.length ? `<div class="sec"><h2>Recettes concernées</h2></div><div class="list">${recs.map(r => `<button class="row" data-go="recipe" data-id="${r.id}"><span class="t"><b>${esc(r.name)}</b><span>${q(r.lines.find(l => l.id === i.id).qty, i.unit)}</span></span></button>`).join('')}</div>` : ''}`;
};
function drawChart(ref) {
  const svg = $('#chart'); if (!svg) return;
  const ps = ref.prices.map(p => ({ d: p.date, k: E.perKg(ref, p.price), p }));
  const draw = () => {
    const W = svg.clientWidth || 300, H = 170, pl = 44, pr = 12, pt = 14, pb = 26;
    const ks = ps.map(x => x.k), mn = Math.min(...ks) * .92, mx = Math.max(...ks) * 1.06 || 1;
    const t0 = pd(ps[0].d).getTime(), t1 = pd(ps[ps.length - 1].d).getTime(), sp = Math.max(1, t1 - t0);
    const X = x => ps.length === 1 ? (pl + W - pr) / 2 : pl + (pd(x.d).getTime() - t0) / sp * (W - pl - pr), Y = k => pt + (1 - (k - mn) / (mx - mn || 1)) * (H - pt - pb);
    const path = ps.map((x, i) => (i ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(x.k).toFixed(1)).join(' ');
    const grid = [0, .5, 1].map(f => { const k = mn + (mx - mn) * f; return `<line x1="${pl}" x2="${W - pr}" y1="${Y(k)}" y2="${Y(k)}" stroke="var(--ln)"/><text x="${pl - 6}" y="${Y(k) + 4}" text-anchor="end" font-size="11" fill="var(--mu)">${esc(nf(k, 2))}</text>`; }).join('');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = grid + `<path d="${path} L${X(ps[ps.length - 1])} ${H - pb} L${X(ps[0])} ${H - pb}Z" fill="var(--ca)" opacity=".1"/><path d="${path}" fill="none" stroke="var(--ca)" stroke-width="2.4" stroke-linejoin="round"/>` +
      ps.map((x, i) => `<circle cx="${X(x)}" cy="${Y(x.k)}" r="${x.p.kind === 'payé' ? 5 : 4}" fill="${x.p.kind === 'payé' ? 'var(--ch)' : 'var(--sf)'}" stroke="var(--ch)" stroke-width="2" data-i="${i}" style="cursor:pointer"/>`).join('') +
      `<text x="${pl}" y="${H - 6}" font-size="11" fill="var(--mu)">${esc(fd(ps[0].d))}</text><text x="${W - pr}" y="${H - 6}" font-size="11" fill="var(--mu)" text-anchor="end">${esc(fd(ps[ps.length - 1].d))}</text>`;
  };
  const tip = i => { const x = ps[i]; $('#chartTip').textContent = `${fdl(x.d)} · ${eur(x.p.price)} (${eur(x.k)}${perUnitLabel(ref.unit)}) · ${x.p.kind}${x.p.store ? ' · ' + x.p.store : ''}`; };
  draw(); tip(ps.length - 1);
  svg.onpointermove = svg.onclick = e => { const r = svg.getBoundingClientRect(), cs = $$('circle', svg); let best = 0, bd = 1e9; cs.forEach((c, i) => { const d = Math.abs(+c.getAttribute('cx') - (e.clientX - r.left)); if (d < bd) { bd = d; best = i; } }); tip(best); };
  const chartRO = new ResizeObserver(draw); chartRO.observe(svg);
}

/* ---- courses globales ---- */
VIEWS.courses = (embedded=false) => {
  embedded=embedded===true;
  const rows = E.buyList(S), show = R.sub === 'tout', miss = rows.filter(r => r.missing > 0);
  const done = miss.filter(r => (S.shop[r.ingId] || {}).checked).length;
  const byStore = Object.create(null); for (const r of (show ? rows : miss)) (byStore[r.ref ? r.ref.store : 'Sans magasin'] = byStore[r.ref ? r.ref.store : 'Sans magasin'] || []).push(r);
  return `${embedded?'':`<div style="display:flex;align-items:center;gap:6px;margin-top:8px"><button class="ib" data-act="back" aria-label="Retour">${ico('back', 2.2)}</button></div>
  <div class="hd" style="margin-top:0"><div><h1>Courses</h1><p>${E.activeProjects(S).length} projets à venir · ${miss.length} articles</p>${orn()}</div></div>`}<p class="sm muted" style="margin-top:-6px">Stock calculé à la date de chaque préparation : un produit qui sera périmé ce jour-là n’est pas compté.</p>
  <div class="panel" style="padding:16px"><div style="display:flex;justify-content:space-between;align-items:baseline"><b style="font:650 30px var(--ti)" class="num">${eur(miss.some(r => r.spend == null && !(S.shop[r.ingId] || {}).checked) ? null : miss.filter(r => !(S.shop[r.ingId] || {}).checked).reduce((a, r) => a + r.spend, 0))}</b><span class="muted">reste à acheter</span></div>${miss.some(r => r.spend == null) ? '<div class="note a" style="margin-top:8px">Certains prix sont inconnus : total non calculé.</div>' : ''}<div class="bar" style="margin:10px 0 4px"><i style="width:${miss.length ? done / miss.length * 100 : 100}%"></i></div><span class="sm muted">${done}/${miss.length} cochés · total prévu ${eur(miss.some(r => r.spend == null) ? null : miss.reduce((a, r) => a + r.spend, 0))}</span></div>
  ${embedded?'':`  <div class="seg" style="margin:14px 0"><button aria-pressed="${!show}" data-go="courses">À acheter</button><button aria-pressed="${show}" data-go="courses" data-sub="tout">Tout afficher</button></div>`}
  ${Object.entries(byStore).map(([st, rs]) => `<div class="sec"><h2 style="font-size:17px">${esc(st)}</h2></div><div class="list">${rs.map(r => { const ing = E.ing(S, r.ingId), c = (S.shop[r.ingId] || {}).checked; return `<div class="row ${c ? 'done' : ''}" ${r.missing > 0 ? `data-act="shopck" data-id="${r.ingId}"` : ''}>${r.missing > 0 ? `<span class="ck ${c ? 'on' : ''}">${ico('check', 3)}</span>` : `<span class="ck on">${ico('check', 3)}</span>`}<span class="t"><b>${r.missing > 0 && r.ref ? r.packs + ' × ' : ''}${esc(r.ref ? r.ref.name : ing.name)}</b><span>${r.manual?'Ajout manuel':r.ind?`Quelques gouttes dès le ${fd(r.date)}`:`Besoin ${q(r.need, ing.unit)} dès le ${fd(r.date)}`} · stock ${q(r.stock, ing.unit)} · ${r.manual?(r.ref?'1 paquet':'format à préciser'):r.missing > 0 ? (r.ind ? 'à acheter' : 'manque ' + q(r.missing, ing.unit)) : 'suffisant'}</span></span><span class="v">${r.missing > 0 ? eur(r.spend) : ''}${!r.manual && (r.by||[]).length ? `<small><button class="lnk" data-act="subStart" data-id="${r.ingId}">Remplacer</button></small>` : ''}${r.manual?`<small><button class="lnk" data-act="unlistManual" data-id="${r.ingId}">Retirer</button></small>`:''}${!r.ref?`<small><button class="lnk" data-act="newRef" data-id="${r.ingId}">Ajouter un format</button></small>`:c ? `<small><button class="lnk" data-act="buy" data-id="${r.ref ? r.ref.id : ''}" data-packs="${r.packs}">Confirmer l’achat</button></small>` : ''}</span></div>`; }).join('')}</div>`).join('') || '<div class="note g">Rien à acheter pour le moment.</div>'}
  <div class="btns" style="margin-top:14px"><button class="btn" data-act="copyList">${ico('copy')} Copier la liste</button><button class="btn" data-act="ticket">${ico('receipt')} Rapprocher un ticket</button></div>
  <p class="xs muted">Cocher un article ne modifie pas le stock. « Confirmer l’achat » ou l’import du ticket crée l’entrée en stock, une seule fois.</p>`;
};

/* ---- devis ---- */
VIEWS.quote = () => {
  const x = S.quotes.find(y => y.id === R.id); if (!x) return '<div class="empty">Devis introuvable.</div>';
  const t = E.quoteTotals(x), p = E.proj(S, x.projectId), c = S.clients.find(y => y.id === x.clientId), lock = x.locked, st = S.settings;
  return `<div style="display:flex;align-items:center;gap:6px;margin-top:8px"><button class="ib" data-act="back" aria-label="Retour">${ico('back', 2.2)}</button><span class="chip ${x.status === 'accepté' ? 'g' : x.status === 'refusé' ? 'r' : 'a'}">${esc(x.status)}</span><span class="chip">v${x.version}</span>${lock ? '<span class="chip">figé</span>' : ''}</div>
  <style>.qv{background:#fffdf8;color:#2a1c14;border-radius:6px;padding:28px 24px;box-shadow:var(--sh);margin-top:12px;font-size:14.5px}.qv h2{font-size:24px;color:#2a1c14}.qv table{width:100%;border-collapse:collapse;margin:18px 0}.qv td,.qv th{padding:8px 4px;border-bottom:1px solid #e8dfd2;text-align:left}.qv .n{text-align:right;font-variant-numeric:tabular-nums}.qv .tot td{border:0;padding:4px}.qv input{border:1px dashed #d8c8b4;background:transparent;border-radius:6px;padding:4px 6px;width:100%;color:#2a1c14;font-size:14.5px}</style>
  <div class="qv"><div style="display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap"><div><img src="logo.jpg" alt="" width="64" height="64" style="border-radius:16px"><div style="margin-top:6px"><b>${esc(st.business || (st.name ? st.name + ' — Pâtisserie' : 'Ma pâtisserie'))}</b><br><span style="color:#7c6b5d">${st.siret ? 'SIRET ' + esc(st.siret) : 'SIRET à renseigner dans Réglages'}</span></div></div>
   <div style="text-align:right"><h2>Devis ${esc(x.num)}</h2><span style="color:#7c6b5d">Émis le ${fd(x.date)} · valable ${x.validity} jours</span></div></div>
   <div style="margin-top:18px"><span style="color:#7c6b5d">Client</span><br><b>${esc(c ? c.name : 'Client à préciser')}</b>${p ? `<br>${esc(p.event || '')} · livraison ${fdl(p.date)}` : ''}</div>
   <table><thead><tr><th>Désignation</th><th class="n">Qté</th><th class="n">Prix unit.</th><th class="n">Total</th></tr></thead><tbody>${x.lines.map((l, i) => `${lock ? '' : `<tr><td colspan="4" style="border:0;padding-bottom:0"><input value="${esc(l.label)}" data-ql="${i}" data-k="label" id="ql${i}l"></td></tr>`}<tr><td>${lock ? esc(l.label) : ''}</td><td class="n" style="width:56px">${lock ? nf(l.qty, 2) : `<input inputmode="decimal" value="${l.qty}" data-ql="${i}" data-k="qty" id="ql${i}q" style="text-align:right">`}</td><td class="n" style="width:96px">${lock ? eur(l.unit) : `<input inputmode="decimal" value="${l.unit}" data-ql="${i}" data-k="unit" id="ql${i}u" style="text-align:right">`}</td><td class="n">${eur(l.qty * l.unit)}</td></tr>`).join('')}
   ${x.delivery ? `<tr><td>Livraison</td><td></td><td></td><td class="n">${eur(x.delivery)}</td></tr>` : ''}${x.discount ? `<tr><td>Remise</td><td></td><td></td><td class="n">−${eur(x.discount)}</td></tr>` : ''}</tbody></table>
   <table class="tot"><tbody><tr><td>Total HT</td><td class="n">${eur(t.ht)}</td></tr><tr><td>${x.vat ? 'TVA ' + nf(x.vat * 100, 1) + ' %' : 'TVA non applicable, art. 293 B du CGI'}</td><td class="n">${eur(t.vat)}</td></tr><tr><td><b>Total TTC</b></td><td class="n"><b style="font-size:18px">${eur(t.ttc)}</b></td></tr><tr><td>Acompte demandé (${nf((x.depositRate || 0) * 100)} %)</td><td class="n">${eur(t.deposit)}</td></tr><tr><td>Déjà réglé</td><td class="n">${eur(x.paid || 0)}</td></tr><tr><td>Reste à payer</td><td class="n">${eur(t.rest)}</td></tr></tbody></table>
   <p style="color:#7c6b5d;font-size:13px">${esc(x.conditions || '')}</p><p style="margin-top:28px;color:#7c6b5d">Bon pour accord, date et signature :</p></div>
  ${!lock ? `<div class="grid3" style="margin-top:12px"><label class="f"><span>Livraison (€)</span><input class="i" inputmode="decimal" id="qD" value="${x.delivery || 0}" data-qf="delivery"></label><label class="f"><span>Remise (€)</span><input class="i" inputmode="decimal" id="qR" value="${x.discount || 0}" data-qf="discount"></label><label class="f"><span>Acompte (%)</span><input class="i" inputmode="decimal" id="qA" value="${nf((x.depositRate || 0) * 100)}" data-qf="depositRate"></label></div>
   <div class="btns" style="margin-top:10px"><button class="btn" data-act="qAddLine" data-id="${x.id}">${ico('plus')} Ligne</button></div>` : ''}
  <div class="sec"><h2>Suivi</h2></div>
  <div class="btns">${x.status === 'brouillon' ? `<button class="btn" data-act="qStatus" data-id="${x.id}" data-k="envoyé">Marquer envoyé</button>` : ''}${['brouillon', 'envoyé'].includes(x.status) ? `<button class="btn s" data-act="qAccept" data-id="${x.id}">Accepté (figer)</button><button class="btn d" data-act="qStatus" data-id="${x.id}" data-k="refusé">Refusé</button>` : ''}
   ${lock ? `<button class="btn" data-act="qRevise" data-id="${x.id}">${ico('copy')} Nouvelle version</button><button class="btn" data-act="qPay" data-id="${x.id}">Paiement reçu</button>` : ''}<button class="btn" data-act="qCopy" data-id="${x.id}">${ico('copy')} Copier le texte</button><button class="btn" data-act="qDown" data-id="${x.id}">${ico('down')} Télécharger</button></div>
  <p class="xs muted">Le devis ne montre jamais tes coûts internes, recettes ou marges. Un devis accepté est figé : une hausse de matière ne le modifie pas, toute modification crée une nouvelle version.</p>`;
};

/* ---- calculateurs ---- */
VIEWS.calc = () => {
  const tab = R.sub || 'quant';
  const tabs = [['quant', 'Quantités'], ['prix', 'Prix de vente'], ['energie', 'Énergie'], ['boul', 'Boulangerie'], ['tour', 'Viennoiserie'], ['choco', 'Chocolat'], ['conv', 'Convertir']];
  return `<div style="display:flex;align-items:center;gap:6px;margin-top:8px"><button class="ib" data-act="back" aria-label="Retour">${ico('back', 2.2)}</button></div><div class="hd" style="margin-top:0"><div><h1>Calculateurs</h1><p>Résultats instantanés.</p>${orn()}</div></div>
  <div class="seg" style="margin-bottom:14px">${tabs.map(([k, l]) => `<button aria-pressed="${tab === k}" data-go="calc" data-sub="${k}">${l}</button>`).join('')}</div>${{ quant: calcQuant, prix: () => priceSim('cs', { cost: 30, hours: 3, portions: 10 }), energie: calcEnergy, boul: calcBread, tour: calcTour, choco: calcChoc, conv: calcConv }[tab]()}`;
};
function calcQuant() {
  if (!S.recipes.some(r => !r.archived)) return '<div class="note">Ajoute une recette à ton livre pour adapter ses quantités.</div><button class="btn p w" style="margin-top:12px" data-act="addRecipe">Ajouter une recette</button>';
  afterRender.push(updQuant);
  return `<div class="panel" style="padding:16px"><label class="f"><span>Recette</span><select class="i" id="cqR" data-calc="q">${S.recipes.filter(r => !r.archived && r.kind !== 'methode').map(r => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select></label>
  <label class="f"><span>Méthode</span><select class="i" id="cqM" data-calc="q"><option value="portions">Portions / pièces</option><option value="round">Cercle (diamètre)</option><option value="rect">Rectangle / plaque</option><option value="weight">Poids total visé</option></select></label>
  <div class="grid2" id="cqF"></div><div id="cqOut" style="margin-top:14px"></div></div>
  <p class="xs muted">Biscuits : surface. Mousses et crèmes : volume (hauteur comprise). Les décors restent à ajuster à la main. Résultats estimatifs : le nombre de parts n’est pas garanti par les dimensions seules.</p>`;
}
function updQuant() {
  const m = val('cqM'), r = E.rec(S, val('cqR')), F = $('#cqF'); if (!F || !r) return;
  const fields = { portions: [['a', 'Parts de la recette', r.portions || 8], ['b', 'Parts voulues', 30]], round: [['a', 'Ø d’origine (cm)', 18], ['b', 'Ø voulu (cm)', 24], ['h1', 'Hauteur d’origine', 4.5], ['h2', 'Hauteur voulue', 4.5]], rect: [['l1', 'Longueur d’origine', 40], ['w1', 'Largeur d’origine', 30], ['l2', 'Longueur voulue', 60], ['w2', 'Largeur voulue', 40]], weight: [['a', 'Poids de la recette (g)', r.yield], ['b', 'Poids voulu (g)', r.yield * 2]] }[m];
  if (F.dataset.m !== m + r.id) { F.dataset.m = m + r.id; F.innerHTML = fields.map(([k, l, v]) => `<label class="f"><span>${l}</span><input class="i" inputmode="decimal" id="cq_${k}" value="${v}" data-calc="q"></label>`).join(''); }
  const g = k => numv('cq_' + k);
  let f = null;
  if (m === 'portions' || m === 'weight') f = g('a') > 0 ? g('b') / g('a') : null;
  if (m === 'round') f = g('a') > 0 && g('h1') > 0 ? E.scale.round(g('a'), g('b'), g('h1'), g('h2')) : null;
  if (m === 'rect') f = g('l1') > 0 && g('w1') > 0 ? E.scale.rect(g('l1'), g('w1'), g('l2'), g('w2')) : null;
  const out = $('#cqOut'); if (!(f > 0)) { out.innerHTML = '<div class="note a">Valeurs à compléter (pas de division par zéro).</div>'; return; }
  const c = E.recipeCost(S, r.id, f);
  out.innerHTML = `<div style="display:flex;align-items:baseline;gap:10px"><b style="font:650 38px var(--ti)" class="num">× ${nf(f, 4)}</b><span class="muted">${q(E.batchYield(r) * f, 'g')} · ${eur(c.total)}</span></div>
  <table class="t"><tbody>${r.lines.map(l => `<tr><td>${esc(l.type === 'r' ? recName(l.id) : ingName(l.id))}</td><td class="n">${q(l.qty * f, l.type === 'r' ? 'g' : E.ing(S, l.id).unit)}</td></tr>`).join('')}</tbody></table>
  <div class="btns" style="margin-top:10px"><button class="btn" data-act="rf" data-id="${r.id}" data-f="${f}" data-open="1">Voir la recette adaptée</button><button class="btn" data-act="toProject" data-id="${r.id}" data-f="${f}">Ajouter à un projet</button></div>`;
}
function calcEnergy() {
  afterRender.push(updEnergy);
  return `<div class="panel" style="padding:16px"><div class="grid2"><label class="f"><span>Appareil</span><select class="i" id="ceA" data-calc="e">${S.tools.filter(t => t.watts).map(t => `<option value="${t.watts}">${esc(t.name)} · ${t.watts} W</option>`).join('')}<option value="0">Autre</option></select></label><label class="f"><span>Puissance (W)</span><input class="i" inputmode="decimal" id="ceW" value="2500" data-calc="e"></label>
  <label class="f"><span>Durée (h)</span><input class="i" inputmode="decimal" id="ceH" value="1" data-calc="e"></label><label class="f"><span>Taux de fonctionnement (%)</span><input class="i" inputmode="decimal" id="ceD" value="60" data-calc="e"></label>
  <label class="f"><span>Prix du kWh (€)</span><input class="i" inputmode="decimal" id="ceP" value="${S.settings.kwh}" data-calc="e"></label><label class="f"><span>Projets partageant la cuisson</span><input class="i" inputmode="numeric" id="ceN" value="1" data-calc="e"></label></div><div id="ceOut" style="margin-top:14px"></div></div>
  <p class="xs muted">kWh = puissance (kW) × heures × taux de fonctionnement. La puissance nominale n’est pas la consommation réelle : mesure-la si tu peux.</p>`;
}
function updEnergy() { const r = E.energy(numv('ceW') || 0, numv('ceH') || 0, (numv('ceD') || 0) / 100, numv('ceP') || 0), n = Math.max(1, numv('ceN') || 1); $('#ceOut').innerHTML = `<b style="font:650 36px var(--ti)" class="num">${eur(r.cost / n, 3)}</b> <span class="muted">par projet · ${nf(r.kwh, 2)} kWh au total (${eur(r.cost, 3)})</span>`; }
function calcBread() {
  afterRender.push(updBread);
  return `<div class="panel" style="padding:16px"><div class="grid2">${[['n', 'Nombre de pièces', 30], ['w', 'Poids cuit (g)', 250], ['loss', 'Perte à la cuisson (%)', 18], ['hy', 'Hydratation (%)', 68], ['salt', 'Sel (% farine)', 1.8], ['yeast', 'Levure fraîche (% farine)', 1], ['lev', 'Levain (% farine)', 0], ['levh', 'Hydratation du levain (%)', 100]].map(([k, l, v]) => `<label class="f"><span>${l}</span><input class="i" inputmode="decimal" id="cb_${k}" value="${v}" data-calc="b"></label>`).join('')}</div><div id="cbOut" style="margin-top:14px"></div></div>
  <p class="xs muted">Pourcentages boulangers. Convention : la farine et l’eau du levain sont incluses dans l’hydratation totale.</p>`;
}
function updBread() {
  const g = k => numv('cb_' + k) || 0, n = g('n'), raw = g('w') / (1 - g('loss') / 100), dough = n * raw;
  const lev = g('lev') / 100, lh = g('levh') / 100, sum = 1 + g('hy') / 100 + g('salt') / 100 + g('yeast') / 100;
  const flourTot = dough / sum, levW = flourTot * lev, levF = levW / (1 + lh), levE = levW - levF;
  const flour = flourTot - levF, water = flourTot * g('hy') / 100 - levE;
  if(!['n','w','loss','hy','salt','yeast','lev','levh'].every(k=>{const s=val('cb_'+k).trim().replace(',','.');return s!==''&&Number.isFinite(Number(s))&&Number(s)>=0;}) ||
     !Number.isInteger(n)||n<1||g('loss')>=100||g('w')<=0||![dough,flour,water].every(Number.isFinite)||flour<0||water<0){
    $('#cbOut').textContent='Vérifie les poids, les pourcentages et le levain. La perte doit rester inférieure à 100 % et les quantités positives.';return;
  }
  $('#cbOut').innerHTML = `<b style="font:650 32px var(--ti)" class="num">${q(dough, 'g')}</b> <span class="muted">de pâte · pâtons de ${q(raw, 'g')}</span><table class="t" style="margin-top:8px"><tbody><tr><td>Farine</td><td class="n">${q(flour, 'g')}</td></tr><tr><td>Eau</td><td class="n">${q(water, 'g')}</td></tr><tr><td>Sel</td><td class="n">${q(flourTot * g('salt') / 100, 'g')}</td></tr><tr><td>Levure fraîche</td><td class="n">${q(flourTot * g('yeast') / 100, 'g')}</td></tr>${lev ? `<tr><td>Levain</td><td class="n">${q(levW, 'g')}</td></tr>` : ''}</tbody></table>`;
}
function calcConv() {
  if (!S.ings.length) return '<div class="note">Ajoute des produits pour utiliser le convertisseur (densités et poids unitaires viennent de leurs fiches).</div>';
  afterRender.push(updConv);
  return `<div class="panel" style="padding:16px"><label class="f"><span>Ingrédient</span><select class="i" id="ccI" data-calc="c">${S.ings.map(i => `<option value="${i.id}">${esc(i.name)}</option>`).join('')}</select></label><div class="grid2"><label class="f"><span>Quantité</span><input class="i" inputmode="decimal" id="ccQ" value="250" data-calc="c"></label><label class="f"><span>Unité</span><select class="i" id="ccU" data-calc="c"><option>g</option><option>kg</option><option>mg</option><option>ml</option><option>cl</option><option>L</option><option>pièce</option></select></label></div><div id="ccOut" style="margin-top:12px"></div></div>
  <div class="panel" style="padding:16px;margin-top:12px"><div class="grid2"><label class="f"><span>Levure fraîche (g)</span><input class="i" inputmode="decimal" id="cyF" value="20" data-calc="c"></label><label class="f"><span>Coefficient fraîche → sèche</span><input class="i" inputmode="decimal" id="cyK" value="${S.settings.yeastK || 3}" data-calc="c"></label></div><div id="cyOut" style="margin-top:10px"></div></div>`;
}
function updConv() {
  const i = E.ing(S, val('ccI')), x = numv('ccQ') || 0, u = val('ccU');
  const toBase = { g: 1, kg: 1000, mg: .001, ml: 1, cl: 10, L: 1000, 'pièce': 1 }[u];
  const isMass = ['g', 'kg', 'mg'].includes(u), isVol = ['ml', 'cl', 'L'].includes(u);
  let g = null, ml = null, pc = null;
  if (isMass) g = x * toBase; if (isVol) ml = x * toBase; if (u === 'pièce') pc = x;
  if (g == null && ml != null && i.density) g = ml * i.density; if (ml == null && g != null && i.density) ml = g / i.density;
  if (pc != null && i.pieceW) g = pc * i.pieceW; if (pc == null && g != null && i.pieceW) pc = g / i.pieceW;
  const up = E.ingUnitPrice(S, i.id), base = i.unit === 'g' ? g : i.unit === 'ml' ? ml : pc;
  $('#ccOut').innerHTML = `<table class="t"><tbody><tr><td>Masse</td><td class="n">${g == null ? '<span class="muted">densité inconnue</span>' : nf(g, 3) + ' g'}</td></tr><tr><td>Volume</td><td class="n">${ml == null ? '<span class="muted">densité inconnue</span>' : nf(ml, 2) + ' ml'}</td></tr><tr><td>Pièces</td><td class="n">${pc == null ? '<span class="muted">poids unitaire inconnu</span>' : nf(pc, 2)}</td></tr><tr><td>Coût</td><td class="n">${base == null || up == null ? '—' : eur(base * up, 3)}</td></tr></tbody></table>`;
  const k = numv('cyK') || 3; $('#cyOut').innerHTML = `<b class="num">${nf((numv('cyF') || 0) / k, 2)} g</b> <span class="muted">de levure sèche (coefficient paramétrable)</span>`;
}

/* ---- réglages ---- */
VIEWS.settings = () => {
  const st = S.settings; let bytes = 0; try { bytes = (localStorage.getItem(KEY) || '').length; } catch (e) { }
  const tests = R.sub === 'tests' ? runTests() : null;
  return `<div class="hd"><div><h1>Réglages</h1><p>Paramètres permanents, données et état du prototype.</p>${orn()}</div><img src="logo.jpg" alt="Logo Graméo" style="width:76px;height:76px;border-radius:20px;box-shadow:var(--sh)"></div>
  <div class="panel" style="padding:16px"><div class="grid2"><label class="f"><span>Prénom</span><input class="i" id="sN" value="${esc(st.name)}" data-set="name"></label><label class="f"><span>Nom commercial</span><input class="i" id="sB" value="${esc(st.business || '')}" data-set="business"></label>
   <label class="f"><span>SIRET (devis)</span><input class="i" id="sSi" value="${esc(st.siret)}" data-set="siret"></label><label class="f"><span>Mode</span><select class="i" id="sM" data-set="mode"><option value="perso" ${st.mode === 'perso' ? 'selected' : ''}>Personnel</option><option value="pro" ${st.mode === 'pro' ? 'selected' : ''}>Professionnel</option></select></label>
   <label class="f"><span>Apparence</span><select class="i" id="sT" data-set="theme">${[['auto', 'Automatique'], ['light', 'Clair'], ['dark', 'Sombre']].map(([k, l]) => `<option value="${k}" ${(st.theme || 'auto') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
   <label class="f"><span>Vérifier les prix</span><select class="i" id="sF" data-set="priceFreq">${[['projet', 'À chaque projet'], ['7', 'Tous les 7 jours'], ['15', 'Tous les 15 jours'], ['30', 'Tous les 30 jours'], ['manuel', 'Manuellement']].map(([k, l]) => `<option value="${k}" ${String(st.priceFreq) === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
   <label class="f"><span>Taux horaire (€)</span><input class="i" inputmode="decimal" id="sR" value="${st.rate}" data-set="rate" data-n="1"></label><label class="f"><span>Prix du kWh (€)</span><input class="i" inputmode="decimal" id="sK" value="${st.kwh}" data-set="kwh" data-n="1"></label>
   <label class="f"><span>Coût par km (€)</span><input class="i" inputmode="decimal" id="sKm" value="${st.km}" data-set="km" data-n="1"></label><label class="f"><span>Charges proportionnelles (%)</span><input class="i" inputmode="decimal" id="sP" value="${nf(st.prop * 100, 1)}" data-set="prop" data-n="100"></label>
   <label class="f"><span>Taux de marque visé (%)</span><input class="i" inputmode="decimal" id="sMr" value="${nf(st.markRate * 100, 1)}" data-set="markRate" data-n="100"></label><label class="f"><span>TVA des devis (%)</span><input class="i" inputmode="decimal" id="sV" value="${nf(st.vat * 100, 1)}" data-set="vat" data-n="100"></label>
   <label class="f"><span>Seuil réfrigérateur (°C)</span><input class="i" inputmode="decimal" id="sFr" value="${st.frigoMax ?? 4}" data-set="frigoMax" data-n="1"></label><label class="f"><span>Seuil congélateur (°C)</span><input class="i" inputmode="decimal" id="sCg" value="${st.congelMax ?? -18}" data-set="congelMax" data-n="1"></label><label class="f"><span>Alerte péremption (jours)</span><input class="i" inputmode="numeric" id="sL" value="${st.lowDays}" data-set="lowDays" data-n="1"></label><label class="f"><span>Coefficient levure fraîche/sèche</span><input class="i" inputmode="decimal" id="sY" value="${st.yeastK || 3}" data-set="yeastK" data-n="1"></label></div>
   <p class="xs muted">Taux de cotisations et TVA à vérifier selon ton régime ; aucune garantie fiscale.</p></div>
  <div class="sec"><h2>Compte et synchronisation</h2></div>${typeof syncPanel === 'function' ? syncPanel() : ''}
  <div class="sec"><h2>Données</h2><span class="muted sm">${nf(bytes / 1024, 0)} Ko ${STORE_OK ? '· sauvegarde locale active' : '· sauvegarde locale indisponible'}</span></div>
  <div class="btns"><button class="btn" data-act="exportJson">${ico('down')} Exporter (JSON)</button><button class="btn" data-act="importJson">Importer</button><button class="btn" data-act="exportCsv">Stocks en CSV</button><button class="btn" data-act="loadExample">Charger un exemple</button><button class="btn" data-act="replayOnb">Écran d’accueil</button><button class="btn d" data-act="resetDemo">Tout effacer</button></div>
  <p class="xs muted">${typeof SY !== 'undefined' && SY.user ? 'Les données sont enregistrées sur cet appareil et dans ton compte en ligne. Une sauvegarde exportée reste une sécurité supplémentaire.' : 'Les données restent dans ce navigateur, sur cet appareil. Un autre appareil ou un nettoyage du navigateur ne les retrouvera pas : connecte-toi ou exporte régulièrement.'}</p>
  <div class="sec"><h2>Stockage</h2><span class="muted sm">${fmtB(storageStats().files + storageStats().data)}</span></div>${storagePanel()}
  <div class="sec"><h2>Scénarios de test</h2><button class="lnk" data-go="settings" data-sub="tests">${tests ? 'Relancer' : 'Lancer'}</button></div>
  ${tests ? `<div class="list">${tests.map(t => `<div class="row" style="cursor:default"><span class="av" style="${t.ok ? 'background:var(--sa2);color:var(--sa)' : 'background:var(--rd2);color:var(--rd)'}">${ico(t.ok ? 'check' : 'alert')}</span><span class="t"><b style="white-space:normal">${esc(t.name)}</b><span>${esc(t.detail)}</span></span></div>`).join('')}</div><p class="sm ${tests.every(t => t.ok) ? '' : 'muted'}">${tests.filter(t => t.ok).length}/${tests.length} scénarios conformes (sur des données isolées, sans toucher les tiennes).</p>` : '<p class="muted sm">Les 13 scénarios du cahier des charges (A à M) sont rejoués sur un jeu de données isolé.</p>'}
  <div class="sec"><h2>État du prototype</h2></div>
  <div class="panel" style="padding:16px"><h3 style="font-size:16px;margin-bottom:6px"><span class="chip g">Fonctionnel</span></h3><p class="sm" style="margin:0 0 12px">${STATUS.ok.join(' · ')}</p>
  <h3 style="font-size:16px;margin-bottom:6px"><span class="chip sim">Simulation</span></h3><p class="sm" style="margin:0 0 12px">${STATUS.sim.join(' · ')}</p>
  <h3 style="font-size:16px;margin-bottom:6px"><span class="chip">À intégrer</span></h3><p class="sm" style="margin:0">${STATUS.todo.join(' · ')}</p>
  <p class="xs muted" style="margin:12px 0 0">Analyse Claude : ${SAMPLE ? (SAMPLE_IMG ? 'disponible, photos comprises' : 'disponible pour le texte') : 'indisponible ici : les photos utilisent l’exemple simulé'}. Elle utilise ta propre limite d’utilisation de Claude. Graméo n’est relié à aucune autre application.</p></div>`;
};

function storagePanel() {
  const st = storageStats(), FILES = 1024 ** 3, DB = 500 * 1024 ** 2, pf = st.files / FILES, pd2 = st.data / DB, used = new Set(usedImgRefs()), orphans = Object.keys(S.imgs || {}).filter(h => !used.has(h));
  const KL = { recette: 'Recettes', etape: 'Étapes', page: 'Pages de livres', projet: 'Projets', produit: 'Produits', ticket: 'Tickets', inspiration: 'Inspiration' };
  const gauge = (l, p, v, cap) => `<div style="margin:10px 0"><div class="sm" style="display:flex;justify-content:space-between"><span>${l}</span><span class="muted">${fmtB(v)} / ${cap}</span></div><div class="bar ${p > .9 ? 'over' : ''}" style="margin-top:6px"><i style="width:${Math.max(.5, Math.min(100, p * 100))}%"></i></div></div>`;
  return `<div class="panel" style="padding:16px">${gauge('Photos (futur stockage Supabase gratuit)', pf, st.files, '1 Go')}${gauge('Données texte (base de données)', pd2, st.data, '500 Mo')}
  ${pf > .7 || pd2 > .7 ? `<div class="note ${pf > .9 || pd2 > .9 ? 'r' : 'a'}">Espace utilisé au-delà de ${pf > .9 || pd2 > .9 ? '90' : '70'} % : fais un nettoyage.</div>` : ''}
  ${st.count ? `<table class="t" style="margin-top:6px"><tbody>${Object.entries(st.by).map(([k, v]) => `<tr><td>${KL[k] || k}</td><td class="n">${v.n} · ${fmtB(v.b)}</td></tr>`).join('')}</tbody></table>` : '<p class="sm muted">Aucune photo enregistrée.</p>'}
  <div class="grid2" style="margin-top:8px"><label class="f"><span>Garder les photos prises en rayon</span><select class="i" id="sKp" data-set="keepShopPhotos" data-b="1"><option value="">Non, seulement les infos lues</option><option value="1" ${S.settings.keepShopPhotos ? 'selected' : ''}>Oui, en miniature</option></select></label>
  <label class="f"><span>Photos de tickets</span><select class="i" id="sKt" data-set="keepTickets" data-b="1"><option value="1" ${S.settings.keepTickets !== false ? 'selected' : ''}>Garder (noir et blanc compressé)</option><option value="" ${S.settings.keepTickets === false ? 'selected' : ''}>Ne pas garder</option></select></label>
  <label class="f"><span>Supprimer les tickets après</span><select class="i" id="sTm" data-set="ticketMonths" data-n="1">${[[0, 'Jamais'], [3, '3 mois'], [6, '6 mois'], [12, '12 mois'], [24, '24 mois']].map(([v, l]) => `<option value="${v}" ${+(S.settings.ticketMonths || 0) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
  <div class="btns" style="margin-top:12px"><button class="btn" data-act="cleanOrph" ${orphans.length ? '' : 'disabled'}>Supprimer ${orphans.length} photo${orphans.length > 1 ? 's' : ''} inutilisée${orphans.length > 1 ? 's' : ''}</button><button class="btn" data-act="cleanKind" data-k="ticket" ${st.by.ticket ? '' : 'disabled'}>Effacer les photos de tickets</button></div>
  <p class="xs muted" style="margin-bottom:0">Chaque photo est compressée sur l’appareil (${IMG.fmt === 'image/webp' ? 'WebP' : 'WebP ou JPEG selon l’appareil'}), avec une miniature pour les listes, et jamais stockée deux fois.</p></div>`;
}
