/* ===== Remplacer un ingrédient d'un projet (liste de courses) =====
   Choix dans le stock, quantité tapée (unité du produit, pièces ou paquets), un ou plusieurs remplaçants
   (ex. pâte à sucre jaune → pâte à sucre blanche + colorant jaune), pour ce projet seul ou aussi dans la recette. */
let SUB = null;
function subUnits(ing) {
  const u = [[ing.unit, ing.unit === 'pc' ? 'pièces' : ing.unit, 1]];
  if (ing.unit !== 'pc' && ing.pieceW > 0) u.push(['pc', 'pièces', ing.pieceW]);
  if (ing.unit === 'pc' && ing.pieceW > 0) u.push(['g', 'g', 1 / ing.pieceW]);
  const ref = E.refsOf(S, ing.id).find(r => r.bags > 1 && r.size > 0);
  if (ref) u.push(['bag', 'paquets (' + q(ref.size / ref.bags, ing.unit) + ')', ref.size / ref.bags]);
  return u;
}
function subNeedOf(p, ingId) { const n = E.projectNeeds(S, Object.assign({}, p, { subs: (p.subs || []).filter(x => x.from !== ingId) })); return n.ing[ingId]; }
function subProjects(ingId) { return E.activeProjects(S).filter(p => subNeedOf(p, ingId) != null); }
ACT.subStart = el => {
  const id = el.dataset.id, ps = el.dataset.p ? [P(el.dataset.p)].filter(Boolean) : subProjects(id);
  if (!ps.length) return toast('Aucun projet en cours n’utilise cet ingrédient.');
  SUB = { from: id, pid: ps.length === 1 ? ps[0].id : '', choose: ps.map(p => p.id), rows: [{ id: '', qty: '', unit: '' }], scope: 'project' };
  sheet('Remplacer', subBody);
};
function subKeep() {
  if (!SUB) return;
  SUB.rows.forEach((r, i) => { if ($('#sbI' + i)) r.id = val('sbI' + i); if ($('#sbQ' + i)) r.qty = val('sbQ' + i); if ($('#sbU' + i)) r.unit = val('sbU' + i); });
  const sc = document.querySelector('input[name=sbS]:checked'); if (sc) SUB.scope = sc.value;
}
function subOptions(sel, exclude) {
  const all = S.ings.filter(i => !i.archived && i.id !== exclude).sort(byFr), inSt = all.filter(i => E.stock(S, i.id) > 1e-9), rest = all.filter(i => !(E.stock(S, i.id) > 1e-9));
  const o = i => `<option value="${i.id}" ${i.id === sel ? 'selected' : ''}>${esc(i.name)}${E.stock(S, i.id) > 1e-9 ? ' · ' + (i.ind ? 'en stock' : q(E.stock(S, i.id), i.unit)) : ''}</option>`;
  return `<option value="" ${sel ? '' : 'selected'} disabled>— Choisis dans ton stock —</option>${inSt.length ? `<optgroup label="En stock (A→Z)">${inSt.map(o).join('')}</optgroup>` : ''}<optgroup label="Autres ingrédients (A→Z)">${rest.map(o).join('')}</optgroup><option value="new">+ Nouvel ingrédient…</option>`;
}
function subBody() {
  const s = SUB, from = E.ing(S, s.from);
  if (!from) return '<div class="note r">Ingrédient introuvable.</div>';
  if (!s.pid) return `<p class="muted sm">« ${esc(from.name)} » sert dans plusieurs projets. Lequel modifier ?</p><div class="list">${s.choose.map(id => `<button class="row" data-act="subPick" data-id="${id}"><span class="t"><b>${esc(P(id).name)}</b><span>${fdl(P(id).date)} · besoin ${qi(subNeedOf(P(id), s.from), from)}</span></span></button>`).join('')}</div>`;
  const p = P(s.pid), need = subNeedOf(p, s.from), cur = (p.subs || []).find(x => x.from === s.from);
  const rows = s.rows.map((r, i) => {
    const ing = r.id && r.id !== 'new' ? E.ing(S, r.id) : null, us = ing ? subUnits(ing) : [];
    const qty = ing && !ing.ind ? `<div class="grid2" style="margin-top:6px"><label class="f"><span>Quantité pour ce projet</span><input class="i" inputmode="decimal" id="sbQ${i}" value="${esc(r.qty)}" placeholder="ex. ${from.unit === ing.unit && need ? nf(need, 1) : ''}"></label><label class="f"><span>Unité</span><select class="i" id="sbU${i}">${us.map(([k, l]) => `<option value="${k}" ${r.unit === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label></div>` : ing ? '<p class="xs muted" style="margin:6px 0 0">Colorant : quelques gouttes, le pot n’est pas compté comme vidé.</p>' : '';
    return `<div class="panel" style="padding:12px 14px;margin-top:10px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b class="sm">${i ? 'Et aussi' : 'Remplacer par'}</b>${i ? `<button class="lnk xs" data-act="subDel" data-i="${i}">Retirer</button>` : ''}</div>
      <select class="i" id="sbI${i}" data-sub="${i}" style="margin-top:6px">${subOptions(r.id, s.from)}</select>${qty}</div>`;
  }).join('');
  const recs = subRecipes(p, s.from);
  return `<div class="panel" style="padding:12px 14px"><span class="muted sm">${esc(p.name)} · ${fdl(p.date)}</span><br><b>${esc(from.name)}</b> <span class="muted">· besoin ${need == null ? '—' : qi(need, from)}</span>${cur ? `<div class="note a" style="margin-top:8px">Déjà remplacé par ${cur.to.map(t => esc((E.ing(S, t.id) || {}).name || '?')).join(' + ')} : le nouveau choix prend sa place.</div>` : ''}</div>
  ${rows}
  <button class="btn w" style="margin-top:10px" data-act="subAdd">${ico('plus')} Ajouter un autre ingrédient (ex. colorant)</button>
  <div class="sec"><h2 style="font-size:17px">Où remplacer</h2></div>
  <div class="list"><label class="row"><input type="radio" name="sbS" value="project" ${s.scope !== 'recipe' ? 'checked' : ''} style="width:22px;height:22px"><span class="t"><b>Seulement ce projet</b><span>Les recettes ne changent pas</span></span></label>
  <label class="row"><input type="radio" name="sbS" value="recipe" ${s.scope === 'recipe' ? 'checked' : ''} ${recs.length ? '' : 'disabled'} style="width:22px;height:22px"><span class="t"><b>Aussi dans la recette</b><span>${recs.length ? 'Modifie ' + recs.map(r => '« ' + esc(r.name) + ' »').join(', ') + ' pour la prochaine fois (et pour les autres projets qui l’utilisent)' : 'Ingrédient absent des lignes de recette'}</span></span></label></div>
  <button class="btn p w" style="margin-top:14px" data-act="subGo">Remplacer</button>
  ${cur ? `<button class="btn w" style="margin-top:8px" data-act="subUndo" data-p="${p.id}" data-id="${s.from}">Revenir à ${esc(from.name)}</button>` : ''}`;
}
/* recettes (et sous-recettes) du projet qui ont une ligne avec cet ingrédient */
function subRecipes(p, ingId) {
  const seen = new Set(), out = [];
  const walk = (rid, d) => { if (seen.has(rid) || d > 6) return; seen.add(rid); const r = E.rec(S, rid); if (!r) return; if (r.lines.some(l => l.type !== 'r' && l.id === ingId)) out.push(r); r.lines.filter(l => l.type === 'r').forEach(l => walk(l.id, d + 1)); };
  p.items.filter(it => !it.done).forEach(it => walk(it.recipeId, 0));
  return out;
}
ACT.subPick = el => { SUB.pid = el.dataset.id; refreshSheet(true); };
ACT.subAdd = () => { subKeep(); SUB.rows.push({ id: '', qty: '', unit: '' }); refreshSheet(); };
ACT.subDel = el => { subKeep(); SUB.rows.splice(+el.dataset.i, 1); refreshSheet(); };
document.addEventListener('change', e => {
  const t = e.target; if (!t || !t.dataset || t.dataset.sub == null || !SUB) return;
  const i = +t.dataset.sub; subKeep();
  if (t.value === 'new') {
    const name = (prompt('Nom du nouvel ingrédient') || '').trim(); if (!name) { SUB.rows[i].id = ''; return refreshSheet(); }
    const unit = (prompt('Unité : g, ml ou pc (pièces)', 'g') || 'g').trim().toLowerCase();
    let ni; if (!commit('Ingrédient créé', () => { ni = ensureIng(name, ['g', 'ml', 'pc'].includes(unit) ? unit : 'g'); }, false)) return;
    SUB.rows[i].id = ni.id;
  }
  const ing = E.ing(S, SUB.rows[i].id); SUB.rows[i].unit = ing ? ing.unit : ''; SUB.rows[i].qty = '';
  refreshSheet();
});
function subTo(p, need) {
  const to = [];
  for (const [i, r] of SUB.rows.entries()) {
    const ing = E.ing(S, r.id); if (!ing) throw Error(i ? 'Choisis l’ingrédient ajouté, ou retire-le.' : 'Choisis l’ingrédient de remplacement.');
    if (to.some(t => t.id === ing.id)) throw Error('« ' + ing.name + ' » est choisi deux fois.');
    if (ing.ind) { to.push({ id: ing.id, per: 0 }); continue; }
    const v = parseFloat(String(r.qty).replace(',', '.'));
    if (!(v > 0)) throw Error('Quantité de « ' + ing.name + ' » à préciser.');
    if (!(need > 0)) throw Error('Besoin d’origine inconnu (QS) : remplace plutôt dans la recette.');
    const u = subUnits(ing).find(x => x[0] === r.unit) || subUnits(ing)[0];
    to.push({ id: ing.id, per: v * u[2] / need });
  }
  return to;
}
ACT.subGo = () => {
  subKeep(); const p = P(SUB.pid), from = SUB.from, need = subNeedOf(p, from);
  let to; try { to = subTo(p, need); } catch (e) { return toast(e.message); }
  const names = to.map(t => E.ing(S, t.id).name).join(' + ');
  if (SUB.scope === 'recipe') {
    const recs = subRecipes(p, from); if (!recs.length) return toast('Ingrédient absent des lignes de recette.');
    if (!commit('Remplacé dans ' + (recs.length > 1 ? recs.length + ' recettes' : 'la recette'), () => {
      for (const r of recs) {
        const out = [];
        for (const l of r.lines) {
          if (l.type === 'r' || l.id !== from) { out.push(l); continue; }
          const base = l.qs || l.unk ? 0 : l.qty;
          to.forEach(t => { const ing = E.ing(S, t.id), nl = { type: 'i', id: t.id, qty: ing.ind ? 0 : E.r2(base * t.per * 1000) / 1000 }; if (l.group) nl.group = l.group; if (ing.ind) { nl.qs = true; nl.note = 'quelques gouttes'; } out.push(nl); });
        }
        r.lines = out;
      }
      p.subs = (p.subs || []).filter(x => x.from !== from);
    })) return;
  } else if (!commit('Remplacé pour ' + p.name, () => { p.subs = (p.subs || []).filter(x => x.from !== from); p.subs.push({ from, to, at: E.today() }); })) return;
  closeSheet(); toast((E.ing(S, from) || {}).name + ' → ' + names);
};
ACT.subUndo = el => { const p = P(el.dataset.p), id = el.dataset.id; if (!commit('Remplacement annulé', () => { p.subs = (p.subs || []).filter(x => x.from !== id); })) return; closeSheet(); };
/* encadré dans l'onglet Courses du projet : remplacements en cours, annulables */
function subsPanel(p) {
  if (!(p.subs || []).length) return '';
  const nm = id => esc((E.ing(S, id) || {}).name || '?');
  return `<div class="panel" style="padding:12px 14px;margin-bottom:10px"><b class="sm">Remplacements pour ce projet</b>${p.subs.map(x => `<div style="display:flex;justify-content:space-between;gap:10px;align-items:center;margin-top:6px"><span class="sm">${nm(x.from)} → ${x.to.map(t => nm(t.id)).join(' + ')}</span><button class="lnk xs" data-act="subUndo" data-p="${p.id}" data-id="${x.from}">Annuler</button></div>`).join('')}</div>`;
}
