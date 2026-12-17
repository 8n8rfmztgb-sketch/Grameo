/* ===== État de départ : vide ===== */
function seedState() {
  return { v: 2, ings: [], refs: [], lots: [], moves: [], purchases: [], recipes: [], preps: [], projects: [], productions: [], quotes: [], tools: [], clients: [], shop: {}, chat: [], aiGen: [], notes: [],
    settings: { mode: 'pro', rate: 12, kwh: 0.25, km: 0.35, prop: 0.123, markRate: 0.3, vat: 0, priceFreq: 'projet', name: '', siret: '', lowDays: 3, yeastK: 3 } };
}
function defaultTasks(p) {
  const d = n => E.addDays(p.date, n), T = (day, t, k) => ({ id: E.uid('tk'), day, t, kind: k || 'tâche', done: false });
  const multi = p.items.length > 0;
  return [T(d(-3), 'Courses et vérification des prix', 'achats'), T(d(-2), 'Biscuits et génoises', 'cuisson'), T(d(-2), 'Crèmes et préparations', 'prépa'),
    T(d(-1), 'Montage et réfrigération', 'montage'), T(d(0), 'Décoration finale', 'décor'), T(d(0), 'Emballage et livraison', 'livraison')].filter(() => multi);
}
if (typeof module !== 'undefined') module.exports = { seedState, defaultTasks };
