/* ===== Idées IA : catalogue, génération, adoption dans le livre ===== */
const aiAll = () => AI_RECIPES.concat(S.aiGen || []);
const aiGet = id => aiAll().find(r => r.id === id);
function aiLines(a) {
  if (a.src === 'claude') return (a.ingredients || []).map(x => ({ label: x.name, qty: x.qty, unit: x.unit || '' }));
  return a.lines.map(([k, qy]) => k[0] === '@' ? { sub: k.slice(1), label: (aiGet(k.slice(1)) || {}).name, qty: qy, unit: 'g' } : { key: k, label: BASE_ING[k][0], qty: qy, unit: BASE_ING[k][2] });
}
function baseMatch(label, fuzzy) {
  const n = E.norm(label); if (!n) return null;
  for (const k in BASE_ING) { const b = BASE_ING[k]; if (E.norm(b[0]) === n || (b[4].syn || []).some(x => E.norm(x) === n)) return k; }
  if (!fuzzy) return null;
  const ws = n.split(' '); let best = null, bl = 0;
  for (const k in BASE_ING) for (const c of [BASE_ING[k][0], ...(BASE_ING[k][4].syn || [])]) { const cw = E.norm(c).split(' '); if (cw.every(w => ws.some(x => x.startsWith(w))) && cw.join(' ').length > bl) { best = k; bl = cw.join(' ').length; } }
  return best;
}
function ensureIng(label, unitHint, key) {
  key = key || baseMatch(label); const b = key ? BASE_ING[key] : null, name = b ? b[0] : String(label).trim().replace(/^./, c => c.toUpperCase());
  const n = E.norm(name), nl = E.norm(label);
  const ex = S.ings.find(i => E.norm(i.name) === n || E.norm(i.name) === nl || (i.syn || []).some(x => E.norm(x) === nl));
  if (ex) return ex;
  const u = b ? b[2] : (/^(pc|piece|pieces|pièce|pièces|unite|u)$/i.test(unitHint || '') ? 'pc' : /^(ml|cl|l)$/i.test(unitHint || '') ? 'ml' : 'g');
  const ing = { id: E.uid('i'), name, cat: b ? b[1] : 'Divers', unit: u, syn: b ? (b[4].syn || []).slice() : [], alg: b ? Object.assign({}, b[3]) : {}, algDoc: false, tech: {}, perish: !!(b && b[4].perish), fav: '' };
  if (b && b[4].untracked) { ing.untracked = true; ing.algDoc = true; }
  if (b && b[4].density) ing.density = b[4].density; if (b && b[4].pieceW) ing.pieceW = b[4].pieceW;
  S.ings.push(ing); return ing;
}
function convQty(qty, unit, ing) {
  const u = String(unit || '').toLowerCase().trim(), f = { kg: 1000, g: 1, mg: .001, l: 1000, cl: 10, ml: 1 }[u];
  const vol = /^(l|cl|ml)$/.test(u), mass = /^(kg|g|mg)$/.test(u), pcs = /^(pc|pi[eè]ces?|u|unit[ée]s?|)$/.test(u);
  if (ing.unit === 'pc') return mass && ing.pieceW ? qty * f / ing.pieceW : qty;
  if (pcs && ing.pieceW) return qty * ing.pieceW;
  let x = f ? qty * f : qty;
  if (ing.unit === 'g' && vol && ing.density) x *= ing.density;
  if (ing.unit === 'ml' && mass && ing.density) x /= ing.density;
  return x;
}
function adoptAI(id, stack = []) {
  const a = aiGet(id); if (!a) throw new Error('Idée introuvable');
  if (stack.includes(id)) throw new Error('Boucle de sous-recettes');
  const own = S.recipes.find(r => r.fromAI === id && !r.archived); if (own) return own.id;
  const lines = [];
  for (const l of aiLines(a)) {
    if (l.sub) { lines.push({ type: 'r', id: adoptAI(l.sub, stack.concat(id)), qty: l.qty }); continue; }
    const ing = ensureIng(l.label, l.unit, l.key);
    lines.push({ type: 'i', id: ing.id, qty: l.key ? l.qty : E.r2(convQty(+l.qty || 0, l.unit, ing) * 1000) / 1000 });
  }
  const yld = a.yield || lines.reduce((s, l) => { if (l.type === 'r') return s + l.qty; const i = E.ing(S, l.id); return s + (i.unit === 'pc' ? l.qty * (i.pieceW || 0) : l.qty * (i.density || 1)); }, 0);
  const r = { id: E.uid('rc'), name: a.name, cat: a.cat, base: !!a.base, yield: E.r2(yld), portions: a.portions || 0, lines,
    steps: (a.steps || []).map(s => Array.isArray(s) ? { t: s[0], min: s[1] || 0 } : { t: s.t || String(s), min: s.min || 0 }),
    times: a.times || {}, temp: a.temp || '', dims: a.dims || '', notes: ((a.notes || '') + ' Issue des idées IA : quantités et cuissons à vérifier.').trim(), version: 1, rating: 0, fav: false, archived: false, used: '', fromAI: id, source: { type: 'ia' } };
  S.recipes.push(r); return r.id;
}
function aiSheet(id, onPick) {
  const a = aiGet(id);
  sheet(a.name, () => {
    const own = S.recipes.find(x => x.fromAI === id && !x.archived), ls = aiLines(a);
    return `<div style="height:150px;border-radius:20px;overflow:hidden;margin-bottom:12px">${art(kindOf(a), hueOf(a.id))}</div>
    <span class="chip ai">${a.src === 'claude' ? 'Générée par Claude' : 'Idée proposée par l’IA'}</span> <span class="chip">${esc(a.cat)}</span>${a.base ? ' <span class="chip g">préparation de base</span>' : ''}
    <p class="muted sm" style="margin:10px 0">${a.yield ? q(a.yield, 'g') : ''}${a.portions ? ' · ' + a.portions + ' parts' : ''}${a.temp ? ' · ' + a.temp + ' °C' : ''}${a.dims ? ' · ' + esc(a.dims) : ''}</p>
    <table class="t"><tbody>${ls.map(l => `<tr><td>${esc(l.label)}${l.sub ? ' <span class="chip">sous-recette</span>' : ''}</td><td class="n">${l.qty == null ? '?' : l.sub ? q(l.qty, 'g') : l.key ? q(l.qty, l.unit) : esc(nf(l.qty, 2) + ' ' + (l.unit || ''))}</td></tr>`).join('')}</tbody></table>
    ${(a.steps || []).length ? `<ol style="padding-left:20px">${a.steps.map(s => `<li style="margin:6px 0">${esc(Array.isArray(s) ? s[0] : s.t || s)}</li>`).join('')}</ol>` : ''}
    <div class="note a" style="margin-top:10px">Non testée. Les sous-recettes sont ajoutées avec elle. Elle reste rangée dans Idées IA. Les ingrédients manquants sont créés dans tes produits ; tu pourras saisir leurs prix juste après.</div>
    <div class="btns" style="margin-top:14px">${own ? `<button class="btn" data-go="recipe" data-id="${own.id}">Ouvrir la fiche</button>${onPick ? `<button class="btn p" id="aiPick">Utiliser dans le projet</button>` : ''}` : `<button class="btn p" id="aiAdd">${ico('plus')} ${onPick ? 'Utiliser dans le projet' : 'Utiliser cette recette'}</button>`}${onPick ? '' : `<button class="btn" id="aiProj">${ico('proj')} Ajouter à un projet</button>`}<button class="btn" id="aiCmp">${ico('scale')} Comparer</button>${a.src === 'claude' ? `<button class="btn d" id="aiDel">Retirer l’idée</button>` : ''}</div>`;
  }, { mount: b => {
    const add = $('#aiAdd', b), pick = $('#aiPick', b), del = $('#aiDel', b);
    const adopt = () => { const before = new Set(S.ings.map(i => i.id)); let nid; if (!commit('Recette ajoutée', () => { nid = adoptAI(id); })) return null; const fresh = S.ings.filter(i => !before.has(i.id)).map(i => i.id); return { nid, fresh }; };
    if (add) add.onclick = () => { const r = adopt(); if (!r) return; closeSheet(); if (onPick) onPick(r.nid); else go('recipe', r.nid); if (r.fresh.length) setTimeout(() => priceFill(r.fresh, 'Prix des nouveaux produits'), 350); };
    const pj = $('#aiProj', b); if (pj) pj.onclick = () => { const own = S.recipes.find(x => x.fromAI === id && !x.archived); const r = own ? { nid: own.id, fresh: [] } : adopt(); if (!r) return; projectChooser(r.nid); };
    const cm = $('#aiCmp', b); if (cm) cm.onclick = () => { const own = S.recipes.find(x => x.fromAI === id && !x.archived); if (own) { closeSheet(); ACT.cmpWith({ dataset: { id: own.id } }); return; } const sel = new Set(); const cands = S.recipes.filter(x => !x.archived).map(x => ({ k: 'r:' + x.id, n: x.name, s: srcLabel(x) })).concat(aiAll().filter(x => x.id !== id).map(x => ({ k: 'a:' + x.id, n: x.name, s: 'Idée IA' }))).map(c => Object.assign(c, { m: E.match(a.name.split(' ')[0], c.n) })).sort((x, y) => y.m - x.m);
      sheet('Comparer avec…', () => `<div class="list">${cands.slice(0, 40).map(c => `<label class="row" style="cursor:pointer"><input type="checkbox" data-ck="${esc(c.k)}" style="width:22px;height:22px;accent-color:var(--ca)"><span class="t"><b>${esc(c.n)}</b><span>${esc(c.s)}</span></span></label>`).join('')}</div><button class="btn p w" style="margin-top:12px" id="cwGo">Comparer</button>`, { mount: m => { $$('[data-ck]', m).forEach(x => x.onchange = () => { if (x.checked) { if (sel.size >= 3) { x.checked = false; return; } sel.add(x.dataset.ck); } else sel.delete(x.dataset.ck); }); $('#cwGo', m).onclick = () => { if (!sel.size) return; closeSheet(); go('compare', ['a:' + id, ...sel].join(',')); }; } }); };
    if (pick) pick.onclick = () => { closeSheet(); onPick(S.recipes.find(x => x.fromAI === id && !x.archived).id); };
    if (del) del.onclick = () => { commit('Idée retirée', () => { S.aiGen = S.aiGen.filter(x => x.id !== id); }); closeSheet(); };
  } });
}
ACT.aiOpen = el => aiSheet(el.dataset.id);
ACT.aicat = el => { R.aicat = el.dataset.k; render(); };
ACT.rcat = el => { R.cat = el.dataset.k; render(); };
ACT.goAI = () => { closeSheet(); go('recipes', null, 'ia'); };
ACT.aiGen = async () => {
  const qtxt = val('aiQ').trim(); if (!qtxt || !SAMPLE) return;
  const busy = $('#aiBusy'); busy.innerHTML = '<div class="note" style="margin-top:10px">Claude rédige la recette…</div>';
  const prompt = `Rédige une recette de pâtisserie ou de boulangerie française pour : « ${qtxt} ». Système métrique, quantités en grammes, millilitres ou pièces, températures en °C. Réponds en JSON strict : {"name":string,"cat":string,"portions":number|null,"yield":number|null,"temp":number|null,"ingredients":[{"name":string,"qty":number,"unit":"g"|"ml"|"pièce"}],"steps":[{"t":string,"min":number}]}. Noms d’ingrédients simples (ex. « Farine T55 », « Beurre doux », « Œufs », « Sucre semoule »).`;
  try {
    let v; try { v = await SAMPLE.json(prompt, { modelTier: 'default' }); } catch (e) { if (e && (e.code === 'not_granted' || e.code === 'rate_limited')) throw e; const t = await SAMPLE(prompt + ' Uniquement le JSON.'); v = JSON.parse(t.text.slice(t.text.indexOf('{'), t.text.lastIndexOf('}') + 1)); }
    if (!v || !v.name || !Array.isArray(v.ingredients) || !v.ingredients.length) throw new Error('réponse incomplète');
    const r = { id: E.uid('gen'), src: 'claude', name: String(v.name), cat: String(v.cat || 'Générées'), portions: +v.portions || 0, yield: +v.yield || 0, temp: +v.temp || '', ingredients: v.ingredients.map(x => ({ name: String(x.name), qty: +x.qty || 0, unit: String(x.unit || 'g') })), steps: (v.steps || []).map(s => ({ t: String(s.t || s), min: +s.min || 0 })) };
    commit('Recette générée dans les idées IA', () => S.aiGen.unshift(r), false); R.aicat = 'Toutes'; render(); aiSheet(r.id);
  } catch (e) { busy.innerHTML = `<div class="note r" style="margin-top:10px">${e && e.code === 'rate_limited' ? 'Limite d’utilisation atteinte, réessaie plus tard.' : 'Génération impossible (' + esc((e && e.message) || 'erreur') + ').'}</div>`; }
};
function projectChooser(rid) {
  sheet('Ajouter à un projet', () => `<div class="list">${E.activeProjects(S).map(p => `<button class="row" data-pj="${p.id}"><span class="t"><b>${esc(p.name)}</b><span>${fdd(p.date)}</span></span></button>`).join('') || '<div class="empty">Aucun projet en cours.</div>'}</div><button class="btn p w" style="margin-top:12px" data-act="newProject">${ico('plus')} Nouveau projet</button>`,
  { mount: b => $$('[data-pj]', b).forEach(x => x.onclick = () => { const p = P(x.dataset.pj), r = E.rec(S, rid); commit('Ajoutée au projet', () => p.items.push({ id: E.uid('it'), recipeId: rid, factor: r.portions && p.portions && !p.items.length ? E.r2(p.portions / r.portions * 1000) / 1000 : 1, done: false })); closeSheet(); go('project', p.id, 'recettes'); }) });
}
