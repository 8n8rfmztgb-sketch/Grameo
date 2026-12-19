/* ===== Fiches de catalogue (livre numérisé) : affichage enrichi et import =====
   Lignes : groupe du livre, texte imprimé, QS (seulement si le texte le dit), quantité inconnue,
   quantité d'origine affichée telle que le livre (ex. 630 g d'œufs), renvoi vers une autre fiche,
   feuilletage au choix. Aucune donnée inconnue n'est remplacée par une valeur. */
const fmtMin = m => { m = +m || 0; if (m < 60) return m + ' min'; const h = Math.floor(m / 60), r = m % 60; return h + ' h' + (r ? ' ' + String(r).padStart(2, '0') : ''); };
function linesHTML(r, f) {
  let grp = null, out = '';
  for (const [k, l] of r.lines.entries()) {
    if ((l.group || null) !== grp) { grp = l.group || null; if (grp) out += `<div class="lgrp">${esc(grp.replace(/\n/g, ' · '))}</div>`; }
    const qq = l.qty * f;
    if(E.isCarry(r,l)){
      out+=`<div class="ln"><span>${esc(l.label)}<br><span class="xs muted">À prélever sur la préparation précédente</span></span><span class="qq">${q(qq,'g')}</span><span class="cc">Inclus</span></div>`;
      continue;
    }
    const note = l.note ? `<br><span class="xs muted">${esc(l.note)}</span>` : '';
    const link = l.link && E.rec(S, l.link) ? `<br><button class="lnk xs" data-go="recipe" data-id="${l.link}">Voir la fiche « ${esc(E.rec(S, l.link).name)} »</button>` : '';
    if (l.type === 'r') {
      const sr = E.rec(S, l.id); if (!sr) { out += `<div class="ln"><span>${esc(l.label || 'Fiche introuvable')}</span><span class="qq">${q(qq, 'g')}</span><span class="cc">—</span></div>`; continue; }
      const sc = sr.yield ? E.recipeCost(S, l.id, qq / E.effYield(sr)) : { total: null };
      const alt = (l.alt || []).filter(id => E.rec(S, id));
      const pick = alt.length > 1 ? `<br><label class="xs muted" style="display:inline-flex;gap:6px;align-items:center;margin-top:4px">Au choix <select class="i" style="min-height:34px;padding:4px 8px;width:auto" data-alt="${r.id}:${k}">${alt.map(id => `<option value="${id}" ${id === l.id ? 'selected' : ''}>${esc(E.rec(S, id).name)}</option>`).join('')}</select></label>` : '';
      out += `<div class="ln"><span><button class="lnk" style="font-weight:700;text-align:left" data-go="recipe" data-id="${l.id}">${esc(l.label || sr.name)}</button>${l.label && l.label !== sr.name ? `<br><span class="xs muted">${esc(sr.name)}${l.part === 'pate' ? ' · partie pâte' : ''}</span>` : ''}<br><span class="xs muted">${l.part === 'pate' ? 'Pâte seule' : 'Sous-recette'} · ${sr.yield ? nf(qq / sr.yield * 100) + ' % du lot' : 'rendement inconnu'}</span>${note}${pick}</span><span class="qq">${q(qq, 'g')}</span><span class="cc">${sc.errors?.length || sc.missing?.length ? 'prix ?' : eur(sc.total)}</span></div>`;
      continue;
    }
    const ing = E.ing(S, l.id); if (!ing) continue;
    const up = E.ingUnitPrice(S, E.lineKey(l)),chosen=l.refId&&E.ref(S,l.refId);
    const qtxt = ing.ind ? 'quelques gouttes' : l.qs ? 'QS' : l.unk ? '?' : l.disp ? q(l.disp.qty * f, l.disp.unit) : q(qq, ing.unit);
    const sub = l.disp && !l.qs && !l.unk ? `<br><span class="xs muted">≈ ${q(qq, ing.unit)} pour les stocks</span>` : ing.pieceW && ing.unit === 'pc' && qq ? `<br><span class="xs muted">≈ ${q(qq * ing.pieceW, 'g')}</span>` : '';
    out += `<div class="ln" data-go="ing" data-id="${l.id}" style="cursor:pointer"><span>${gloss(l.label || ing.name)}${l.refId?`<br><span class="sm muted">${chosen&&!chosen.archived?esc([chosen.name,chosen.brand,chosen.store].filter(Boolean).join(' · ')):'Produit à choisir'}</span>`:''}${sub}${note}${link}${methodBtns(l.label || ing.name, r.id, ['methode_beurre'])}</span><span class="qq">${qtxt}</span><span class="cc">${l.qs || l.unk ? '—' : up == null ? 'prix ?' : eur(up * qq)}</span></div>`;
  }
  return `<style>.lgrp{padding:12px 16px 4px;font:700 12px/1.3 var(--tx, inherit);letter-spacing:.06em;text-transform:uppercase;color:var(--ca)}</style><div class="list">${out}</div>`;
}
function unsureHTML(r) {
  const u = r.unsure || [];
  const draft = r.status === 'brouillon' ? `<div class="note a" style="margin-top:12px"><b>Brouillon</b>${r.draftNote ? ' : ' + esc(r.draftNote) : ''}</div>` : '';
  if (!u.length) return draft;
  return `${draft}<details class="panel" style="padding:12px 16px;margin-top:12px"><summary class="sm" style="cursor:pointer">À vérifier sur le livre (${u.length})</summary><ul class="xs muted" style="margin:8px 0 0;padding-left:18px">${u.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>`;
}
document.addEventListener('change', e => {
  const s = e.target; if (!s || !s.dataset || !s.dataset.alt) return;
  const [rid, k] = s.dataset.alt.split(':'), r = E.rec(S, rid); if (!r || !r.lines[+k]) return;
  commit('Feuilletage choisi', () => { r.lines[+k].id = s.value; });
});

/* ---- import d'un catalogue (format version 2) ---- */
function catPage(p) { const m = String(p || '').match(/\d+/); return m ? m[0] : ''; }
function catFindRecipe(x, bookId) {
  return S.recipes.find(r => r.ext === x.key) || S.recipes.find(r => !r.archived && E.norm(r.name) === E.norm(x.name) && (!x.page || !srcOf(r).page || catPage(srcOf(r).page) === catPage(x.page)) && (!bookId || !srcOf(r).bookId || srcOf(r).bookId === bookId));
}
function catIng(name, unit) {
  const clean = String(name).replace(/\s*\(voir p\.?\s*\d+\)\s*/i, '').trim();
  const ex = S.ings.find(i => E.norm(i.name) === E.norm(clean) || E.norm(i.name.replace(/\s*\(voir p\.?\s*\d+\)\s*/i, '')) === E.norm(clean));
  if (ex) return ex;
  return ensureIng(clean, unit);
}
function catLine(x, keyId, warn) {
  const base = Object.assign({}, x.group ? { group: x.group } : {}, x.text ? { txt: x.text } : {}, x.note ? { note: x.note } : {});
  const qty = x.qty == null ? null : +x.qty;
  const ref = x.ref || null, target = ref && ref.key ? keyId[ref.key] : null;
  if (ref && ref.usage === 'au_choix') {
    const alt = (ref.alt || []).map(k => keyId[k]).filter(Boolean);
    if (alt.length && qty > 0 && (x.unit || 'g') === 'g') return Object.assign(base, { type: 'r', id: alt[0], qty, alt, label: x.name });
  }
  if (target && qty > 0 && (x.unit || 'g') === 'g' && E.rec(S, target) && E.rec(S, target).yield > 0) return Object.assign(base, { type: 'r', id: target, qty, label: x.name }, ref.usage === 'pate_seule' ? { part: 'pate' } : {});
  const ing = catIng(x.name, x.unit || (CAT.units && CAT.units[E.norm(x.name)]) || 'g');
  const l = Object.assign(base, { type: 'i', id: ing.id, qty: 0, label: x.name }, target ? { link: target } : {});
  if (qty == null) { if (/\bQS\b/i.test(x.text || '')) l.qs = true; else l.unk = true; return l; }
  const from = x.unit || ing.unit;
  if (from === ing.unit || (from !== 'pc' && ing.unit !== 'pc')) l.qty = convQty(qty, from, ing);
  else if (ing.unit === 'pc' && ing.pieceW) { l.qty = E.r2(qty / ing.pieceW * 1000) / 1000; l.disp = { qty, unit: from }; }
  else if (from === 'pc' && ing.pieceW) { l.qty = qty * ing.pieceW; l.disp = { qty, unit: 'pc' }; }
  else { const alt = ensureIng(ing.name + (from === 'pc' ? ' (pièce)' : ' (au poids)'), from); l.id = alt.id; l.qty = qty; warn.push(`« ${x.name} » : unité différente de ton produit existant, produit séparé créé.`); }
  return l;
}
const catYield = lines => E.r2(lines.reduce((a, l) => { if (l.type === 'r') return a + (l.qty || 0); const i = E.ing(S, l.id); if (!i || l.qs || l.unk) return a; return a + (i.unit === 'pc' ? l.qty * (i.pieceW || 0) : l.qty * (i.density || 1)); }, 0));
function importCatalog(pack) {
  const rep = { added: [], kept: [], warn: [], glossary: 0 };
  let book = pack.book && (S.books.find(b => b.id === pack.book.id) || S.books.find(b => E.norm(b.title) === E.norm(pack.book.title || '')));
  if (book && pack.book && pack.book.fixTitle && book.title === pack.book.title) book.title = pack.book.fixTitle;
  if (!book && pack.book) { book = { id: E.uid('bk'), title: pack.book.title || 'Livre de viennoiserie', author: '', publisher: '', year: '', notes: '', cover: '' }; S.books.push(book); }
  if (pack.glossary) {
    const cur = S.glossary && S.glossary.entrees ? S.glossary : { livre: null, entrees: [] }, have = new Set(cur.entrees.map(e => e.id));
    for (const e of pack.glossary.entrees || []) if (!have.has(e.id)) { cur.entrees.push(e); rep.glossary++; }
    cur.livre = cur.livre || (book ? book.title : null); if (pack.glossary.note_materiel) cur.note_materiel = pack.glossary.note_materiel; S.glossary = cur;
  }
  const keyId = {}, fresh = []; CAT.units = {};
  for (const y of pack.recipes) for (const l of y.lines) if (l.unit && !CAT.units[E.norm(l.name)]) CAT.units[E.norm(l.name)] = l.unit;
  for (const x of pack.recipes) {
    const ex = catFindRecipe(x, book && book.id);
    if (ex) { keyId[x.key] = ex.id; if (ex.ext !== x.key) rep.kept.push({ key: x.key, id: ex.id, name: ex.name, page: x.page }); continue; }
    const r = { id: E.uid('rc'), ext: x.key, name: x.name, cat: x.cat || 'Livre', base: !!x.base, yield: 0, portions: x.portions || 0, pu: x.pu || 'parts', lines: [], steps: [], pages: [],
      source: book ? { type: 'livre', bookId: book.id, page: x.page || '' } : { type: 'perso', page: x.page || '' }, times: {}, notes: x.notes || '', temp: x.temp || '', version: 1, rating: 0, fav: false, archived: false, used: '' };
    if (x.kind) r.kind = x.kind; if (x.photo) r.photo = x.photo; if (x.status) r.status = x.status; if (x.draftNote) r.draftNote = x.draftNote; if ((x.unsure || []).length) r.unsure = x.unsure.slice();
    r.steps = (x.steps || []).map(s => Object.assign({ t: s.t, min: +s.min || 0 }, s.img ? { img: { ref: s.img } } : {}, s.ded ? { ded: true } : {}));
    S.recipes.push(r); keyId[x.key] = r.id; fresh.push([r, x]); rep.added.push(r.name);
  }
  // 2e passage : rendements (somme des grammes du livre), puis lignes et renvois, puis rendement définitif.
  for (const [r, x] of fresh) r.yield = x.yield_g || E.r2(x.lines.reduce((a, l) => a + (l.qty > 0 && (l.unit || 'g') === 'g' ? +l.qty : 0), 0));
  for (const [r, x] of fresh) r.lines = x.lines.map(l => catLine(l, keyId, rep.warn));
  for (const [r, x] of fresh) r.yield = x.yield_g || catYield(r.lines) || r.yield;
  return rep;
}
function catReport(pack, rep) {
  sheet('Import du livre', () => `<div class="note g">${rep.added.length} fiche(s) ajoutée(s)${rep.glossary ? ' · ' + rep.glossary + ' terme(s) au glossaire' : ''}.</div>
   ${rep.kept.length ? `<div class="sec"><h2>Déjà dans Graméo</h2></div><p class="sm muted">Tes fiches existantes sont gardées telles quelles. Tu peux les remplacer par la version du livre numérisé (annulable).</p><div class="list">${rep.kept.map(k => `<div class="row" style="cursor:default"><span class="t"><b>${esc(k.name)}</b><span>p. ${esc(k.page || '')}</span></span><button class="btn" data-act="catReplace" data-k="${esc(k.key)}">Remplacer</button></div>`).join('')}</div>` : ''}
   ${[...new Set(rep.warn)].length ? `<div class="sec"><h2>À noter</h2></div><ul class="xs muted" style="padding-left:18px">${[...new Set(rep.warn)].map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
   <button class="btn p w" style="margin-top:14px" data-go="recipes" data-sub="livres">Voir le livre</button>`);
  CAT.pack = pack; CAT.rep = rep;
}
const CAT = { pack: null };
ACT.catReplace = async el => {
  const pack = CAT.pack; if (!pack) return;
  const x = pack.recipes.find(r => r.key === el.dataset.k), cur = x && catFindRecipe(x); if (!x || !cur) return;
  const keyId = {}; for (const y of pack.recipes) { const f = catFindRecipe(y); if (f) keyId[y.key] = f.id; }
  commit('Fiche remplacée par la version du livre', () => {
    Object.assign(cur, { ext: x.key, name: x.name, cat: x.cat || cur.cat, base: !!x.base, portions: x.portions || 0, pu: x.pu || 'parts', notes: x.notes || '', temp: x.temp || '', status: x.status, unsure: (x.unsure || []).slice() });
    if (x.photo) cur.photo = x.photo; cur.steps = (x.steps || []).map(s => Object.assign({ t: s.t, min: +s.min || 0 }, s.img ? { img: { ref: s.img } } : {}, s.ded ? { ded: true } : {}));
    cur.lines = x.lines.map(l => catLine(l, keyId, [])); cur.yield = x.yield_g || catYield(cur.lines);
  });
  el.closest('.row').querySelector('button').replaceWith(Object.assign(document.createElement('span'), { className: 'chip g', textContent: 'Remplacée' }));
  setTimeout(() => { migrateDataUrls().catch(() => { }); }, 6000); // après le délai d'annulation
};

/* ---- « Voir la méthode » : depuis une étape (recette ou mode fabrication) vers la fiche méthode ----
   La méthode s'ouvre par-dessus, sans quitter la recette : à la fermeture on est au même endroit. */
const MET_RULES = [
  [/\b(1|un)\s+tour\s+simple\s+et\s+(1|un)\s+tour\s+double\b/i, 'methode_1ts1td', 'Tourage : 1 tour simple et 1 tour double'],
  [/\b(2|deux)\s+tours\s+doubles\b/i, 'methode_2td', 'Tourage : 2 tours doubles'],
  [/\b(3|trois)\s+tours\s+simples\b/i, 'methode_3ts', 'Tourage : 3 tours simples'],
  [/\b(2|deux)\s+tours\s+simples\b/i, 'methode_2ts', 'Tourage : 2 tours simples'],
  [/ench[âa]sser\s+le\s+beurre|\bbeurrage\b/i, 'methode_beurrage', 'Beurrage'],
  [/\bbeurre\s+de\s+tourage\b(?!\s+en\s+d[ée]s)/i, 'methode_beurre', 'Préparation du beurre de tourage'],
];
function methodFind(k, name) { return S.recipes.find(r => !r.archived && r.kind === 'methode' && (r.ext === 'grameo-viennoiseries:' + k || E.norm(r.name) === E.norm(name))); }
function methodsIn(text, selfId, kinds) {
  const out = [];
  for (const [re, k, name] of MET_RULES) { if (kinds && !kinds.includes(k)) continue; if (!re.test(String(text || ''))) continue; const m = methodFind(k, name); if (m && m.id !== selfId && !out.includes(m)) out.push(m); }
  return out;
}
function methodBtns(text, selfId, kinds) {
  const ms = methodsIn(text, selfId, kinds); if (!ms.length) return '';
  return `<span style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">${ms.map(m => `<button type="button" class="chip a" style="cursor:pointer;border:0" data-act="seeMethod" data-id="${m.id}">${ico('book')} Voir la méthode : ${esc(m.name.replace(/^Tourage : /, ''))}</button>`).join('')}</span>`;
}
ACT.seeMethod = el => {
  const m = E.rec(S, el.dataset.id); if (!m) return;
  const from = el, y = scrollY, fy = $('#fabv') ? $('#fabv').scrollTop : null;
  sheet(m.name, () => `${m.notes ? `<div class="note" style="white-space:pre-line">${gloss(m.notes)}</div>` : ''}
    <div class="list" style="margin-top:12px">${(m.steps || []).map((s, i) => `<div style="padding:14px 16px;${i ? 'border-top:1px solid var(--ln)' : ''}"><div style="display:flex;gap:12px;align-items:flex-start"><span class="av" style="width:30px;height:30px;font-size:15px">${i + 1}</span><span style="flex:1">${gloss(s.t)}${s.min ? ` <span class="chip">${fmtMin(s.min)}</span>` : ''}</span></div>${s.img ? `<div style="margin:10px 0 0 42px">${stepImgHTML(s)}</div>` : ''}</div>`).join('')}</div>
    <div class="btns" style="margin-top:14px"><button class="btn p" data-act="sclose">Revenir à la recette</button></div>`);
  METH.back = { from, y, fy };
};
const METH = { back: null };
