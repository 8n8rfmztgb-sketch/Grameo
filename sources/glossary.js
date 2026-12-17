/* ===== Glossaire : définitions cliquables =====
   Adapté de grameoGlossaire : même repérage (nom + variantes, du plus long au plus court, mots entiers,
   apostrophes et tirets équivalents ; diplômes seulement sous leur nom exact), mais rendu en HTML échappé
   pour l'interface de Graméo. Le dictionnaire (S.glossary) est indépendant des recettes. */
const GLO = { sig: '', re: null, index: new Map(), last: null };
const gloNorm = s => String(s).toLocaleLowerCase('fr').replaceAll('’', "'").replace(/[‑–]/g, '-').replace(/\s+/g, ' ');
function gloBuild() {
  const list = (S.glossary && S.glossary.entrees) || [], sig = list.length + ':' + (list[0] ? list[0].id : '') + ':' + (list.length ? list[list.length - 1].id : '');
  if (sig === GLO.sig) return GLO.re; GLO.sig = sig; GLO.index = new Map(); GLO.re = null;
  for (const e of list) for (const s of [e.nom, ...(e.variantes || [])]) if (s) GLO.index.set(gloNorm(s), e);
  if (!GLO.index.size) return null;
  const mots = [...GLO.index.keys()].sort((a, b) => b.length - a.length).map(s => s.replace(/[^\p{L}\p{N} '-]/gu, '\\$&').replaceAll("'", "['’]").replaceAll('-', '[-‑–]').replaceAll(' ', '\\s+'));
  try { GLO.re = new RegExp('(?<![\\p{L}\\p{N}])(' + mots.join('|') + ')(?![\\p{L}\\p{N}])', 'giu'); } catch (e) { GLO.re = null; }
  return GLO.re;
}
/* texte brut → HTML échappé avec boutons .terme */
function gloss(text) {
  const t = String(text == null ? '' : text), re = gloBuild();
  if (!re || !t) return esc(t);
  let out = '', i = 0;
  for (const m of t.matchAll(re)) {
    const e = GLO.index.get(gloNorm(m[0])); if (!e) continue;
    if (e.categorie === 'Diplômes et formations' && e.nom !== m[0]) continue;
    out += esc(t.slice(i, m.index)) + `<button type="button" class="terme" data-act="term" data-tid="${esc(e.id)}" aria-haspopup="dialog">${esc(m[0])}</button>`;
    i = m.index + m[0].length;
  }
  return out + esc(t.slice(i));
}
ACT.term = el => {
  const e = ((S.glossary && S.glossary.entrees) || []).find(x => x.id === el.dataset.tid); if (!e) return;
  gloOpen(e, el);
};
function gloOpen(e, from) {
  gloClose(true);
  GLO.last = { el: from, y: scrollY };
  const d = document.createElement('div'); d.id = 'glo';
  d.innerHTML = `<div class="gloBack" data-glo-close></div><div class="gloBox" role="dialog" aria-modal="true" aria-labelledby="gloT" aria-describedby="gloD">
    <span class="ey">${esc(e.categorie || 'Glossaire')}</span><h2 id="gloT">${esc(e.nom)}</h2><p id="gloD">${esc(e.definition || '')}</p>
    ${e.page ? `<p class="xs muted">Livre, page ${esc(e.page)}${S.glossary && S.glossary.livre ? ' · ' + esc(S.glossary.livre) : ''}</p>` : ''}
    <button type="button" class="btn p w" data-glo-close id="gloX">Fermer</button></div>`;
  document.body.appendChild(d);
  d.addEventListener('click', ev => { if (ev.target.closest('[data-glo-close]')) { ev.stopPropagation(); gloClose(); } });
  d.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.preventDefault(); gloClose(); } if (ev.key === 'Tab') { ev.preventDefault(); $('#gloX').focus(); } });
  $('#gloX').focus({ preventScroll: true });
}
function gloClose(silent) {
  const d = $('#glo'); if (!d) return; d.remove();
  const l = GLO.last; GLO.last = null;
  if (!silent && l) { if (l.el && document.body.contains(l.el)) l.el.focus({ preventScroll: true }); if (Math.abs(scrollY - l.y) > 2) scrollTo(0, l.y); }
}
/* page Glossaire (Recettes → Outils) */
VIEWS.glossary = () => {
  const list = (S.glossary && S.glossary.entrees) || [], qy = R.gq || '';
  const vis = list.filter(e => !qy || E.match(qy, e.nom + ' ' + (e.variantes || []).join(' ') + ' ' + e.definition));
  const cats = [...new Set(vis.map(e => e.categorie))];
  return `<div style="display:flex;align-items:center;gap:6px;margin-top:8px"><button class="ib" data-act="back" aria-label="Retour">${ico('back', 2.2)}</button></div>
  <div class="hd"><div><h1>Glossaire</h1><p>${list.length} terme${list.length > 1 ? 's' : ''}${S.glossary && S.glossary.livre ? ' · ' + esc(S.glossary.livre) : ''}</p>${orn()}</div></div>
  ${list.length ? `<input class="i" id="gq" placeholder="Chercher un terme…" value="${esc(qy)}" data-act-in="gq" style="margin-bottom:10px">
  ${cats.map(c => `<div class="sec"><h2>${esc(c)}</h2><span class="muted sm">${vis.filter(e => e.categorie === c).length}</span></div><div class="list">${vis.filter(e => e.categorie === c).map(e => `<button class="row" data-act="term" data-tid="${esc(e.id)}" aria-haspopup="dialog"><span class="t"><b>${esc(e.nom)}</b><span>${esc(e.definition.length > 90 ? e.definition.slice(0, 88) + '…' : e.definition)}</span></span></button>`).join('')}</div>`).join('') || '<div class="empty">Aucun terme trouvé.</div>'}
  ${S.glossary.note_materiel ? `<p class="xs muted" style="margin-top:14px">${esc(S.glossary.note_materiel)}</p>` : ''}`
  : '<div class="note">Le glossaire est vide pour l’instant.</div>'}`;
};
document.addEventListener('input', e => { if (e.target && e.target.dataset && e.target.dataset.actIn === 'gq') { clearTimeout(GLO.t); GLO.t = setTimeout(() => { R.gq = e.target.value; render(); const i = $('#gq'); if (i) { i.focus(); i.setSelectionRange(99, 99); } }, 180); } });
