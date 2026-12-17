/* ===== Scénarios de vérification (cahier des charges §78) ===== */
function runTests() {
  const out = [], near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
  const ok = (name, cond, detail) => out.push({ name, ok: !!cond, detail });
  const base = () => {
    const S = { ings: [], refs: [], lots: [], moves: [], purchases: [], recipes: [], preps: [], projects: [], productions: [], quotes: [], settings: {} };
    const ing = (id, unit = 'g', x = {}) => S.ings.push(Object.assign({ id, name: id, unit, alg: {}, algDoc: true, fav: 'r_' + id }, x));
    ing('sucre'); ing('farine'); ing('choco'); ing('creme', 'ml', { perish: true });
    ing('noix', 'g', { alg: { fruits_coque: 'P' } }); ing('deco', 'g', { algDoc: false });
    for (const i of S.ings) S.refs.push({ id: 'r_' + i.id, ingId: i.id, name: i.id, size: 1000, unit: i.unit, prices: [{ date: '2026-01-01', price: 1, kind: 'payé' }] });
    return S;
  };
  const rec = (S, id, lines, yld = 0) => S.recipes.push({ id, name: id, yield: yld, lines: lines.map(([t, i, q]) => ({ type: t, id: i, qty: q })) });
  const proj = (S, id, items, status = 'réservé', date = '2099-01-01') => { const p = { id, name: id, date, status, items: items.map(([r, f], k) => ({ id: id + k, recipeId: r, factor: f, done: false })), extras: [], supplies: [] }; S.projects.push(p); return p; };

  // A
  { const S = base(); E.buy(S, 'r_sucre', { packs: 1, total: 1, date: '2026-01-01' });
    E.consume(S, 'sucre', 240); const a1 = E.stock(S, 'sucre'); E.consume(S, 'sucre', 150); const a2 = E.stock(S, 'sucre'); E.consume(S, 'sucre', 300);
    ok('A · Stock permanent 1 kg → 760 → 610 → 310 g', near(a1, 760) && near(a2, 610) && near(E.stock(S, 'sucre'), 310), `${a1} / ${a2} / ${E.stock(S, 'sucre')} g`); }
  // B
  { const S = base(); rec(S, 'g', [['i', 'sucre', 1000]], 1000); const p = proj(S, 'p', [['g', 1]]);
    const before = E.projectCost(S, p).total; E.closeProject(S, p); const q = { lines: [{ qty: 1, unit: 10 }], depositRate: 0 }; E.acceptQuote(q);
    E.recordPrice(S, 'r_sucre', 1.2); const p2 = proj(S, 'p2', [['g', 1]]);
    ok('B · Hausse 1 → 1,20 €/kg : estimations à jour, historique figé', near(before, 1) && near(E.projectCost(S, p2).total, 1.2) && near(p.frozen.estimate, 1) && q.snapshot.lines[0].unit === 10, `nouveau ${E.projectCost(S, p2).total.toFixed(2)} €, figé ${p.frozen.estimate.toFixed(2)} €`); }
  // C
  { const S = base(); E.addLot(S, { ingId: 'sucre', qty: 310, unitCost: 0.001, date: '2026-01-01' }); E.addLot(S, { ingId: 'sucre', qty: 1000, unitCost: 0.0012, date: '2026-02-01' });
    const tot = E.stock(S, 'sucre'); const c = E.consume(S, 'sucre', 500);
    ok('C · FIFO 310 g à 1 € + 1 kg à 1,20 € : 500 g = 0,538 €', near(tot, 1310) && near(c.cost, 0.538) && near(E.stock(S, 'sucre'), 810), `${c.cost.toFixed(3)} €, reste ${E.stock(S, 'sucre')} g`); }
  // D
  { const S = base(); E.addLot(S, { ingId: 'farine', qty: 300, unitCost: .001 }); E.addLot(S, { ingId: 'sucre', qty: 200, unitCost: .001 });
    rec(S, 'x', [['i', 'farine', 800], ['i', 'sucre', 490]], 1); proj(S, 'p', [['x', 1]]);
    const rows = E.shopping(S), f = rows.find(r => r.ingId === 'farine'), s = rows.find(r => r.ingId === 'sucre');
    ok('D · Manques et conditionnements (farine 500 g, sucre 1 paquet, reste 710 g)', near(f.missing, 500) && f.packs === 1 && near(s.missing, 290) && s.packs === 1 && near(s.spend, 1) && near(s.after, 710), `farine −${f.missing} g, sucre −${s.missing} g → ${s.packs} paquet, reste ${s.after} g`); }
  // E
  { const S = base(); E.addLot(S, { ingId: 'choco', qty: 1000, unitCost: .01 }); rec(S, 'c', [['i', 'choco', 600]], 600); proj(S, 'a', [['c', 1]]); proj(S, 'b', [['c', 1]]);
    const r = E.shopping(S).find(x => x.ingId === 'choco');
    ok('E · Deux projets de 600 g pour 1 kg : manque 200 g', near(r.missing, 200) && near(E.reserved(S, 'choco'), 1200), `manque ${r.missing} g`); }
  // F
  { const S = base(); E.addLot(S, { ingId: 'sucre', qty: 1000, unitCost: .001 }); rec(S, 'g', [['i', 'sucre', 240]], 240); const p = proj(S, 'p', [['g', 1]]);
    S.quotes.push({ lines: [] }); const s0 = E.stock(S, 'sucre');
    E.produceItem(S, 'p', p.items[0].id); const s1 = E.stock(S, 'sucre'); let blocked = false; try { E.produceItem(S, 'p', p.items[0].id); } catch (e) { blocked = true; }
    E.closeProject(S, p); const s2 = E.stock(S, 'sucre');
    const p3 = proj(S, 'p3', [['g', 1]]); const r0 = E.reserved(S, 'sucre'); E.cancelProject(S, p3); const r1 = E.reserved(S, 'sucre');
    ok('F · Création sans conso, validation = 1 déduction, clôture sans doublon, annulation libère', near(s0, 1000) && near(s1, 760) && blocked && near(s2, 760) && near(r0, 240) && near(r1, 0), `${s0} → ${s1} → ${s2} g ; réservé ${r0} → ${r1} g`); }
  // G
  { const S = base(); E.addLot(S, { ingId: 'creme', qty: 2000, unitCost: .004 }); E.addLot(S, { ingId: 'choco', qty: 1000, unitCost: .01 });
    rec(S, 'gan', [['i', 'creme', 800], ['i', 'choco', 400]], 1200); rec(S, 'tarte', [['r', 'gan', 800]], 800);
    E.produceBase(S, 'gan', 1); const c1 = E.stock(S, 'creme'); const p = proj(S, 'p', [['tarte', 1]]); E.produceItem(S, 'p', p.items[0].id);
    const left = S.preps.reduce((a, x) => a + x.qty, 0);
    ok('G · Ganache en stock utilisée sans reconsommer ses ingrédients, surplus 400 g', near(c1, 1200) && near(E.stock(S, 'creme'), 1200) && near(left, 400), `crème ${E.stock(S, 'creme')} ml, ganache restante ${left} g`); }
  // H
  { const S = base(); const n0 = S.refs.length, st = E.stock(S, 'sucre'); E.recordPrice(S, 'r_sucre', 1.1, 'relevé');
    const t = { store: 'Leclerc', date: '2026-03-01', total: 2.2, fromTicket: true, lines: [{ refId: 'r_sucre', packs: 2, total: 2.2 }] };
    E.importPurchase(S, t); const s1 = E.stock(S, 'sucre'); let dup = false; try { E.importPurchase(S, t); } catch (e) { dup = true; }
    ok('H · Relevé sans achat ne change pas le stock ; ticket répété refusé', S.refs.length === n0 && near(st, 0) && near(s1, 2000) && dup && near(E.stock(S, 'sucre'), 2000), `stock ${E.stock(S, 'sucre')} g, doublon bloqué`); }
  // I
  { const S = base(); rec(S, 'a', [['i', 'sucre', 100], ['r', 'b', 50]], 150); rec(S, 'b', [['i', 'sucre', 50], ['r', 'a', 10]], 60);
    const ex = E.expand(S, 'a', 1); const f1 = E.scale.round(18, 24), f2 = E.scale.rect(40, 30, 60, 40);
    ok('I · Cycle détecté, 18 → 24 cm = 1,7778, plaque 40×30 → 60×40 = 2', ex.errors.length > 0 && near(f1, 1.77778, 1e-4) && near(f2, 2) && E.wouldCycle(S, 'b', 'a'), `facteurs ${f1.toFixed(4)} et ${f2}`); }
  // J
  { const S = base(); E.buy(S, 'r_sucre', { total: 1, date: '2026-01-01' }); const c = E.consume(S, 'sucre', 200);
    const val = E.stockValue(S);
    ok('J · 1 kg à 1 €, 200 g consommés = 0,20 €, valeur restante 0,80 €', near(c.cost, .2) && near(val, .8), `${c.cost.toFixed(2)} € / ${val.toFixed(2)} €`); }
  // K
  { const r = E.salePrice({ cost: 80, markRate: .2 }); const imp = E.salePrice({ cost: 10, markRate: .6, prop: .5 });
    const q = { lines: [{ qty: 2, unit: 30 }], depositRate: .3, vat: 0 }; E.acceptQuote(q); q.lines[0].unit = 99;
    ok('K · Coût 80 €, taux de marque 20 % → 100 € ; cas impossible signalé ; devis figé', near(r.price, 100) && imp.impossible && q.snapshot.lines[0].unit === 30, `${r.price.toFixed(2)} €`); }
  // L
  { const S = base(); rec(S, 'x', [['i', 'noix', 10], ['i', 'deco', 10], ['i', 'sucre', 10]], 30); const p = proj(S, 'p', [['x', 1]]);
    const chk = E.checkFree(S, p, 'fruits_coque'); E.addLot(S, { ingId: 'creme', qty: 500, unitCost: .004, dlc: '2000-01-01' });
    ok('L · Allergène inconnu jamais déclaré compatible ; lot périmé exclu', !chk.ok && chk.unknown.includes('deco') && near(E.stock(S, 'creme'), 0), `${chk.present.length} présent, ${chk.unknown.length} non documenté`); }
  // M
  { const S = base(); E.addLot(S, { ingId: 'sucre', qty: 1000, unitCost: .001 }); rec(S, 'g', [['i', 'sucre', 240]], 240); const p = proj(S, 'p', [['g', 1]]);
    E.produceItem(S, 'p', p.items[0].id); E.correct(S, 'sucre', 700, 'pesée'); const n = S.moves.filter(m => m.type === 'correction').length;
    const c = E.consume(S, 'sucre', 5000);
    ok('M · Correction traçable, jamais de stock négatif', n === 1 && near(E.stock(S, 'sucre'), 0) && near(c.short, 4300), `${n} mouvement correctif, manque signalé ${c.short} g`); }

  /* ---- scénarios ajoutés (audit ChatGPT + nouvelles règles) ---- */
  const T0 = E.today(), D = n => E.addDays(T0, n);
  // N
  { const S = base(); E.addLot(S, { ingId: 'sucre', qty: 500, unitCost: .001, date: D(3) });
    ok('N · Achat daté dans le futur indisponible avant sa date', near(E.stock(S, 'sucre'), 0) && near(E.stock(S, 'sucre', D(3)), 500), `aujourd’hui ${E.stock(S, 'sucre')} g, dans 3 j ${E.stock(S, 'sucre', D(3))} g`); }
  // O
  { const S = base(); E.addLot(S, { ingId: 'creme', qty: 500, unitCost: .01, dlc: D(1) }); rec(S, 'a', [['i', 'creme', 500]], 500); proj(S, 'p', [['a', 1]], 'réservé', D(5));
    const early = proj(S, 'q', [['a', 1]], 'réservé', D(8)); early.prodDate = T0; early.date = D(8);
    const r = E.shopping(S).find(x => x.ingId === 'creme');
    ok('O · Besoins à la date réelle de chaque préparation (DLC respectée)', near(r.missing, 500) && near(r.covered, 500), `couvert ${r.covered} ml, manque ${r.missing} ml`); }
  // P
  { const S = base(); E.addLot(S, { ingId: 'sucre', qty: 100, unitCost: .001, lotNo: 'F123' }); rec(S, 'g', [['i', 'sucre', 240]], 240); const p = proj(S, 'p', [['g', 1]]);
    const before = JSON.stringify(S); let strict = false; try { E.produceItem(S, 'p', p.items[0].id); } catch (e) { strict = /insuffisant/.test(e.message) && JSON.stringify(S) === before; }
    const pr = E.produceItem(S, 'p', p.items[0].id, { provisional: true });
    const s1 = E.stock(S, 'sucre'), st1 = pr.status, pend = pr.pending[0] && pr.pending[0].qty, final1 = pr.costKnown;
    let again = false; try { E.produceItem(S, 'p', p.items[0].id, { provisional: true }); } catch (e) { again = true; }
    E.buy(S, 'r_sucre', { total: 1 }); E.regularize(S, pr.id, 0, 'consume'); const s2 = E.stock(S, 'sucre');
    let twice = false; try { E.regularize(S, pr.id, 0, 'consume'); } catch (e) { twice = true; }
    ok('P · Stock insuffisant : refus strict sans déduction, provisoire sans négatif, régularisation unique', strict && near(s1, 0) && st1 === 'à régulariser' && near(pend, 140) && !final1 && again && near(s2, 860) && pr.status === 'régularisée' && pr.costKnown && twice && pr.regs.length === 1 && pr.taken[0].lotNo === 'F123',
      `${st1}, manque ${pend} g → stock ${s2} g, ${pr.status}, ${E.r2(pr.cost * 100) / 100} €`); }
  // Q
  { const S = base(); E.addLot(S, { ingId: 'sucre', qty: 1000, unitCost: null }); rec(S, 'g', [['i', 'sucre', 200]], 200); const p = proj(S, 'p', [['g', 1]]);
    let blocked = false; try { E.produceItem(S, 'p', p.items[0].id); } catch (e) { blocked = /Prix/.test(e.message); }
    const pr = E.produceItem(S, 'p', p.items[0].id, { provisional: true }); const k1 = pr.costKnown;
    E.setLotCost(S, S.lots[0].id, .002);
    ok('Q · Prix inconnu jamais compté comme zéro, coût définitif seulement une fois renseigné', blocked && !k1 && pr.costKnown && near(pr.cost, .4) && pr.status === 'régularisée', `${k1 ? 'connu' : 'inconnu'} → ${pr.cost.toFixed(2)} €`); }
  // R
  { const S = base(); rec(S, 'x', [['i', 'sucre', 10]], 10); const p = proj(S, 'p', [['x', 1]]); S.refs.find(r => r.id === 'r_sucre').alg = { fruits_coque: 'T' }; S.refs.find(r => r.id === 'r_sucre').algDoc = true;
    const c = E.checkFree(S, p, 'fruits_coque');
    ok('R · Allergènes par référence commerciale', !c.ok && c.traces.includes('sucre'), `traces via la référence : ${c.traces.join(', ')}`); }
  // S
  { const S = base(); E.addLot(S, { ingId: 'creme', qty: 5000, unitCost: .004 }); rec(S, 'cr', [['i', 'creme', 1000]], 1000); S.recipes.find(r => r.id === 'cr').loss = 10; rec(S, 'top', [['r', 'cr', 900]], 900);
    const need = E.expand(S, 'top', 1).ing.creme; E.produceBase(S, 'cr', 1, { produced: 880 }); const ys = E.yieldStats(E.rec(S, 'cr'));
    ok('S · Pertes de fabrication et rendement constaté', near(need, 1000) && near(ys.avg, .88), `besoin ${need} ml pour 900 g utiles, rendement constaté ${Math.round(ys.avg * 100)} %`); }
  // T (audit) préparation en stock : coût par lots et traçabilité
  { const S = base(); rec(S, 'a', [['i', 'creme', 500]], 500); rec(S, 'b', [['r', 'a', 500]], 500); S.preps.push({ id: 'pp', recipeId: 'a', qty: 500, init: 500, unitCost: .002, date: T0 });
    const p = proj(S, 'p', [['b', 1], ['b', 1]]); const c = E.projectCost(S, p);
    const pr = E.produceItem(S, 'p', p.items[0].id);
    ok('T · Préparation en stock : coût par lot, complément à fabriquer, lot tracé', near(c.food, 1.5) && c.known && pr.taken[0].prepId === 'pp', `500 g pris en stock (1 €) + 500 g à fabriquer (0,50 €) = ${c.food} €`); }
  // U
  { const t = E.marketTotals({ items: [{ planned: 30, made: 20, sold: 15, lost: 1, price: 3, unitCost: 1 }], fee: 5, other: 3 });
    ok('U · Marché : 20 fabriqués, 15 vendus à 3 €, 1 perte, 8 € de frais', near(t.result, 17) && t.unsold === 4, `solde ${t.result} €, ${t.unsold} invendus`); }
  // V
  { const S = base(); S.refs[0].prices = []; rec(S, 'a', [['i', 'sucre', 500]], 500); const p = proj(S, 'p', [['a', 1]]);
    ok('V · Dépense inconnue si un prix manque (jamais 0 €)', E.projectSpend(S, p) === null && E.shopping(S)[0].spend === null, 'dépense : inconnue'); }
  // W
  { const S = base(); S.ings.push({ id: 'eau', name: 'Eau', unit: 'ml', alg: {}, algDoc: true, untracked: true }); E.addLot(S, { ingId: 'sucre', qty: 500, unitCost: .001 }); rec(S, 's', [['i', 'sucre', 100], ['i', 'eau', 100]], 180); const p = proj(S, 'p', [['s', 1]]);
    const pr = E.produceItem(S, 'p', p.items[0].id); const sh = E.shopping(S, [proj(S, 'q', [['s', 1]])]);
    ok('W · Eau du robinet non suivie : jamais manquante, jamais en courses', pr.status === 'validée' && !sh.some(r => r.ingId === 'eau') && E.recipeCost(S, 's').missing.length === 0, 'fabrication validée sans stock d’eau'); }
  // X
  { const S = base(); E.addLot(S, { ingId: 'noix', refId: 'r_noix', qty: 1000, unitCost: .01 }); E.addLot(S, { ingId: 'deco', refId: 'r_deco', qty: 100, unitCost: .01 }); E.addLot(S, { ingId: 'sucre', refId: 'r_sucre', qty: 1000, unitCost: .001 });
    rec(S, 'pral', [['i', 'noix', 500], ['i', 'sucre', 500]], 1000); rec(S, 'gat', [['r', 'pral', 300], ['i', 'deco', 10]], 310);
    E.produceBase(S, 'pral', 1); const p = proj(S, 'p', [['gat', 1]]); const pr = E.produceItem(S, 'p', p.items[0].id, { provisional: true });
    const a1 = E.prodAllergens(S, pr); S.ings.find(i => i.id === 'noix').alg = {}; const a2 = E.prodAllergens(S, pr);
    ok('X · Allergènes résolus à travers les préparations, figés à la fabrication, inconnus signalés', a1.res.fruits_coque === 'P' && a2.res.fruits_coque === 'P' && a1.unknown.some(u => /deco/.test(u.label)), `fruits à coque via le praliné ; ${a1.unknown.length} donnée(s) incertaine(s)`); }
  // Y
  { const S = base(); E.addLot(S, { ingId: 'creme', qty: 1000, unitCost: null }); E.addLot(S, { ingId: 'sucre', qty: 1000, unitCost: .001 });
    rec(S, 'cr', [['i', 'creme', 500]], 500); rec(S, 'tarte', [['r', 'cr', 500], ['i', 'sucre', 100]], 600);
    E.produceBase(S, 'cr', 1, { provisional: true }); const base1 = S.productions[0], p = proj(S, 'p', [['tarte', 1]]);
    let strict = false; try { E.produceItem(S, 'p', p.items[0].id); } catch (e) { strict = true; }
    const dep = E.produceItem(S, 'p', p.items[0].id, { provisional: true }); const k0 = dep.costKnown, s0 = JSON.stringify([S.lots.map(l => l.qty), S.preps.map(x => x.qty)]);
    E.setLotCost(S, S.lots[0].id, .004);
    const s1 = JSON.stringify([S.lots.map(l => l.qty), S.preps.map(x => x.qty)]);
    ok('Y · Coût corrigé en amont propagé aux fabrications dépendantes, sans nouvelle déduction', strict && !k0 && base1.costKnown && dep.costKnown && near(dep.cost, 2.1) && dep.status === 'régularisée' && s0 === s1, `crème 2 € + sucre 0,10 € = ${dep.cost.toFixed(2)} € · stock inchangé`); }
  // Y2 régularisation en amont
  { const S = base(); E.addLot(S, { ingId: 'creme', qty: 300, unitCost: .004 }); rec(S, 'cr', [['i', 'creme', 500]], 500); rec(S, 'tarte', [['r', 'cr', 500]], 500);
    E.produceBase(S, 'cr', 1, { provisional: true }); const b = S.productions[0], p = proj(S, 'p', [['tarte', 1]]); const dep = E.produceItem(S, 'p', p.items[0].id, { provisional: true });
    const k0 = dep.costKnown; E.buy(S, 'r_creme', { total: 4 }); E.regularize(S, b.id, 0, 'consume');
    ok('Y2 · Régularisation d’une préparation propagée à la fabrication qui l’a utilisée', !k0 && b.status === 'régularisée' && dep.costKnown && near(dep.cost, 2) && near(E.stock(S, 'creme'), 800), `préparation ${b.status}, dépendante ${dep.status} à ${dep.cost.toFixed(2)} €`); }
  // Z
  { const S = base(); rec(S, 'cr', [['i', 'creme', 500]], 500); rec(S, 'tarte', [['r', 'cr', 500]], 500);
    S.preps.push({ id: 'pp', recipeId: 'cr', qty: 500, init: 500, unitCost: .002, date: T0, dlc: D(2) });
    const p = proj(S, 'p', [['tarte', 1], ['tarte', 1]], 'réservé', D(6)); p.items[0].date = D(1); p.items[1].date = D(5);
    const c = E.projectCost(S, p), sh = E.shopping(S).find(r => r.ingId === 'creme');
    ok('Z · Coût du projet calculé aux mêmes dates que les courses', near(c.food, 1.5) && near(c.prepCost, 1) && near(sh.need, 500) && near(c.rows.find(r => r.id === 'creme').qty, sh.need), `préparation en stock 1 € (avant sa DLC) + 500 ml de crème à acheter 0,50 €`); }
  // AA
  { const st = { ings: [], refs: [], recipes: [], imgs: { a1: {}, b2: {} } }, img = 'data:image/webp;base64,AAAA';
    const good = E.checkBackup({ state: st, images: { a1: img, b2: img }, manifest: { count: 2, missing: [] } });
    const lost = E.checkBackup({ state: st, images: { a1: img }, manifest: { count: 2, missing: [] } });
    const bad = E.checkBackup({ state: st, images: { a1: img, b2: 'corrompu' }, manifest: { count: 2, missing: [] } });
    ok('AA · Sauvegarde vérifiée : photo manquante ou illisible jamais considérée comme réussie', good.ok && !good.warn.length && !lost.ok && !bad.ok && !E.checkBackup({}).ok, `complète ok · manquante refusée · corrompue refusée`); }
  return out;
}
if (typeof module !== 'undefined') module.exports = runTests;
