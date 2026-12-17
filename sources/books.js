/* ===== Mes recettes, Livres, Idées IA ; comparateur ; carnet d’essais ; étapes illustrées ; prix à compléter ===== */
IMG_PROFILES.livre = [900, .76]; IMG_PROFILES.essai = [1280, .76];
let DEST = { type: 'perso' };
const bookOf = id => S.books.find(b => b.id === id);
const isMet = r => r && r.kind === 'methode';
const srcOf = r => r.source || { type: r.fromAI ? 'ia' : 'perso' };
function srcLabel(r) { const s = srcOf(r); if (s.type === 'livre') { const b = bookOf(s.bookId); return (b ? b.title : 'Livre') + (s.page ? ' · p. ' + s.page : ''); } return s.type === 'ia' ? 'Idée IA' : isMet(r) ? 'Mes méthodes' : 'Mes recettes'; }
const srcChip = r => `<span class="chip ${srcOf(r).type === 'ia' ? 'ai' : srcOf(r).type === 'livre' ? 'a' : 'g'}">${srcOf(r).type === 'livre' ? ico('book') + ' ' : ''}${esc(srcLabel(r))}</span>`;
function destOptions(cur) { const v = cur && cur.type === 'livre' ? 'livre:' + cur.bookId : (cur && cur.type) || 'perso'; return `<option value="perso" ${v === 'perso' ? 'selected' : ''}>Mes recettes</option>${S.books.map(b => `<option value="livre:${b.id}" ${v === 'livre:' + b.id ? 'selected' : ''}>Livre · ${esc(b.title)}</option>`).join('')}${cur && cur.type === 'ia' ? '<option value="ia" selected>Idées IA</option>' : ''}<option value="newbook">+ Nouveau livre…</option>`; }
const parseDest = v => v && v.startsWith('livre:') ? { type: 'livre', bookId: v.slice(6) } : v === 'ia' ? { type: 'ia' } : { type: 'perso' };
const bookCover = (b, big) => b.cover ? imgHTML(b.cover, { thumb: !big }) : `<div style="width:100%;height:100%;background:linear-gradient(135deg,hsl(${hueOf(b.id)} 45% 38%),hsl(${hueOf(b.id)} 50% 26%));color:#fff7ea;display:flex;flex-direction:column;justify-content:flex-end;padding:14px;box-shadow:inset 6px 0 0 rgb(0 0 0/.18)"><b style="font:600 ${big ? 17 : 16}px/1.1 var(--ti);display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden">${esc(b.title)}</b>${b.author ? `<span style="font-size:12px;opacity:.85;margin-top:4px">${esc(b.author)}</span>` : ''}</div>`;

/* ---- onglet Recettes ---- */
VIEWS.recipes = () => {
  const tab = ['mes', 'livres', 'ia', 'methodes'].includes(R.sub) ? R.sub : 'mes', qy = R.q || '';
  const mine = S.recipes.filter(r => !r.archived && !isMet(r) && srcOf(r).type === 'perso'), nRec = S.recipes.filter(r => !r.archived && !isMet(r)).length, nMet = S.recipes.filter(r => !r.archived && isMet(r)).length;
  afterRender.push(() => { const i = $('#rq'); if (i && R.q) { i.focus(); i.setSelectionRange(99, 99); } });
  return `<style>.rg{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:16px}.rcard{cursor:pointer}@media(max-width:440px){.tabs4{display:grid!important;grid-template-columns:1fr 1fr;overflow:visible}.tabs4 button{justify-content:center}}.rcard .im{aspect-ratio:4/3;border-radius:20px;overflow:hidden;box-shadow:var(--sh);transition:transform .2s;position:relative;border:1px solid var(--gl)}.rcard:active .im{transform:scale(.97)}.rcard b{display:block;margin-top:9px;font:600 20px/1.1 var(--ti)}.rcard span{font-size:13px;color:var(--mu)}.rcard .tag{position:absolute;left:10px;top:10px}
   .opt{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:16px}.opt button{display:flex;flex-direction:column;gap:10px;align-items:flex-start;text-align:left;padding:16px;border-radius:20px;border:1px solid var(--gl);background:var(--sf);box-shadow:var(--sh);cursor:pointer;color:var(--ink);font-weight:600;min-height:112px}.opt button span{font-weight:400;font-size:13px;color:var(--mu)}.opt svg{width:24px;height:24px;color:var(--ca)}
   .bk{cursor:pointer}.bk .cv{aspect-ratio:3/4;border-radius:6px 16px 16px 6px;overflow:hidden;box-shadow:0 14px 24px -12px rgb(60 30 10/.55),0 0 0 1px var(--gl)}.bk b{display:block;margin-top:8px;font:600 19px/1.1 var(--ti)}.bk span{font-size:13px;color:var(--mu)}</style>
  <div class="hd"><div><h1>Recettes</h1><p>${nRec} recette${nRec > 1 ? 's' : ''}${nMet ? ' · ' + nMet + ' méthode' + (nMet > 1 ? 's' : '') : ''} · ${S.books.length} livre${S.books.length > 1 ? 's' : ''}</p>${orn()}</div><button class="btn p" data-act="addRecipe">${ico('plus')} Ajouter</button></div>
  <input class="i" id="rq" placeholder="Chercher dans toutes les recettes (ex. galette)…" value="${esc(qy)}" data-act-in="rq" style="margin-bottom:10px">
  ${qy ? groupedResults(qy) : `<div class="seg tabs4" style="margin-bottom:16px"><button aria-pressed="${tab === 'mes'}" data-go="recipes" data-sub="mes">Mes recettes</button><button aria-pressed="${tab === 'livres'}" data-go="recipes" data-sub="livres">${ico('book')}Livres</button><button aria-pressed="${tab === 'ia'}" data-go="recipes" data-sub="ia">${ico('star')}Idées IA</button><button aria-pressed="${tab === 'methodes'}" data-go="recipes" data-sub="methodes">Méthodes</button></div>
  ${tab === 'mes' ? mineView(mine) : tab === 'livres' ? booksView() : tab === 'methodes' ? methodsView() : aiView() + adoptedAI()}`}`;
};
function methodsView() {
  const l = S.recipes.filter(r => !r.archived && isMet(r));
  return `<p class="muted sm" style="margin:0 0 12px">Les façons de faire : beurrage, tourages, façonnages… Elles ne comptent pas comme des recettes et n’entrent ni dans les coûts ni dans les projets.</p>
  ${l.length ? `<div class="rg">${l.map(recCard).join('')}</div>` : '<div class="note">Aucune méthode pour l’instant. Photographie une page de technique : l’app la reconnaît et la range ici.</div>'}`;
}
function mineView(list) {
  if (!list.length) return `<div class="panel" style="padding:26px 20px;text-align:center">${BOOK_SVG}<h2 style="font-size:30px;margin:10px 0 6px">Aucune recette perso</h2><p class="muted" style="max-width:420px;margin:0 auto">Tes créations à toi. Les recettes de tes livres se rangent dans l’onglet Livres.</p></div><div class="opt">${addOptions()}</div>`;
  const cat = R.cat || 'Toutes', cats = ['Toutes', 'Favoris', ...new Set(list.map(r => r.cat))], vis = list.filter(r => cat === 'Toutes' || (cat === 'Favoris' ? r.fav : r.cat === cat));
  return `<div class="seg" style="margin-bottom:16px">${cats.map(c => `<button aria-pressed="${c === cat}" data-act="rcat" data-k="${esc(c)}">${esc(c)}</button>`).join('')}</div><div class="rg">${vis.map(recCard).join('')}</div>
  <div class="sec"><h2>Outils</h2></div><div class="list"><button class="row" data-act="fabChoose"><span class="av">${ico('play')}</span><span class="t"><b>Faire une recette</b><span>Une ou plusieurs mélangées, étapes une par une</span></span></button><button class="row" data-act="tmNew"><span class="av">${ico('clock')}</span><span class="t"><b>Minuteur</b><span>Réglage à molettes, sonnerie jusqu’à l’arrêt</span></span></button><button class="row" data-go="calc"><span class="av">${ico('calc')}</span><span class="t"><b>Calculateurs</b><span>Quantités, prix, énergie, boulangerie, viennoiserie, chocolat</span></span></button><button class="row" data-act="defect"><span class="av">${ico('alert')}</span><span class="t"><b>Analyser un défaut</b><span>Causes possibles et pistes d’essai</span></span></button><button class="row" data-go="glossary"><span class="av">${ico('book')}</span><span class="t"><b>Glossaire</b><span>${((S.glossary && S.glossary.entrees) || []).length} termes du métier, touchables dans les fiches</span></span></button><button class="row" data-go="patterns"><span class="av">${ico('edit')}</span><span class="t"><b>Patrons</b><span>Chiffres, lettres et formes à taille réelle</span></span></button></div>`;
}
const recCard = r => { const c = E.recipeCost(S, r.id); return `<div class="rcard" data-go="recipe" data-id="${r.id}"><div class="im">${recArt(r)}</div><b>${r.fav ? '★ ' : ''}${esc(r.name)}</b><span>${isMet(r) ? 'Méthode · ' + (r.steps || []).length + ' étape' + ((r.steps || []).length > 1 ? 's' : '') : (r.portions ? r.portions + ' ' + PU(r) + ' · ' : q(r.yield, 'g') + ' · ') + (c.errors.length || c.missing.length ? 'coût incomplet' : eur(c.total))}</span></div>`; };
function booksView() {
  return `${S.books.length ? `<div class="rg" style="grid-template-columns:repeat(auto-fill,minmax(130px,1fr))">${S.books.map(b => { const n = S.recipes.filter(r => !r.archived && !isMet(r) && srcOf(r).bookId === b.id).length; return `<div class="bk" data-go="book" data-id="${b.id}"><div class="cv">${bookCover(b)}</div><b>${esc(b.title)}</b><span>${n} recette${n > 1 ? 's' : ''}</span></div>`; }).join('')}</div>`
    : `<div class="panel" style="padding:26px 20px;text-align:center">${BOOK_SVG}<h2 style="font-size:30px;margin:10px 0 6px">Ta bibliothèque</h2><p class="muted" style="max-width:420px;margin:0 auto">Crée un livre pour chacun de tes ouvrages, puis ranges-y les recettes que tu en tires, avec leurs photos d’étapes.</p></div>`}
  <button class="btn p w" style="margin-top:16px" data-act="newBook">${ico('plus')} Nouveau livre</button>`;
}
function adoptedAI() { const l = S.recipes.filter(r => !r.archived && !isMet(r) && srcOf(r).type === 'ia'); return l.length ? `<div class="sec"><h2>Idées IA utilisées</h2></div><div class="rg">${l.map(recCard).join('')}</div>` : ''; }
function groupedResults(qy) {
  const hit = r => E.match(qy, r.name + ' ' + r.cat);
  const mine = S.recipes.filter(r => !r.archived && !isMet(r) && srcOf(r).type === 'perso' && hit(r)), mets = S.recipes.filter(r => !r.archived && isMet(r) && hit(r)), ia = aiAll().filter(hit), iaOwn = S.recipes.filter(r => !r.archived && srcOf(r).type === 'ia' && hit(r));
  const groups = [['Mes recettes', mine.map(r => ({ k: 'r:' + r.id, r }))], ...S.books.map(b => [b.title, S.recipes.filter(r => !r.archived && !isMet(r) && srcOf(r).bookId === b.id && hit(r)).map(r => ({ k: 'r:' + r.id, r }))]), ['Idées IA', ia.map(a => { const own = iaOwn.find(r => r.fromAI === a.id); return own ? { k: 'r:' + own.id, r: own } : { k: 'a:' + a.id, a }; })]].filter(g => g[1].length);
  const all = groups.flatMap(g => g[1]);
  if (mets.length) groups.push(['Méthodes de travail', mets.map(r => ({ k: 'm:' + r.id, r }))]);
  return `${all.length > 1 ? `<button class="btn p w" style="margin-bottom:12px" data-act="cmpGo" data-keys="${esc(all.slice(0, 4).map(x => x.k).join(','))}">${ico('scale')} Comparer ces ${Math.min(4, all.length)} versions</button>` : ''}
  ${groups.map(([t, items]) => `<div class="sec" style="margin-top:16px"><h2 style="font-size:21px">${esc(t)}</h2><span class="muted sm">${items.length}</span></div><div class="list">${items.map(x => x.r ? `<button class="row" data-go="recipe" data-id="${x.r.id}"><span class="av" style="overflow:hidden;padding:0">${recArt(x.r)}</span><span class="t"><b>${esc(x.r.name)}</b><span>${esc(srcLabel(x.r))}${x.r.portions ? ' · ' + x.r.portions + ' ' + PU(x.r) : ''}</span></span></button>` : `<button class="row" data-act="aiOpen" data-id="${x.a.id}"><span class="av" style="overflow:hidden;padding:0">${art(kindOf(x.a), hueOf(x.a.id))}</span><span class="t"><b>${esc(x.a.name)}</b><span>Idée IA, non testée</span></span></button>`).join('')}</div>`).join('') || '<div class="empty">Aucune recette trouvée.</div>'}`;
}

/* ---- livres ---- */
VIEWS.book = () => {
  const b = bookOf(R.id); if (!b) return '<div class="empty">Livre introuvable.</div>';
  const all = S.recipes.filter(r => !r.archived && srcOf(r).bookId === b.id), list = all.filter(r => !isMet(r)), mets = all.filter(isMet);
  return `<div style="display:flex;align-items:center;gap:6px;margin-top:8px"><button class="ib" data-act="back" aria-label="Retour">${ico('back', 2.2)}</button></div>
  <div style="display:grid;grid-template-columns:120px minmax(0,1fr);gap:18px;align-items:end;margin:8px 0 6px"><div style="aspect-ratio:3/4;border-radius:6px 16px 16px 6px;overflow:hidden;box-shadow:0 16px 28px -12px rgb(60 30 10/.6)">${bookCover(b, true)}</div>
   <div><span class="ey">Livre</span><h1 style="font-size:clamp(30px,7vw,44px);margin:4px 0">${esc(b.title)}</h1><p class="muted" style="margin:0">${[b.author, b.publisher, b.year].filter(Boolean).map(esc).join(' · ') || 'Aucune information'}</p></div></div>
  ${b.notes ? `<div class="note" style="margin-top:10px">${esc(b.notes)}</div>` : ''}
  <div class="btns" style="margin-top:14px"><button class="btn p" data-act="addToBook" data-id="${b.id}">${ico('plus')} Ajouter une recette</button><button class="btn" data-act="editBook" data-id="${b.id}">${ico('edit')} Modifier</button></div>
  <div class="sec"><h2>Recettes du livre</h2><span class="muted sm">${list.length}</span></div>
  ${list.length ? `<div class="rg">${list.sort((x, y) => (+srcOf(x).page || 0) - (+srcOf(y).page || 0)).map(r => recCard(r).replace('</b><span>', `</b><span>${srcOf(r).page ? 'p. ' + esc(srcOf(r).page) + ' · ' : ''}`)).join('')}</div>` : '<div class="note">Aucune recette pour l’instant. Photographie une page : chaque étape garde son image.</div>'}
  ${mets.length ? `<div class="sec"><h2>Méthodes du livre</h2><span class="muted sm">${mets.length}</span></div><div class="rg">${mets.sort((x, y) => (+srcOf(x).page || 0) - (+srcOf(y).page || 0)).map(r => recCard(r).replace('</b><span>', `</b><span>${srcOf(r).page ? 'p. ' + esc(srcOf(r).page) + ' · ' : ''}`)).join('')}</div>` : ''}`;
};
function bookEditor(b0, after) {
  const b = b0 || { title: '', author: '', publisher: '', year: '', notes: '', cover: '' }; let cover = b.cover;
  sheet(b0 ? 'Modifier le livre' : 'Nouveau livre', () => `<div style="display:flex;gap:12px;align-items:center;margin-bottom:6px"><div style="width:72px;aspect-ratio:3/4;border-radius:4px 10px 10px 4px;overflow:hidden">${cover ? imgHTML(cover, { thumb: true }) : bookCover(Object.assign({ id: 'x' }, b))}</div><button class="btn" id="bkC">${ico('cam')} Photo de couverture</button></div><div id="bkRead" style="margin-top:8px">${typeof aiMode === 'function' && aiMode() && !cover ? '<p class="xs muted">Commence par la photo : le titre, l’auteur et l’éditeur seront lus dessus.</p>' : ''}</div><label class="f"><span>Titre</span><input class="i" id="bkT" value="${esc(b.title)}" placeholder="Ex. Pâtisserie, l’ultime référence"></label><div class="grid2"><label class="f"><span>Auteur</span><input class="i" id="bkA" value="${esc(b.author)}"></label><label class="f"><span>Éditeur</span><input class="i" id="bkE" value="${esc(b.publisher)}"></label><label class="f"><span>Année</span><input class="i" inputmode="numeric" id="bkY" value="${esc(b.year)}"></label></div><label class="f"><span>Notes</span><textarea class="i" id="bkN">${esc(b.notes)}</textarea></label>

   <div class="btns" style="margin-top:14px"><button class="btn p" id="bkGo">${b0 ? 'Enregistrer' : 'Créer le livre'}</button>${b0 ? '<button class="btn d" id="bkX">Supprimer</button>' : ''}</div>`,
  { mount: m => {
    $('#bkC', m).onclick = async () => { const fs = await pickFiles('image/*'); if (!fs[0]) return; try { cover = await storeImage(fs[0], 'livre'); b.title = val('bkT'); b.author = val('bkA'); b.publisher = val('bkE'); b.year = val('bkY'); b.notes = val('bkN'); b.cover = cover; refreshSheet(); } catch (e) { return toast(e.message); }
      if (!aiMode()) return;
      const nt = $('#bkRead'); if (nt) nt.innerHTML = '<div class="note">Lecture de la couverture…</div>';
      try {
        const v = await readImages('cover', [fs[0]]) || {}, got = [];
        const put = (id, k, x) => { const s0 = x == null ? '' : String(x).trim(); if (s0 && !val(id).trim()) { $('#' + id).value = s0; b[k] = s0; got.push(k); } };
        put('bkT', 'title', v.title && v.subtitle ? v.title + ' — ' + v.subtitle : v.title); put('bkA', 'author', v.author); put('bkE', 'publisher', v.publisher); put('bkY', 'year', v.year && /^\d{4}$/.test(String(v.year).trim()) ? v.year : null);
        const lab = { title: 'titre', author: 'auteur', publisher: 'éditeur', year: 'année' };
        if ($('#bkRead')) $('#bkRead').innerHTML = got.length ? `<div class="note g">Lu sur la couverture : ${got.map(k => lab[k]).join(', ')}. Vérifie avant de créer.${(v.unsure || []).length ? ' Incertain : ' + esc(v.unsure.join(', ')) + '.' : ''}</div>` : '<div class="note a">Rien de lisible sur cette photo (ou champs déjà remplis). Complète à la main.</div>';
      } catch (e) { if ($('#bkRead')) $('#bkRead').innerHTML = `<div class="note a">${esc(e.message || 'Lecture impossible')} Complète à la main.</div>`; } };
    $('#bkGo', m).onclick = () => { const t = val('bkT').trim(); if (!t) return toast('Donne un titre au livre.'); let id = b0 ? b0.id : E.uid('bk');
      commit(b0 ? 'Livre enregistré' : 'Livre créé', () => { const x = b0 || { id }; Object.assign(x, { title: t, author: val('bkA').trim(), publisher: val('bkE').trim(), year: val('bkY').trim(), notes: val('bkN').trim(), cover }); if (!b0) S.books.push(x); });
      sheetBack(); if (after) after(id); else if (!b0) go('book', id); };
    const x = $('#bkX', m); if (x) x.onclick = () => { const n = S.recipes.filter(r => srcOf(r).bookId === b0.id).length; ask('Supprimer ce livre ?', n ? `Ses ${n} recette(s) restent, rangées dans Mes recettes.` : 'Le livre est vide.', 'Supprimer', () => { commit('Livre supprimé', () => { for (const r of S.recipes) if (srcOf(r).bookId === b0.id) r.source = { type: 'perso' }; S.books = S.books.filter(y => y.id !== b0.id); }); closeSheet(); go('recipes', null, 'livres'); }, true); };
  } });
}
ACT.newBook = () => bookEditor(null);
ACT.editBook = el => bookEditor(bookOf(el.dataset.id));
ACT.addToBook = el => { DEST = { type: 'livre', bookId: el.dataset.id }; addRecipeSheet(true); };

/* ---- ajout de recette : choix du rangement ---- */
function addRecipeSheet(fixed) {
  sheet('Ajouter une recette', () => `<label class="f"><span>Ranger dans</span><select class="i" id="destSel" ${fixed ? 'disabled' : ''}>${destOptions(DEST)}</select></label><div class="opt">${addOptions()}</div>`,
  { mount: b => {
    const sel = $('#destSel', b);
    sel.onchange = () => { if (sel.value === 'newbook') bookEditor(null, id => { DEST = { type: 'livre', bookId: id }; refreshSheet(); }); else DEST = parseDest(sel.value); };
    $$('.opt button', b).forEach(x => x.onclick = () => { if (!fixed && sel.value !== 'newbook') DEST = parseDest(sel.value); });
  } });
}
ACT.addRecipe = () => { if (R.v === 'book') DEST = { type: 'livre', bookId: R.id }; else if (!(DEST.type === 'livre' && bookOf(DEST.bookId))) DEST = { type: 'perso' }; addRecipeSheet(false); };

/* ---- choix d’une recette pour un projet : toutes les sources ---- */
function recipePicker(onPick) {
  let qy = '';
  const body = () => { const hit = r => !qy || E.match(qy, r.name + ' ' + r.cat); const own = S.recipes.filter(r => !r.archived && !isMet(r) && hit(r));
    const grp = [['Mes recettes', own.filter(r => srcOf(r).type === 'perso')], ...S.books.map(b => [b.title, own.filter(r => srcOf(r).bookId === b.id)]), ['Idées IA utilisées', own.filter(r => srcOf(r).type === 'ia')]].filter(g => g[1].length);
    const ia = aiAll().filter(a => hit(a) && !S.recipes.some(r => r.fromAI === a.id && !r.archived));
    return `<input class="i" id="rpQ" placeholder="Chercher (ex. galette)…" value="${esc(qy)}">${grp.map(([t, l]) => `<div class="sec" style="margin-top:14px"><h2 style="font-size:19px">${esc(t)}</h2></div><div class="list">${l.map(r => `<button class="row" data-pick="${r.id}"><span class="av" style="overflow:hidden;padding:0">${recArt(r)}</span><span class="t"><b>${esc(r.name)}</b><span>${r.kind === 'methode' ? 'Méthode de travail' : r.portions ? r.portions + ' ' + PU(r) : q(r.yield, 'g')}</span></span></button>`).join('')}</div>`).join('')}
    ${ia.length ? `<div class="sec" style="margin-top:14px"><h2 style="font-size:19px">Idées IA</h2><span class="muted sm">non testées</span></div><div class="list">${ia.slice(0, qy ? 40 : 12).map(r => `<button class="row" data-ai="${r.id}"><span class="av" style="overflow:hidden;padding:0">${art(kindOf(r), hueOf(r.id))}</span><span class="t"><b>${esc(r.name)}</b><span>${esc(r.cat)}</span></span></button>`).join('')}</div>` : ''}
    <button class="btn w" style="margin-top:14px" data-act="addRecipe">${ico('plus')} Créer une nouvelle recette</button>`; };
  sheet('Choisir une recette', body, { mount: b => {
    const i = $('#rpQ', b); i.oninput = () => { qy = i.value; const pos = i.selectionStart; refreshSheet(); const j = $('#rpQ'); j.focus(); j.setSelectionRange(pos, pos); };
    $$('[data-pick]', b).forEach(x => x.onclick = () => { closeSheet(); onPick(x.dataset.pick); });
    $$('[data-ai]', b).forEach(x => x.onclick = () => aiSheet(x.dataset.ai, onPick));
  } });
}

/* ---- prix à compléter (après une idée IA, ou depuis une recette) ---- */
function priceFill(ids, title) {
  ids = ids.filter(id => E.ing(S, id) && E.ingUnitPrice(S, id) == null && id !== 'eau'); if (!ids.length) return toast('Tous les prix sont connus.');
  sheet(title || 'Prix à compléter', () => `<p class="muted sm">Renseigne ce que tu connais : le reste pourra attendre. Un prix inconnu n’est jamais compté comme zéro.</p><div class="list">${ids.map(id => { const i = E.ing(S, id); return `<div class="row" style="cursor:default;flex-wrap:wrap;gap:8px"><span class="t" style="flex-basis:100%"><b>${esc(i.name)}</b></span><input class="i" style="flex:1 1 90px" id="pf_s_${id}" placeholder="Magasin" value="${esc(S.settings.lastStore || '')}"><input class="i" style="flex:1 1 80px" inputmode="decimal" id="pf_z_${id}" placeholder="${i.unit === 'pc' ? 'Pièces' : i.unit === 'g' ? 'Grammes' : 'ml'}" value="${i.unit === 'pc' ? (i.id === 'oeuf' || /œufs/i.test(i.name) ? 12 : 1) : 1000}"><input class="i" style="flex:1 1 80px" inputmode="decimal" id="pf_p_${id}" placeholder="Prix €"></div>`; }).join('')}</div><button class="btn p w" style="margin-top:12px" id="pfGo">Enregistrer</button>`,
  { mount: b => $('#pfGo', b).onclick = () => { let n = 0; commit('Prix enregistrés', () => { for (const id of ids) { const p = numv('pf_p_' + id), z = numv('pf_z_' + id); if (p == null || !(z > 0)) continue; const i = E.ing(S, id), st = val('pf_s_' + id).trim(); const ref = { id: E.uid('r'), ingId: id, name: i.name + ' ' + q(z, i.unit), brand: '', store: st, size: z, unit: i.unit, barcode: '', tag: 'favori', prices: [], confirmedAt: '' }; S.refs.push(ref); if (!i.fav) i.fav = ref.id; E.recordPrice(S, ref.id, p, 'relevé'); if (st) S.settings.lastStore = st; n++; } }); closeSheet(); toast(n + ' prix enregistré(s)'); } });
}
ACT.priceFill = el => { const r = E.rec(S, el.dataset.id); priceFill(Object.keys(E.expand(S, r.id, 1).ing), 'Prix · ' + r.name); };

/* ---- étapes illustrées ---- */
function stepImgHTML(st, big) { if (!st || !st.img) return ''; return st.img.crop ? cropHTML(st.img.ref, st.img.crop, { r: big ? 18 : 12 }) : `<div style="border-radius:${big ? 18 : 12}px;overflow:hidden">${imgHTML(st.img.ref, { style: 'width:100%;display:block' })}</div>`; }
ACT.stepImg = el => {
  const r = E.rec(S, el.dataset.id), i = +el.dataset.i, st = r.steps[i];
  sheet('Image de l’étape ' + (i + 1), () => `<p class="sm muted">${esc(st.t)}</p>${st.img ? stepImgHTML(st, true) : ''}<div class="btns" style="margin-top:12px"><button class="btn p" id="siP">${ico('cam')} Photo</button>${(r.pages || []).length ? `<button class="btn" id="siZ">Zone d’une page du livre</button>` : ''}${st.img ? '<button class="btn d" id="siX">Retirer</button>' : ''}</div><p class="xs muted">Recadrer une page enregistrée ne crée aucune nouvelle image : seule la zone est mémorisée.</p>`,
  { mount: b => {
    $('#siP', b).onclick = async () => { const fs = await pickFiles('image/*'); if (!fs[0]) return; try { const h = await storeImage(fs[0], 'etape'); commit('Image ajoutée à l’étape', () => { st.img = { ref: h, crop: null }; }); closeSheet(); } catch (e) { toast(e.message); } };
    const z = $('#siZ', b); if (z) z.onclick = () => pagePicker(r, ref => cropper(ref, st.img && st.img.ref === ref ? st.img.crop : null, crop => { commit('Zone enregistrée', () => { st.img = { ref, crop }; }); closeSheet(); }));
    const x = $('#siX', b); if (x) x.onclick = () => { commit('Image retirée', () => { delete st.img; }); closeSheet(); };
  } });
};
function pagePicker(r, cb) { sheet('Choisir la page', () => `<div class="rg" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">${r.pages.map((p, i) => `<button data-pg="${esc(p)}" style="border:0;padding:0;border-radius:12px;overflow:hidden;aspect-ratio:3/4;cursor:pointer">${imgHTML(p, { thumb: true })}</button>`).join('')}</div>`, { mount: b => $$('[data-pg]', b).forEach(x => x.onclick = () => cb(x.dataset.pg)) }); }
function cropper(ref, crop0, cb) {
  let c = crop0 ? crop0.slice() : [.1, .1, .8, .4];
  sheet('Délimiter la zone', () => `<p class="sm muted">Fais glisser sur la page pour entourer l’image de l’étape.</p><div id="cpW" style="position:relative;touch-action:none;user-select:none;border-radius:12px;overflow:hidden">${imgHTML(ref, { style: 'width:100%;display:block' })}<div id="cpR" style="position:absolute;border:2px solid var(--ca);background:rgb(201 138 75/.18);box-shadow:0 0 0 9999px rgb(30 15 5/.35)"></div></div><button class="btn p w" style="margin-top:12px" id="cpGo">Valider la zone</button>`,
  { mount: b => {
    const W = $('#cpW', b), Rr = $('#cpR', b), draw = () => Object.assign(Rr.style, { left: c[0] * 100 + '%', top: c[1] * 100 + '%', width: c[2] * 100 + '%', height: c[3] * 100 + '%' });
    let st = null; draw();
    W.onpointerdown = e => { const r = W.getBoundingClientRect(); st = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; W.setPointerCapture(e.pointerId); };
    W.onpointermove = e => { if (!st) return; const r = W.getBoundingClientRect(), x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)); c = [Math.min(st[0], x), Math.min(st[1], y), Math.max(.03, Math.abs(x - st[0])), Math.max(.03, Math.abs(y - st[1]))]; draw(); };
    W.onpointerup = () => { st = null; };
    $('#cpGo', b).onclick = () => cb(c.map(v => Math.round(v * 1000) / 1000));
  } });
}
ACT.addPages = async el => { const r = E.rec(S, el.dataset.id), fs = await pickFiles('image/*', true); if (!fs.length) return; toast('Compression des pages…'); const hs = []; for (const f of fs) { try { hs.push(await storeImage(f, 'page')); } catch (e) { toast(e.message); } } commit(hs.length + ' page(s) ajoutée(s)', () => { r.pages = (r.pages || []).concat(hs.filter(h => !(r.pages || []).includes(h))); }); };
ACT.viewPage = el => sheet('Page du livre', () => imgHTML(el.dataset.ref, { style: 'width:100%;display:block;border-radius:12px' }));

/* ---- carnet d’essais ---- */
function trialsHTML(r) {
  const ts = S.trials.filter(t => t.recipeId === r.id).sort((a, b) => b.date.localeCompare(a.date));
  return `<div class="sec"><h2>Carnet d’essais</h2><button class="lnk" data-act="newTrial" data-id="${r.id}">Nouvel essai</button></div>
  ${ts.length ? `<div class="list">${ts.map(t => `<button class="row" data-act="newTrial" data-id="${r.id}" data-t="${t.id}">${t.photo ? `<span class="av" style="overflow:hidden;padding:0">${imgHTML(t.photo, { thumb: true })}</span>` : `<span class="av">${t.best ? ico('star') : ico('doc')}</span>`}<span class="t"><b>${t.best ? '★ ' : ''}${esc(t.change || 'Essai')}</b><span>${fd(t.date)} · ${'●'.repeat(t.rating || 0)}${'○'.repeat(5 - (t.rating || 0))}${t.result ? ' · ' + esc(t.result) : ''}</span></span></button>`).join('')}</div>` : '<div class="note">Note ici chaque essai : ce que tu changes, le résultat, une photo. Les anciens essais ne sont jamais écrasés.</div>'}`;
}
ACT.newTrial = el => {
  const r = E.rec(S, el.dataset.id), t0 = S.trials.find(t => t.id === el.dataset.t); const t = t0 ? Object.assign({}, t0) : { date: E.today(), change: '', result: '', texture: '', taste: '', rating: 3, best: false, photo: '' };
  sheet(t0 ? 'Essai du ' + fd(t0.date) : 'Nouvel essai · ' + r.name, () => `<div class="grid2"><label class="f"><span>Date</span><input class="i" type="date" id="trD" value="${t.date}"></label><label class="f"><span>Note</span><select class="i" id="trN">${[1, 2, 3, 4, 5].map(n => `<option ${n === t.rating ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
   <label class="f"><span>Ce qui change (farine, repos, température, proportion…)</span><input class="i" id="trC" value="${esc(t.change)}" placeholder="Ex. T45 au lieu de T55, repos 24 h"></label>
   <div class="grid2"><label class="f"><span>Texture, développement</span><input class="i" id="trX" value="${esc(t.texture)}"></label><label class="f"><span>Goût</span><input class="i" id="trG" value="${esc(t.taste)}"></label></div>
   <label class="f"><span>Résultat et amélioration</span><textarea class="i" id="trR">${esc(t.result)}</textarea></label>
   <label class="f" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="trB" ${t.best ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--ca)"><span style="margin:0">Meilleur résultat</span></label>
   ${t.photo ? `<div style="margin-top:10px;border-radius:14px;overflow:hidden">${imgHTML(t.photo, { style: 'width:100%;display:block' })}</div>` : ''}
   <div class="btns" style="margin-top:12px"><button class="btn" id="trP">${ico('cam')} Photo</button><button class="btn p" id="trGo">Enregistrer</button>${t0 ? '<button class="btn d" id="trX2">Supprimer</button>' : ''}</div>`,
  { mount: b => {
    const keep = () => Object.assign(t, { date: val('trD'), rating: +val('trN'), change: val('trC'), texture: val('trX'), taste: val('trG'), result: val('trR'), best: $('#trB').checked });
    $('#trP', b).onclick = async () => { const fs = await pickFiles('image/*'); if (!fs[0]) return; keep(); try { t.photo = await storeImage(fs[0], 'essai'); refreshSheet(); } catch (e) { toast(e.message); } };
    $('#trGo', b).onclick = () => { keep(); commit('Essai enregistré', () => { if (t.best) S.trials.filter(x => x.recipeId === r.id).forEach(x => x.best = false); if (t0) Object.assign(t0, t); else S.trials.push(Object.assign({ id: E.uid('tr'), recipeId: r.id }, t)); }); closeSheet(); };
    const x = $('#trX2', b); if (x) x.onclick = () => { commit('Essai supprimé', () => { S.trials = S.trials.filter(y => y.id !== t0.id); }); closeSheet(); };
  } });
};

/* ---- comparateur ---- */
const gramsOf = (ing, qy) => ing.unit === 'pc' ? (ing.pieceW ? qy * ing.pieceW : null) : ing.unit === 'ml' ? qy * (ing.density || 1) : qy;
function compItem(key) {
  const out = { key, ings: {}, cost: 0, costKnown: true, unknownMass: [] };
  const add = (name, g, unitQty, unit) => { const k = E.norm(name); const o = out.ings[k] = out.ings[k] || { label: name, g: 0, raw: 0, unit }; if (g == null) out.unknownMass.push(name); else o.g += g; o.raw += unitQty; };
  if (key.startsWith('r:')) {
    const r = E.rec(S, key.slice(2)); if (!r) return null; const ex = E.expand(S, r.id, 1);
    for (const id in ex.ing) { const i = E.ing(S, id); add(i.name, gramsOf(i, ex.ing[id]), ex.ing[id], i.unit); }
    const c = E.recipeCost(S, r.id); Object.assign(out, { label: r.name, src: srcLabel(r), yield: r.yield, portions: r.portions, temp: r.temp, times: r.times || {}, cost: c.total, costKnown: !c.errors.length && !c.missing.length, alg: E.recipeAllergens(S, r.id).res });
  } else {
    const a = aiGet(key.slice(2)); if (!a) return null;
    const fl = (x, f) => { for (const l of aiLines(x)) { if (l.sub) { const sx = aiGet(l.sub); fl(sx, l.qty * f / (sx.yield || l.qty)); continue; } const k = l.key || baseMatch(l.label), b = k ? BASE_ING[k] : null, unit = b ? b[2] : /ml|cl|^l$/i.test(l.unit) ? 'ml' : /pi/i.test(l.unit) ? 'pc' : 'g'; const qy = (+l.qty || 0) * f; const g = unit === 'pc' ? (b && b[4].pieceW ? qy * b[4].pieceW : null) : unit === 'ml' ? qy * ((b && b[4].density) || 1) : qy; add(b ? b[0] : l.label, g, qy, unit);
      const li = S.ings.find(i => E.norm(i.name) === E.norm(b ? b[0] : l.label)); const up = li ? E.ingUnitPrice(S, li.id) : null; if (up == null) out.costKnown = false; else out.cost += up * qy; } };
    fl(a, 1); Object.assign(out, { label: a.name, src: a.src === 'claude' ? 'Générée par Claude' : 'Idée IA', yield: a.yield, portions: a.portions, temp: a.temp, times: a.times || {}, alg: Object.fromEntries(Object.entries(out.ings).flatMap(([k]) => { const bk = baseMatch(k); return bk ? Object.entries(BASE_ING[bk][3]) : []; })) });
  }
  out.mass = Object.values(out.ings).reduce((s, o) => s + o.g, 0) || 1;
  for (const o of Object.values(out.ings)) o.perKg = o.g / out.mass * 1000;
  return out;
}
const RATIO_KEYS = [['farine', /farine/], ['sucre', /sucre|cassonade|miel|glucose/], ['beurre', /beurre/], ['œufs', /oeuf|œuf|jaune|blanc/], ['crème et lait', /creme|crème|lait|mascarpone/], ['chocolat', /chocolat|cacao|pepite/]];
function ratios(it) { const r = {}; for (const [n, re] of RATIO_KEYS) r[n] = Object.entries(it.ings).filter(([k, o]) => re.test(k) || re.test(E.norm(o.label))).reduce((s, [, o]) => s + o.g, 0); return r; }
function compSummary(items) {
  const lines = [], A = items[0];
  for (const B of items.slice(1)) {
    const keys = new Set([...Object.keys(A.ings), ...Object.keys(B.ings)]), d = [];
    for (const k of keys) { const a = (A.ings[k] || {}).perKg || 0, b = (B.ings[k] || {}).perKg || 0; if (Math.max(a, b) < 15) continue; d.push({ k, a, b, diff: Math.abs(a - b), lab: (A.ings[k] || B.ings[k]).label }); }
    d.sort((x, y) => y.diff - x.diff);
    lines.push(`« ${A.label} » (${A.src}) face à « ${B.label} » (${B.src}), pour 1 kg de préparation :`);
    for (const x of d.slice(0, 4)) lines.push(x.a && x.b ? `• ${x.lab} : ${nf(x.a)} g contre ${nf(x.b)} g (${pct((x.b - x.a) / x.a)})` : `• ${x.lab} : ${x.a ? 'seulement dans la première (' + nf(x.a) + ' g)' : 'seulement dans la seconde (' + nf(x.b) + ' g)'}`);
    const ra = ratios(A), rb = ratios(B); if (ra.farine && rb.farine) lines.push(`• Pour 100 g de farine : beurre ${nf(ra.beurre / ra.farine * 100)} g contre ${nf(rb.beurre / rb.farine * 100)} g, sucre ${nf(ra.sucre / ra.farine * 100)} g contre ${nf(rb.sucre / rb.farine * 100)} g.`);
    if (A.costKnown && B.costKnown) lines.push(`• Coût matières pour 1 kg : ${eur(A.cost / A.mass * 1000)} contre ${eur(B.cost / B.mass * 1000)}.`);
  }
  return lines.join('\n');
}
VIEWS.compare = () => {
  const keys = (R.id || '').split(',').filter(Boolean), items = keys.map(compItem).filter(Boolean);
  if (items.length < 2) return `<div style="margin-top:8px"><button class="ib" data-act="back" aria-label="Retour">${ico('back', 2.2)}</button></div><div class="empty">Choisis au moins deux recettes à comparer.</div>`;
  const all = [...new Set(items.flatMap(i => Object.keys(i.ings)))].sort((a, b) => Math.max(...items.map(i => (i.ings[b] || {}).perKg || 0)) - Math.max(...items.map(i => (i.ings[a] || {}).perKg || 0)));
  const cell = (it, k) => { const o = it.ings[k]; if (!o) return '<td class="n muted">—</td>'; const vals = items.map(i => (i.ings[k] || {}).perKg || 0).filter(v => v > 0), mx = Math.max(...vals), mn = Math.min(...vals); const hi = vals.length > 1 && mx / mn > 1.25 && o.perKg === mx; return `<td class="n" style="${hi ? 'color:var(--ca);font-weight:700' : ''}">${nf(o.perKg)} g<br><span class="xs muted">${q(o.raw, o.unit)}</span></td>`; };
  const rs = items.map(ratios);
  return `<div style="display:flex;align-items:center;gap:6px;margin-top:8px"><button class="ib" data-act="back" aria-label="Retour">${ico('back', 2.2)}</button></div>
  <div class="hd" style="margin-top:0"><div><h1>Comparaison</h1><p>Pour 1 kg d’ingrédients avant cuisson. En caramel : écart de +25 % ou plus. Fais glisser le tableau pour comparer.</p>${orn()}</div></div>
  <div class="panel scroll compare"><table class="t"><thead><tr><th></th>${items.map(i => `<th class="n" style="min-width:110px"><b style="color:var(--ink);font:600 17px var(--ti)">${esc(i.label)}</b><br><span class="xs">${esc(i.src)}</span></th>`).join('')}</tr></thead><tbody>
   ${all.map(k => `<tr><td>${esc((items.find(i => i.ings[k]) || {}).ings[k].label)}</td>${items.map(i => cell(i, k)).join('')}</tr>`).join('')}
   <tr><th colspan="${items.length + 1}">Pour 100 g de farine</th></tr>${['beurre', 'sucre', 'œufs', 'crème et lait'].map(n => `<tr><td>${n}</td>${rs.map(r => `<td class="n">${r.farine ? nf(r[n] / r.farine * 100) + ' g' : '—'}</td>`).join('')}</tr>`).join('')}
   <tr><th colspan="${items.length + 1}">Fiche</th></tr>
   <tr><td>Rendement</td>${items.map(i => `<td class="n">${i.yield ? q(i.yield, 'g') : '—'}${i.portions ? '<br><span class="xs muted">' + i.portions + ' ' + PU(i) + '</span>' : ''}</td>`).join('')}</tr>
   <tr><td>Coût pour 1 kg</td>${items.map(i => `<td class="n">${i.costKnown ? eur(i.cost / i.mass * 1000) : '<span class="muted">prix manquants</span>'}</td>`).join('')}</tr>
   <tr><td>Cuisson</td>${items.map(i => `<td class="n">${i.temp ? i.temp + ' °C' : '—'}${i.times.bake ? ' · ' + i.times.bake + ' min' : ''}</td>`).join('')}</tr>
   <tr><td>Allergènes</td>${items.map(i => `<td class="n xs">${Object.keys(i.alg || {}).map(k => (E.ALG.find(a => a[0] === k) || [0, k])[1]).join(', ') || '—'}</td>`).join('')}</tr></tbody></table></div>
  <div class="sec"><h2>Différences principales</h2></div><div class="panel" style="padding:16px;white-space:pre-wrap;font-size:15px">${esc(compSummary(items))}</div>
  <button class="btn p w" style="margin-top:12px" data-act="cmpAsk" data-keys="${esc(keys.join(','))}">${ico('chat')} Demander à l’assistant ce que ça change</button>`;
};
ACT.cmpGo = el => go('compare', el.dataset.keys);
ACT.cmpWith = el => {
  const base = 'r:' + el.dataset.id, r = E.rec(S, el.dataset.id), sel = new Set();
  const cands = [...S.recipes.filter(x => !x.archived && x.id !== r.id).map(x => ({ k: 'r:' + x.id, n: x.name, s: srcLabel(x) })), ...aiAll().filter(a => !S.recipes.some(x => x.fromAI === a.id && !x.archived)).map(a => ({ k: 'a:' + a.id, n: a.name, s: 'Idée IA' }))]
    .map(c => Object.assign(c, { m: E.match(r.name.split(' ')[0], c.n) })).sort((a, b) => b.m - a.m || a.n.localeCompare(b.n));
  sheet('Comparer avec…', () => `<p class="muted sm">Choisis jusqu’à 3 recettes. Les plus proches de « ${esc(r.name)} » sont en premier.</p><div class="list">${cands.slice(0, 40).map(c => `<label class="row" style="cursor:pointer"><input type="checkbox" data-ck="${esc(c.k)}" style="width:22px;height:22px;accent-color:var(--ca)"><span class="t"><b>${esc(c.n)}</b><span>${esc(c.s)}</span></span></label>`).join('')}</div><button class="btn p w" style="margin-top:12px" id="cwGo">Comparer</button>`,
  { mount: b => { $$('[data-ck]', b).forEach(x => x.onchange = () => { if (x.checked) { if (sel.size >= 3) { x.checked = false; return toast('3 recettes au maximum'); } sel.add(x.dataset.ck); } else sel.delete(x.dataset.ck); }); $('#cwGo', b).onclick = () => { if (!sel.size) return toast('Choisis au moins une recette.'); closeSheet(); go('compare', [base, ...sel].join(',')); }; } });
};
ACT.cmpAsk = el => { const items = el.dataset.keys.split(',').map(compItem).filter(Boolean); go('assistant'); sendChat('Quelle différence entre ' + items.map(i => `« ${i.label} » (${i.src})`).join(' et ') + ' ?', compSummary(items)); };
