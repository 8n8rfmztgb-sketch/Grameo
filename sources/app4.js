/* ===== Assistant, mode magasin, photos, fabrication ===== */
let PENDING = []; // actions proposées par l’assistant, en attente de confirmation
VIEWS.assistant = () => {
  afterRender.push(() => { if (S.chat.length) scrollTo({ top: document.body.scrollHeight }); });
  const sug = ['Combien me reste-t-il de chocolat ?', 'J’ai acheté 2 kg de farine à 1,80 €', 'Mon sucre est terminé', 'J’ai utilisé 300 g de chocolat', 'Combien me coûte le Number Cake ?', 'Adapte mon fraisier pour 30 personnes', 'Où acheter le sucre moins cher ?', 'Organise demain', 'Prépare mes courses'];
  return `<style>.chat{display:flex;flex-direction:column;gap:10px;margin-top:6px}.msg{max-width:86%;padding:11px 14px;border-radius:18px;font-size:15.5px;white-space:pre-wrap}.msg.u{align-self:flex-end;background:var(--ch);color:var(--bg);border-bottom-right-radius:6px}.msg.a{align-self:flex-start;background:var(--sf);box-shadow:var(--sh);border-bottom-left-radius:6px}
   .act{align-self:flex-start;max-width:92%;border:1px solid var(--ln);background:var(--fl2);border-radius:16px;padding:12px 14px}.act b{display:block}.compose{position:sticky;bottom:calc(76px + env(safe-area-inset-bottom));display:flex;gap:8px;padding:10px 0;background:var(--bg)}@media(min-width:1000px){.compose{bottom:0}}
   .avt{width:54px;height:54px}</style>
  <div class="hd"><div style="display:flex;gap:14px;align-items:center"><img src="mark.jpg" alt="" class="avt" style="border-radius:16px;box-shadow:0 4px 12px -4px rgb(60 30 10/.45)"><div><h1 style="font-size:40px">Assistant</h1><p>${SAMPLE ? '<span class="chip ai" style="white-space:normal">Claude · lit tes données Graméo</span>' : '<span class="chip sim" style="white-space:normal">Moteur local par mots-clés · pas d’IA</span>'}</p></div></div>${S.chat.length ? '<button class="lnk" data-act="clearChat">Effacer</button>' : ''}</div>
  <div class="chat" id="chatBox">${S.chat.length ? '' : `<div class="msg a">Je connais tes stocks, prix, recettes et projets. Je propose des actions, et rien n’est modifié sans ta confirmation.</div>`}
  ${S.chat.map(m => m.role === 'act' ? actCard(m) : `<div class="msg ${m.role === 'user' ? 'u' : 'a'}">${esc(m.text)}</div>`).join('')}<div id="typing"></div></div>
  <div class="hscroll" style="margin-top:14px">${sug.map(s => `<button class="chip" style="padding:8px 12px;cursor:pointer;border:0;font-size:13.5px" data-act="say" data-t="${esc(s)}">${esc(s)}</button>`).join('')}</div>
  <form class="compose" id="chatF"><input class="i" id="chatIn" placeholder="Écris ou dicte une demande…" autocomplete="off"><button class="btn p" aria-label="Envoyer">${ico('send')}</button></form>
  <p class="xs muted">Les calculs viennent du moteur de Graméo, jamais de chiffres inventés. ${SAMPLE ? 'Les réponses de Claude utilisent ta limite d’utilisation.' : ''}</p>`;
};
function actCard(m) {
  const a = m.act;
  return `<div class="act"><span class="chip ${a.status === 'fait' ? 'g' : a.status === 'annulé' ? 'r' : 'a'}">${a.status === 'fait' ? 'Appliqué' : a.status === 'annulé' ? 'Annulé' : 'À confirmer'}</span><b style="margin-top:6px">${esc(a.title)}</b><span class="sm muted">${esc(a.detail || '')}</span>
  ${a.status==='attente'&&['buy','set'].includes(a.kind)?`<label class="f">Date limite du nouveau lot (facultatif)<input class="i" type="date" id="actExpiry_${esc(a.id)}"></label>`:''}
  ${a.status === 'attente' ? `<div class="btns" style="margin-top:10px">${(a.choices || [['ok', 'Confirmer']]).map(([k, l]) => `<button class="btn ${k === 'no' ? '' : 'p'}" style="min-height:40px" data-act="actDo" data-id="${a.id}" data-k="${k}">${esc(l)}</button>`).join('')}<button class="btn" style="min-height:40px" data-act="actDo" data-id="${a.id}" data-k="no">Annuler</button></div>` : ''}</div>`;
}
function pushAct(act) { act.id = E.uid('a'); act.status = 'attente'; S.chat.push({ role: 'act', act }); }
const numFr = s => parseFloat(String(s).replace(',', '.'));
const toBaseQty = (n, u, ing) => { u = (u || '').toLowerCase(); if (u === 'kg' || u === 'l') return n * 1000; if (u === 'cl') return n * 10; if (u === 'mg') return n / 1000; if (!u && ing && ing.unit !== 'pc' && n < 20) return n * 1000; return n; };
function localAssistant(t) {
  const n = String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').replace(/[^a-z0-9%.,]/g, ' ').replace(/([a-z])[.,]/g, '$1 ').replace(/\s+/g, ' ').trim(); let m;
  const findI = s => E.findIng(S, s.replace(/\b(de|du|des|d|le|la|les|mon|ma|mes)\b/g, ' '))[0];
  if ((m = n.match(/achete (\d+(?:[ .,]\d+)?) ?(kg|g|l|ml|cl|paquets?|x)? ?(?:de |d )?(.+?) (?:a|pour) (\d+(?:[.,]\d+)?)/))) {
    const ing = findI(m[3]); if (!ing) return `Je ne trouve pas « ${m[3]} » dans ta bibliothèque. Crée le produit dans Stocks, puis redis-le-moi.`;
    const ref = E.favRef(S, ing.id), qty = /paquet|x/.test(m[2] || '') ? numFr(m[1]) * ref.size : toBaseQty(numFr(m[1].replace(' ', '.')), m[2], ing), price = numFr(m[4]), packs = qty / ref.size;
    pushAct({ kind: 'buy', refId: ref.id, qty, price, title: `Achat : ${q(qty, ing.unit)} de ${ing.name}`, detail: `Référence ${ref.name}. ${eur(price)} : est-ce le prix total ou le prix par ${ing.unit === 'pc' ? 'pièce' : ing.unit === 'g' ? 'kg' : 'litre'} ?`, choices: [['total', 'Prix total ' + eur(price)], ['unit', eur(price) + perUnitLabel(ing.unit) + ' → ' + eur(price * qty / (ing.unit === 'pc' ? 1 : 1000))]], packs });
    return 'Je prépare l’entrée en stock. Précise le type de prix pour éviter une erreur.';
  }
  if ((m = n.match(/(?:mon|ma|mes|le|la|les) (.+?) (?:est|sont) (?:termine|terminee|termines|fini|finie|vide)/))) {
    const ing = findI(m[1]); if (!ing) return `Je ne trouve pas « ${m[1]} ».`;
    pushAct({ kind: 'zero', ingId: ing.id, title: `${ing.name} terminé`, detail: `Le stock passe de ${q(E.stock(S, ing.id), ing.unit)} à 0, avec un mouvement de correction traçable.` }); return 'À confirmer ci-dessous.';
  }
  if ((m = n.match(/(?:utilise|consomme|pris) (\d+(?:[.,]\d+)?) ?(kg|g|l|ml|cl)? ?(?:de |d )?(.+)/))) {
    const ing = findI(m[3]); if (!ing) return `Je ne trouve pas « ${m[3]} ».`;
    const qty = toBaseQty(numFr(m[1]), m[2] || (ing.unit === 'pc' ? '' : 'g'), ing);
    pushAct({ kind: 'use', ingId: ing.id, qty, title: `Utilisation de ${q(qty, ing.unit)} de ${ing.name}`, detail: `Stock actuel ${q(E.stock(S, ing.id), ing.unit)}. Déduction par lots (${ing.perish ? 'FEFO' : 'FIFO'}), hors projet.` }); return 'À confirmer ci-dessous.';
  }
  if ((m = n.match(/il me reste (\d+(?:[.,]\d+)?) ?(kg|g|l|ml)? ?(?:de |d )?(.+)/))) {
    const ing = findI(m[3]); if (!ing) return `Je ne trouve pas « ${m[3]} ».`; const qty = toBaseQty(numFr(m[1]), m[2] || 'g', ing);
    pushAct({ kind: 'set', ingId: ing.id, qty, title: `Corriger ${ing.name} à ${q(qty, ing.unit)}`, detail: `Stock théorique ${q(E.stock(S, ing.id), ing.unit)}.` }); return 'À confirmer ci-dessous.';
  }
  if ((m = n.match(/(?:difference|compare|comparer)s? (?:entre )?(?:la |le |ma |mon )?(.+?) et (?:la |le |ma |mon |celle )?(.+?)\s*\??$/))) {
    const a = findAnyRecipe(m[1]), b = findAnyRecipe(m[2]);
    if (!a || !b) return 'Je n’ai pas reconnu les deux recettes. Ouvre une fiche et utilise « Comparer ».';
    return compSummary([compItem(a), compItem(b)]);
  }
  if ((m = n.match(/adapte (?:mon |ma |le |la )?(.+?) pour (\d+)/))) {
    const r = S.recipes.map(x => ({ x, s: E.match(m[1], x.name) })).filter(x => x.s).sort((a, b) => b.s - a.s)[0]; if (!r) return 'Recette introuvable.'; const rr = r.x;
    if (!rr.portions) return `${rr.name} n’a pas de nombre de parts : utilise le calculateur par poids ou dimensions.`;
    const f = +m[2] / rr.portions, c = E.recipeCost(S, rr.id, f);
    RF[rr.id] = f; return `${rr.name} pour ${m[2]} parts : facteur ×${nf(f, 3)} (${rr.portions} → ${m[2]}).\n` + rr.lines.map(l => `• ${l.type === 'r' ? recName(l.id) : ingName(l.id)} : ${q(l.qty * f, l.type === 'r' ? 'g' : E.ing(S, l.id).unit)}`).join('\n') + `\nCoût matières : ${eur(c.total)}. La fiche est ouverte à ce facteur dans Recettes.`;
  }
  if (/assez de/.test(n) && (m = n.match(/assez de (.+?) pour (.+)/))) {
    const ing = findI(m[1]); const r = S.recipes.map(x => ({ x, s: E.match(m[2].replace(/^(deux|2) /, ''), x.name) })).filter(x => x.s).sort((a, b) => b.s - a.s)[0];
    if (!ing || !r) return 'Je n’ai pas reconnu l’ingrédient ou la recette.'; const mult = /deux|2/.test(m[2]) ? 2 : 1;
    const need = (E.aggregateNeeds(S,E.expand(S, r.x.id, mult).ing)[ing.id] || 0), av = E.stock(S, ing.id) - E.reserved(S, ing.id);
    return `${r.x.name} ×${mult} demande ${q(need, ing.unit)} de ${ing.name}. Disponible (hors réservations) : ${q(av, ing.unit)}. ${av >= need ? 'C’est suffisant.' : 'Il manque ' + q(need - av, ing.unit) + '.'}`;
  }
  if (/reste|stock|combien.*(de|d )/.test(n) && !/coute|cout/.test(n)) {
    const words = n.replace(/combien|me|reste|t il|il|de|d|du|en|stock|ai je|j ai|encore/g, ' ').trim(); const ing = findI(words);
    if (ing) { const st = E.stock(S, ing.id), res = E.reserved(S, ing.id); return `${ing.name} : ${q(st, ing.unit)} en stock, ${q(res, ing.unit)} réservés, ${q(st - res, ing.unit)} disponibles. Besoin des projets à venir : ${q(E.allNeeds(S).ing[ing.id] || 0, ing.unit)}.`; }
  }
  if (/coute|cout|prix de revient/.test(n)) {
    const p = S.projects.map(x => ({ x, s: E.match(n.replace(/combien|me|coute|cout|le|la|ce|mon|gateau/g, ' '), x.name) })).filter(x => x.s).sort((a, b) => b.s - a.s)[0];
    const r = S.recipes.map(x => ({ x, s: E.match(n.replace(/combien|me|coute|cout|le|la|ce|mon/g, ' '), x.name) })).filter(x => x.s).sort((a, b) => b.s - a.s)[0];
    if (r && (!p || r.s >= p.s)) { const c = E.recipeCost(S, r.x.id); if (c.errors.length) return `${r.x.name} : coût incomplet. ${c.errors.join(' ; ')}.`; return `${r.x.name} : ${eur(c.missing.length ? null : c.total)} de matières${r.x.portions ? ', soit ' + eur(c.total / r.x.portions) + ' la part' : ''}${c.missing.length ? ' (prix manquant : ' + c.missing.map(ingName).join(', ') + ')' : ''}.`; }
    if (p) { const f = projFull(p.x); if (!f.known) return `${p.x.name} : coût incomplet (${[...f.errors, ...f.missing.map(ingName), ...f.missingPreps.map(recName)].join(', ') || 'fabrication à régulariser'}).`; return `${p.x.name} : matières ${eur(f.food)}, fournitures ${eur(f.supplies)}, coût complet ${eur(f.complete)}, ${eur(f.perPortion)} par part. Dépense en magasin à prévoir : ${eur(E.projectSpend(S, p.x))}.`; }
  }
  if (/moins cher|ou acheter/.test(n)) {
    const ing = findI(n.replace(/ou|acheter|moins|cher|le|la|les/g, ' ')); if (!ing) return 'Pour quel ingrédient ?';
    const rs = E.refsOf(S, ing.id).map(r => [r, perKgOf(r)]).sort((a, b) => a[1] - b[1]);
    return `${ing.name}, d’après tes relevés :\n` + rs.map(([r, k]) => `• ${r.store} · ${r.name} : ${eur(k)}${perUnitLabel(ing.unit)} (relevé ${fd(E.lastPrice(r).date)})`).join('\n') + '\nCe ne sont pas des prix en direct.';
  }
  if (/courses/.test(n)) { const rows = E.buyList(S).filter(r => r.missing > 0); return rows.length ? `À acheter (${eur(rows.some(r=>r.spend==null)?null:rows.reduce((a,r)=>a+r.spend,0))}) :\n` + rows.map(r => !r.ref?'• '+ingName(r.ingId)+' · '+q(r.missing,E.ing(S,r.ingId).unit):`• ${r.packs} × ${r.ref.name} (${r.ref.store})`).join('\n') + '\nLa liste interactive est dans Projets › Courses.' : 'Tes stocks couvrent tous tes projets.'; }
  if (/demain|organise|aujourd/.test(n)) {
    const d = /aujourd/.test(n) ? E.today() : E.addDays(E.today(), 1); const ts = []; for (const p of E.activeProjects(S)) for (const t of p.tasks) if (t.day === d && !t.done) ts.push(`• ${t.t} (${p.name})`);
    return ts.length ? `${fdl(d)} :\n${ts.join('\n')}` : `Rien de prévu ${/aujourd/.test(n) ? 'aujourd’hui' : 'demain'}. Le prochain projet est « ${(E.activeProjects(S)[0] || {}).name || '—'} ».`;
  }
  if (/devis/.test(n)) { const p = E.activeProjects(S)[0]; if (p) { pushAct({ kind: 'quote', projectId: p.id, title: `Créer un devis pour « ${p.name} »`, detail: 'Lignes et prix proposés à partir des coûts et de ton taux de marque visé, modifiables en brouillon.' }); return 'À confirmer ci-dessous.'; } }
  return 'Je comprends surtout : stocks restants, achats (« j’ai acheté 2 kg de farine à 1,80 € »), utilisations, produits terminés, coûts, adaptations de recettes, comparaisons de prix, courses, planning et devis.';
}
function applyAct(a, k,dlc='') {
  if (k === 'no') { a.status = 'annulé'; return; }
  if (a.kind === 'buy') { const ref = E.ref(S, a.refId), ing = E.ing(S, ref.ingId); const total = k === 'unit' ? a.price * a.qty / (ing.unit === 'pc' ? 1 : 1000) : a.price; E.buy(S, a.refId, { packs: a.qty / ref.size, bulk:ing.unit!=="pc", dlc,total }); }
  if (a.kind === 'zero') E.correct(S, a.ingId, 0, 'produit terminé');
  if (a.kind === 'use') { const c = E.consume(S, a.ingId, a.qty, { type: 'utilisation perso' }); if (c.short) toast('Stock insuffisant : ' + q(c.short, E.ing(S, a.ingId).unit) + ' signalés comme manquants.'); }
  if (a.kind === 'set') E.correct(S, a.ingId, a.qty, 'déclaration assistant',dlc);
  if (a.kind === 'price') E.recordPrice(S, a.refId, a.price, 'relevé', { src: 'assistant' });
  if (a.kind === 'quote') { const x = makeQuote(E.proj(S, a.projectId)); setTimeout(() => go('quote', x.id), 50); }
  a.status = 'fait';
}
async function sendChat(text, extra) {
  if (!text.trim()) return;
  S.chat.push({ role: 'user', text }); if (S.chat.length > 60) S.chat = S.chat.slice(-60); save(); render();
  const tools = [
    { name: 'lire_donnees', description: 'Lit les données de Graméo. sujet: stocks | projets | recettes | courses | prix | planning', inputSchema: { type: 'object', properties: { sujet: { type: 'string' } }, required: ['sujet'] }, execute: ({ sujet }) => dataFor(sujet) },
    { name: 'calculer_recette', description: 'Calcule les quantités et le coût exact d’une recette multipliée par un facteur', inputSchema: { type: 'object', properties: { recette: { type: 'string' }, facteur: { type: 'number' } }, required: ['recette', 'facteur'] }, execute: ({ recette, facteur }) => { const r = S.recipes.map(x => ({ x, s: E.match(recette, x.name) })).filter(x => x.s).sort((a, b) => b.s - a.s)[0]; if (!r) throw new Error('recette inconnue'); const c = E.recipeCost(S, r.x.id, facteur); return { recette: r.x.name, facteur, lignes: r.x.lines.map(l => ({ groupe: l.group || undefined, nom: l.label || (l.type === 'r' ? recName(l.id) : ingName(l.id)), quantite: l.qs ? 'QS' : l.unk ? 'inconnue' : l.disp ? E.r2(l.disp.qty * facteur) : E.r2(l.qty * facteur), unite: l.disp ? l.disp.unit : l.type === 'r' ? 'g' : E.ing(S, l.id).unit })), cout_matieres_eur: c.missing.length || c.errors.length ? null : E.r2(c.total), prix_manquants: c.missing.map(ingName), avertissements: c.errors }; } },
    { name: 'comparer_recettes', description: 'Compare deux ou trois recettes (tes recettes, livres ou idées IA) par leurs noms ; renvoie les quantités ramenées à 1 kg et les écarts calculés', inputSchema: { type: 'object', properties: { recettes: { type: 'array', items: { type: 'string' } } }, required: ['recettes'] }, execute: ({ recettes }) => { const items = recettes.map(findAnyRecipe).filter(Boolean).map(compItem); if (items.length < 2) throw new Error('recettes introuvables'); return compSummary(items); } },
    { name: 'proposer_action', description: 'Propose une modification que l’utilisateur devra confirmer. type: achat (ingredient, quantite en g/ml/pièces, prix_total_eur) | utilisation (ingredient, quantite) | termine (ingredient) | corriger_stock (ingredient, quantite) | devis (projet)', inputSchema: { type: 'object', properties: { type: { type: 'string' }, ingredient: { type: 'string' }, quantite: { type: 'number' }, prix_total_eur: { type: 'number' }, projet: { type: 'string' } }, required: ['type'] }, execute: a => proposeFromClaude(a) }
  ];
  const ctx = `Tu es l’assistant de Graméo, application de laboratoire de pâtisserie de l’utilisateur. Réponds en français, brièvement, avec unités métriques, euros et dates françaises. Date du jour : ${fdl(E.today())}. Utilise les outils pour lire les données et calculer : n’invente aucun chiffre. Pour toute modification, appelle proposer_action ; rien n’est appliqué sans confirmation. Si une demande est ambiguë (prix total ou unitaire, quantité réellement consommée), pose une question.`;
  const hist = S.chat.filter(m => m.role !== 'act').slice(-10).map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text }));
  while (hist.length && hist[0].role !== 'user') hist.shift();
  hist[hist.length - 1] = { role: 'user', content: ctx + '\n\nDemande : ' + text + (extra ? '\n\nComparaison calculée par Graméo (chiffres exacts, ne les modifie pas) :\n' + extra + '\nExplique en pâtissier l’effet probable de ces différences sur la texture, le goût, la tenue et la conservation, en distinguant hypothèses et certitudes.' : '') };
  const cloud = !SAMPLE && aiMode() === 'cloud';
  if (!SAMPLE && !cloud) { S.chat.push({ role: 'assistant', text: (extra ? extra + '\n\nPour l’effet sur la texture et le goût, l’analyse par l’IA n’est pas disponible ici.' : localAssistant(text)) + (typeof SY !== 'undefined' && SY.sb && !SY.user ? '\n\n(Connecte-toi à ton compte Graméo pour que l’IA réponde.)' : '') }); save(); render(); return; }
  if ($('#typing')) $('#typing').innerHTML = '<div class="msg a">…</div>';
  if (cloud) {
    try { S.chat.push({ role: 'assistant', text: await cloudChat(hist, tools) }); }
    catch (e) { S.chat.push({ role: 'assistant', text: (e && e.message ? e.message : 'IA indisponible.') + '\n\nRéponse du moteur local :\n' + localAssistant(text) }); }
    save(); render(); return;
  }
  try {
    const res = await SAMPLE(hist, { tools, modelTier: 'default' });
    S.chat.push({ role: 'assistant', text: res.text || '…' });
  } catch (e) {
    S.chat.push({ role: 'assistant', text: (e && e.code === 'rate_limited' ? 'Limite d’utilisation atteinte. ' : 'Claude est indisponible. ') + 'Réponse du moteur local :\n' + localAssistant(text) });
  }
  save(); render();
}
function dataFor(s) {
  s = E.norm(s);
  if (/stock/.test(s)) return S.ings.filter(i => i.id !== 'eau').map(i => ({ ingredient: i.name, unite: i.unit, stock: E.r2(E.stock(S, i.id)), reserve: E.r2(E.reserved(S, i.id)), prix_reference: (() => { const r = E.favRef(S, i.id); return r ? { ref: r.name, magasin: r.store, prix: (E.lastPrice(r) || {}).price, par: q(r.size, r.unit), date: (E.lastPrice(r) || {}).date } : null; })() }));
  if (/projet/.test(s)) return S.projects.map(p => { const f = projFull(p); return { nom: p.name, date: p.date, statut: p.status, parts: p.portions, budget: p.budget, cout_matieres: E.r2(f.food), cout_complet: E.r2(f.complete), depense_magasin: E.r2(E.projectSpend(S, p)), recettes: p.items.map(i => recName(i.recipeId) + ' ×' + i.factor) }; });
  if (/recette/.test(s)) return S.recipes.filter(r => !r.archived && r.kind !== 'methode').map(r => ({ nom: r.name, categorie: r.cat, base: r.base, rendement_g: r.yield, parts: r.portions, cout: E.knownRecipeCost(S, r.id) }));
  if (/course/.test(s)) return E.buyList(S).filter(r => r.missing > 0).map(r => ({ ingredient: ingName(r.ingId), manque: E.r2(r.missing), paquets: r.packs, reference: r.ref && r.ref.name, depense: r.spend }));
  if (/prix/.test(s)) return S.refs.map(r => ({ ref: r.name, ingredient: ingName(r.ingId), magasin: r.store, historique: r.prices.map(p => [p.date, p.price, p.kind]) }));
  if (/planning|tache/.test(s)) return E.activeProjects(S).flatMap(p => p.tasks.map(t => ({ projet: p.name, jour: t.day, tache: t.t, fait: t.done })));
  return { erreur: 'sujet inconnu' };
}
function proposeFromClaude(a) {
  const ing = a.ingredient ? E.findIng(S, a.ingredient)[0] : null;
  if (a.type === 'achat' && ing) { const ref = E.favRef(S, ing.id); pushAct({ kind: 'buy', refId: ref.id, qty: a.quantite, price: a.prix_total_eur, title: `Achat : ${q(a.quantite, ing.unit)} de ${ing.name}`, detail: `${ref.name} · ${eur(a.prix_total_eur)} au total`, choices: [['total', 'Confirmer']] }); }
  else if (a.type === 'utilisation' && ing) pushAct({ kind: 'use', ingId: ing.id, qty: a.quantite, title: `Utilisation de ${q(a.quantite, ing.unit)} de ${ing.name}`, detail: 'Déduction par lots, hors projet.' });
  else if (a.type === 'termine' && ing) pushAct({ kind: 'zero', ingId: ing.id, title: `${ing.name} terminé`, detail: 'Stock remis à zéro avec un mouvement traçable.' });
  else if (a.type === 'corriger_stock' && ing) pushAct({ kind: 'set', ingId: ing.id, qty: a.quantite, title: `Corriger ${ing.name} à ${q(a.quantite, ing.unit)}`, detail: '' });
  else if (a.type === 'devis') { const p = S.projects.map(x => ({ x, s: E.match(a.projet || '', x.name) })).sort((x, y) => y.s - x.s)[0]; if (p) pushAct({ kind: 'quote', projectId: p.x.id, title: `Créer un devis pour « ${p.x.name} »`, detail: '' }); }
  else throw new Error('Action non reconnue ou ingrédient introuvable');
  return 'Proposition affichée à l’utilisateur, en attente de sa confirmation.';
}

/* ---- mode magasin ---- */
const SCANS = [];
VIEWS.shop = () => {
  const sel = SCANS.filter(s => s.cmp);
  return `<div style="display:flex;align-items:center;gap:6px;margin-top:8px"><button class="ib" data-act="back" aria-label="Retour">${ico('back', 2.2)}</button><span class="chip g">Mode magasin</span></div>
  <div class="hd" style="margin-top:0"><div><h1>En rayon</h1><p>Photographie un produit et son étiquette. Rien n’entre en stock sans ton accord.</p></div></div>
  <button class="btn p w" style="min-height:64px;font-size:17px" data-act="photo" data-mode="shop">${ico('cam')} Photographier un produit</button>
  <div class="btns" style="margin-top:8px"><button class="btn" data-act="barcode">${ico('bar')} Code-barres</button><button class="btn" data-go="courses">${ico('cart')} Ma liste</button></div>
  ${SCANS.length ? '' : `<div class="note" style="margin-top:14px">Essaie l’exemple simulé : <button class="lnk" data-act="demoScan" data-k="sucre">sucre Leclerc à 1,10 €</button> · <button class="lnk" data-act="demoScan" data-k="choco">pistoles 55 %</button> · <button class="lnk" data-act="demoScan" data-k="sucrecar">sucre Carrefour</button></div>`}
  ${SCANS.slice().reverse().map(scanCard).join('')}
  ${sel.length > 1 ? `<div class="sec"><h2>Comparaison</h2></div><div class="panel scroll"><table class="t"><thead><tr><th>Produit</th><th class="n">Prix</th><th class="n">€/kg ou L</th></tr></thead><tbody>${sel.sort((a, b) => a.kg - b.kg).map((s, i) => `<tr><td>${esc(s.name)}${i === 0 ? ' <span class="chip g">meilleur</span>' : ''}</td><td class="n">${eur(s.price)}</td><td class="n">${eur(s.kg)}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
};
function scanCard(s) {
  const ref = E.ref(S, s.refId), ing = ref ? E.ing(S, ref.ingId) : null, i = SCANS.indexOf(s);
  const prev = s.prev, evo = prev ? (s.price - prev.price) / prev.price : null;
  const st = ing ? E.stock(S, ing.id) : null, need = ing ? (E.allNeeds(S).ing[ing.id] || 0) : 0;
  const alts = ing ? E.refsOf(S, ing.id).filter(r => r.id !== s.refId && perKgOf(r) < s.kg) : [];
  const np = E.activeProjects(S).find(p => ing && E.projectNeeds(S, p).ing[ing.id]);
  return `<article class="panel" style="padding:16px;margin-top:14px;display:grid;gap:10px">
   <div style="display:flex;gap:12px;align-items:center">${s.photo ? `<img src="${esc(s.photo)}" alt="" style="width:64px;height:64px;border-radius:12px;object-fit:cover">` : `<span class="av" style="width:64px;height:64px">${ico('cam')}</span>`}<div style="flex:1"><b style="font-size:17px">${esc(s.name)}</b><div class="sm muted">${esc(s.store || '')}${s.sim ? ' · <span class="chip sim">simulation</span>' : s.ai ? ' · <span class="chip ai">analysé par Claude</span>' : ''}</div></div><div style="text-align:right"><b style="font:650 24px var(--ti)" class="num">${eur(s.price)}</b><div class="sm muted num">${eur(s.kg)}${ing ? perUnitLabel(ing.unit) : '/kg'}</div></div></div>
   ${prev ? `<div class="note ${evo > 0.001 ? 'a' : evo < -0.001 ? 'g' : ''}">${evo > 0.001 ? `Ce produit a augmenté de ${nf(evo * 100, 1)} % depuis ton dernier relevé (${eur(prev.price)} le ${fd(prev.date)}).` : evo < -0.001 ? `En baisse de ${nf(-evo * 100, 1)} % depuis ton dernier relevé (${eur(prev.price)}).` : 'Prix identique à ton dernier relevé.'} ${ing ? `Il te reste ${q(st, ing.unit)} à domicile${need ? ` et tu as besoin de ${q(need, ing.unit)} pour tes projets${np ? ' (prochain : ' + np.name + ')' : ''}` : ''}.` : ''}</div>` : `<div class="note">${ref ? 'Premier relevé pour cette référence.' : 'Produit inconnu : il sera créé à l’enregistrement.'}</div>`}
   ${alts.length ? `<div class="sm">Moins cher dans tes relevés : ${alts.map(r => `<b>${esc(r.store)}</b> ${esc(r.name)} à ${eur(perKgOf(r))}${perUnitLabel(r.unit)} (${fd(E.lastPrice(r).date)})`).join(' · ')}</div>` : ''}
   ${s.done ? `<span class="chip g">${esc(s.done)}</span>` : `<div class="btns"><button class="btn" data-act="scanDo" data-i="${i}" data-k="price">Enregistrer le prix</button><button class="btn" data-act="scanDo" data-i="${i}" data-k="cmp">${s.cmp ? 'Retirer de la comparaison' : 'Comparer'}</button><button class="btn" data-act="scanDo" data-i="${i}" data-k="list">Ajouter aux courses</button><button class="btn s" data-act="scanDo" data-i="${i}" data-k="buy">Acheté, ajouter au stock</button></div>`}
  </article>`;
}
const DEMO = {
  sucre: { name: 'Sucre en poudre 1 kg', brand: 'Marque Repère', size: 1000, unit: 'g', price: 1.10, kgShown: 1.10, store: 'E.Leclerc', barcode: '3564700000017', promo: null, composition: 'Sucre', allergens: [], traces: [], unsure: [] },
  choco: { name: 'Pistoles chocolat noir 55 % 1 kg', brand: 'Fournisseur pro', size: 1000, unit: 'g', price: 12.90, kgShown: 12.90, store: 'Metro', barcode: null, promo: null, composition: 'Pâte de cacao, sucre, beurre de cacao, émulsifiant : lécithine de soja', allergens: ['soja'], traces: ['lait'], unsure: ['barcode'] },
  sucrecar: { name: 'Sucre semoule 1 kg', brand: 'Carrefour', size: 1000, unit: 'g', price: 1.09, kgShown: 1.09, store: 'Carrefour', barcode: null, promo: null, composition: null, allergens: [], traces: [], unsure: ['barcode', 'composition'] },
  vanille: { name: 'Gousses de vanille Bourbon ×2', brand: 'Vahiné', size: 2, unit: 'pc', price: 4.95, kgShown: null, store: 'E.Leclerc', barcode: null, promo: '−20 % sur le 2e', composition: null, allergens: [], traces: [], unsure: ['barcode', 'composition', 'kgShown'] }
};
function matchRef(d) {
  const matches=S.refs.filter(r=>!r.archived && (d.barcode ? String(r.barcode||'')===String(d.barcode) :
    d.name && E.norm(r.name)===E.norm(d.name) && E.norm(r.brand||'')===E.norm(d.brand||'') && E.norm(r.store||'')===E.norm(d.store||'') && r.unit===d.unit && r.size===d.size));
  return matches.length===1 ? matches[0] : null;
}
function addScan(d, flags) {
  const ref = matchRef(d), prev = ref ? E.lastPrice(ref) : null;
  SCANS.push(Object.assign({ refId: ref ? ref.id : null, prev, name: ref ? ref.name : d.name, price: d.price, kg: d.size ? d.price / d.size * (d.unit === 'pc' ? 1 : 1000) : null, store: d.store, data: d, photo: flags.photo || '' }, flags));
}

/* ---- photo : produit / ticket / recette ---- */
let PH = null;
function photoSheet(mode) {
  PH = { mode, imgs: [], res: null, busy: false, sim: false, err: '' };
  const title = { product: 'Photographier un produit', shop: 'Produit en rayon', ticket: 'Ticket ou facture', recipe: 'Photo de recette' }[mode];
  sheet(title, photoBody);
}
function photoBody() {
  const m = PH.mode, canAI = !!aiMode();
  if (PH.res) return m === 'ticket' ? ticketReview() : m === 'recipe' ? recipeReview(PH.res) : productReview();
  return `<p class="muted sm">${m === 'ticket' ? 'Ticket papier, ticket numérique, facture ou bon de livraison.' : m === 'recipe' ? 'Recette imprimée, manuscrite, capture d’écran ou scan PDF.' : 'Plusieurs photos possibles : emballage, étiquette de prix, composition. Elles sont regroupées en une seule fiche.'}</p>
  <div style="display:flex;gap:10px;flex-wrap:wrap;margin:12px 0">${PH.imgs.map((im, i) => `<div style="position:relative"><img src="${im.url}" alt="" style="width:92px;height:92px;object-fit:cover;border-radius:14px"><button class="ib" style="position:absolute;top:-8px;right:-8px;width:30px;height:30px;background:var(--sf);box-shadow:var(--sh)" data-act="phRm" data-i="${i}" aria-label="Retirer">${ico('trash')}</button></div>`).join('')}
   <button class="btn" style="width:92px;height:92px;flex-direction:column;font-size:12.5px" data-act="phAdd">${ico('cam')}Ajouter</button></div>
  ${PH.err ? `<div class="note r">${esc(PH.err)}</div>` : ''}
  ${aiNote(canAI)}
  <div class="btns" style="margin-top:12px">${canAI ? `<button class="btn p" data-act="phAnalyze" ${PH.imgs.length && !PH.busy ? '' : 'disabled'}>${PH.busy ? 'Lecture en cours…' : 'Lire ' + PH.imgs.length + ' photo' + (PH.imgs.length > 1 ? 's' : '')}</button>` : ''}
   ${!canAI && typeof SY !== 'undefined' && SY.sb && !SY.user ? '<button class="btn p" data-act="syncLogin">Se connecter</button>' : ''}
   ${m !== 'ticket' ? `<button class="btn" data-act="phManual" ${PH.busy ? 'disabled' : ''}>Remplir moi-même</button>` : ''}
   ${window.claude ? (m === 'ticket' ? '<button class="btn" data-act="phSim">Exemple simulé de ticket</button>' : m === 'recipe' ? '<button class="btn" data-act="phSim">Exemple simulé (démo)</button>' : Object.keys(DEMO).map(k => `<button class="btn" data-act="phSim" data-k="${k}">Démo : ${esc(DEMO[k].name.split(' ').slice(0, 3).join(' '))}</button>`).join('')) : ''}</div>`;
}
const PROMPTS = {
  product: `Analyse ces photos d’UN produit alimentaire en magasin (emballage, étiquette de prix, composition). Réponds en JSON strict : {"name":string|null,"brand":string|null,"size":number|null,"unit":"g"|"ml"|"pc"|null,"price":number|null,"kgShown":number|null,"store":string|null,"barcode":string|null,"promo":string|null,"composition":string|null,"allergens":[string],"traces":[string],"unsure":[string]}. size = poids ou volume net dans l'unité (1 kg => 1000, "g"). kgShown = prix au kg ou au litre affiché. allergens/traces parmi: gluten, crustaces, oeufs, poissons, arachides, soja, lait, fruits_coque, celeri, moutarde, sesame, sulfites, lupin, mollusques. N’invente rien : null si non visible. Liste dans unsure les noms de champs incertains.`,
  ticket: `Lis ce ticket de caisse ou cette facture. JSON strict : {"store":string|null,"date":"AAAA-MM-JJ"|null,"total":number|null,"lines":[{"label":string,"qty":number,"total":number,"discount":number|null}],"unsure":[string]}. total de ligne = montant payé après remise immédiate. N’invente rien ; null si illisible.`,
  recipe: `Tu lis une ou plusieurs photos de pages d'un livre ou d'une fiche de boulangerie-pâtisserie (dans l'ordre).
Décide d'abord la nature du document :
- "recette" : il y a une liste d'ingrédients avec des quantités ;
- "methode" : c'est une méthode ou technique de travail sans liste d'ingrédients chiffrée (tourage, façonnage, pliage, pochage, tempérage, cuisson…) ;
- "autre" : ni l'un ni l'autre.
JSON : {"kind":"recette"|"methode"|"autre","name":string|null,
"yield":{"qty":number|null,"unit":"pièces"|"parts"|"personnes"|"g"|null,"text":string|null},
"ingredients":[{"name":string,"qty":number|null,"unit":"g"|"ml"|"pc"|null,"text":string,"group":string|null}],
"steps":[{"t":string,"min":number,"page":number,"box":[number,number,number,number]|null}],
"temp":string|null,"unsure":[string]}
Détails :
- name : le titre exact de la recette ou de la méthode tel qu'imprimé.
- yield : le rendement écrit (« pour 25 pièces » → qty 25, unit "pièces" ; « 8 personnes » → "personnes" ; « 6 à 8 parts » → qty 8, unit "parts", text "6 à 8 parts" ; « 1,2 kg de pâte » → qty 1200, unit "g"). Croissants, pains au chocolat, chouquettes, macarons, cookies, baguettes… se comptent en "pièces", jamais en parts. Si aucun rendement n'est écrit : qty null, unit null.
- ingredients : un par ligne de la liste, dans l'ordre. qty converti en unité de base : kg → g (1 kg = 1000 g), cl et l → ml, « 3 œufs » → qty 3, unit "pc". name garde les précisions utiles telles qu'écrites : type de farine (« Farine T55 », « Farine T45 »), pourcentage (« Crème liquide 35 % »), état (« Beurre doux », « Beurre de tourage »). text = la ligne exacte imprimée. group = le sous-titre de la liste s'il y en a un (« Détrempe », « Beurre de tourage », « Dorure »), sinon null. Une quantité en pourcentage du boulanger sans poids : qty null et recopie-la dans text.
- steps : les étapes dans l'ordre, reformulées au plus près du texte. min = durée indiquée en minutes (0 si aucune). page = index de la photo (0 = première). box = zone [x, y, largeur, hauteur] en fractions (0 à 1) de la photo ou du schéma qui illustre l'étape, sinon null.
- temp : température de cuisson écrite (« 180 °C »), sinon null.
Règles absolues : recopie uniquement ce qui est écrit ou clairement visible sur les images ; n'invente, ne complète et ne devine jamais une valeur ; mets null quand c'est absent ou illisible ; liste dans "unsure" les champs douteux. Réponds en français, en JSON strict, sans texte autour.`,
  cover: `Tu lis la photo d'une couverture (ou d'une page de titre ou d'un dos) d'un livre de cuisine, de boulangerie ou de pâtisserie.
JSON : {"title":string|null,"subtitle":string|null,"author":string|null,"publisher":string|null,"year":string|null,"unsure":[string]}
title = titre principal tel qu'imprimé ; author = auteur(s) ou chef(s), séparés par « , » ; publisher = maison d'édition seulement si son nom ou son logo est lisible ; year = année seulement si elle est imprimée.
Règles absolues : recopie uniquement ce qui est écrit ou clairement visible sur les images ; n'invente, ne complète et ne devine jamais une valeur ; mets null quand c'est absent ou illisible ; liste dans "unsure" les champs douteux. Réponds en français, en JSON strict, sans texte autour.`
};
/* lecture des photos : Claude dans l'artifact, sinon Gemini via le serveur Graméo (compte connecté) */
const aiMode = () => (SAMPLE && SAMPLE_IMG) ? 'claude' : (typeof SY !== 'undefined' && SY.user && SY.sb ? 'cloud' : null);
function aiNote(canAI) {
  if (aiMode() === 'claude') return '<div class="note g">Lecture par Claude : seuls les éléments visibles sont repris, les champs incertains sont signalés.</div>';
  if (aiMode() === 'cloud') return '<div class="note g">Lecture par l’IA Gemini (offre gratuite) : seuls les éléments visibles sont repris, à vérifier avant d’enregistrer. Les photos sont envoyées à Google pour la lecture.</div>';
  if (typeof SY !== 'undefined' && SY.sb) return '<div class="note a">Connecte-toi (compte Graméo) pour que tes photos soient lues automatiquement. Sinon, remplis la fiche toi-même : tes photos restent jointes.</div>';
  return window.claude ? '<div class="note a">Lecture d’image indisponible ici. Les boutons « démo » chargent un exemple prédéfini : ta photo n’est pas lue.</div>' : '<div class="note a">Lecture automatique indisponible : remplis la fiche toi-même, tes photos restent jointes.</div>';
}
async function readImages(task, blobs) {
  if (SAMPLE && SAMPLE_IMG) {
    const p = PROMPTS[task]; let v;
    try { v = await SAMPLE.json(p, { images: blobs, modelTier: 'default' }); }
    catch (e) { if (e && (e.code === 'not_granted' || e.code === 'rate_limited')) throw e; const t = await SAMPLE(p + ' Réponds uniquement avec le JSON.', { images: blobs }); v = JSON.parse(t.text.slice(t.text.indexOf('{'), t.text.lastIndexOf('}') + 1)); }
    return v;
  }
  return cloudRead(task, blobs);
}
async function analyzePhotos() {
  PH.busy = true; PH.err = ''; refreshSheet();
  try {
    const task = PH.mode === 'shop' ? 'product' : PH.mode;
    const v = await readImages(task, PH.imgs.map(i => i.blob));
    PH.res = normalizeRes(v); PH.sim = false; PH.ai = true; PH.src = aiMode();
  } catch (e) { PH.err = e && e.code === 'rate_limited' ? 'Limite d’utilisation atteinte : réessaie plus tard, ou remplis la fiche toi-même.' : (e && e.message ? e.message : 'Lecture impossible.') + ' Tu peux remplir la fiche toi-même.'; }
  PH.busy = false; refreshSheet();
}
function normRecipe(v) {
  v = v || {}; v.kind = ['recette', 'methode', 'autre'].includes(v.kind) ? v.kind : 'recette';
  v.ingredients = (v.ingredients || []).filter(x => x && x.name).map(x => Object.assign({}, x, { qty: x.qty == null || x.qty === '' || isNaN(+x.qty) ? null : +x.qty, unit: ['g', 'ml', 'pc'].includes(x.unit) ? x.unit : x.unit || null }));
  v.steps = v.steps || []; v.unsure = v.unsure || [];
  const y = v.yield && typeof v.yield === 'object' ? v.yield : null;
  if (y) { if (y.unit === 'g' && y.qty) v.yield_g = +y.qty; else if (y.qty) { v.portions = +y.qty; v.pu = ['pièces', 'parts', 'personnes'].includes(y.unit) ? y.unit : 'parts'; } v.yieldText = y.text || ''; }
  else if (typeof v.yield === 'number' && !v.yield_g) v.yield_g = v.yield;
  return v;
}
function normalizeRes(v) {
  v = v || {}; v.unsure = v.unsure || []; v.allergens = v.allergens || []; v.traces = v.traces || [];
  if (PH.mode === 'ticket') { v.lines = (v.lines || []).map(l => Object.assign({ qty: 1 }, l)); return v; }
  if (PH.mode === 'recipe') return normRecipe(v);
  for (const k of ['name', 'brand', 'size', 'price', 'store', 'barcode']) if (v[k] == null && !v.unsure.includes(k)) v.unsure.push(k);
  return v;
}
function productReview() {
  const d = PH.res, uns = k => d.unsure.includes(k) || d[k] == null ? 'unc' : '';
  const calcKg = d.price && d.size ? d.price / d.size * (d.unit === 'pc' ? 1 : 1000) : null, incoherent = calcKg && d.kgShown && Math.abs(calcKg - d.kgShown) / d.kgShown > .03;
  const ref = matchRef(d), pk = ingPick(d, ref);
  setTimeout(()=>{pdUnitNote();if($('#pdExpiry'))offerInputs(d.offerDraft||{});},0);
  return `${PH.src === 'off' ? '<div class="note a"><b>Open Food Facts</b> : fiche collaborative trouvée par le code-barres, à vérifier sur l’emballage. Le prix et le magasin n’y figurent pas : complète-les.</div>' : PH.src === 'manual' ? '<div class="note">Saisie à la main : le code-barres lu est déjà rempli.</div>' : PH.sim ? '<div class="note a"><b>Simulation</b> : réponse prédéfinie, ta photo n’a pas été analysée.</div>' : (PH.src === 'cloud' ? '<div class="note g">Lu par l’IA Gemini. Vérifie les champs surlignés avant d’enregistrer.</div>' : '<div class="note g">Analysé par Claude. Vérifie les champs surlignés.</div>')}
  ${PH.imgs.length ? `<div style="display:flex;gap:8px;margin-top:10px">${PH.imgs.map(im => `<img src="${im.url}" alt="" style="width:56px;height:56px;object-fit:cover;border-radius:10px">`).join('')}</div>` : ''}
  <label class="f"><span>Nom</span><input class="i ${uns('name')}" id="pdN" value="${esc(d.name || '')}" placeholder="non visible"></label>
  <div class="grid2"><label class="f"><span>Marque</span><input class="i ${uns('brand')}" id="pdB" value="${esc(d.brand || '')}" placeholder="non visible"></label><label class="f"><span>Magasin</span><input class="i ${uns('store')}" id="pdS" value="${esc(d.store || '')}" placeholder="non identifié"></label>
  <label class="f"><span>Contenance</span><input class="i ${uns('size')}" inputmode="decimal" id="pdQ" value="${d.size ?? ''}"></label><label class="f"><span>Unité</span><select class="i" id="pdU">${['g', 'ml', 'pc'].map(u => `<option ${d.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select></label>
  <label class="f"><span>Paquets dans l’article</span><input class="i" inputmode="numeric" id="pdBg" value="${d.bags || ''}" placeholder="1"></label><label class="f"><span>Pièces dans l’article</span><input class="i" inputmode="numeric" id="pdPc" value="${d.pcs || ''}" placeholder="ex. 24 biscuits"></label>
  <label class="f"><span>Prix affiché (€)</span><input class="i ${uns('price')}" inputmode="decimal" id="pdP" value="${d.price != null ? String(d.price).replace('.', ',') : ''}"></label><label class="f"><span>Prix au kg/L ${d.kgShown != null ? '(étiquette)' : '(calculé)'}</span><input class="i ${d.kgShown != null ? uns('kgShown') : ''}" inputmode="decimal" id="pdK" ${d.kgShown != null ? 'data-manual="1"' : ''} value="${d.kgShown != null ? d.kgShown : calcKg != null ? String(E.r2(calcKg)).replace('.', ',') : ''}"></label>
  <label class="f"><span>Code-barres</span><input class="i ${uns('barcode')}" inputmode="numeric" id="pdC" value="${esc(d.barcode || '')}" placeholder="non visible"></label><label class="f"><span>Note sur l’offre</span><input class="i" id="pdPr" value="${esc(d.promo || '')}" placeholder="aucune visible"></label></div>
  <label class="f"><span>Composition</span><textarea class="i ${uns('composition')}" id="pdCo" placeholder="non visible">${esc(d.composition || '')}</textarea></label>
  ${aiMode() ? `<button class="btn w" style="margin-top:8px" data-act="pdCompo" ${PH.compoBusy ? 'disabled' : ''}>${ico('cam')}${PH.compoBusy ? 'Lecture de la composition…' : d.composition ? 'Relire la composition en photo' : 'Lire la composition en photo'}</button>` : ''}
  <div class="sm" id="pdAl" style="margin-top:8px">${pdAlHTML(d.allergens, d.traces, d.composition)}</div>
  <div id="pdKc">${pdKcHTML(d.price, d.size, d.unit, d.kgShown)}</div>
  <label class="f"><span>Ingrédient générique</span><input class="i" id="pdFamily" list="pdFamilies" maxlength="70" autocomplete="off" placeholder="Ex. Beurre, Farine, Sucre" value="${esc(pk.newName)}" data-auto="${esc(pk.newName)}" ${ref?'readonly':''}></label>
  <datalist id="pdFamilies">${[...new Set(['Beurre','Farine','Sucre',...S.ings.map(i=>E.familyOf(i))])].sort((a,b)=>a.localeCompare(b,'fr')).map(n=>`<option value="${esc(n)}"></option>`).join('')}</datalist>
  <input type="hidden" id="pdI" value="${esc(pk.pre)}"><div id="pdUn"></div>
  <p class="xs muted" style="margin-top:5px">${ref?'Référence déjà enregistrée.':'Vérifie la famille. Le nom commercial et la marque restent sur le produit.'}</p>
  ${ref ? `<div class="note g" style="margin-top:10px">Produit connu : <b>${esc(ref.name)}</b>. Sa fiche sera mise à jour, sans doublon.</div>` : '<div class="note" style="margin-top:10px">Nouvelle référence : elle sera créée sous l’ingrédient choisi.</div>'}
  <div class="f" style="margin-top:12px"><span>Quantité achetée (pour « Acheté »)</span>${qtyStepper('pdX', 1)}</div><div id="pdXc" class="xs muted" style="margin-top:4px">${pdXHTML(d.price, d.size, d.unit, 1)}</div>
  ${offerFields('pd',d.offerDraft||{})}
  <div class="grid2"><label class="f">Date limite du lot<input class="i" type="date" id="pdExpiry"  value="${esc(d.stockExpiry||'')}"></label><label class="f">N° de lot<input class="i" id="pdLot" placeholder="Facultatif" value="${esc(d.stockLot||'')}"></label></div>
  <div class="xs muted">Facultatif · seulement pour l’achat. Si les dates diffèrent, enregistre chaque lot séparément.</div>
  <div class="btns" style="margin-top:14px"><button class="btn" data-act="pdSave" data-k="price">Enregistrer le prix seulement</button><button class="btn" data-act="pdSave" data-k="list">Ajouter aux courses</button><button class="btn s" data-act="pdSave" data-k="buy">Acheté : ajouter au stock</button></div>
  <p class="xs muted">Une photo en rayon n’est jamais un achat : seul le dernier bouton crée une entrée en stock.</p>`;
}
/* composition en photo : seuls la composition, les allergènes et les traces sont remplis ; le reste de la fiche ne bouge pas */
function pdKeep() {
  const d = PH.res, k = $('#pdK');
  Object.assign(d, { offerDraft:readOffer(),stockExpiry:val('pdExpiry'),stockLot:val('pdLot'),family:val('pdFamily').trim(), name: val('pdN').trim(), brand: val('pdB').trim(), store: val('pdS').trim(), size: numv('pdQ') || null, unit: val('pdU'), price: val('pdP').trim() ? numv('pdP') : null, barcode: val('pdC').trim() || null, promo: val('pdPr').trim(), composition: val('pdCo').trim() });
  if (k && k.dataset.manual) d.kgShown = numv('pdK');
  return { ing: val('pdI'), n: val('pdX') };
}
ACT.pdCompo = async () => {
  if (PH.compoBusy) return;
  const fs = await pickFiles('image/*', false); if (!fs.length) return;
  let img; try { const c = await compress(fs[0], 1600, .85); img = { url: c.dataUrl, blob: c.blob }; } catch (e) { return toast(e.message || 'Photo illisible.'); }
  const keep = pdKeep(); PH.compoBusy = true; refreshSheet();
  const back = () => setTimeout(() => { const i = $('#pdI'); if (i && keep.ing) i.value = keep.ing; const x = $('#pdX'); if (x && keep.n) x.value = keep.n; pdCalc(); pdUnitNote(); }, 0);
  try {
    const v = await readImages('product', [img.blob]) || {}, d = PH.res;
    const comp = typeof v.composition === 'string' ? v.composition.trim() : '';
    if (!comp) { toast('Composition non lue : rapproche-toi et prends la liste bien à plat.'); return; }
    const okA = a => E.ALG.some(([k]) => k === a);
    d.composition = comp; d.allergens = (v.allergens || []).filter(okA); d.traces = (v.traces || []).filter(a => okA(a) && !d.allergens.includes(a));
    d.unsure = (d.unsure || []).filter(k => k !== 'composition'); if ((v.unsure || []).includes('composition')) d.unsure.push('composition');
    PH.imgs.push(img); toast('Composition lue : vérifie-la avec l’emballage.');
  } catch (e) { toast(e && e.code === 'rate_limited' ? 'Limite d’utilisation atteinte : réessaie plus tard.' : 'Lecture impossible : ' + (e && e.message || 'réessaie.')); }
  finally { PH.compoBusy = false; refreshSheet(); back(); }
};
/* prix au kg calculé en direct, et contrôle avec l'étiquette si elle a été saisie */
function pdKcHTML(price, size, unit, shown) {
  const c = price > 0 && size > 0 ? price / size * (unit === 'pc' ? 1 : 1000) : null, per = unit === 'pc' ? '/pièce' : unit === 'ml' ? '/L' : '/kg';
  if (c == null) return '';
  if (shown > 0 && Math.abs(c - shown) / shown > .03) return `<div class="note r" style="margin-top:10px">Incohérence : ${eur(price)} pour ${q(size, unit)} donne ${eur(c)}${per}, l’étiquette indique ${eur(shown)}${per}. Vérifie le poids ou le prix.</div>`;
  return `<div class="note g" style="margin-top:10px">${shown > 0 ? 'Cohérent avec l’étiquette : ' : 'Prix calculé : '}<b>${eur(c)}${per}</b> (${eur(price)} pour ${q(size, unit)}).</div>`;
}
function pdXHTML(price, size, unit, n) { if (!(size > 0)) return ''; const bg = numv('pdBg') > 1 ? numv('pdBg') * n : 0, pc = numv('pdPc') > 0 ? numv('pdPc') * n : 0; return `${n} × ${q(size, unit)} = <b>${q(size * n, unit)}</b>${pc ? ' · ' + q(pc, 'pc') : ''}${bg ? ' · ' + nf(bg, 1) + ' paquets' : ''} en stock${price > 0 ? ` · ${n} × ${eur(price)} = <b>${eur(E.r2(price * n))}</b>` : ''}`; }
function pdCalc() {
  if($('#offerBox'))offerPreview();
  const x = $('#pdXc'); if (x) x.innerHTML = pdXHTML(numv('pdP'), numv('pdQ'), val('pdU'), Math.max(1, Math.round(numv('pdX') || 1)));
  const k = $('#pdK'), o = $('#pdKc'); if (!k || !o) return;
  const p = numv('pdP'), sz = numv('pdQ'), u = val('pdU'), c = p > 0 && sz > 0 ? p / sz * (u === 'pc' ? 1 : 1000) : null;
  if (!k.dataset.manual) k.value = c != null ? String(E.r2(c)).replace('.', ',') : '';
  o.innerHTML = pdKcHTML(p, sz, u, k.dataset.manual ? numv('pdK') : null);
}
// nom sans la contenance : « Farine de blé T45 1 kg » → « Farine de blé T45 »
const prodBaseName = n => (String(n || '').replace(/\s*[-–,]?\s*\d+(?:[.,]\d+)?\s*(?:kg|g|gr|ml|cl|l)\b.*$/i, '').replace(/\s*[x×]\s*\d+.*$/i, '').trim() || String(n || '').trim());
const byFr = (a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
function ingPick(d,ref){
  const current=ref&&E.ing(S,ref.ingId);
  const title=prodBaseName(d.name),brand=E.norm(d.brand);
  const stripped=brand&&E.norm(title).startsWith(brand+' ')?E.norm(title).slice(brand.length+1):'';
  const family=current?E.familyOf(current):d.family||E.familyName(title,d.genericName)||E.familyName(stripped)||prodBaseName(d.genericName||title);
  const newName=String(family||'').trim().slice(0,70);
  const exact=current||S.ings.find(i=>newName&&E.norm(i.name)===E.norm(newName));
  return {newName,pre:exact?.id||(newName?'new':'')};
}
function syncFamily(){
  const input=$('#pdFamily'),hidden=$('#pdI');if(!input||!hidden)return;
  const d={name:val('pdN'),brand:val('pdB'),size:numv('pdQ'),unit:val('pdU'),store:val('pdS'),barcode:val('pdC').trim()};
  const ref=matchRef(d),automatic=ingPick({...d,genericName:PH.res.genericName},ref);
  if(ref||input.readOnly||input.value===input.dataset.auto){
    input.value=automatic.newName;input.dataset.auto=input.value;
  }
  input.readOnly=!!ref;
  const family=input.value.trim();
  hidden.value=family&&E.norm(family)?ingPick({...d,family},ref).pre:'';
}
function exactIngredient(name,unit){
  name=String(name||'').trim();
  if(!E.norm(name))throw Error('Indique le nom de l’ingrédient.');
  const existing=S.ings.find(i=>E.norm(i.name)===E.norm(name));
  if(existing)return existing;
  const ing={id:E.uid('i'),name:name[0].toUpperCase()+name.slice(1),unit,cat:'Divers',syn:[],alg:{},algDoc:false,tech:{},fav:'',perish:['beurre','creme','lait','mascarpone','yaourt'].includes(E.norm(name))};
  S.ings.push(ing);return ing;
}
document.addEventListener('input',e=>{
  if(['pdN','pdB','pdS','pdC','pdQ','pdFamily'].includes(e.target?.id)){
    if(e.target.id==='pdFamily')e.target.dataset.auto='\u0001';
    syncFamily();pdUnitNote();
  }
});
document.addEventListener('input', e => { const t = e.target; if (!t || !t.id) return; if (t.id === 'pdK') t.dataset.manual = t.value.trim() ? '1' : ''; if (['pdP', 'pdQ', 'pdK', 'pdX'].includes(t.id)) pdCalc(); if (['pdQ', 'pdC', 'pdN', 'pdPc'].includes(t.id)) pdUnitNote(); if (['pdBg', 'pdPc'].includes(t.id)) pdCalc(); if (t.id === 'pdCo' && PH && PH.res) { const o = $('#pdAl'); if (o) o.innerHTML = pdAlHTML(PH.res.allergens, PH.res.traces, t.value); } });
document.addEventListener('click', e => { const x = e.target.closest && e.target.closest('[data-for="pdX"]'); if (!x) return; const i = $('#pdX'); if (i) { i.value = Math.max(1, Math.round(numv('pdX') || 1) + +x.dataset.step); pdCalc(); } });
document.addEventListener('change',e=>{if(e.target?.id==='pdU'){syncFamily();pdCalc();pdUnitNote();}});
function readProductForm() {
  const d = Object.assign({}, PH.res, { family:val('pdFamily').trim(), name: val('pdN').trim(), brand: val('pdB').trim(), store: val('pdS').trim(), size: numv('pdQ'), unit: val('pdU'), price: numv('pdP'), kgShown: $('#pdK') && $('#pdK').dataset.manual ? numv('pdK') : null, barcode: val('pdC').trim() || null, promo: val('pdPr').trim(), composition: val('pdCo').trim(), bags: Math.max(0, Math.round(numv('pdBg') || 0)), pcs: Math.max(0, Math.round(numv('pdPc') || 0)) });
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(val('pdP').trim()) || !/^\d+(?:[.,]\d+)?$/.test(val('pdQ').trim()) || !d.name || !(d.size > 0) || !Number.isFinite(d.price) || d.price < 0 || !Number.isFinite(d.size)) throw new Error('Nom, contenance et prix sont nécessaires.');
  return d;
}
/* g ↔ ml : 1 ml compté comme 1 g (crème, lait…), affiché avant l'enregistrement ; les pièces ne se convertissent jamais */
const GML = ['g', 'ml'];
function unitTarget(d, ingId) { if (ingId && ingId !== 'new' && ingId !== 'all') return E.ing(S, ingId); const r = matchRef(d); return r ? E.ing(S, r.ingId) : null; }
function alignUnit(d, ing) {
  if (ing && d.unit !== ing.unit && GML.includes(d.unit) && GML.includes(ing.unit)) {
    const rho=Number(ing.density);
    if(!(rho>0&&Number.isFinite(rho)))throw Error('Densité inconnue. Saisis la quantité en '+ing.unit+' ou renseigne la densité sur la fiche.');
    const size=d.unit==='ml'?d.size*rho:d.size/rho;
    if(!(size>0&&Number.isFinite(size)))throw Error('Vérifie la quantité.');
    d.size=size;d.fromUnit=d.unit;d.unit=ing.unit;
  }
  else if (ing && ing.unit === 'pc' && GML.includes(d.unit) && d.pcs > 0) { d.pieceW = d.size / d.pcs; d.fromUnit = d.unit; d.unit = 'pc'; d.size = d.pcs; }
  return d;
}
function pdUnitNote() {
  const o = $('#pdUn'); if (!o) return;
  const u = val('pdU'), sz = numv('pdQ'), ing = unitTarget({ barcode: val('pdC').trim() || null, name: val('pdN').trim(), brand: val('pdB').trim(), store: val('pdS').trim(), unit: u, size: sz }, val('pdI'));
  if (!ing || ing.unit === u) { o.innerHTML = ''; return; }
  const nm = '« ' + esc(ing.name) + ' »', pcs = x => x === 'pc' ? 'en pièces' : 'en ' + x;
  o.innerHTML = GML.includes(u) && GML.includes(ing.unit)
    ? `<div class="note a" style="margin-top:8px">${nm} se compte ${pcs(ing.unit)}. ${Number(ing.density)>0 && sz>0 ? q(sz,u)+' → '+q(u==='ml'?sz*ing.density:sz/ing.density,ing.unit)+' · '+nf(ing.density,4)+' g/ml' : 'Indique la quantité dans cette unité ou renseigne la densité sur la fiche.'}</div>`
    : ing.unit === 'pc' && GML.includes(u) && numv('pdPc') > 0 ? `<div class="note a" style="margin-top:8px">${nm} se compte en pièces : l’article sera compté <b>${q(numv('pdPc'), 'pc')}</b>${sz > 0 ? ` (${q(sz, u)})` : ''}.</div>`
    : `<div class="note r" style="margin-top:8px">${nm} se compte ${pcs(ing.unit)} : choisis l’unité ${esc(ing.unit)}${ing.unit === 'pc' ? ', ou indique le nombre de pièces dans l’article' : ''}, ou un autre ingrédient.</div>`;
}
/* allergènes repérés dans la composition (en plus de ceux lus) : mieux vaut signaler un allergène de trop qu'en oublier un.
   Exclus : beurre de cacao, noix de coco, lait de coco, noix de muscade, beurre de karité… */
// limites de mot compatibles avec les lettres accentuées et les anciens iPhone (pas de lookbehind)
const algRe = w => new RegExp('(^|[^\\p{L}])(' + w + ')(?![\\p{L}])', 'u');
const ALG_WORDS = [
  ['gluten', algRe('bl[ée]s?|froment|seigle|orge|avoine|[ée]peautre|kamut|gluten')],
  ['crustaces', algRe('crustac[ée]s?|crevettes?|crabes?|homards?|langoustines?|langoustes?|[ée]crevisses?')],
  ['oeufs', algRe('œufs?|oeufs?|ovoproduits?|albumine')],
  ['poissons', algRe('poissons?|anchois|thon|saumon|morue|cabillaud|sardines?|colin|merlu')],
  ['arachides', algRe('arachides?|cacahu[èe]tes?')],
  ['soja', algRe('soja')],
  ['lait', algRe('lait|laitiers?|beurre|cr[èe]me|fromages?|lactose|lactos[ée]rum|babeurre|mascarpone|yaourt|cas[ée]ines?|cas[ée]inates?')],
  ['fruits_coque', algRe('fruits? [àa] coques?|amandes?|noisettes?|noix|pistaches?|cajou|p[ée]can|macadamia')],
  ['celeri', algRe('c[ée]leri')],
  ['moutarde', algRe('moutarde')],
  ['sesame', algRe('s[ée]same')],
  ['sulfites', algRe('sulfites?|disulfites?|m[ée]tabisulfites?|anhydride sulfureux')],
  ['lupin', algRe('lupin')],
  ['mollusques', algRe('mollusques?|moules?|hu[îi]tres?|calmars?|seiches?|escargots?|poulpes?|coquilles? saint-jacques')],
];
function algFromText(text) {
  const t = String(text || '').toLowerCase().replace(/[’']/g, ' ')
    .replace(/beurre de (cacao|karit[ée])|(noix|lait|cr[èe]me) de coco|noix de muscade|sans (gluten|lactose|lait)/g, ' ');
  const cut = t.search(/peut contenir|traces? (de|d |éventuelles)|fabriqu[ée] dans un atelier/);
  const main = cut < 0 ? t : t.slice(0, cut), rest = cut < 0 ? '' : t.slice(cut);
  const al = ALG_WORDS.filter(([, re]) => re.test(main)).map(([k]) => k);
  return { allergens: al, traces: ALG_WORDS.filter(([k, re]) => re.test(rest) && !al.includes(k)).map(([k]) => k) };
}
function algMerge(allergens, traces, composition) {
  const f = algFromText(composition), al = [...new Set([...(allergens || []), ...f.allergens])];
  return { allergens: al, traces: [...new Set([...(traces || []), ...f.traces])].filter(a => !al.includes(a)), added: f.allergens.filter(a => !(allergens || []).includes(a)), addedT: f.traces.filter(a => !(traces || []).includes(a) && !al.includes(a)) };
}
function pdAlHTML(allergens, traces, composition) {
  const m = algMerge(allergens, traces, composition), nm = k => (E.ALG.find(([a]) => a === k) || [k, k])[1];
  const chip = (k, c, add) => `<span class="chip ${c}">${esc(nm(k))}${add ? ' *' : ''}</span>`;
  return `Allergènes : ${m.allergens.length ? m.allergens.map(a => chip(a, 'r', m.added.includes(a))).join(' ') : '<span class="muted">aucun lu</span>'} · Traces : ${m.traces.length ? m.traces.map(a => chip(a, 'a', m.addedT.includes(a))).join(' ') : '<span class="muted">aucune lue</span>'}`
    + (m.added.length || m.addedT.length ? '<div class="xs muted" style="margin-top:4px">* repéré dans la composition, ajouté par prudence : vérifie sur l’emballage.</div>' : '');
}
function saveProduct(d, ingId) {
  alignUnit(d, unitTarget(d, ingId));
  { const m = algMerge(d.allergens, d.traces, d.composition); d.allergens = m.allergens; d.traces = m.traces; }
  let ref = matchRef(d);
  if(!ref && d.barcode && S.refs.some(x=>x.barcode===d.barcode))throw Error('Code-barres déjà utilisé. Vérifie les références archivées ou en double.');
  if(ref && (ref.unit!==d.unit || ref.size!==d.size)) throw Error('Conditionnement différent pour ce code-barres. Vérifie la fiche.');
  const fresh=!ref, before=ref?.composition||'';
  if (!ref) {
    if (!ingId) { const ni = d.family?exactIngredient(d.family,d.unit):ensureIng(prodBaseName(d.name), d.unit); ingId = ni.id; }
    ref = { id: E.uid('r'), ingId, name: d.name, brand: d.brand || '', store: d.store || '', size: d.size, unit: E.ing(S, ingId).unit, barcode: d.barcode || '', tag: '', prices: [], confirmedAt: '', composition: d.composition || '', promo: d.promo || '' };
    S.refs.push(ref); const ing = E.ing(S, ingId); if (!ing.fav) ing.fav = ref.id;
  } else { if (d.barcode && !ref.barcode) ref.barcode = d.barcode; if (d.composition) ref.composition = d.composition; }
  if (d.bags > 1) ref.bags = d.bags; if (d.pcs > 0) ref.pcs = d.pcs;
  const ing=E.ing(S,ref.ingId);
  if (ing && !(ing.pieceW > 0)) { if (d.pieceW > 0) ing.pieceW = Math.round(d.pieceW * 100) / 100; else if (d.pcs > 0 && ing.unit !== 'pc' && d.unit === ing.unit) ing.pieceW = Math.round(d.size / d.pcs * 100) / 100; }
  if(!ing||ing.unit!==d.unit) throw Error(ing ? `« ${ing.name} » se compte ${ing.unit === 'pc' ? 'en pièces' : 'en ' + ing.unit} : choisis cette unité ou un autre ingrédient.` : 'Ingrédient introuvable.');
  if(fresh || (d.composition && d.composition!==before) || d.allergens?.length || d.traces?.length){
    const alg={...ing.alg,...ref.alg};
    for(const [a] of E.ALG){
      if(d.allergens?.includes(a)||ing.alg?.[a]==='P')alg[a]='P';
      if(d.traces?.includes(a)&&!alg[a])alg[a]='T';
    }
    if(fresh || before!==ref.composition || JSON.stringify(alg)!==JSON.stringify(ref.alg)){
      if(!fresh&&d.composition&&before!==d.composition)for(const lot of S.lots.filter(l=>l.refId===ref.id&&l.qty>0&&!l.labelSnapshot))lot.labelSnapshot=E.lotAlg(S,lot);
      if(!fresh)(ref.labelHistory ||= []).push({date:E.today(),composition:before,alg:ref.alg||ing.alg,doc:!!ref.algDoc});
      ref.alg=alg;ref.algDoc=false;
      toast('Vérifie les allergènes de la référence sur l’emballage.');
    }
  }
  return ref;
}

/* ---- ticket ---- */
const SIM_TICKET = () => ({ store: 'E.Leclerc', date: E.today(), total: 20.75, unsure: ['lines.4.label'], lines: [{ label: 'SUCRE POUDRE MR 1KG', qty: 2, total: 2.20 }, { label: 'BEURRE DOUX MR 250G', qty: 2, total: 4.30 }, { label: 'FRAISES BARQ 500G', qty: 1, total: 4.00, discount: .50 }, { label: 'CREME LIQ 35% 1L', qty: 1, total: 4.35 }, { label: 'GOUSSES VANILLE X2', qty: 1, total: 5.90 }] });
function parseSize(label) { const m = E.norm(label).match(/(\d+(?:[.,]\d+)?)\s*(kg|g|l|cl|ml)\b/); if (m) { const n = numFr(m[1]); return { size: toBaseQty(n, m[2]), unit: /l$|ml|cl/.test(m[2]) ? 'ml' : 'g' }; } const x = E.norm(label).match(/x\s?(\d+)/); return x ? { size: +x[1], unit: 'pc' } : null; }
function prepTicket(t) {
  t.lines.forEach(l => {
    if (l.sel !== undefined) return;
    const family=E.familyName(l.label);
    const ing = family?S.ings.find(i=>E.norm(i.name)===E.norm(family)):E.findIng(S, l.label.replace(/\b(mr|barq|liq)\b/gi, ' ').replace(/\d\S*/g, ' ').replace(/\bx\b/gi, ' '))[0], sz = parseSize(l.label);
    l.ingId = ing ? ing.id : ''; const refs = ing ? E.refsOf(S, ing.id) : [];
    const matches=refs.filter(r=>E.norm(r.store)===E.norm(t.store||'')&&sz&&r.unit===sz.unit&&r.size===sz.size);
    const same=matches.length===1&&(!family||E.norm(prodBaseName(matches[0].name))===E.norm(prodBaseName(l.label)))?matches[0]:null;
    l.sel = same ? same.id : ing ? 'new' : 'newing'; l.size = sz ? sz.size : (same ? same.size : 1); l.unit = sz ? sz.unit : ing ? ing.unit : 'pc';
    if(family&&!ing){l.newName=family;if(!sz)l.unit=['Lait','Crème','Huile'].includes(family)?'ml':family==='Œufs'?'pc':'g';}
    else if (!ing) { const k = baseMatch(l.label.replace(/\d\S*/g, ' '), true); if (k) { l.newName = BASE_ING[k][0]; if (!sz) l.unit = BASE_ING[k][2]; } }
  });
}
function ticketReview() {
  const t = PH.res; prepTicket(t); const dup = t.store && t.date && t.total != null ? E.ticketDuplicate(S, t) : null;
  const sum = t.lines.reduce((a, l) => a + (+l.total || 0), 0);
  return `${PH.sim ? '<div class="note a"><b>Simulation</b> : ticket d’exemple prédéfini, ta photo n’a pas été lue.</div>' : (PH.src === 'cloud' ? '<div class="note g">Lu par l’IA Gemini. Vérifie les lignes.</div>' : '<div class="note g">Lu par Claude. Vérifie les lignes.</div>')}
  <div class="grid3"><label class="f"><span>Magasin</span><input class="i ${t.store ? '' : 'unc'}" id="tkS" value="${esc(t.store || '')}" data-tk="store"></label><label class="f"><span>Date</span><input class="i ${t.date ? '' : 'unc'}" type="date" id="tkD" value="${esc(t.date || '')}" data-tk="date"></label><label class="f"><span>Total (€)</span><input class="i ${t.total != null ? '' : 'unc'}" inputmode="decimal" id="tkT" value="${t.total ?? ''}" data-tk="total"></label></div>
  ${Math.abs(sum - (t.total || 0)) > .011 ? `<div class="note a" style="margin-top:10px">La somme des lignes (${eur(sum)}) diffère du total (${eur(t.total)}).</div>` : `<div class="note g" style="margin-top:10px">Somme des lignes conforme au total.</div>`}
  ${dup === 'identique' ? '<div class="note r" style="margin-top:10px"><b>Ticket déjà importé</b> : même magasin, même date, même total. L’import est bloqué pour éviter une double entrée en stock.</div>' : dup === 'rapproche' ? '<div class="note a" style="margin-top:10px">Un achat saisi à la main existe à cette date pour ce montant. Vérifie qu’il ne s’agit pas du même avant de confirmer.</div>' : ''}
  ${t.lines.map((l, i) => { const ing = E.ing(S, l.ingId); return `<div class="panel" style="padding:12px;margin-top:10px;box-shadow:none;border:1px solid var(--ln)"><div style="display:flex;justify-content:space-between;gap:8px"><b class="sm">${esc(l.label)}</b><b class="num">${eur(l.total)}</b></div>${l.discount ? `<span class="chip g">remise ${eur(l.discount)} déduite</span>` : ''}
   <label class="f"><span>Correspondance</span><select class="i" id="tl${i}s" data-tl="${i}" data-k="sel">${ing ? E.refsOf(S, ing.id).map(r => `<option value="${r.id}" ${l.sel === r.id ? 'selected' : ''}>${esc(r.name)} · ${esc(r.store)}</option>`).join('') + `<option value="new" ${l.sel === 'new' ? 'selected' : ''}>+ Référence ${esc(t.store || '')} (${esc(ing.name)})</option>` : ''}<option value="newing" ${l.sel === 'newing' ? 'selected' : ''}>+ Nouveau produit</option><option value="skip" ${l.sel === 'skip' ? 'selected' : ''}>Ignorer (non alimentaire)</option></select></label>
   <div class="grid2"><label class="f"><span>Paquets payés</span><input class="i" inputmode="numeric" id="tl${i}p" value="${esc(String(l.qty??1))}" data-tl="${i}" data-k="qty"></label>
   <label class="f"><span>Total net (€)</span><input class="i" inputmode="decimal" id="tl${i}t" value="${esc(String(l.total??''))}" data-tl="${i}" data-k="total"></label></div>
   <div class="grid2"><label class="f"><span>Paquets reçus</span><input class="i" inputmode="numeric" id="tl${i}q" value="${esc(String(l.received??l.qty??1))}" data-tl="${i}" data-k="received"></label><label class="f"><span>Contenance</span><input class="i" inputmode="decimal" id="tl${i}z" value="${esc(String(l.size??1))}" data-tl="${i}" data-k="size"></label></div>
   <label class="f"><span>Unité</span><select class="i" data-tl="${i}" data-k="unit">${['g','ml','pc'].map(u=>`<option ${u===l.unit?'selected':''}>${u}</option>`).join('')}</select></label>
   ${l.sel==='skip'?'':`<div class="grid2"><label class="f">Date limite du lot<input type="date" class="i" id="tl${i}d" data-tl="${i}" data-k="stockExpiry" value="${esc(l.stockExpiry||'')}"></label><label class="f">N° de lot<input class="i" placeholder="Facultatif" id="tl${i}b" data-tl="${i}" data-k="stockLot" value="${esc(l.stockLot||'')}"></label></div>`}
   ${l.sel === 'newing' ? `<label class="f"><span>Nom de l’ingrédient</span><input class="i" id="tl${i}n" value="${esc(l.newName || l.label.toLowerCase().replace(/^./, c => c.toUpperCase()))}" data-tl="${i}" data-k="newName"></label>` : ''}</div>`; }).join('')}
  <button class="btn s w" style="margin-top:14px" data-act="tkConfirm" ${dup === 'identique' ? 'disabled' : ''}>Confirmer : achat, lots et prix payés</button>
  <p class="xs muted">Offre « 2 achetés, 1 offert » : indique 3 paquets reçus, le prix net est réparti sur la quantité réellement reçue.</p>`;
}

/* ---- import de recette ---- */
function parseRecipeText(txt) {
  const out = { name: '', ingredients: [], steps: [] }; const lines = txt.split(/\n|,|;/).map(s => s.trim()).filter(Boolean);
  for (const ln of lines) {
    const m = ln.match(/^(\d+(?:[.,]\d+)?)\s*(kg|g|mg|ml|cl|l|L|feuilles?|pi[eè]ces?)?\s*(?:de |d’|d')?(.+)$/i);
    if (m) out.ingredients.push({ name: m[3].trim(), qty: numFr(m[1]), unit: m[2] ? m[2].toLowerCase() : null });
    else if (!out.name && ln.length < 60) out.name = ln.replace(/:$/, ''); else out.steps.push(ln);
  }
  return out;
}
function recipeReview(v) {
  v = normRecipe(v);
  v.ingredients.forEach(x => { if (x.ingId === undefined) { const i = E.findIng(S, x.name)[0]; x.ingId = i ? i.id : ''; } });
  const met = v.kind === 'methode', srcNote = PH && PH.sim ? '<div class="note a"><b>Démo</b> : exemple prédéfini, ta photo n’a pas été lue.</div>'
    : PH && PH.src === 'cloud' ? '<div class="note g">Lu par l’IA Gemini sur ta photo. Vérifie chaque ligne avant de créer : rien n’est enregistré sans toi.</div>'
    : PH && PH.src === 'claude' ? '<div class="note g">Lu par Claude sur ta photo. Vérifie chaque ligne avant de créer.</div>'
    : PH && PH.src === 'manual' ? '<div class="note">Saisie à la main : complète le nom, la quantité produite et les ingrédients.</div>' : '';
  const grp = x => x.group ? `<span class="chip" style="margin-right:6px">${esc(x.group)}</span>` : '';
  return `${srcNote}
  ${v.kind === 'autre' ? '<div class="note r" style="margin-top:8px">Ce document ne ressemble ni à une recette ni à une méthode de travail. Vérifie la photo.</div>' : ''}
  <label class="f"><span>Nom</span><input class="i" id="riN" value="${esc(v.name || '')}" placeholder="${PH && PH.src === 'manual' ? 'Ex. Croissants' : 'non lu'}"></label>
  <div class="grid2"><label class="f"><span>Type</span><select class="i" id="riK"><option value="recette" ${met ? '' : 'selected'}>Recette (ingrédients et quantités)</option><option value="methode" ${met ? 'selected' : ''}>Méthode de travail</option></select></label>
  <label class="f"><span>Ranger dans</span><select class="i" id="riDest">${destOptions(DEST).replace('<option value="newbook">+ Nouveau livre…</option>', '')}</select></label><label class="f"><span>Page</span><input class="i" id="riPg" placeholder="facultatif"></label></div>
  ${PH && PH.imgs && PH.imgs.length ? `<p class="sm muted">${PH.imgs.length} page(s) gardée(s) en image compressée${(v.steps || []).some(t => t.box) ? ', avec la zone d’image de chaque étape' : ''}.</p>` : ''}
  <div id="riRec" ${met ? 'hidden' : ''}>
  <div class="grid2"><label class="f"><span>Quantité produite${v.yieldText ? ' (écrit : « ' + esc(v.yieldText) + ' »)' : ''}</span><span style="display:flex;gap:6px"><input class="i" inputmode="numeric" id="riP" value="${v.portions || ''}" placeholder="non écrite" style="flex:1;min-width:0"><select class="i" id="riPu" style="width:auto">${['pièces', 'parts', 'personnes'].map(u => `<option ${(v.pu || (v.portions ? 'parts' : 'pièces')) === u ? 'selected' : ''}>${u}</option>`).join('')}</select></span></label>
  <label class="f"><span>Rendement (g)</span><input class="i" inputmode="decimal" id="riY" value="${v.yield_g || ''}" placeholder="calculé si vide"></label></div>
  <div class="list" style="margin-top:12px">${v.ingredients.map((x, i) => { const ing = E.ing(S, x.ingId); return `<div class="row" style="cursor:default;flex-wrap:wrap;gap:8px"><span class="t" style="flex:1 1 180px"><b>${grp(x)}${esc(x.name)}</b><span>${x.text ? 'écrit : « ' + esc(x.text) + ' »' : ''}${ing ? ' → ' + esc(ing.name) : ' · <span style="color:var(--am)">nouveau produit</span>'}</span></span>
    <span style="display:flex;gap:6px;align-items:center"><input class="i ${x.qty == null ? 'unc' : ''}" style="width:86px" inputmode="decimal" id="riQ${i}" value="${x.qty ?? ''}" placeholder="?"><select class="i" id="riU${i}" style="width:auto">${['g', 'ml', 'pc'].map(u => `<option value="${u}" ${(x.unit || 'g') === u ? 'selected' : ''}>${u === 'pc' ? 'pièce' : u}</option>`).join('')}</select>
    <select class="i" id="ri${i}" style="width:auto;max-width:150px"><option value="">+ créer « ${esc(x.name)} »</option>${S.ings.map(g => `<option value="${g.id}" ${g.id === x.ingId ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>
    <button class="ib" data-act="riDel" data-i="${i}" aria-label="Retirer">${ico('trash')}</button></span></div>`; }).join('') || '<div class="empty sm">Aucun ingrédient lu.</div>'}</div>
  <button class="btn" style="margin-top:8px" data-act="riAdd">+ Ajouter un ingrédient</button>
  ${v.ingredients.some(x => x.qty == null) ? '<div class="note a" style="margin-top:8px">Quantité illisible ou absente sur certaines lignes (case surlignée) : complète-la.</div>' : ''}</div>
  ${v.steps && v.steps.length ? `<p class="sm muted">${v.steps.length} étape(s) lue(s)${v.temp ? ' · cuisson ' + esc(v.temp) : ''}.</p>` : ''}
  <button class="btn p w" style="margin-top:12px" data-act="riSave">Vérifié : créer ${met ? 'la méthode' : 'la recette'}</button>`;
}

function findAnyRecipe(name) {
  const n = String(name || ''), lm = n.match(/(.+?) du livre (.+)/i), base = lm ? lm[1] : n.replace(/\b(perso|ia|idee ia)\b/gi, '');
  let c = S.recipes.filter(r => !r.archived && r.kind !== 'methode').map(r => ({ k: 'r:' + r.id, s: E.match(base, r.name), r }));
  if (lm) c = c.filter(x => srcOf(x.r).type === 'livre' && E.match(lm[2], (bookOf(srcOf(x.r).bookId) || {}).title || ''));
  else if (/\b(ia|idee)\b/i.test(n)) c = [];
  else if (/perso|ma recette|mes recettes/i.test(n)) c = c.filter(x => srcOf(x.r).type === 'perso');
  const ia = lm ? [] : aiAll().map(a => ({ k: 'a:' + a.id, s: E.match(base, a.name) * .99 }));
  const best = c.concat(ia).filter(x => x.s > 0).sort((a, b) => b.s - a.s)[0];
  return best ? best.k : null;
}
