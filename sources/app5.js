/* ===== Actions, feuilles, fabrication, démarrage ===== */
const P = id => E.proj(S, id);
ACT.back = () => back();
ACT.sclose = () => closeSheet(); ACT.sback = () => sheetBack();
ACT.mode = () => commit(S.settings.mode === 'pro' ? 'Mode personnel : devis et marges masqués' : 'Mode professionnel', () => { S.settings.mode = S.settings.mode === 'pro' ? 'perso' : 'pro'; }, false);
ACT.goStocks = () => go('stocks');
ACT.calcPrice = () => go('calc', null, 'prix');
ACT.photo = el => { if (el && el.dataset.mode === 'shop') photoSheet('shop'); else photoSheet('product'); };
ACT.ticket = () => photoSheet('ticket');
ACT.phAdd = async () => { const fs = await pickFiles('image/*', true); for (const f of fs) { try { const c = await compress(f, 1280, .8); PH.imgs.push({ url: c.dataUrl, blob: c.blob }); } catch (e) { PH.err = e.message; } } refreshSheet(); };
ACT.phRm = el => { PH.imgs.splice(+el.dataset.i, 1); refreshSheet(); };
ACT.phAnalyze = () => analyzePhotos();
ACT.phSim = el => { PH.sim = true; PH.res = PH.mode === 'ticket' ? SIM_TICKET() : PH.mode === 'recipe' ? { name: 'Génoise chocolat (import)', portions: 8, ingredients: [{ name: 'œufs', qty: 4, unit: null }, { name: 'sucre', qty: 120, unit: 'g' }, { name: 'farine', qty: 90, unit: 'g' }, { name: 'cacao', qty: 30, unit: 'g' }], steps: ['Monter les œufs et le sucre', 'Incorporer farine et cacao', 'Cuire 25 min à 180 °C'] } : JSON.parse(JSON.stringify(DEMO[el.dataset.k || 'sucre'])); refreshSheet(true); };
ACT.demoScan = el => { addScan(DEMO[el.dataset.k], { sim: true }); render(); };
ACT.pdSave = el => {
  syncFamily();
  let d; try { d = readProductForm(); } catch (e) { return toast(e.message); }
  const k = el.dataset.k, ingSel0 = val('pdI'), isShop = PH.mode === 'shop', photo = PH.imgs[0] ? PH.imgs[0].url : '';
  if (!matchRef(d) && (!ingSel0 || ingSel0 === 'all')) { $('#pdFamily')?.focus();return toast('Écris le nom générique, par exemple Beurre.'); }
  const ingSel = ingSel0 === 'new' ? '' : ingSel0;
  if (isShop && k !== 'buy') { // en rayon : on affiche la carte magasin avec l’analyse
    
    if(!commit(k === 'price' ? 'Prix relevé' : 'Ajouté à ta liste', () => { const ref = saveProduct(d, ingSel); addScan(d,{sim:PH.sim,ai:!PH.sim,photo}); E.recordPrice(S, ref.id, d.price, 'relevé', { store: d.store, src: PH.sim ? 'simulation' : 'photo' }); SCANS[SCANS.length - 1].refId = ref.id; SCANS[SCANS.length - 1].done = k === 'price' ? 'Prix enregistré, stock inchangé' : 'Ajouté aux courses'; if (k === 'list') S.shop[ref.ingId] = { checked: false, manual: true, refId:ref.id }; }))return;
    closeSheet(); return;
  }
  if(k==='buy'&&!/^[1-9][0-9]*$/.test(val('pdX').trim()))return toast('Nombre entier de paquets requis.');
  if(!commit(k === 'buy' ? 'Achat ajouté au stock' : k === 'list' ? 'Ajouté à tes courses' : 'Prix enregistré, stock inchangé', () => {
    const ref = saveProduct(d, ingSel);
    if (k === 'buy') { const n = Math.max(1, Math.round(numv('pdX') || 1)); E.offerBuy(S,ref.id,{packs:n,price:d.price,deal:readOffer(),total:E.r2(d.price*n),dlc:val('pdExpiry'),lotNo:val('pdLot').trim(),store:d.store}); } else E.recordPrice(S, ref.id, d.price, 'relevé', { store: d.store, src: PH.sim ? 'simulation' : 'photo' });
    if (k === 'list') S.shop[ref.ingId] = { checked: false, manual: true, refId:ref.id };
  }))return;
  if (PH.imgs[0] && S.settings.keepShopPhotos) { const b = PH.imgs[0].blob, rid = (matchRef(d) || {}).id; storeImage(b, 'produit').then(h => { const r = E.ref(S, rid); if (r && !r.photo) { r.photo = h; save(); } }).catch(() => { }); }
  closeSheet();
};
ACT.scanDo = el => {
  const s = SCANS[+el.dataset.i], k = el.dataset.k;
  if (k === 'cmp') { s.cmp = !s.cmp; return render(); }
  if (!s.refId) { const d = s.data; commit('Produit créé', () => { s.refId = saveProduct(d, '').id; }, false); }
  const ref = E.ref(S, s.refId); if(!ref)return toast('Vérifie la référence.');
  if (k === 'price') commit('Prix enregistré, stock inchangé', () => { E.recordPrice(S, ref.id, s.price, 'relevé', { store: s.store, src: s.sim ? 'simulation' : 'photo' }); s.done = 'Prix enregistré'; });
  if (k === 'list') commit('Ajouté aux courses', () => { S.shop[ref.ingId] = { checked: false, manual: true, refId:ref.id }; s.done = 'Dans ta liste'; });
  if (k === 'buy') buySheet(ref.id, 1, s.price, () => { s.done = 'Acheté et ajouté au stock'; });
};
/* ACT.barcode : voir scan.js */

/* ticket */
ACT.tkConfirm = async () => {
  const t = PH.res; t.store = val('tkS').trim(); t.date = val('tkD'); t.total = numv('tkT');
  if (!t.store || !t.date || t.total == null) return toast('Magasin, date et total sont nécessaires.');
  if(t.total<0||!Number.isFinite(t.total)||!/^\d+(?:[.,]\d{1,2})?$/.test(val('tkT').trim()))return toast('Vérifie le montant du ticket.');
  for(const [i,l] of t.lines.entries()){
    if(l.sel==='skip')continue;
    const raw=k=>val('tl'+i+k).trim();
    if(!['p','q'].every(k=>/^[1-9]\d*$/.test(raw(k)))||+raw('q')<+raw('p')||!/^\d+(?:[.,]\d{1,2})?$/.test(raw('t'))||!/^\d+(?:[.,]\d+)?$/.test(raw('z'))||!(l.size>0))return toast('Vérifie les quantités et le prix de la ligne '+(i+1));
    Object.assign(l,{stockExpiry:raw('d'),stockLot:raw('b'),qty:+raw('p'),received:+raw('q'),total:numv('tl'+i+'t')});
    const r=E.ref(S,l.sel);
    if(r&&(r.size!==l.size||r.unit!==l.unit))return toast('Format différent. Choisis une autre référence pour la ligne '+(i+1));
  }
  if(!t.lines.some(l=>l.sel!=='skip'))return toast('Sélectionne au moins une ligne.');
  if(Math.abs(t.lines.reduce((a,l)=>a+(Number(l.total)||0),0)-t.total)>.011&&!confirm('Le total des lignes diffère du ticket. Confirmer les montants vérifiés ?'))return;
  const source=PH.imgs[0]?.blob;
  const photoHash=source?await hashBlob(source).catch(()=>null):null;
  if(PH?.res!==t||t.importing)return;
  const dup=E.ticketDuplicate(S,{...t,photoHash});
  if(dup==='identique')return toast('Cette photo a déjà été importée.');
  if(dup && !t.distinctOk)return ask('Achat similaire déjà enregistré','Un achat du même magasin, à la même date et pour le même total existe déjà. Importer quand même ce ticket comme un deuxième achat distinct ?','Importer quand même',()=>{t.distinctOk=true;ACT.tkConfirm();});
  t.importing=true;
  const ok=commit('Ticket importé : stocks et prix payés mis à jour', () => {
    const lines = [];
    for (const l of t.lines) {
      if (l.sel === 'skip') continue; let refId = l.sel;
      if (l.sel === 'new' || l.sel === 'newing') {
        let ingId = l.ingId;
        if (l.sel === 'newing') ingId = l.newName&&E.familyName(l.newName)===l.newName?exactIngredient(l.newName,l.unit||'pc').id:ensureIng(l.newName || l.label.toLowerCase().replace(/\b\d\S*|\bx\d+/g, '').trim(), l.unit || 'pc').id;
        if(E.ing(S,ingId)?.unit!==l.unit)throw Error('Unité à vérifier pour '+l.label);
        const ref = { id: E.uid('r'), ingId, alg:{...E.ing(S,ingId).alg}, algDoc:false, name: l.label.toLowerCase().replace(/^./, c => c.toUpperCase()), brand: '', store: t.store, size: +l.size || 1, unit: E.ing(S, ingId).unit, barcode: '', tag: '', prices: [], confirmedAt: '' };
        S.refs.push(ref); refId = ref.id; if (!E.ing(S, ingId).fav) E.ing(S, ingId).fav = ref.id;
      }
      lines.push({ refId,dlc:l.stockExpiry,lotNo:l.stockLot, packs: +l.qty || 1, received: +(l.received || l.qty) || 1, total: +l.total });
    }
    const pu = E.importPurchase(S, { store: t.store, date: t.date, total: t.total, fromTicket: true, photoHash, confirmDistinct:!!dup, lines });
    if (PH.imgs[0] && S.settings.keepTickets !== false) { const b = PH.imgs[0].blob; storeImage(b, 'ticket').then(h => { pu.photo = h; save(); }).catch(() => { }); }
  });
  if(ok)closeSheet();else t.importing=false;
};

/* recette depuis texte ou photo */
ACT.importRecipe = () => { PH = { mode: 'recipe', imgs: [], res: null }; sheet('Importer une recette', () => PH.res ? recipeReview(PH.res) : `<label class="f"><span>Colle le texte de la recette</span><textarea class="i" id="riT" style="min-height:150px" placeholder="Génoise chocolat&#10;4 œufs&#10;120 g sucre&#10;90 g farine&#10;30 g cacao"></textarea></label><div class="btns" style="margin-top:12px"><button class="btn p" id="riGo">Analyser le texte</button><button class="btn" data-act="phRecipe">${ico('cam')} Depuis une photo</button></div>`, { mount: b => { const g = $('#riGo', b); if (g) g.onclick = () => { PH.res = parseRecipeText(val('riT')); PH.sim = false; refreshSheet(true); }; } }); };
ACT.phRecipe = () => { const d = Object.assign({}, DEST); closeSheet(); DEST = d; photoSheet('recipe'); };
function riKeep() {
  const v = PH.res; if (!v) return v;
  if ($('#riN')) v.name = val('riN');
  if ($('#riK')) v.kind = val('riK');
  if ($('#riP')) { v.portions = numv('riP') || 0; v.pu = val('riPu'); v.yield_g = numv('riY') || 0; }
  v.ingredients.forEach((x, i) => { if ($('#riQ' + i)) { const q0 = numv('riQ' + i); x.qty = q0 == null ? null : q0; x.unit = val('riU' + i) || x.unit; x.ingId = val('ri' + i); } });
  return v;
}
ACT.riAdd = () => { riKeep(); PH.res.ingredients.push({ name: 'Nouvel ingrédient', qty: null, unit: 'g', text: '', ingId: '' }); refreshSheet(); };
ACT.riDel = el => { riKeep(); PH.res.ingredients.splice(+el.dataset.i, 1); refreshSheet(); };
ACT.phManual = () => {
  PH.sim = false; PH.src = 'manual'; PH.err = '';
  PH.res = PH.mode === 'recipe' ? normRecipe({ kind: 'recette', name: '', ingredients: [], steps: [] }) : normalizeRes({ unit: 'g', allergens: [], traces: [] });
  refreshSheet();
};
document.addEventListener('change', e => { if (e.target && e.target.id === 'riK') { const r = $('#riRec'), b = $('[data-act=riSave]'); if (r) r.hidden = e.target.value === 'methode'; if (b) b.textContent = 'Vérifié : créer ' + (e.target.value === 'methode' ? 'la méthode' : 'la recette'); } });
ACT.riSave = () => {
  const v = riKeep(); const met = v.kind === 'methode';
  const name = (v.name || '').trim();
  if (!name) return toast('Donne un nom ' + (met ? 'à la méthode.' : 'à la recette.'));
  if (S.recipes.some(r => E.norm(r.name) === E.norm(name))) return toast('Une fiche porte déjà ce nom : renomme-la pour éviter un doublon.');
  const ingr = met ? [] : v.ingredients.filter(x => (x.name || '').trim());
  const noQty = ingr.filter(x => x.qty == null || !(x.qty > 0));
  if (!met && !ingr.length) return toast('Ajoute au moins un ingrédient, ou choisis « Méthode de travail ».');
  if (noQty.length) return toast('Quantité manquante : ' + noQty.map(x => x.name).slice(0, 3).join(', ') + '.');
  ingr.forEach(x => { if (!x.ingId) x.ingId = ensureIng(x.name.trim(), x.unit || 'g').id; });
  const lines = ingr.map(x => { const ing = E.ing(S, x.ingId); return { type: 'i', id: ing.id, qty: E.r2(convQty(+x.qty, x.unit, ing) * 1000) / 1000 }; });
  const yld = met ? 0 : (v.yield_g || lines.reduce((a, l) => { const ing = E.ing(S, l.id); return a + (ing.unit === 'pc' ? l.qty * (ing.pieceW || 0) : l.qty); }, 0));
  const id = E.uid('rc'), dest = parseDest(val('riDest') || 'perso'), page = val('riPg').trim(), imgs = PH.imgs || [];
  const finish = pages => { commit((met ? 'Méthode créée' : 'Recette créée') + (pages.length ? ' avec ' + pages.length + ' page(s)' : ''), () => S.recipes.push(Object.assign({ id, name, cat: met ? 'Méthodes' : dest.type === 'livre' ? 'Livre' : 'Importées', base: false, yield: yld, portions: met ? 0 : (v.portions || 0), pu: v.pu || 'parts', lines,
    steps: (v.steps || []).map(t => typeof t === 'string' ? { t, min: 0 } : Object.assign({ t: t.t || '', min: +t.min || 0 }, t.box && pages[+t.page || 0] ? { img: { ref: pages[+t.page || 0], crop: t.box } } : {})),
    pages, source: Object.assign(dest, page ? { page } : {}), times: {}, notes: v.yieldText && !met ? 'Rendement écrit : ' + v.yieldText : '', temp: parseInt(v.temp) || '', version: 1, rating: 0, fav: false, archived: false, used: '' }, met ? { kind: 'methode' } : {}))); closeSheet(); go('recipe', id); };
  if (imgs.length) { toast('Compression des pages…'); Promise.all(imgs.map(i => storeImage(i.blob, 'page'))).then(finish, () => finish([])); } else finish([]);
};

/* projets */
ACT.newProject = () => {
  const D = { name: '', date: E.addDays(E.today(), 7), event: 'Anniversaire', portions: 12, budget: '', scope: 'conso', items: {}, free: [], client: '' };
  const body = () => `<label class="f"><span>Nom</span><input class="i" id="npN" placeholder="Ex. Baptême de Léa" value="${esc(D.name)}"></label>
   <div class="grid2"><label class="f"><span>Date de livraison</span><input class="i" type="date" id="npD" value="${D.date}"></label><label class="f"><span>Heure</span><input class="i" type="time" id="npT" value="12:00"></label><label class="f" style="grid-column:1/-1"><span>Événement</span><select class="i" id="npE">${['Anniversaire', 'Mariage', 'Baptême', 'Repas', 'Marché', 'Commande', 'Essai'].map(x => `<option>${x}</option>`).join('')}</select></label>
   <label class="f"><span>Personnes</span><input class="i" inputmode="numeric" id="npP" value="${D.portions}"></label><label class="f"><span>Budget (€, facultatif)</span><input class="i" inputmode="decimal" id="npB" value="${D.budget}"></label></div>
   <label class="f"><span>Recettes (le facteur s’adapte au nombre de personnes)</span></label>
   ${S.recipes.some(r => !r.archived) ? '' : '<div class="note">Aucune recette pour l’instant : tu les ajouteras depuis le projet (Mes recettes, Livres, nouvelle recette ou Idées IA).</div>'}<div class="list" ${S.recipes.some(r => !r.archived) ? '' : 'hidden'}>${S.recipes.filter(r => !r.archived && r.kind !== 'methode').map(r => `<label class="row" style="cursor:pointer"><input type="checkbox" id="np_${r.id}" data-np="${r.id}" style="width:22px;height:22px;accent-color:var(--ch)"><span class="t"><b>${esc(r.name)}</b><span>${r.portions ? r.portions + ' ' + PU(r) : q(r.yield, 'g')} · ${eur(E.knownRecipeCost(S, r.id))}</span></span></label>`).join('')}</div>
   <label class="f"><span>Sans allergène (contrôle automatique)</span><select class="i" id="npF"><option value="">Aucune restriction</option>${E.ALG.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></label>
   ${S.settings.mode === 'pro' ? `<label class="f"><span>Client (facultatif)</span><select class="i" id="npC"><option value="">—</option>${S.clients.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>` : ''}
   <button class="btn p w" style="margin-top:16px" id="npGo">Créer et calculer</button>`;
  sheet('Nouveau projet', body, { mount: b => $('#npGo', b).onclick = () => {
    const name = val('npN').trim(); if (!name) return toast('Donne un nom au projet.');
    const portions = numv('npP') || 0, sel = $$('[data-np]', b).filter(x => x.checked).map(x => x.dataset.np);
    const items = sel.map(rid => { const r = E.rec(S, rid); return { id: E.uid('it'), recipeId: rid, factor: r.portions && portions ? E.r2(portions / sel.length / r.portions * 1000) / 1000 : 1, done: false }; });
    const p = { id: E.uid('pj'), name, date: val('npD'), time: val('npT') || '12:00', event: val('npE'), portions, budget: numv('npB') || 0, budgetScope: 'conso', status: 'prévu', items, extras: [], supplies: [], tools: [], tasks: [], decor: [], notes: '', client: val('npC') || '', free: val('npF') ? [val('npF')] : [], photos: [], hue: Math.floor(Math.random() * 40) + 10, hours: 2 };
    applyPlan(p); S.projects.push(p); save(); closeSheet(); go('project', p.id, items.length ? 'synth' : 'recettes');
    if (staleRefs(p).length) setTimeout(() => ACT.priceCheck({ dataset: { id: p.id } }), 300);
  } });
};
ACT.priceCheck = el => {
  const p = P(el.dataset.id);
  sheet('Vérification des prix', () => { const rs = staleRefs(p); return rs.length ? `<p class="muted sm">Prix utilisés pour « ${esc(p.name)} ». Confirme, corrige ou change de référence.</p><div class="list">${rs.map(r => `<div class="row" style="cursor:default;flex-wrap:wrap"><span class="t"><b>${esc(ingName(r.ingId))}</b><span>${esc(r.name)} · ${esc(r.store)} · relevé ${fd(E.lastPrice(r).date)}</span></span><input class="i" style="width:96px" inputmode="decimal" id="pc_${r.id}" value="${(E.lastPrice(r).normalPrice??E.lastPrice(r).price)}"><button class="btn" style="min-height:40px" data-act="pcOk" data-id="${r.id}">Inchangé</button></div>`).join('')}</div>
   <button class="btn p w" style="margin-top:12px" data-act="pcAll" data-p="${p.id}">Tous les prix sont corrects</button><p class="xs muted">Un prix modifié devient la référence des futures estimations. Fréquence réglable dans Réglages.</p>` : '<div class="note g">Tous les prix sont confirmés.</div>'; });
};
ACT.pcOk = el => { const r = E.ref(S, el.dataset.id), v = numv('pc_' + r.id); commit('Prix confirmé', () => { if (v != null && Math.abs(v - (E.lastPrice(r).normalPrice??E.lastPrice(r).price)) > 1e-9) E.recordPrice(S, r.id, v, 'relevé', { src: 'vérification' }); else r.confirmedAt = E.today(); }); };
ACT.pcAll = el => { const p = P(el.dataset.p); commit('Prix confirmés pour aujourd’hui', () => { for (const r of staleRefs(p)) { const v = numv('pc_' + r.id); if (v != null && Math.abs(v - (E.lastPrice(r).normalPrice??E.lastPrice(r).price)) > 1e-9) E.recordPrice(S, r.id, v, 'relevé', { src: 'vérification' }); else r.confirmedAt = E.today(); } }); closeSheet(); };
ACT.editProject = el => { const p = P(el.dataset.id); sheet('Modifier le projet', () => `<label class="f"><span>Nom</span><input class="i" id="epN" value="${esc(p.name)}"></label><div class="grid2"><label class="f"><span>Livraison</span><input class="i" type="date" id="epD" value="${p.date}"></label><label class="f"><span>Heure</span><input class="i" type="time" id="epT" value="${projTime(p)}"></label><label class="f"><span>Personnes</span><input class="i" inputmode="numeric" id="epP" value="${p.portions}"></label><label class="f"><span>Budget (€)</span><input class="i" inputmode="decimal" id="epB" value="${p.budget || ''}"></label><label class="f"><span>Sans allergène</span><select class="i" id="epF"><option value="">Aucune</option>${E.ALG.map(([k, l]) => `<option value="${k}" ${(p.free || []).includes(k) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label></div><label class="f"><span>Notes</span><textarea class="i" id="epNo">${esc(p.notes)}</textarea></label><button class="btn p w" style="margin-top:12px" id="epGo">Enregistrer</button>`, { mount: b => $('#epGo', b).onclick = () => { const nd = val('epD'); commit('Projet mis à jour', () => { const shift = E.daysBetween(p.date, nd); p.name = val('epN'); p.date = nd; p.time = val('epT') || projTime(p); if (!p.planSig && p.items.length) applyPlan(p); p.portions = numv('epP') || 0; p.budget = numv('epB') || 0; p.free = val('epF') ? [val('epF')] : []; p.notes = val('epNo'); if (shift) p.tasks.forEach(t => { if (!t.auto || t.moved) t.day = E.addDays(t.day, shift); }); }); closeSheet(); } }); };
ACT.scope = el => commit('Périmètre du budget : ' + SCOPE_L[el.dataset.k], () => { P(el.dataset.id).budgetScope = el.dataset.k; }, false);
ACT.pstatus = el => commit(el.dataset.k === 'réservé' ? 'Matières réservées pour ce projet' : 'Réservation libérée', () => { P(el.dataset.id).status = el.dataset.k; });
ACT.closeP = el => ask('Terminer le projet ?', 'Les coûts sont figés. Aucune déduction supplémentaire : seules les préparations validées ont consommé du stock, et les restes restent disponibles.', 'Terminer', () => commit('Projet terminé, coûts figés', () => E.closeProject(S, P(el.dataset.id))));
ACT.cancelP = el => ask('Annuler le projet ?', 'Les réservations sont libérées. Les productions déjà réalisées restent tracées : rien n’est restauré fictivement.', 'Annuler le projet', () => commit('Projet annulé', () => E.cancelProject(S, P(el.dataset.id))), true);
ACT.dupP = el => { const o = P(el.dataset.id), p = JSON.parse(JSON.stringify(o)); p.id = E.uid('pj'); p.name = o.name + ' (copie)'; p.status = 'prévu'; p.date = E.addDays(E.today(), 14); delete p.frozen; p.items.forEach(i => { i.id = E.uid('it'); i.done = false; delete i.prodId; }); (p.decor || []).forEach(d => d.done = false); p.tasks = (p.tasks || []).filter(t => !t.auto).map(t => Object.assign(t, { done: false })); applyPlan(p); commit('Projet dupliqué avec les prix et stocks actuels', () => S.projects.push(p)); go('project', p.id); };
ACT.photoP = async el => { const fs = await pickFiles('image/*'); if (!fs[0]) return; try { toast('Compression de la photo…'); const h = await storeImage(fs[0], 'projet'); commit('Photo ajoutée (' + fmtB(S.imgs[h].size) + ')', () => { const p = P(el.dataset.id); p.photos = [h].concat(p.photos || []).slice(0, 3); }); } catch (e) { toast(e.message); } };
ACT.task = el => commit('Tâche mise à jour', () => { const t = P(el.dataset.p).tasks.find(x => x.id === el.dataset.t); t.done = !t.done; }, false);
ACT.addTask = el => { const t = val('ntT').trim(); if (!t) return toast('Décris la tâche.'); commit('Tâche ajoutée', () => P(el.dataset.id).tasks.push({ id: E.uid('tk'), day: val('ntD'), time: val('ntH') || '', t, kind: 'tâche', done: false })); };
ACT.decor = el => commit('Décor mis à jour', () => { const d = P(el.dataset.id).decor[+el.dataset.i]; d.done = !d.done; }, false);
ACT.planAll = () => sheet('Planning', () => { const all = []; for (const p of E.activeProjects(S)) for (const t of p.tasks) all.push({ p, t }); all.sort((a, b) => taskSort(a.t, b.t)); const days = [...new Set(all.map(x => x.t.day))].sort(); return days.map(d => `<div class="sec" style="margin-top:14px"><h2 style="font-size:16px">${fdd(d)}</h2><span class="muted sm">${rel(d)}</span></div><div class="list">${all.filter(x => x.t.day === d).map(x => taskRow(x.p, x.t, true)).join('')}</div>`).join('') || '<div class="empty">Aucune tâche.</div>'; });
ACT.addItem = el => { const p = P(el.dataset.id); recipePicker(rid => { const r = E.rec(S, rid); commit('Recette ajoutée au projet', () => p.items.push({ id: E.uid('it'), recipeId: rid, factor: r.portions && p.portions && !p.items.length ? E.r2(p.portions / r.portions * 1000) / 1000 : 1, done: false })); go('project', p.id, 'recettes'); }); };
ACT.addItemGo = el => { commit('Recette ajoutée au projet', () => P(el.dataset.p).items.push({ id: E.uid('it'), recipeId: el.dataset.r, factor: 1, done: false })); closeSheet(); };
ACT.rmItem = el => commit('Recette retirée', () => { const p = P(el.dataset.p); p.items = p.items.filter(i => i.id !== el.dataset.i); });
ACT.scaleItem = el => { const p = P(el.dataset.p), it = p.items.find(i => i.id === el.dataset.i); scaleSheet(it.recipeId, it.factor, f => commit('Quantités adaptées', () => { it.factor = f; })); };
ACT.scaleRecipe = el => scaleSheet(el.dataset.id, RF[el.dataset.id] || 1, f => { RF[el.dataset.id] = f; render(); });
function scaleSheet(rid, f0, done) {
  const r = E.rec(S, rid);
  sheet('Adapter · ' + r.name, () => `<div class="seg" id="scM">${[['portions', PU(r).replace(/^./, c => c.toUpperCase())], ['round', 'Cercle'], ['rect', 'Rectangle'], ['factor', 'Facteur']].map(([k, l], i) => `<button aria-pressed="${i === 0}" data-m="${k}">${l}</button>`).join('')}</div><div class="grid2" id="scF"></div><div id="scO" style="margin:14px 0"></div><button class="btn p w" id="scGo">Appliquer</button>
   <p class="xs muted">Biscuits : surface ; crèmes et mousses : volume. Un seul coefficient est appliqué à toute la recette ; ajuste les décors à la main.</p>`,
  { mount: b => {
    let m = 'portions', f = f0;
    const F = { portions: [['a', PU(r).replace(/^./, c => c.toUpperCase()) + ' de la recette', r.portions || 8], ['b', PU(r).replace(/^./, c => c.toUpperCase()) + ' voulu' + (PU(r) === 'pièces' || PU(r) === 'personnes' ? 'es' : 's'), Math.round((r.portions || 8) * f0)]], round: [['a', 'Ø d’origine (cm)', 18], ['b', 'Ø voulu (cm)', 24], ['h1', 'Hauteur d’origine (cm)', 4.5], ['h2', 'Hauteur voulue (cm)', 4.5]], rect: [['l1', 'Longueur d’origine', 40], ['w1', 'Largeur d’origine', 30], ['l2', 'Longueur voulue', 60], ['w2', 'Largeur voulue', 40]], factor: [['f', 'Facteur', f0]] };
    const calc = () => { const g = k => numv('sc_' + k); f = m === 'portions' ? (g('a') > 0 ? g('b') / g('a') : null) : m === 'round' ? (g('a') > 0 && g('h1') > 0 ? E.scale.round(g('a'), g('b'), g('h1'), g('h2')) : null) : m === 'rect' ? (g('l1') > 0 && g('w1') > 0 ? E.scale.rect(g('l1'), g('w1'), g('l2'), g('w2')) : null) : g('f');
      $('#scO', b).innerHTML = f > 0 ? `<b style="font:650 34px var(--ti)" class="num">× ${nf(f, 4)}</b> <span class="muted">${q(r.yield * f, 'g')} · ${eur(E.knownRecipeCost(S, rid, f))}</span>` : '<div class="note a">Valeurs incomplètes.</div>'; $('#scGo', b).disabled = !(f > 0); };
    const draw = () => { $('#scF', b).innerHTML = F[m].map(([k, l, v]) => `<label class="f"><span>${l}</span><input class="i" inputmode="decimal" id="sc_${k}" value="${v}"></label>`).join(''); $$('input', $('#scF', b)).forEach(i => i.oninput = calc); calc(); };
    $$('#scM button', b).forEach(x => x.onclick = () => { m = x.dataset.m; $$('#scM button', b).forEach(y => y.setAttribute('aria-pressed', y === x)); draw(); });
    $('#scGo', b).onclick = () => { closeSheet(); done(E.r2(f * 10000) / 10000); }; draw();
  } });
}
ACT.addSupply = el => sheet('Fourniture ou emballage', () => `<label class="f"><span>Nom</span><input class="i" id="suN" placeholder="Ex. boîte 30 × 30"></label><div class="grid2"><label class="f"><span>Quantité</span><input class="i" inputmode="numeric" id="suQ" value="1"></label><label class="f"><span>Prix unitaire (€)</span><input class="i" inputmode="decimal" id="suC"></label></div><button class="btn p w" style="margin-top:12px" id="suGo">Ajouter</button>`, { mount: b => $('#suGo', b).onclick = () => { const n = val('suN').trim(), c = numv('suC'); if (!n || c == null) return toast('Nom et prix requis (un prix inconnu n’est pas compté comme zéro).'); commit('Fourniture ajoutée', () => P(el.dataset.id).supplies.push({ name: n, qty: numv('suQ') || 1, cost: c })); closeSheet(); } });
ACT.rmSupply = el => commit('Fourniture retirée', () => P(el.dataset.id).supplies.splice(+el.dataset.i, 1));
ACT.projTools = el => { const p = P(el.dataset.id); sheet('Matériel du projet', () => `<div class="list">${S.tools.map(t => { const x = (p.tools || []).find(y => y.id === t.id); return `<div class="row" style="cursor:default"><span class="t"><b>${esc(t.name)}</b><span>${esc(t.dims)} · ${t.qty} possédé(s)</span></span><input class="i" style="width:76px" inputmode="numeric" id="pt_${t.id}" value="${x ? x.qty : 0}"></div>`; }).join('')}</div><button class="btn p w" style="margin-top:12px" id="ptGo">Enregistrer</button>`, { mount: b => $('#ptGo', b).onclick = () => { commit('Matériel mis à jour', () => { p.tools = S.tools.map(t => ({ id: t.id, qty: numv('pt_' + t.id) || 0 })).filter(x => x.qty > 0); }); closeSheet(); } }); };
ACT.algSheet = el => { const p = P(el.dataset.id), al = E.projectAllergens(S, p); sheet('Fiche allergènes', () => `<p class="sm muted">${esc(p.name)} · ${fdl(p.date)}</p><table class="t"><tbody>${E.ALG.map(([k, l]) => `<tr><td>${esc(l)}</td><td class="n">${al.res[k] === 'P' ? '<span class="chip r">Présent</span>' : al.res[k] === 'T' ? '<span class="chip a">Traces possibles</span>' : al.unknown.length ? '<span class="chip">Non garanti</span>' : '<span class="muted">Non déclaré</span>'}</td></tr>`).join('')}</tbody></table>${al.unknown.length ? `<div class="note a" style="margin-top:10px">Produits non documentés : ${al.unknown.map(ingName).map(esc).join(', ')}. Vérifie les emballages.</div>` : ''}<p class="xs muted">Établie à partir des fiches produits. Vérification des emballages et des pratiques du laboratoire indispensable.</p><button class="btn w" data-act="copyAlg" data-id="${p.id}">${ico('copy')} Copier</button>`); };
ACT.copyAlg = el => { const p = P(el.dataset.id), al = E.projectAllergens(S, p); copy(`Allergènes — ${p.name}\n` + E.ALG.filter(([k]) => al.res[k]).map(([k, l]) => `• ${l}${al.res[k] === 'T' ? ' (traces possibles)' : ''}`).join('\n') + (al.unknown.length ? `\nNon documenté : ${al.unknown.map(ingName).join(', ')}` : '')); };

/* devis */
function makeQuote(p) {
  const st = S.settings, n = S.quotes.length + 1, f = projFull(p), tot = Math.max(1, f.complete);
  if(!f.known || !p.items.length || st.markRate+st.prop>=1)return null;
  const weights=p.items.map(it=>E.knownRecipeCost(S,it.recipeId,it.factor));
  if(weights.some(w=>w==null))return null;
  const sum=weights.reduce((a,b)=>a+b,0);
  const lines = p.items.map((it,index) => { const r = E.rec(S, it.recipeId); const share = sum ? weights[index]/sum : 1/p.items.length; const sp = E.salePrice({ cost: (f.food + f.supplies + f.energy) * share, hours: (p.hours || 0) * share, rate: st.rate, markRate: st.markRate, prop: st.prop }); return { label: r.name + (r.portions ? ` — ${nf(r.portions * it.factor, 0)} ${PU(r)}` : ''), qty: 1, unit: sp.impossible ? 0 : Math.ceil(sp.price) }; });
  void tot;
  const x = { id: E.uid('q'), num: E.today().slice(0, 4) + '-' + String(n).padStart(3, '0'), version: 1, projectId: p.id, clientId: p.client || '', date: E.today(), validity: 30, status: 'brouillon', lines, delivery: 0, discount: 0, vat: st.vat || 0, depositRate: .3, paid: 0, payments: [], conditions: 'Acompte de 30 % à la commande, solde à la livraison. Personnalisations validées à la signature. Allergènes : fiche disponible sur demande.', locked: false };
  S.quotes.push(x); save(); return x;
}
ACT.newQuote = el => { const x = makeQuote(P(el.dataset.id)); if(!x)return toast('Vérifie les recettes, les prix et les taux du devis.'); go('quote', x.id); toast('Devis créé en brouillon'); };
ACT.quotes = () => sheet('Devis', () => `<div class="list">${S.quotes.map(x => `<button class="row" data-go="quote" data-id="${x.id}"><span class="t"><b>${esc(x.num)} · v${x.version}</b><span>${esc((P(x.projectId) || {}).name || '')} · ${esc(x.status)}</span></span><span class="v">${eur(E.quoteTotals(x).ttc)}</span></button>`).join('') || '<div class="empty">Aucun devis. Crée-le depuis un projet, onglet Devis.</div>'}</div>`);
const QX = () => S.quotes.find(x => x.id === R.id);
ACT.qAddLine = () => commit('Ligne ajoutée', () => QX().lines.push({ label: 'Prestation', qty: 1, unit: 0 }), false);
ACT.qStatus = el => commit('Devis ' + el.dataset.k, () => { QX().status = el.dataset.k; });
ACT.qAccept = () => commit('Devis accepté et figé : commande confirmée', () => { const x = QX(); E.acceptQuote(x); const p = P(x.projectId); if (p && p.status === 'prévu') p.status = 'réservé'; });
ACT.qRevise = () => { const n = E.reviseQuote(S, QX()); save(); go('quote', n.id); toast('Nouvelle version en brouillon, l’ancienne reste figée'); };
ACT.qPay = () => { const x = QX(), t = E.quoteTotals(x); sheet('Paiement reçu', () => `<div class="grid2"><label class="f"><span>Montant (€)</span><input class="i" inputmode="decimal" id="pyA" value="${E.r2(x.paid ? t.rest : t.deposit)}"></label><label class="f"><span>Moyen</span><select class="i" id="pyM"><option>Virement</option><option>Espèces</option><option>Carte</option><option>Chèque</option></select></label></div><button class="btn p w" style="margin-top:12px" id="pyGo">Enregistrer</button><p class="xs muted">Un paiement n’est pas un bénéfice : la marge se lit dans les coûts du projet.</p>`, { mount: b => $('#pyGo', b).onclick = () => { const a = numv('pyA'); if (!(a > 0)) return; commit('Paiement enregistré', () => { x.paid = E.r2((x.paid || 0) + a); (x.payments = x.payments || []).push({ date: E.today(), amount: a, mode: val('pyM') }); }); closeSheet(); } }); };
function quoteText(x) { const t = E.quoteTotals(x), c = S.clients.find(y => y.id === x.clientId); return `DEVIS ${x.num} (v${x.version}) — ${fdl(x.date)}\n${S.settings.business || S.settings.name || ''}\nClient : ${c ? c.name : '—'}\n\n` + x.lines.map(l => `${l.label} : ${nf(l.qty, 2)} × ${eur(l.unit)} = ${eur(l.qty * l.unit)}`).join('\n') + `\n\nTotal TTC : ${eur(t.ttc)}\nAcompte (${nf(x.depositRate * 100)} %) : ${eur(t.deposit)}\nReste à payer : ${eur(t.rest)}\nValable ${x.validity} jours.\n${x.conditions}`; }
ACT.qCopy = () => copy(quoteText(QX()));
ACT.qDown = async () => { const x = QX(), html = `<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><title>Devis ${esc(x.num)}</title><body style="font:15px/1.5 system-ui;max-width:720px;margin:40px auto;padding:0 20px;color:#2a1c14">${$('.qv') ? $('.qv').innerHTML.replace(/<input[^>]*value="([^"]*)"[^>]*>/g, '$1') : esc(quoteText(x))}</body></html>`; await download(`Devis ${x.num} v${x.version}.html`, html, 'Devis téléchargé (ouvre-le puis imprime en PDF)'); };
ACT.clients = () => sheet('Clients', () => `<div class="list">${S.clients.map(c => `<div class="row" style="cursor:default"><span class="t"><b>${esc(c.name)}</b><span>${esc(c.phone || '')} ${esc(c.email || '')}${c.allergies ? ' · allergies : ' + esc(c.allergies) : ''}</span></span></div>`).join('') || '<div class="empty">Aucun client.</div>'}</div>
 <div class="grid2" style="margin-top:12px"><label class="f"><span>Nom</span><input class="i" id="clN"></label><label class="f"><span>Téléphone</span><input class="i" id="clT" inputmode="tel"></label><label class="f"><span>E-mail</span><input class="i" id="clE" inputmode="email"></label><label class="f"><span>Allergies déclarées</span><input class="i" id="clA"></label></div><button class="btn p w" style="margin-top:12px" id="clGo">Ajouter</button><p class="xs muted">Collecte minimale : ne renseigne que ce qui sert aux commandes.</p>`, { mount: b => $('#clGo', b).onclick = () => { const n = val('clN').trim(); if (!n) return; commit('Client ajouté', () => S.clients.push({ id: E.uid('c'), name: n, phone: val('clT'), email: val('clE'), allergies: val('clA'), notes: '' })); } });

/* recettes */
ACT.newRecipe = () => recipeEditor(null);
ACT.goRecipes = () => go('recipes');
ACT.editRecipe = el => recipeEditor(E.rec(S, el.dataset.id));
function recipeProducts(l,k){
  if(l.type==='r')return '';
  const i=E.ing(S,l.id),refs=E.familyRefs(S,i);
  if(!refs.length&&!l.refId)return '';
  const rows=refs.map(r=>{
    const st=E.stock(S,E.productKey(r.id)),up=E.unitPrice(r);
    const label=[r.name,r.brand,r.store,q(r.size,r.unit),st>0?q(st,r.unit)+' en stock':'épuisé',up==null?'prix à compléter':eur(perKgOf(r))+perUnitLabel(i.unit)].filter(Boolean).join(' · ');
    return {r,st,label};
  }).sort((a,b)=>Number(b.st>0)-Number(a.st>0)||a.label.localeCompare(b.label,'fr'));
  return `<label class="f" style="margin:0 12px 12px;display:block;max-width:calc(100% - 24px)"><span>${esc(E.familyOf(i))} · produit pour cette recette</span>
    <select class="i" data-product="${k}" style="width:100%;min-width:0;max-width:100%">
    ${l.refId&&!refs.some(r=>r.id===l.refId)?'<option selected disabled value="">Référence indisponible · choisir</option>':''}
    <option value="" ${!l.refId?'selected':''}>${esc(l.requiredProduct?'Choisir le produit':i.name+' · stock automatique')}</option>
    ${rows.map(({r,label})=>`<option value="${esc(r.id)}" ${l.refId===r.id?'selected':''}>${esc(label)}</option>`).join('')}</select>
    <span class="xs muted" data-product-info="${k}">${esc(rows.find(x=>x.r.id===l.refId)?.label||'')}</span></label>`;
}
function chooseRecipeProduct(l,refId){
  if(!refId){delete l.refId;return;}
  const ref=E.familyRefs(S,E.ing(S,l.id)).find(r=>r.id===refId);
  if(!ref)throw Error('Ce produit est indisponible ou son unité est incompatible.');
  if(l.id!==ref.ingId){delete l.label;delete l.disp;}
  l.id=ref.ingId;l.refId=ref.id;
}
function recipeMatches(term){
  const res=new Map(),add=i=>{
    const key=E.norm(E.familyRefs(S,i).length?E.familyOf(i):i.name)+'|'+i.unit;
    if(!res.has(key)||E.norm(i.name)===E.norm(term))res.set(key,i);
  };
  E.findIng(S,term).forEach(add);
  for(const i of S.ings)if(E.match(term,E.familyOf(i)))add(i);
  for(const r of S.refs)if(!r.archived&&E.match(term,[r.brand,r.name].join(' '))){
    const i=E.ing(S,r.ingId);if(i)add(i);
  }
  return [...res.values()].slice(0,8);
}
function recipeEditor(r0) {
  const D = r0 ? JSON.parse(JSON.stringify(r0)) : { id: E.uid('rc'), name: '', cat: 'Gâteaux', base: false, yield: 0, portions: 8, lines: [], steps: [], times: {}, notes: '', version: 1, rating: 0, fav: false, archived: false, used: '', source: Object.assign({}, DEST) };
  const body = () => `<label class="f"><span>Nom</span><input class="i" id="reN" value="${esc(D.name)}"></label>
   <div class="grid2"><label class="f"><span>Catégorie</span><input class="i" id="reC" value="${esc(D.cat)}" list="cats"><datalist id="cats">${[...new Set(S.recipes.map(r => r.cat))].map(c => `<option value="${esc(c)}">`).join('')}</datalist></label><label class="f"><span>Préparation de base</span><select class="i" id="reB"><option value="0">Non</option><option value="1" ${D.base ? 'selected' : ''}>Oui, réutilisable</option></select></label>
   <label class="f"><span>Rangement</span><select class="i" id="reSrc">${destOptions(srcOf(D))}</select></label><label class="f"><span>Page du livre</span><input class="i" id="rePg" value="${esc(srcOf(D).page || '')}" placeholder="facultatif"></label>
   <label class="f"><span>Quantité produite</span><span style="display:flex;gap:6px"><input class="i" inputmode="numeric" id="reP" value="${D.portions || ''}" style="flex:1;min-width:0"><select class="i" id="rePu" style="width:auto">${['parts', 'pièces', 'personnes'].map(u => `<option ${PU(D) === u ? 'selected' : ''}>${u}</option>`).join('')}</select></span></label><label class="f"><span>Rendement (g)</span><input class="i" inputmode="decimal" id="reY" value="${D.yield || ''}" placeholder="calculé si vide"></label><label class="f"><span>Pertes de fabrication (%)</span><input class="i" inputmode="decimal" id="reLo" value="${D.loss || ''}" placeholder="0"></label></div>
   <label class="f"><span>Ingrédients et sous-recettes</span></label>
   <div class="list" id="reL">${D.lines.map((l, i) => `<div class="row" style="cursor:default"><span class="t"><b>${esc(l.type === 'r' ? recName(l.id) : E.familyRefs(S,E.ing(S,l.id)).length?E.familyOf(E.ing(S,l.id)):ingName(l.id))}</b><span>${l.type === 'r' ? 'sous-recette' : E.ing(S, l.id).ind ? 'colorant' : esc(U[E.ing(S, l.id).unit])}</span></span>${l.type !== 'r' && E.ing(S, l.id).ind ? '<span class="sm muted" style="width:96px;text-align:right">quelques gouttes</span>' : `<input class="i" style="width:96px" inputmode="decimal" value="${l.qty}" data-rl="${i}" id="rl${i}">`}<button class="ib" data-rlx="${i}" aria-label="Retirer">${ico('trash')}</button></div>${recipeProducts(l,i)}`).join('') || '<div class="empty sm">Tape « sucre », « choco »… ci-dessous.</div>'}</div>
   <div style="position:relative"><input class="i" id="reQ" placeholder="Ajouter : sucre, beurre, génoise…" autocomplete="off" style="margin-top:8px"><div id="reS" class="list" style="position:absolute;left:0;right:0;z-index:3;display:none"></div></div>
   <label class="f"><span>Étapes (une par ligne, « 12 min » détecté pour les minuteurs)</span><textarea class="i" id="reSt">${esc(D.steps.map(s => s.t + (s.min ? ' (' + s.min + ' min)' : '')).join('\n'))}</textarea></label>
   <label class="f"><span>Notes</span><textarea class="i" id="reNo">${esc(D.notes)}</textarea></label>
   <div class="grid2" style="margin-top:4px"><label class="f"><span>Température (°C)</span><input class="i" inputmode="numeric" id="reT" value="${D.temp || ''}"></label><label class="f"><span>Dimensions / moule</span><input class="i" id="reD" value="${esc(D.dims || '')}"></label></div>
   <button class="btn p w" style="margin-top:14px" id="reGo">${r0 ? 'Enregistrer' : 'Créer la recette'}</button>`;
  const keep = () => { D.name = val('reN'); D.cat = val('reC'); D.base = val('reB') === '1'; D.portions = numv('reP') || 0; D.pu = val('rePu') || 'parts'; D.yield = numv('reY') || 0; D.loss = Math.min(90, Math.max(0, numv('reLo') || 0)); D.notes = val('reNo'); D.temp = numv('reT') || ''; D.dims = val('reD'); const oldSteps = D.steps || []; D.steps = val('reSt').split('\n').map(s => s.trim()).filter(Boolean).map((s, i) => { const m = s.match(/\((\d+) ?min\)$/) || s.match(/(\d+) ?min/); const t = s.replace(/\s*\(\d+ ?min\)$/, ''); const prev = oldSteps.find(o => o.t === t) || oldSteps[i]; return Object.assign({ t, min: m ? +m[1] : 0 }, prev && prev.img ? { img: prev.img } : {}, prev && prev.ded && prev.t === t ? { ded: true } : {}); }); const sv = val('reSrc'); if (sv && sv !== 'newbook') D.source = Object.assign(parseDest(sv), val('rePg').trim() ? { page: val('rePg').trim() } : {}); D.lines.forEach((l, i) => { const v = numv('rl' + i); if (v != null) { if (Math.abs(v - l.qty) > 1e-9) { delete l.disp; if (v > 0) { delete l.qs; delete l.unk; } } l.qty = v; } }); };
  sheet(r0 ? 'Modifier la recette' : 'Nouvelle recette', body, { mount: b => {
    $$('[data-product]',b).forEach(x=>x.onchange=()=>{
      const k=+x.dataset.product,l=D.lines[k];
      try{chooseRecipeProduct(l,x.value);}catch(e){x.value=l.refId||'';return toast(e.message);}
      const info=$('[data-product-info="'+k+'"]',b);
      if(info)info.textContent=x.value?x.options[x.selectedIndex].text:'';
    });
    const qi = $('#reQ', b), box = $('#reS', b), srcSel = $('#reSrc', b); srcSel.onchange = () => { if (srcSel.value === 'newbook') { keep(); bookEditor(null, id => { D.source = { type: 'livre', bookId: id }; refreshSheet(); }); } };
    qi.oninput = () => { const t = qi.value.trim(); if (!t) { box.style.display = 'none'; return; }
      const ings = recipeMatches(t), recs = S.recipes.filter(r => r.base && r.id !== D.id && E.match(t, r.name)).slice(0, 3);
      box.innerHTML = ings.map(i => { const refs=E.familyRefs(S,i);return `<button class="row" data-add="i:${esc(i.id)}"><span class="t"><b>${esc(refs.length?E.familyOf(i):i.name)}</b><span>${refs.length?refs.length+' produit(s) · choisir dans la recette':esc(U[i.unit])}</span></span></button>`; }).join('') + recs.map(r => `<button class="row" data-add="r:${r.id}"><span class="t"><b>${esc(r.name)}</b><span>Sous-recette · ${q(r.yield, 'g')}</span></span></button>`).join('') + (ings.some(i => E.norm(i.name) === E.norm(t)||E.norm(E.familyOf(i))===E.norm(t)) ? '' : `<button class="row" data-add="new:${esc(t)}"><span class="av">${ico('plus')}</span><span class="t"><b>Créer « ${esc(t)} »</b><span>Nouveau produit, prix à renseigner plus tard</span></span></button>`);
      box.style.display = 'block'; };
    box.onclick = e => { const x = e.target.closest('[data-add]'); if (!x) return; let [t, id] = x.dataset.add.split(/:(.*)/); if (t === 'new') { id = ensureIng(id, 'g').id; t = 'i'; save(); } if (t === 'r' && E.wouldCycle(S, D.id, id)) return toast('Impossible : cela créerait une boucle de sous-recettes.'); keep(); D.lines.push(t !== 'r' && E.ing(S, id).ind ? { type: 'i', id, qty: 0, qs: true, note: 'quelques gouttes' } : { type: t === 'r' ? 'r' : 'i', id, qty: t === 'r' ? E.rec(S, id).yield : (E.ing(S, id).unit === 'pc' ? 1 : 100) });
      const l=D.lines[D.lines.length-1];
      if(t==='i'){
        const refs=E.familyRefs(S,E.ing(S,id));
        if(refs.length===1&&refs[0].ingId===id)chooseRecipeProduct(l,refs[0].id);
        else if(refs.length)l.requiredProduct=true;
      }
      refreshSheet(); };
    $$('[data-rlx]', b).forEach(x => x.onclick = () => { keep(); D.lines.splice(+x.dataset.rlx, 1); refreshSheet(); });
    $('#reGo', b).onclick = () => { keep(); if (!D.name.trim()) return toast('Donne un nom.'); if (!D.lines.length) return toast('Ajoute au moins un ingrédient.');
      for(const l of D.lines)if(l.type!=='r'){
        if((l.requiredProduct&&!l.refId)||(l.refId&&!E.familyRefs(S,E.ing(S,l.id)).some(r=>r.id===l.refId)))return toast('Choisis le produit pour '+ingName(l.id));
      }
      D.lines.forEach(l=>delete l.requiredProduct);
      if (!D.yield) D.yield = E.r2(D.lines.reduce((a, l) => { if (l.type === 'r') return a + l.qty; const i = E.ing(S, l.id); return a + (i.unit === 'pc' ? l.qty * (i.pieceW || 0) : l.qty * (i.density || 1)); }, 0));
      commit(r0 ? 'Recette enregistrée' : 'Recette créée', () => { if (r0) Object.assign(r0, D); else S.recipes.push(D); }); closeSheet(); go('recipe', D.id); };
  } });
}
ACT.rf = el => { RF[el.dataset.id] = +el.dataset.f; if (el.dataset.open) go('recipe', el.dataset.id); else render(); };
ACT.favR = el => commit('Favoris mis à jour', () => { const r = E.rec(S, el.dataset.id); r.fav = !r.fav; }, false);
ACT.archR = el => ask('Archiver la recette ?', 'Elle disparaît du livre mais reste utilisable dans les projets existants.', 'Archiver', () => { commit('Recette archivée', () => { E.rec(S, el.dataset.id).archived = true; }); go('recipes'); });
ACT.versionR = el => { const o = E.rec(S, el.dataset.id), r = JSON.parse(JSON.stringify(o)); r.id = E.uid('rc'); r.version = (o.version || 1) + 1; r.name = o.name.replace(/ · v\d+$/, '') + ' · v' + r.version; r.parent = o.id; r.used = ''; commit('Nouvelle version : l’originale reste intacte', () => S.recipes.push(r)); go('recipe', r.id); };
ACT.photoR = async el => { const fs = await pickFiles('image/*'); if (!fs[0]) return; try { toast('Compression de la photo…'); const h = await storeImage(fs[0], 'recette'); commit('Photo ajoutée (' + fmtB(S.imgs[h].size) + ')', () => { E.rec(S, el.dataset.id).photo = h; }); } catch (e) { toast(e.message); } };
ACT.sheetR = el => { const r = E.rec(S, el.dataset.id), f = RF[r.id] || 1, c = E.recipeCost(S, r.id, f), al = E.recipeAllergens(S, r.id);
  const txt = `FICHE TECHNIQUE — ${r.name} (v${r.version})\nRendement : ${q(r.yield * f, 'g')}${r.portions ? ' · ' + nf(r.portions * f, 1) + ' ' + PU(r) : ''}${r.temp ? ' · ' + r.temp + ' °C' : ''}\n\nIngrédients :\n` + r.lines.map(l => `• ${l.type === 'r' ? recName(l.id) : ingName(l.id)} : ${q(l.qty * f, l.type === 'r' ? 'g' : E.ing(S, l.id).unit)}`).join('\n') + `\n\nÉtapes :\n${(r.steps || []).map((s, i) => `${i + 1}. ${s.t}`).join('\n')}\n\nAllergènes : ${Object.keys(al.res).map(k => E.ALG.find(a => a[0] === k)[1] + (al.res[k] === 'T' ? ' (traces)' : '')).join(', ') || 'aucun déclaré'}${al.unknown.length ? ' · non documenté : ' + al.unknown.map(ingName).join(', ') : ''}\nCoût matières : ${eur(c.total)}`;
  sheet('Fiche technique', () => `<pre style="white-space:pre-wrap;font:14px/1.5 Inter,system-ui;background:var(--fl2);padding:14px;border-radius:14px">${esc(txt)}</pre><div class="btns"><button class="btn" id="ftC">${ico('copy')} Copier</button><button class="btn" id="ftD">${ico('down')} Télécharger</button></div>`, { mount: b => { $('#ftC', b).onclick = () => copy(txt); $('#ftD', b).onclick = () => download(`Fiche ${r.name}.txt`, txt, 'Fiche téléchargée'); } }); };
ACT.toProject = el => { const rid = el.dataset.id, f = +(el.dataset.f || RF[rid] || 1); sheet('Ajouter à un projet', () => `<div class="list">${E.activeProjects(S).map(p => `<button class="row" data-act="toProjectGo" data-p="${p.id}" data-r="${rid}" data-f="${f}"><span class="t"><b>${esc(p.name)}</b><span>${fdd(p.date)}</span></span></button>`).join('') || '<div class="empty">Aucun projet actif.</div>'}</div>`); };
ACT.toProjectGo = el => { commit('Ajouté au projet', () => P(el.dataset.p).items.push({ id: E.uid('it'), recipeId: el.dataset.r, factor: +el.dataset.f, done: false })); closeSheet(); go('project', el.dataset.p, 'recettes'); };

/* stocks */
/* Promotions limitées aux paquets sélectionnés */
function offerFields(mode,previous={}){
  const lot=mode==='lot';
  return `<details id="offerBox" data-mode="${mode}" style="margin:12px 0" ${lot||previous.kind?'open':''}>
    <summary class="btn" style="cursor:pointer">Promo · ${lot?'ce lot':'cet achat'}</summary>
    <label class="f">Type de remise<select class="i" id="ofKind">
      ${lot?'':'<option value="">Aucune remise</option>'}
      <option value="pair">2ᵉ à −60 % · même référence</option>
      ${lot?'':'<option value="mixed">2ᵉ à −60 % · autre référence</option>'}
      <option value="single" ${lot?'selected':''}>2ᵉ seul à −60 % · premier déjà compté</option>
      <option value="percent">Autre pourcentage ou nombre de paquets</option>
      <option value="amount">Remise exacte du ticket (€)</option>
    </select></label>
    <div id="ofDetails"></div><div class="note g" id="ofResult" aria-live="polite" style="margin-top:8px"></div>
  </details>`;
}
function offerInputs(previous={}){
  const box=$('#offerBox');if(!box)return;
  if(previous.kind)$('#ofKind').value=previous.kind;
  const kind=val('ofKind'),mode=box.dataset.mode;
  const refId=mode==='by'?val('byR'):mode==='pd'?matchRef(PH.res)?.id:'';
  const options=kind==='mixed'?S.refs.filter(r=>!r.archived&&r.id!==refId&&r.id!=='r_eau').sort(byFr):[];
  $('#ofDetails').innerHTML=kind==='mixed'?`<p class="sm">Saisis un premier paquet au prix normal. Sélectionne ici le deuxième, celui remisé sur le ticket. Les deux entreront en stock.</p>
    <label class="f">Deuxième produit à −60 %<select class="i" id="ofRef"><option value="">Choisir…</option>${options.map(r=>`<option value="${esc(r.id)}" ${r.id===previous.refId?'selected':''}>${esc([r.name,r.brand,r.store].filter(Boolean).join(' · '))} · ${q(r.size,r.unit)}</option>`).join('')}</select></label>
    <label class="f">Prix normal du deuxième (€)<input class="i" inputmode="decimal" id="ofPrice" value="${esc(previous.price??'')}"></label>
    <div class="grid2"><label class="f">Date limite<input class="i" type="date" id="ofDlc" value="${esc(previous.dlc||'')}"></label><label class="f">Lot du deuxième<input class="i" id="ofLot" value="${esc(previous.lotNo||'')}"></label></div>`:
    kind==='single'?'<p class="sm">Un seul paquet remisé. Le premier a déjà été enregistré à part.</p>':
    kind==='pair'?'<p class="sm">Indique le nombre total de paquets. Une réduction par paire complète.</p>':
    kind?`<div class="grid2"><label class="f">Paquets remisés<input class="i" inputmode="numeric" id="ofCount" value="${esc(previous.count??1)}"></label>
    <label class="f">${kind==='amount'?'Remise totale (€)':'Remise (%)'}<input class="i" inputmode="decimal" id="ofValue" value="${esc(kind==='amount'?previous.amount??'':previous.rate??60)}"></label></div>`:'';
  offerPreview();
}
function readOffer(){
  const kind=val('ofKind');if(!kind)return null;
  const num=id=>/^\d+(?:[.,]\d{1,2})?$/.test(val(id).trim())?numv(id):null;
  if(kind==='single')return {kind,count:1,rate:60};
  if(kind==='mixed')return {kind,refId:val('ofRef'),price:num('ofPrice'),dlc:val('ofDlc'),lotNo:val('ofLot').trim()};
  return {kind,count:Number(val('ofCount')),rate:num('ofValue'),amount:num('ofValue')};
}
function offerPreview(){
  const box=$('#offerBox');if(!box)return;
  const mode=box.dataset.mode,deal=readOffer(),out=$('#ofResult');
  const price=numv(mode==='by'?'byU':mode==='pd'?'pdP':'lotPrice');
  const packs=Number(val(mode==='by'?'byP':mode==='pd'?'pdX':'lotPacks'));
  if(mode==='by'){
    $('#byT').readOnly=!!deal;$('#byReset').disabled=!!deal;
    $('#byI').hidden=!!deal;
  }
  if(mode==='pd')$('#pdXc').hidden=!!deal;
  const summary=box.querySelector('summary');
  summary.textContent=deal?'Promo · remise sélectionnée':'Promo · cet achat';
  out.hidden=!deal;if(!deal)return;
  try{
    if(!(price>0))throw Error('Indique le prix avant remise.');
    if(mode==='by'&&Number(val('byF')))throw Error('Enregistre les paquets offerts séparément.');
    const mixed=deal.kind==='mixed';
    if(mixed&&(!deal.refId||packs!==1))throw Error('Choisis le deuxième produit et indique 1 paquet pour le premier.');
    const quote=mixed?E.offerQuote(deal.price,1,{kind:'percent',rate:60,count:1}):E.offerQuote(price,packs,deal);
    const total=mixed?E.r2(price+quote.total):quote.total;
    if(mode==='by')$('#byT').value=frNum(total);
    summary.textContent='Promo · '+quote.label+' sur '+quote.count+' paquet(s)';
    out.className='note g';
    out.innerHTML=`${mixed?'Premier au prix normal · '+eur(price)+'<br>'+esc(E.ref(S,deal.refId)?.name)+' · ':packs>quote.count?(packs-quote.count)+' au prix normal · '+eur((packs-quote.count)*price)+'<br>':''}${quote.count} paquet(s) remisé(s) · ${eur(quote.net)}<br>Économie ${eur(quote.discount)} · <b>Total ${eur(total)}</b><br><span class="xs">Vérifie le ticket. Saisis les prix avant remise.</span>`;
  }catch(e){if(mode==='by')$('#byT').value='';out.className='note a';out.textContent=e.message;}
}
document.addEventListener('change',e=>{
  if(!$('#offerBox'))return;
  if(e.target.id==='ofKind'){
    if($('#byT')){$('#byT').dataset.touched='';$('#byU').oninput();}
    offerInputs();
  }
  if(e.target.id==='ofRef'){
    const lp=E.lastPrice(E.ref(S,val('ofRef')));
    $('#ofPrice').value=lp?frNum(lp.normalPrice??lp.price):'';
    $('#ofLot').value='';$('#ofDlc').value='';offerPreview();
  }
});
document.addEventListener('input',e=>{
  if($('#offerBox')&&['ofCount','ofValue','ofPrice','pdX','pdP','lotPrice'].includes(e.target.id))offerPreview();
});
ACT.lotOffer=el=>{
  const id=el.dataset.id,l=S.lots.find(x=>x.id===id);
  let info;try{info=E.offerInfo(S,l);}catch(e){return toast(e.message);}
  const {ref,packs,old,link,normal}=info;
  const before=JSON.stringify([l.paidTotal,l.unitCost,l.qty,l.init,l.offer,link?.p.total]);
  sheet('Promo sur ce lot',()=>`<b>${esc(ref.name)}</b><p>${fd(l.date)} · ${packs} paquet(s) · ${eur(old)}${l.lotNo?' · lot '+esc(l.lotNo):''}${l.dlc?' · date limite '+fd(l.dlc):''}</p>
   <p class="sm">Pour deux chocolats différents, ouvre uniquement le lot du chocolat remisé. Le premier reste au prix normal.</p>
   <input type="hidden" id="lotPacks" value="${packs}">
   <label class="f">Prix habituel par paquet (€)<input id="lotPrice" class="i" inputmode="decimal" value="${frNum(normal)}"></label>
   ${offerFields('lot')}
   <p class="note a">${link?'Le total de cet achat sera corrigé.':'Achat non identifié avec certitude. Seul le coût du lot sera corrigé.'} Vérifie que le ticket n’inclut pas déjà la remise. Les coûts des fabrications concernées seront recalculés.</p>
   <button class="btn p w" id="saveOffer">${l.offer?'Modifier la remise':'Appliquer à ce lot'}</button>
   ${l.offer?'<button class="btn w" id="eraseOffer">Retirer la promo</button>':''}`,
   {mount:b=>{
      const prev=l.offer;offerInputs(prev?{kind:'amount',count:packs,amount:prev.discount}:{});
      const apply=erase=>{
        const current=S.lots.find(x=>x.id===id);
        if(!current||JSON.stringify([current.paidTotal,current.unitCost,current.qty,current.init,current.offer,link?.p.total])!==before)return toast('Lot modifié. Rouvre la fiche.');
        if(erase&&!confirm('Remettre seulement ce lot à son prix habituel ?'))return;
        if(!erase){
          const deal=readOffer();let quote;
          try{quote=E.offerQuote(numv('lotPrice'),packs,deal);}catch(e){return toast(e.message);}
          if(!confirm(ref.name+' · '+fd(l.date)+'\n'+eur(old)+' → '+eur(quote.total)+' pour '+packs+' paquet(s).\n'+(link?'Total de l’achat après correction · '+eur(E.r2(link.p.total+quote.total-old)):'Aucun ticket associé avec certitude. Seul le lot sera corrigé.')+'\nConfirmer ?'))return;
        }
        if(commit('Prix du lot mis à jour',()=>E.correctOffer(S,id,numv('lotPrice'),erase?null:readOffer())))closeSheet();
      };
      $('#saveOffer',b).onclick=()=>apply(false);
      if($('#eraseOffer',b))$('#eraseOffer',b).onclick=()=>apply(true);
   }});
};
function buySheet(refId, packs, price, after) {
  if (!S.refs.some(r => !r.archived)) return sheet('Enregistrer un achat', () => `<p class="muted">Aucun produit enregistré. Crée-le d’abord : il sera ensuite proposé à chaque achat.</p><div class="btns"><button class="btn p" data-act="newIng">Saisie rapide</button><button class="btn" data-act="photo">Photo</button><button class="btn" data-act="ticket">Ticket</button></div>`);
  sheet('Enregistrer un achat', () => `<label class="f"><span>Référence</span><select class="i" id="byR">${S.refs.filter(r => !r.archived && r.id !== 'r_eau').sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' })).map(r => `<option value="${r.id}" ${r.id === refId ? 'selected' : ''}>${esc(r.name)}${r.store ? ' · ' + esc(r.store) : ''}</option>`).join('')}</select></label>
   <div class="f"><span>Quantité achetée</span>${qtyStepper('byP', packs || 1)}</div>
   <div class="grid2"><label class="f"><span>Prix d’un paquet (€)</span><input class="i" inputmode="decimal" id="byU" value=""></label><label class="f"><span>Total payé (€)</span><input class="i" inputmode="decimal" id="byT" value=""></label>
   <label class="f"><span>Paquets offerts en plus</span><input class="i" inputmode="numeric" id="byF" value="0"></label><label class="f"><span>Date</span><input class="i" type="date" id="byD" value="${E.today()}"></label>
   <label class="f"><span>Date limite (facultatif)</span><input class="i" type="date" id="byL"></label><label class="f"><span>N° de lot fournisseur</span><input class="i" id="byN" placeholder="facultatif"></label><label class="f" style="grid-column:1/-1"><span>Emplacement</span><select class="i" id="byE">${['Placard', 'Réserve', 'Réfrigérateur', 'Congélateur', 'Laboratoire'].map(x => `<option>${x}</option>`).join('')}</select></label></div>
   ${offerFields('by')}
   <div id="byI"  class="note g" style="margin-top:10px"></div><button class="btn s w" style="margin-top:12px" id="byGo">Ajouter au stock</button>`,
  { mount: b => {
    const T = $('#byT', b), U = $('#byU', b);
    const setU = () => { const lp = E.lastPrice(E.ref(S, val('byR'))); if (!U.dataset.touched) U.value = price != null && val('byR') === refId ? frNum(price) : lp ? frNum(lp.normalPrice ?? lp.price) : ''; };
    const upd = () => {
      const r = E.ref(S, val('byR')), lp = E.lastPrice(r), p = Number(val('byP')), u = numv('byU'), off = Number(val('byF'));
      if (!T.dataset.touched) T.value = u != null ? frNum(E.r2(u * p)) : '';
      const t = numv('byT'), qn = (p + off) * r.size, per = perUnitLabel(r.unit);
      $('#byI', b).innerHTML = `<b>${p + off} × ${q(r.size, r.unit)} = ${q(qn, r.unit)}</b> entrent en stock${off ? ` (dont ${off} offert${off > 1 ? 's' : ''})` : ''}.<br>${u != null && !T.dataset.touched ? `${p} × ${eur(u)} = <b>${eur(E.r2(u * p))}</b>` : t != null ? `Total manuel fixe <b>${eur(t)}</b>` : 'Indique le prix.'}${t != null && qn ? ` · coût réel ${eur(t / qn * (r.unit === 'pc' ? 1 : 1000))}${per}` : ''}${lp ? `<br><span class="xs muted">Dernier prix ${eur(lp.price)} le ${fd(lp.date)}</span>` : ''}`;
      offerPreview();
    };
    T.insertAdjacentHTML('afterend','<button type="button" class="btn" id="byReset">Recalculer le total</button>'); $('#byReset',b).onclick=()=>{T.dataset.touched='';upd()};
    T.oninput = e => { e.target.dataset.touched = e.target.value.trim() ? 1 : ''; upd(); };
    U.oninput = e => { e.target.dataset.touched = 1; T.dataset.touched = ''; upd(); };
    $('#byR', b).onchange = () => { $('#ofKind').value='';offerInputs(); $('#byL').value='';$('#byN').value='';U.dataset.touched = ''; T.dataset.touched = ''; setU(); upd(); };
    ['byP', 'byF'].forEach(i => $('#' + i, b).oninput = upd);
    stepperWire(b, 'byP', upd); setU(); upd();offerInputs();
    $('#byGo', b).onclick = () => { const t = numv('byT'), p = Number(val('byP')), off = Number(val('byF')); if((!T.dataset.touched&&!/^\d+(?:[.,]\d+)?$/.test(val('byU').trim()))||!val('byD')||!Number.isSafeInteger(p)||p<1||!Number.isSafeInteger(off)||off<0||!/^\d+(?:[.,]\d{1,2})?$/.test(val('byT').trim())||t<0)return toast('Vérifie la date, les paquets entiers et le total payé.'); if (t == null) return toast('Indique le prix d’un paquet ou le total payé.');
      if(commit('Achat enregistré, stock mis à jour', () => { const ref = E.ref(S, val('byR')); E.offerBuy(S,ref.id,{packs:p,free:off,price:numv('byU'),deal:readOffer(),total:t,date:val('byD'),dlc:val('byL'),loc:val('byE'),store:ref.store,lotNo:val('byN').trim()}); after && after(); })) closeSheet(); };
  } });
}
/* quantité avec − et + (au moins 1) */
const frNum = v => (Math.round(+v * 100) / 100).toFixed(2).replace('.', ',');
function qtyStepper(id, v) { return `<div class="qstep"><button type="button" class="ib" data-step="-1" data-for="${id}" aria-label="Un de moins">−</button><input class="i" inputmode="numeric" id="${id}" value="${v}" aria-label="Quantité"><button type="button" class="ib" data-step="1" data-for="${id}" aria-label="Un de plus">+</button></div>`; }
function stepperWire(b, id, fn) { $$(`[data-for="${id}"]`, b).forEach(x => x.onclick = () => { const i = $('#' + id, b); i.value = Math.max(1, Math.round(numv(id) || 1) + +x.dataset.step); fn && fn(); }); }
ACT.buy = el => buySheet(el && el.dataset && el.dataset.id, el && el.dataset && +el.dataset.packs);
ACT.consumeQuick = el => { const id0 = el && el.dataset && el.dataset.id;
 const options=E.stockIndex(S).items.filter(i=>E.stock(S,i.id)>0);
 if(!options.length || (id0&&!options.some(i=>i.id===id0)))return toast('Aucun stock disponible à déduire.');
 sheet('Déclarer une consommation', () => `<label class="f"><span>Produit</span><select class="i" id="csI">${options.map(i => `<option value="${i.id}" ${i.id === id0 ? 'selected' : ''}>${esc(i.name)} · ${q(E.stock(S, i.id), i.unit)}</option>`).join('')}</select></label><div class="grid2"><label class="f"><span>Quantité</span><input class="i" inputmode="decimal" id="csQ" placeholder="en g, ml ou pièces"></label><label class="f"><span>Motif</span><select class="i" id="csT"><option value="utilisation perso">Utilisation personnelle</option><option value="perte">Perte</option><option value="péremption">Péremption</option><option value="essai">Essai technique</option></select></label></div><button class="btn p w" style="margin-top:12px" id="csGo">Déduire du stock</button>`, { mount: b => $('#csGo', b).onclick = () => { const qn = numv('csQ'); if (!(qn > 0)) return; if(qn>E.stock(S,val('csI')))return toast('Stock insuffisant. Vérifie la quantité.'); commit('Consommation enregistrée', () => { const c = E.consume(S, val('csI'), qn, { type: val('csT') }); if (c.short) setTimeout(() => toast('Stock insuffisant : manque ' + q(c.short, E.ing(S, val('csI')).unit) + ' signalé'), 600); }); closeSheet(); } }); };
ACT.weigh = el => { const i = E.ing(S, el.dataset.id); sheet('Peser le reste · ' + i.name, () => `<p class="muted sm">Stock théorique : ${q(E.stock(S, i.id), i.unit)}.</p><label class="f"><span>Quantité réellement présente (${i.unit})</span><input class="i" inputmode="decimal" id="wgQ"></label><label class="f">Date limite si ajout de stock<input type="date" class="i" id="wgD"></label><button class="btn p w" style="margin-top:12px" id="wgGo">Corriger</button>`, { mount: b => $('#wgGo', b).onclick = () => { const v = numv('wgQ'); if (v == null || v < 0) return; commit('Stock corrigé (mouvement tracé)', () => E.correct(S, i.id, v, 'pesée',val('wgD'))) && closeSheet(); } }); };
ACT.finished = el => commit('Produit terminé : stock à zéro', () => E.correct(S, el.dataset.id, 0, 'produit terminé'));
ACT.lot = el => { const l = S.lots.find(x => x.id === el.dataset.id), i = E.ing(S, l.ingId); sheet('Lot · ' + i.name, () => `<table class="t"><tbody><tr><td>Reste</td><td class="n">${q(l.qty, i.unit)} / ${q(l.init, i.unit)}</td></tr><tr><td>Coût du lot</td><td class="n">${l.unitCost == null ? 'inconnu' : eur(l.unitCost * (i.unit === 'pc' ? 1 : 1000)) + perUnitLabel(i.unit)}</td></tr><tr><td>Acheté</td><td class="n">${fd(l.date)}</td></tr><tr><td>Ouvert</td><td class="n">${l.opened ? fd(l.opened) : '—'}</td></tr><tr><td>Date limite</td><td class="n">${l.dlc ? fd(l.dlc) : 'non renseignée'}</td></tr><tr><td>Référence</td><td class="n">${esc((E.ref(S, l.refId) || {}).name || '—')}</td></tr></tbody></table>${(() => { const used = S.productions.filter(p => (p.taken || []).some(t => t.lotId === l.id)); return used.length ? `<p class="sm" style="margin:10px 0 0">Utilisé dans : ${used.map(p => `<button class="lnk" data-act="prod" data-id="${p.id}">${esc(p.label || recName(p.recipeId))} (${fd(p.date)})</button>`).join(' · ')}</p>` : ''; })()}
  <div class="grid2"><label class="f"><span>Peser ce lot (${i.unit})</span><input class="i" inputmode="decimal" id="ltQ" value="${E.r2(l.qty)}"></label><label class="f"><span>Emplacement</span><select class="i" id="ltL">${['Placard', 'Réserve', 'Réfrigérateur', 'Congélateur', 'Laboratoire'].map(x => `<option ${x === l.loc ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label class="f"><span>Date limite</span><input class="i" type="date" id="ltD" value="${l.dlc}"></label><label class="f"><span>N° de lot fournisseur</span><input class="i" id="ltN" value="${esc(l.lotNo || '')}"></label></div>
  <div class="btns" style="margin-top:12px"><button class="btn p" id="ltGo">Enregistrer</button><button class="btn" id="ltO">${l.opened ? 'Déjà ouvert' : 'Ouvrir le paquet'}</button><button class="btn" data-act="lotOffer" data-id="${l.id}">${l.offer?'Promo · '+esc(l.offer.label):'Promo'}</button><button class="btn" data-act="lotCost" data-id="${l.id}">${l.unitCost == null ? 'Renseigner le coût' : 'Corriger le coût'}</button><button class="btn d" id="ltP">Perte / jeté</button></div><p class="xs muted">Seul ce lot est modifié. Chaque correction crée un mouvement tracé.</p>`,
  { mount: b => { $('#ltGo', b).onclick = () => commit('Lot mis à jour', () => { const nq = numv('ltQ'); if (nq != null && Math.abs(nq - l.qty) > 1e-9) { E.move(S, { type: 'correction', ingId: l.ingId, qty: nq - l.qty, note: 'pesée du lot' }); l.qty = Math.max(0, nq); } if (val('ltL') !== l.loc) E.transfer(S, l.id, val('ltL')); E.checkExpiry(val('ltD'),l.date);l.dlc = val('ltD'); l.lotNo = val('ltN').trim(); }) && closeSheet();
    $('#ltO', b).onclick = () => { if (!l.opened) commit('Paquet ouvert', () => { l.opened = E.today(); }); };
    $('#ltP', b).onclick = () => commit('Perte enregistrée', () => { E.move(S, { type: 'perte', ingId: l.ingId, qty: -l.qty, cost: l.qty * (l.unitCost || 0) }); l.qty = 0; }) && closeSheet(); } }); };
ACT.prep = el => { const p = S.preps.find(x => x.id === el.dataset.id); sheet(recName(p.recipeId), () => `<table class="t"><tbody><tr><td>Quantité</td><td class="n">${q(p.qty, 'g')} / ${q(p.init, 'g')}</td></tr><tr><td>Coût restant</td><td class="n">${eur(p.qty * p.unitCost)}</td></tr><tr><td>Fabriqué</td><td class="n">${fd(p.date)}</td></tr><tr><td>Limite renseignée</td><td class="n">${p.dlc ? fd(p.dlc) : '—'}</td></tr></tbody></table>
 <div class="grid2"><label class="f"><span>Utilisé (g)</span><input class="i" inputmode="decimal" id="ppQ"></label><label class="f"><span>Emplacement</span><select class="i" id="ppL">${['Réfrigérateur', 'Congélateur', 'Laboratoire'].map(x => `<option ${x === p.loc ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
 <div class="btns" style="margin-top:12px"><button class="btn p" id="ppGo">Enregistrer</button><button class="btn" data-act="labelP" data-id="${p.id}">Étiquette</button><button class="btn d" id="ppX">Jeter</button></div><p class="xs muted">Utiliser une préparation ne redéduit pas ses ingrédients.</p>`, { mount: b => { $('#ppGo', b).onclick = () => commit('Préparation mise à jour', () => { const u = numv('ppQ'); if (u > 0) E.consumePrep(S, p.recipeId, Math.min(u, p.qty)); if (val('ppL') !== p.loc) { p.loc = val('ppL'); } }) && closeSheet(); $('#ppX', b).onclick = () => commit('Préparation jetée (perte tracée)', () => { E.move(S, { type: 'perte prépa', recipeId: p.recipeId, qty: -p.qty, cost: p.qty * p.unitCost }); p.qty = 0; }) && closeSheet(); } }); };
ACT.inventory = () => sheet('Inventaire rapide', () => `<p class="muted sm">Corrige seulement ce qui diffère, puis valide en une fois. Dernier inventaire : ${S.settings.lastInv ? fdl(S.settings.lastInv) : 'jamais'}.</p><div class="list">${E.stockIndex(S).items.map(i => `<div class="row" style="cursor:default"><span class="t"><b>${esc(i.name)}</b><span>théorique ${q(E.stock(S, i.id), i.unit)}</span><details><summary class="xs">Date si ajout</summary><input class="i" type="date" aria-label="Date limite du nouveau lot" id="ivD_${i.id}"></details></span><input class="i" style="width:100px" inputmode="decimal" id="iv_${i.id}" placeholder="${E.r2(E.stock(S, i.id))}"></div>`).join('')}</div><button class="btn p w" style="margin-top:12px" id="ivGo">Valider l’inventaire</button>`, { mount: b => $('#ivGo', b).onclick = () => { let n = 0; if(!commit('Inventaire validé', () => { for (const i of E.stockIndex(S).items) { const v = numv('iv_' + i.id); if (v != null && v >= 0) { if (E.correct(S, i.id, v, 'inventaire',val('ivD_'+i.id))) n++; } } S.settings.lastInv = E.today(); }))return; closeSheet(); toast(n + ' correction(s) tracée(s)'); } });
ACT.newIng = () => sheet('Nouveau produit', () => `<p class="muted sm">L’essentiel suffit : le reste peut attendre.</p><label class="f"><span>Produit</span><input class="i" id="niN" placeholder="Ex. Sucre roux"></label><div class="grid2"><label class="f"><span>Unité de recette</span><select class="i" id="niU"><option value="g">grammes</option><option value="ml">millilitres</option><option value="pc">pièces</option></select></label><label class="f"><span>Catégorie</span><input class="i" id="niC" value="Divers" list="icats"><datalist id="icats">${[...new Set(S.ings.map(i => i.cat))].map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
 <label class="f"><span>Marque</span><input class="i" id="niB"></label><label class="f"><span>Magasin</span><input class="i" id="niS" value="E.Leclerc"></label><label class="f"><span>Conditionnement</span><input class="i" inputmode="decimal" id="niZ" placeholder="1000"></label><label class="f"><span>Prix (€)</span><input class="i" inputmode="decimal" id="niP"></label></div><div id="niI" class="note" style="margin-top:10px">Saisis le conditionnement et le prix.</div><button class="btn p w" style="margin-top:12px" id="niGo">Enregistrer</button>`,
 { mount: b => { const upd = () => { const z = numv('niZ'), p = numv('niP'), u = val('niU'); $('#niI', b).innerHTML = z > 0 && p != null ? `Prix ${u === 'pc' ? 'à la pièce' : u === 'g' ? 'au kg' : 'au litre'} : <b>${eur(p / z * (u === 'pc' ? 1 : 1000))}</b> · au ${u === 'pc' ? 'pièce' : u === 'g' ? 'gramme' : 'ml'} : ${eur(p / z, 4)}${u !== 'pc' ? ` · 250 ${u} : ${eur(p / z * 250)}` : ''}` : 'Saisis le conditionnement et le prix.'; }; ['niZ', 'niP', 'niU'].forEach(i => $('#' + i, b).oninput = upd);
  $('#niGo', b).onclick = () => { const n = val('niN').trim(); if (!n) return toast('Nom requis.'); const dup=S.ings.find(i=>E.norm(i.name)===E.norm(n));
   if(dup){
     if(dup.unit!==val('niU'))return toast('Cette fiche existe en '+dup.unit+'. Vérifie l’unité.');
     const z=numv('niZ'),price=numv('niP');
     if(!commit('Fiche du catalogue réutilisée',()=>{
       if(!dup.untracked)dup.inventoryPinned=true;
       if(z>0){
         const brand=val('niB').trim(),store=val('niS').trim();
         let ref=E.refsOf(S,dup.id).find(r=>r.size===z&&r.unit===dup.unit&&E.norm(r.store)===E.norm(store)&&E.norm(r.brand)===E.norm(brand));
         if(!ref){ref={id:E.uid('r'),ingId:dup.id,name:n+' '+q(z,dup.unit),brand,store,size:z,unit:dup.unit,prices:[],confirmedAt:''};S.refs.push(ref);if(!dup.fav)dup.fav=ref.id;}
         if(price!=null)E.recordPrice(S,ref.id,price,'relevé');
       }
     }))return;
     closeSheet();return go('ing',dup.id);
   }
   const id = E.uid('i'), z = numv('niZ'), p = numv('niP'); commit('Produit enregistré', () => { S.ings.push({ id, inventoryPinned:true, name: n, cat: val('niC') || 'Divers', unit: val('niU'), syn: [], alg: {}, algDoc: false, tech: {}, perish: false, fav: '' }); if (z > 0) { const ref = { id: E.uid('r'), ingId: id, name: n + ' ' + q(z, val('niU')), brand: val('niB'), store: val('niS'), size: z, unit: val('niU'), barcode: '', tag: 'favori', prices: [], confirmedAt: '' }; S.refs.push(ref); S.ings.find(x => x.id === id).fav = ref.id; if (p != null) E.recordPrice(S, ref.id, p, 'relevé'); } }); closeSheet(); go('ing', id); }; } });
ACT.newRef = el => refEditor(el.dataset.id, null);
ACT.editRef = el => { const r = E.ref(S, el.dataset.id); refEditor(r.ingId, r); };
function refEditor(ingId, r0) {
  const i = E.ing(S, ingId), r = r0 || { name: '', brand: '', store: '', size: 1000, barcode: '', tag: '', link: '', notes: '' };
  sheet(r0 ? 'Référence' : 'Nouvelle référence · ' + i.name, () => `<label class="f"><span>Désignation</span><input class="i" id="rfN" value="${esc(r.name)}"></label><div class="grid2"><label class="f"><span>Marque</span><input class="i" id="rfB" value="${esc(r.brand)}"></label><label class="f"><span>Magasin / fournisseur</span><input class="i" id="rfS" value="${esc(r.store)}"></label><label class="f"><span>Conditionnement (${i.unit})</span><input class="i" inputmode="decimal" id="rfZ" value="${r.size}"></label>${r0 ? '' : '<label class="f"><span>Prix (€)</span><input class="i" inputmode="decimal" id="rfP"></label>'}<label class="f"><span>Code-barres</span><input class="i" inputmode="numeric" id="rfC" value="${esc(r.barcode)}"></label><label class="f"><span>Usage</span><select class="i" id="rfT">${['', 'favori', 'économique', 'premium', 'remplacement'].map(x => `<option ${x === r.tag ? 'selected' : ''} value="${x}">${x || '—'}</option>`).join('')}</select></label></div><label class="f"><span>Lien</span><input class="i" id="rfL" value="${esc(r.link || '')}" inputmode="url"></label><details style="margin-top:12px" ${r.alg ? 'open' : ''}><summary class="chip" style="cursor:pointer">Allergènes de cette référence${r.alg ? (r.algDoc ? ' · vérifiés' : ' · à vérifier') : ' · reprend l’ingrédient'}</summary><label class="f" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="rfAd" ${r.algDoc ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--ca)"><span style="margin:0">Vérifiés sur l’emballage de cette référence</span></label><div class="grid2">${E.ALG.map(([k, l]) => `<label class="f" style="margin-top:6px"><span>${esc(l)}</span><select class="i" id="rfa_${k}" style="min-height:40px"><option value="">—</option><option value="P" ${(r.alg || {})[k] === 'P' ? 'selected' : ''}>Présent</option><option value="T" ${(r.alg || {})[k] === 'T' ? 'selected' : ''}>Traces</option></select></label>`).join('')}</div></details><label class="f"><span>Notes, qualité</span><textarea class="i" id="rfNo">${esc(r.notes || '')}</textarea></label>${r.link && /^https:\/\//.test(r.link) ? `<p class="sm"><a href="${esc(r.link)}" target="_blank" rel="noopener">Ouvrir le lien</a></p>` : ''}<div class="btns" style="margin-top:12px"><button class="btn p" id="rfGo">Enregistrer</button>${r0 ? '<button class="btn d" id="rfX">Archiver</button>' : ''}</div>`,
  { mount: b => { $('#rfGo', b).onclick = () => { const z = numv('rfZ'); if (!val('rfN').trim() || !(z > 0)) return toast('Désignation et conditionnement requis.');
    if(r0 && z!==r0.size && r0.prices.length)return toast('Crée une référence pour ce nouveau format afin de conserver les prix passés.');
    if(val('rfC').trim()&&S.refs.some(x=>x!==r0&&x.barcode===val('rfC').trim()))return toast('Code-barres déjà attribué.');
    commit('Référence enregistrée', () => { const t = r0 || { id: E.uid('r'), ingId, unit: i.unit, prices: [], confirmedAt: '' }; Object.assign(t, { name: val('rfN'), brand: val('rfB'), store: val('rfS'), size: z, barcode: val('rfC'), tag: val('rfT'), link: val('rfL'), notes: val('rfNo') }); { const a = {}; for (const [k] of E.ALG) { const v = val('rfa_' + k); if (v) a[k] = v; } const doc = $('#rfAd') && $('#rfAd').checked; if (Object.keys(a).length || doc || t.labelHistory || t.composition || t.alg) { t.alg = a; t.algDoc = doc; } else { delete t.alg; delete t.algDoc; } } if (!r0) { S.refs.push(t); const p = numv('rfP'); if (p != null) E.recordPrice(S, t.id, p, 'relevé'); if (!i.fav) i.fav = t.id; } }); closeSheet(); };
    if (r0) $('#rfX', b).onclick = () => commit('Référence archivée (historique conservé)', () => { r0.archived = true; if (i.fav === r0.id) i.fav = (E.refsOf(S, i.id)[0] || {}).id || ''; }) && closeSheet(); } });
}
ACT.setFav = el => commit('Référence favorite', () => { const r = E.ref(S, el.dataset.id); E.ing(S, r.ingId).fav = r.id; });
ACT.recPrice = el => { const r = E.ref(S, el.dataset.id); sheet('Nouveau relevé · ' + r.name, () => `<div class="grid2"><label class="f"><span>Prix (€)</span><input class="i" inputmode="decimal" id="rpP" value="${(E.lastPrice(r).normalPrice??E.lastPrice(r).price)}"></label><label class="f"><span>Type</span><select class="i" id="rpK"><option value="relevé">Relevé en magasin</option><option value="payé">Prix réellement payé</option></select></label><label class="f"><span>Date</span><input class="i" type="date" id="rpD" value="${E.today()}"></label><label class="f"><span>Magasin</span><input class="i" id="rpS" value="${esc(r.store)}"></label></div><button class="btn p w" style="margin-top:12px" id="rpGo">Enregistrer</button><p class="xs muted">Un relevé ne change pas la quantité en stock.</p>`, { mount: b => $('#rpGo', b).onclick = () => { const p = numv('rpP'); if (p == null) return; commit('Prix enregistré', () => E.recordPrice(S, r.id, p, val('rpK'), { date: val('rpD'), store: val('rpS') })); closeSheet(); } }); };
ACT.editIng = el => { const i = E.ing(S, el.dataset.id); sheet('Fiche · ' + i.name, () => `<label class="f"><span>Nom</span><input class="i" id="eiN" value="${esc(i.name)}"></label>${i.ind?'':`<label class="f"><span>Famille dans les recettes</span><input class="i" id="eiFamily" maxlength="70" value="${esc(i.family||'')}" placeholder="${esc(E.familyName(i.name)||i.name)}"></label><p class="xs muted">Laisse vide pour le classement automatique. Ex. Beurre pour un beurre de tourage.</p>`}<label class="f"><span>Synonymes (séparés par des virgules)</span><input class="i" id="eiS" value="${esc((i.syn || []).join(', '))}"></label>
 <div class="grid2"><label class="f"><span>Périssable (FEFO)</span><select class="i" id="eiP"><option value="0">Non</option><option value="1" ${i.perish ? 'selected' : ''}>Oui</option></select></label><label class="f"><span>Densité (g/ml)</span><input class="i" inputmode="decimal" id="eiD" value="${i.density || ''}"></label>${i.unit === 'pc' ? `<label class="f"><span>Poids moyen par pièce (g)</span><input class="i" inputmode="decimal" id="eiW" value="${i.pieceW || ''}"></label>` : ''}</div>
 <label class="f"><span>Caractéristiques (clé : valeur, une par ligne)</span><textarea class="i" id="eiT">${esc(Object.entries(i.tech || {}).map(([k, v]) => k + ' : ' + v).join('\n'))}</textarea></label>
 <label class="f" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="eiDoc" ${i.algDoc ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--ch)"> <span style="margin:0">Allergènes vérifiés sur l’emballage</span></label>
 <table class="t"><tbody>${E.ALG.map(([k, l]) => `<tr><td>${esc(l)}</td><td class="n"><select class="i" style="min-height:36px;padding:4px 8px;width:auto" id="al_${k}"><option value="">—</option><option value="P" ${i.alg[k] === 'P' ? 'selected' : ''}>Présent</option><option value="T" ${i.alg[k] === 'T' ? 'selected' : ''}>Traces</option></select></td></tr>`).join('')}</tbody></table>
 <button class="btn p w" style="margin-top:12px" id="eiGo">Enregistrer</button>`, { mount: b => $('#eiGo', b).onclick = () => { commit('Fiche enregistrée', () => { i.name = val('eiN') || i.name; if(!i.ind)i.family=val('eiFamily').trim(); i.syn = val('eiS').split(',').map(s => s.trim()).filter(Boolean); i.perish = val('eiP') === '1'; i.density = numv('eiD') || undefined; if (i.unit === 'pc') i.pieceW = numv('eiW') || undefined; i.tech = Object.fromEntries(val('eiT').split('\n').map(l => l.split(':')).filter(p => p.length > 1).map(([k, ...v]) => [k.trim(), v.join(':').trim()])); i.algDoc = $('#eiDoc').checked; i.alg = {}; for (const [k] of E.ALG) { const v = val('al_' + k); if (v) i.alg[k] = v; } }); closeSheet(); } }); };
ACT.tool = el => { const t = S.tools.find(x => x.id === (el.dataset && el.dataset.id)) || null, d = t || { name: '', cat: 'Divers', dims: '', qty: 1, reusable: true, notes: '' };
  sheet(t ? 'Matériel' : 'Nouveau matériel', () => `<label class="f"><span>Nom</span><input class="i" id="tlN" value="${esc(d.name)}"></label><div class="grid2"><label class="f"><span>Dimensions / capacité</span><input class="i" id="tlD" value="${esc(d.dims)}"></label><label class="f"><span>Quantité</span><input class="i" inputmode="numeric" id="tlQ" value="${d.qty}"></label><label class="f"><span>Puissance (W)</span><input class="i" inputmode="numeric" id="tlW" value="${d.watts || ''}"></label><label class="f"><span>Type</span><select class="i" id="tlR"><option value="1">Réutilisable</option><option value="0" ${d.reusable ? '' : 'selected'}>Consommable</option></select></label></div><label class="f"><span>Notes</span><textarea class="i" id="tlNo">${esc(d.notes || '')}</textarea></label><button class="btn p w" style="margin-top:12px" id="tlGo">Enregistrer</button>`,
  { mount: b => $('#tlGo', b).onclick = () => { if (!val('tlN').trim()) return; commit('Matériel enregistré', () => { const x = t || { id: E.uid('t'), cat: 'Divers' }; Object.assign(x, { name: val('tlN'), dims: val('tlD'), qty: numv('tlQ') || 0, watts: numv('tlW') || undefined, reusable: val('tlR') === '1', notes: val('tlNo') }); if (!t) S.tools.push(x); }); closeSheet(); } }); };
ACT.shopck = el => commit('Liste mise à jour', () => { const k = el.dataset.id; S.shop[k] = Object.assign(S.shop[k] || {}, { checked: !(S.shop[k] || {}).checked }); }, false);
ACT.copyList = () => {
 const rows=E.buyList(S).filter(r=>r.missing>0);
 copy('Courses Graméo\n'+rows.map(r=>{
   const ing=E.ing(S,r.ingId);
   return (S.shop[r.ingId]?.checked?'☑ ':'☐ ')+(r.ref?`${r.packs} × ${r.ref.name} (${r.ref.store||'magasin à préciser'})`:ing.name+' · '+q(r.missing,ing.unit))+' — '+eur(r.spend);
 }).join('\n')+'\nTotal prévu : '+eur(rows.some(r=>r.spend==null)?null:rows.reduce((a,r)=>a+r.spend,0)));
};
ACT.unlistManual=el=>commit('Retiré de la liste',()=>{delete S.shop[el.dataset.id];});

/* fabrication */
ACT.fabBase = () => sheet('Fabriquer une préparation', () => `<div class="list">${S.recipes.filter(r => r.base && !r.archived).map(r => `<button class="row" data-act="fabRecipe" data-id="${r.id}"><span class="t"><b>${esc(r.name)}</b><span>Lot de ${q(r.yield, 'g')}</span></span></button>`).join('')}</div>`);
ACT.startProd = () => sheet('Commencer une production', () => { const its = []; for (const p of E.activeProjects(S)) for (const it of p.items) if (!it.done) its.push({ p, it }); return `<div class="list">${its.map(({ p, it }) => `<button class="row" data-act="fab" data-p="${p.id}" data-i="${it.id}"><span class="av">${ico('play')}</span><span class="t"><b>${esc(recName(it.recipeId))}</b><span>${esc(p.name)} · ${fdd(p.date)}</span></span></button>`).join('') || '<div class="empty">Aucune préparation en attente.</div>'}</div><button class="btn p w" style="margin-top:12px" data-act="fabChoose">${ico('play')} Une ou plusieurs recettes</button><button class="btn w" style="margin-top:8px" data-act="fabBase">Préparation de base pour le stock</button>`; });
/* fabrication guidée : voir cook.js */
ACT.fadj=el=>{
 const id=el.dataset.id,ing=E.ing(S,id), rows=FAB.per.map((n,i)=>({i,v:n.ing[id]})).filter(x=>x.v>0);
 sheet('Pesées réelles · '+ing.name,()=>rows.map(({i,v})=>`<label class="f"><span>${esc(FAB.names[i])} (${ing.unit})</span><input class="i" inputmode="decimal" id="faQ${i}" value="${FAB.splits?.[id]?.[i]??(FAB.actual[id]??E.r2(v))* (rows.length===1?1:FAB.actual[id]!=null?v/FAB.n.ing[id]:1)}"></label>`).join('')+'<button class="btn p w" id="faGo">Valider les pesées</button>',{mount:b=>$('#faGo',b).onclick=()=>{
 const weights={};let sum=0;
 for(const {i} of rows){const raw=val('faQ'+i).trim(),v=Number(raw.replace(',','.'));if(!raw||!Number.isFinite(v)||v<0)return toast('Vérifie chaque quantité.');weights[i]=v;sum+=v;}
 (FAB.splits ||= {})[id]=weights;FAB.actual[id]=sum;fabSave();closeSheet();renderFab();
 }});
};
/* recherche universelle */
ACT.search = () => sheet('Rechercher', () => `<input class="i" id="sr" placeholder="Produit, recette, projet, matériel…" autocomplete="off"><div id="srO" style="margin-top:12px"></div>`, { mount: b => { const i = $('#sr', b); setTimeout(() => i.focus(), 200); i.oninput = () => {
  const t = i.value.trim(), o = $('#srO', b); if (!t) { o.innerHTML = ''; return; }
  const ings = E.findIng(S, t).slice(0, 6), refs = S.refs.filter(r => E.match(t, r.name + ' ' + r.brand + ' ' + r.store)).slice(0, 5), recs = S.recipes.filter(r => E.match(t, r.name) || r.lines.some(l => l.type !== 'r' && ings.slice(0, 1).some(x => x.id === l.id))).slice(0, 8), prs = S.projects.filter(p => E.match(t, p.name + ' ' + (p.event || ''))), tls = S.tools.filter(x => E.match(t, x.name + ' ' + x.dims)), pps = S.preps.filter(p => p.qty > 0 && E.match(t, recName(p.recipeId)));
  const grp = (h, arr, f) => arr.length ? `<div class="sec" style="margin-top:12px"><h2 style="font-size:15px">${h}</h2></div><div class="list">${arr.map(f).join('')}</div>` : '';
  o.innerHTML = grp('Ingrédients', ings, x => `<button class="row" data-go="ing" data-id="${x.id}"><span class="t"><b>${esc(x.name)}</b><span>${q(E.stock(S, x.id), x.unit)} en stock · ${eur(E.ingUnitPrice(S, x.id) == null ? null : E.ingUnitPrice(S, x.id) * (x.unit === 'pc' ? 1 : 1000))}${perUnitLabel(x.unit)}</span></span></button>`) + grp('Références et magasins', refs, x => `<button class="row" data-go="ing" data-id="${x.ingId}" data-ref="${x.id}"><span class="t"><b>${esc(x.name)}</b><span>${esc(x.brand)} · ${esc(x.store)} · ${eur((E.lastPrice(x) || {}).price)}</span></span></button>`) + grp('Recettes', recs, x => `<button class="row" data-go="recipe" data-id="${x.id}"><span class="t"><b>${esc(x.name)}</b><span>${esc(x.cat)}</span></span></button>`) + grp('Projets', prs, x => `<button class="row" data-go="project" data-id="${x.id}"><span class="t"><b>${esc(x.name)}</b><span>${fdd(x.date)}</span></span></button>`) + grp('Préparations', pps, x => `<button class="row" data-go="stocks" data-sub="preps"><span class="t"><b>${esc(recName(x.recipeId))}</b><span>${q(x.qty, 'g')} · ${esc(x.loc)}</span></span></button>`) + grp('Matériel', tls, x => `<button class="row" data-go="stocks" data-sub="materiel"><span class="t"><b>${esc(x.name)}</b><span>${esc(x.dims)}</span></span></button>`) || '<div class="empty">Aucun résultat.</div>';
}; } });

/* action rapide */
ACT.quick = () => sheet('Action rapide', () => `<style>.qg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.qg button{display:flex;flex-direction:column;gap:10px;align-items:flex-start;padding:16px;border-radius:18px;border:0;background:var(--fl2);font-weight:600;font-size:15px;text-align:left;cursor:pointer;min-height:96px;color:var(--ink)}.qg svg{width:24px;height:24px;color:var(--ca)}</style>
<div class="qg">${[['photo', 'Photographier un produit', 'cam'], ['goShop', 'Mode magasin', 'cart'], ['barcode', 'Code-barres', 'bar'], ['ticket', 'Ticket de caisse', 'receipt'], ['buy', 'Enregistrer un achat', 'jar'], ['addRecipe', 'Ajouter une recette', 'book'], ['newProject', 'Nouveau projet', 'proj'], ['consumeQuick', 'Déclarer une consommation', 'scale'], ['startProd', 'Lancer une fabrication', 'play'], ['goCalc', 'Calculateurs', 'calc']].map(([a, l, i]) => `<button data-act="${a}">${ico(i)}${l}</button>`).join('')}</div>`);
ACT.goShop = () => { closeSheet(); go('shop'); }; ACT.goCalc = () => { closeSheet(); go('calc'); };
ACT.say = el => sendChat(el.dataset.t);
ACT.clearChat = () => commit('Conversation effacée', () => { S.chat = []; });
ACT.actDo = el => { const m = S.chat.find(x => x.role === 'act' && x.act.id === el.dataset.id); if (!m) return; commit(el.dataset.k === 'no' ? 'Action annulée' : 'Action appliquée', () => applyAct(m.act, el.dataset.k, $('#actExpiry_'+m.act.id)?.value||''), el.dataset.k !== 'no'); };

/* données */
function copy(t) { try { navigator.clipboard.writeText(t).then(() => toast('Copié'), () => fallbackCopy(t)); } catch (e) { fallbackCopy(t); } }
function fallbackCopy(t) { sheet('Copier', () => `<textarea class="i" style="min-height:240px" id="cpT">${esc(t)}</textarea><p class="xs muted">Sélectionne le texte et copie-le.</p>`, { mount: b => $('#cpT', b).select() }); }
let DL = null;
/* téléchargement : renvoie true seulement si le fichier a réellement été enregistré */
async function download(name, data, msg, opt = {}) {
  try { DL = DL || await Promise.race([window.claude && window.claude.use ? window.claude.use('downloads') : null, new Promise(r => setTimeout(() => r(null), 2500))]); } catch (e) { DL = null; }
  if (DL) { try { await DL.save({ filename: name, data }); if (msg) toast(msg); return true; } catch (e) { if (e && /declin|cancel|abort/i.test(e.code || e.message || '')) { toast('Enregistrement annulé : rien n’a été sauvegardé.'); return false; } } }
  if (opt.browser) { try { const u = URL.createObjectURL(new Blob([data], { type: 'application/json' })), el = document.createElement('a'); el.href = u; el.download = name; document.body.appendChild(el); el.click(); el.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); return 'unconfirmed'; } catch (e) { toast('Téléchargement impossible : rien n’a été sauvegardé.'); return false; } }
  if (opt.noCopy) { toast('Téléchargement indisponible ici : rien n’a été sauvegardé.'); return false; }
  fallbackCopy(data); return false;
}
const blobToDataURL = b => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error || Error('lecture impossible')); fr.readAsDataURL(b); });
/* sauvegarde complète : chaque photo est relue et vérifiée par son empreinte ; aucun échec n’est passé sous silence */
async function buildBackup(state=JSON.parse(JSON.stringify(S)),readImage=imgBlob) {
  const hashes = Object.keys(state.imgs || {}), images = {}, missing = [], altered = [];
  for (const h of hashes) {
    try { const b = await readImage(h); if (!b) { missing.push(h); continue; } if (await hashBlob(b) !== h){altered.push(h);missing.push(h);continue;} images[h] = await blobToDataURL(b); }
    catch (e) { missing.push(h); }
  }
  const manifest = { count: Object.keys(images).length, expected: hashes.length, missing, altered, date: E.today(), version: 3 };
  return { obj: { grameo: 3, date: E.today(), manifest, state, images }, manifest };
}
ACT.exportJson = async () => {
  toast('Préparation de la sauvegarde…');
  const { obj, manifest } = await buildBackup(), data = JSON.stringify(obj), missing = manifest.missing;
  const fname = 'grameo-sauvegarde-' + E.today() + '.json', ok = await download(fname, data, null, { noCopy: true, browser: true });
  if (ok === 'unconfirmed') {
    /* téléchargement par le navigateur : son succès n’est pas observable, on demande une confirmation explicite */
    return sheet('Le fichier est-il bien arrivé ?', () => `<p class="muted">Le navigateur a lancé le téléchargement de <b>${esc(fname)}</b> (${fmtB(data.length)}, ${manifest.count} photo(s) sur ${manifest.expected}). Graméo ne peut pas vérifier lui-même qu’il a été enregistré.</p>
     ${missing.length ? `<div class="note r">${missing.length} photo(s) introuvable(s) sur cet appareil : elles ne sont pas dans la sauvegarde.</div>` : ''}
     <p class="xs muted">Vérifie dans tes téléchargements (app Fichiers sur iPhone), puis réponds.</p>
     <div class="btns"><button class="btn" id="bkNo">Non, pas trouvé</button><button class="btn p" id="bkYes">Oui, il y est</button></div>`, { mount: el => {
      el.querySelector('#bkYes').onclick = () => { if (!missing.length) { S.settings.lastBackup = E.today(); save(); toast('Sauvegarde confirmée.'); } else toast('Sauvegarde incomplète : la date n’est pas mise à jour.'); closeSheet(); };
      el.querySelector('#bkNo').onclick = () => { toast('Aucune sauvegarde n’est comptée.'); closeSheet(); };
    } });
  }
  if (ok && !missing.length) { S.settings.lastBackup = E.today(); save(); }
  sheet(ok ? (missing.length ? 'Sauvegarde incomplète' : 'Sauvegarde réussie') : 'Sauvegarde non enregistrée', () => `<div class="note ${ok && !missing.length ? 'g' : ok ? 'a' : 'r'}">${ok ? `Fichier enregistré : ${manifest.count} photo(s) sur ${manifest.expected}, ${fmtB(data.length)}.` : 'Le fichier n’a pas pu être enregistré. Aucune sauvegarde n’est comptée.'}</div>
   ${missing.length ? `<div class="note r" style="margin-top:10px">${missing.length} photo(s) introuvable(s) sur cet appareil : elles ne sont pas dans la sauvegarde.</div>` : ''}
   ${manifest.altered.length ? `<div class="note a" style="margin-top:10px">${manifest.altered.length} photo(s) au contenu différent de leur empreinte : incluses telles quelles.</div>` : ''}
   <p class="xs muted">${ok && !missing.length ? 'Date de dernière sauvegarde mise à jour.' : 'La date de dernière sauvegarde n’est pas mise à jour.'}</p><button class="btn p w" data-act="sclose">Fermer</button>`);
};
/* restauration : contrôle du fichier, écriture et relecture de chaque photo avant de remplacer les données */
async function restoreImages(raw, have) {
  const done = [], failed = [];
  for (const h of have) {
    try {
      const blob = await (await fetch(raw.images[h])).blob();
      if (await hashBlob(blob) !== h) throw Error('empreinte différente');
      await idbPut('m:' + h, blob); const im = await loadImage(raw.images[h]); await idbPut('t:' + h, await encode(canvasFor(im, 320), .68));
      const back = await idbGet('m:' + h); if (!back || back.size !== blob.size) throw Error('écriture non vérifiée');
      done.push(h);
    } catch (e) { failed.push(h); }
  }
  return { done, failed };
}
ACT.importJson = async () => {
  const fs = await pickFiles('.json,application/json'); if (!fs[0]) return;
  let raw; try { raw = JSON.parse(await fs[0].text()); } catch (e) { return toast('Fichier illisible : rien n’a été modifié.'); }
  const chk = E.checkBackup(raw); if (chk.errs.includes('Fichier non reconnu') || !Array.isArray(raw?.state?.lots??raw?.lots) || !(raw?.state??raw)?.settings) return toast('Import impossible : ' + chk.errs.join(', ') + '. Rien n’a été modifié.');
  const st = raw.state || raw;
  sheet('Restaurer cette sauvegarde ?', () => `<p class="muted">Tes données actuelles seront remplacées par celles du fichier${raw.date ? ' du ' + esc(fd(raw.date)) : ''}.</p>
   <table class="t"><tbody><tr><td>Recettes</td><td class="n">${st.recipes.length}</td></tr><tr><td>Produits</td><td class="n">${st.ings.length}</td></tr><tr><td>Projets</td><td class="n">${(st.projects || []).length}</td></tr><tr><td>Photos dans le fichier</td><td class="n">${chk.have.length} / ${chk.need.length}</td></tr></tbody></table>
   ${chk.errs.map(e => `<div class="note r" style="margin-top:8px">${esc(e)}</div>`).join('')}${chk.warn.map(e => `<div class="note a" style="margin-top:8px">${esc(e)}</div>`).join('')}
   <div class="btns" style="margin-top:14px"><button class="btn" data-act="sclose">Annuler</button><button class="btn ${chk.ok && !chk.warn.length ? 'p' : 'd'}" id="rsGo">${chk.ok && !chk.warn.length ? 'Restaurer' : 'Restaurer quand même'}</button></div>`,
  { mount: b => $('#rsGo', b).onclick = async () => {
    $('#rsGo', b).disabled = true; $('#rsGo', b).textContent = 'Restauration des photos…';
    const { done, failed } = await restoreImages(raw, chk.have), prev = JSON.stringify(S);
    try{localStorage.setItem(KEY+'.avant-restauration',prev);}catch{closeSheet();return toast('Espace insuffisant pour la copie de sécurité.');}
    S = st; S.imgs = S.imgs || {}; S.books = S.books || []; S.trials = S.trials || []; S.markets = S.markets || []; S.lablog = S.lablog || []; S.aiGen = S.aiGen || [];
    if(!flushLocal()){S=JSON.parse(prev);closeSheet();return toast('Restauration annulée. Espace insuffisant.');}
    save(); render(); closeSheet();
    const lost = chk.need.length - done.length;
    sheet(lost ? 'Restauration incomplète' : 'Restauration réussie', () => `<div class="note ${lost ? 'a' : 'g'}">${st.recipes.length} recette(s) et ${st.ings.length} produit(s) restaurés · ${done.length} photo(s) sur ${chk.need.length} écrite(s) et vérifiée(s).</div>${failed.length ? `<div class="note r" style="margin-top:10px">${failed.length} photo(s) n’ont pas pu être écrites ou vérifiées.</div>` : ''}${lost ? '<p class="sm muted">Les fiches concernées s’afficheront sans photo.</p>' : ''}<div class="btns" style="margin-top:12px"><button class="btn" id="rsUndo">Annuler la restauration</button><button class="btn p" data-act="sclose">Fermer</button></div>`,
      { mount: m => $('#rsUndo', m).onclick = () => { S = JSON.parse(prev); save(); render(); closeSheet(); toast('Données précédentes rétablies'); } });
  } });
};
ACT.exportCsv = () => download('grameo-stocks-' + E.today() + '.csv', 'Produit;Catégorie;Stock;Unité;Réservé;Prix référence;Magasin\n' + E.stockIndex(S).items.map(i => { const r = E.favRef(S, i.id); return [i.name, i.cat, E.r2(E.stock(S, i.id)), i.unit, E.r2(E.reserved(S, i.id)), r && E.lastPrice(r) ? String((E.lastPrice(r).normalPrice??E.lastPrice(r).price)).replace('.', ',') : '', r ? r.store : ''].join(';'); }).join('\n'), 'Stocks exportés');
ACT.resetDemo = () => ask('Tout effacer ?', 'Produits, recettes, projets et achats de ce navigateur seront supprimés. Exporte d’abord si tu veux les garder.', 'Tout effacer', () => { const keep = { name: S.settings.name, mode: S.settings.mode, onboarded: true }; deleteImages(Object.keys(S.imgs || {})).catch(() => { }); S = seedState(); Object.assign(S.settings, keep); save(); SCANS.length = 0; go('home'); toast('Graméo est vide'); }, true);

/* ---- évènements ---- */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act],[data-go]'); if (!t) { if (e.target.id === 'scrim') closeSheet(); return; }
  if (t.dataset.act) { const f = ACT[t.dataset.act]; if (f) { e.preventDefault(); f(t, e); } else toast('Fonction pas encore disponible dans ce prototype'); return; }
  if (t.dataset.go) { if (sheetOpen && !t.closest('#view')) closeSheet(); if (t.dataset.ref) { R.ref = t.dataset.ref; } const prevRef = t.dataset.ref; go(t.dataset.go, t.dataset.id || null, t.dataset.sub || ''); if (prevRef) { R.ref = prevRef; render(); } }
});
let inT;
document.addEventListener('input', e => {
  const t = e.target, d = t.dataset;
  if (d.actIn === 'rq' || d.actIn === 'sq') { clearTimeout(inT); inT = setTimeout(() => { R.q = t.value; render(); }, 180); }
  if (d.sim) updSim(d.sim);
  if (d.calc) ({ q: updQuant, e: updEnergy, b: updBread, c: updConv, t: updTour, ch: updChoc })[d.calc]();
  if (d.pat) updPattern();
  if (d.tl != null) { const l = PH.res.lines[+d.tl]; l[d.k] = d.k === 'sel' || d.k === 'unit' || ['newName','stockExpiry','stockLot'].includes(d.k) ? t.value : numv(t.id); if (d.k === 'sel'){const r=E.ref(S,t.value);if(r){l.unit=r.unit;l.size=r.size;}refreshSheet();} }
});
document.addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  if (d.actIn === 'cmp') { R.cmp = t.value; render(); }
  if (d.calc === 'e' && t.id === 'ceA' && +t.value) { $('#ceW').value = t.value; updEnergy(); }
  if (d.set) commit('Réglage enregistré', () => { S.settings[d.set] = d.b ? !!t.value : d.n ? (numv(t.id) ?? 0) / (+d.n === 100 ? 100 : 1) : t.value; }, false);
  if (d.pf) commit('Projet mis à jour', () => { P(d.id)[d.pf] = numv(t.id) ?? 0; }, false);
  if (d.ql != null) commit('Devis mis à jour', () => { const l = QX().lines[+d.ql]; l[d.k] = d.k === 'label' ? t.value : (numv(t.id) ?? 0); }, false);
  if (d.qf) commit('Devis mis à jour', () => { QX()[d.qf] = d.qf === 'depositRate' ? (numv(t.id) || 0) / 100 : (numv(t.id) || 0); }, false);
  if (d.tk) PH.res[d.tk] = d.tk === 'total' ? numv(t.id) : t.value;
  if (d.mk != null || d.daycost) {
    const target = d.daycost ? MK() : MK().items[+d.mk], key = d.daycost || d.k, empty = t.value.trim() === '';
    const value = empty ? (key === 'made' || d.daycost ? null : 0) : numv(t.id), next = Object.assign({}, target, { [key]: value });
    const bad = value != null && (!Number.isFinite(value) || value < 0 || (!d.daycost && key !== 'price' && !Number.isInteger(value)));
    if (bad || (!d.daycost && next.made != null && (next.sold || 0) + (next.lost || 0) > next.made)) { t.value = target[key] ?? ''; toast('Vérifie les montants et les quantités fabriquées, vendues ou perdues.'); return; }
    commit('Marché mis à jour', () => { target[key] = value; }, false);
  }
});
document.addEventListener('submit', e => { if (e.target.id === 'chatF') { e.preventDefault(); const i = $('#chatIn'); const v = i.value; i.value = ''; sendChat(v); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (sheetOpen) closeSheet(); else if (FAB) ACT.fabClose(); } });
let sy0 = null; $('#sheet').addEventListener('touchstart', e => { if ($('#shB').scrollTop <= 0 && e.target.closest('.grab,.sh-h')) sy0 = e.touches[0].clientY; }, { passive: true });
$('#sheet').addEventListener('touchend', e => { if (sy0 != null && e.changedTouches[0].clientY - sy0 > 80) closeSheet(); sy0 = null; }, { passive: true });

/* ---- démarrage ---- */
const hot = window.claude && window.claude.hot;
const start = d => { if (d && d.R) R = d.R; render(); };
// premier affichage après le chargement de tous les modules (planning, minuteurs, stocks…), sinon un écran peut appeler un outil pas encore prêt
if (hot && hot.ready) { hot.ready(d => setTimeout(() => start(d), 0)); hot.snapshot && hot.snapshot(() => ({ R: { v: R.v, id: R.id, sub: R.sub } })); } else setTimeout(() => start(hot && hot.data || {}), 0);
if (!S.settings.onboarded && !(S.recipes.length || S.ings.length || S.projects.length) && !(typeof LEGACY !== 'undefined' && !LEGACY && SPACE === 'local')) showOnboard(); // déconnecté d'un compte existant : pas d'accueil « première fois »
ACT.replayOnb = () => showOnboard();
(async () => {
  try { await migrateDataUrls(); const lim = S.settings.ticketMonths; if (lim) { const old = S.purchases.filter(p => p.photo && E.daysBetween(p.date, E.today()) > lim * 30.5); if (old.length) { const hs = old.map(p => p.photo); old.forEach(p => delete p.photo); await deleteImages(hs.filter(h => !usedImgRefs().includes(h))); save(); } } } catch (e) { }
})();
(async () => {
  try {
    if (!window.claude || !window.claude.use) return;
    const s = await window.claude.use('sample'); if (!s) return; SAMPLE = s;
    try { const lim = await s.limits(); SAMPLE_IMG = !!(lim && lim.images); } catch (e) { SAMPLE_IMG = false; }
    if (R.v === 'assistant' || R.v === 'settings') render();
  } catch (e) { SAMPLE = null; }
})();

ACT.cleanOrph = () => { const used = new Set(usedImgRefs()), o = Object.keys(S.imgs || {}).filter(h => !used.has(h)); ask('Supprimer les photos inutilisées ?', o.length + ' photo(s) ne sont plus reliées à aucune donnée.', 'Supprimer', async () => { await deleteImages(o); save(); render(); toast('Espace libéré'); }, true); };
ACT.cleanKind = el => { const k = el.dataset.k, hs = Object.keys(S.imgs).filter(h => S.imgs[h].kind === k); ask('Effacer ces photos ?', hs.length + ' photo(s). Les données lues (prix, quantités) sont conservées.', 'Effacer', async () => { for (const p of S.purchases) if (hs.includes(p.photo)) delete p.photo; await deleteImages(hs); save(); render(); toast('Photos effacées'); }, true); };

ACT.pfProj = el => { const p = P(el.dataset.id), c = E.projectCost(S, p); priceFill(c.missing, 'Prix · ' + p.name); };
ACT.itemDate = el => { const p = P(el.dataset.p), it = p.items.find(i => i.id === el.dataset.i);
  sheet('Date de préparation', () => `<p class="muted sm">${esc(recName(it.recipeId))} · livraison le ${fdl(p.date)}. Les besoins et les dates limites sont calculés à cette date.</p><label class="f"><span>Préparée le</span><input class="i" type="date" id="idD" value="${E.itemDate(p, it)}"></label><button class="btn p w" style="margin-top:12px" id="idGo">Enregistrer</button>`,
  { mount: b => $('#idGo', b).onclick = () => { const d = val('idD'); if (!d || d > p.date) return toast('La préparation doit être faite au plus tard le jour de la livraison.'); commit('Date de préparation enregistrée', () => { it.date = d; }); closeSheet(); } }); };
/* bouton + : se retire pendant le défilement vers le bas pour ne rien masquer */
{ let lastY = 0; addEventListener('scroll', () => { const y = scrollY, f = $('.fab'); if (!f) return; if (y > lastY + 6 && y > 120) f.classList.add('away'); else if (y < lastY - 6 || y < 120) f.classList.remove('away'); lastY = y; }, { passive: true }); }

ACT.useLoss = el => commit('Pertes de fabrication mises à jour', () => { E.rec(S, el.dataset.id).loss = +el.dataset.v; });
