/* ===== Colorants : un lot (coffret) de plusieurs couleurs, prix réparti par pot =====
   Chaque couleur devient un ingrédient « Colorant <couleur> » compté en pots. Dans une recette il vaut
   « quelques gouttes » : il doit être présent, mais le pot n'est pas compté comme vidé. */
const COLORS = ['Blanc', 'Noir', 'Rouge', 'Jaune', 'Bleu', 'Vert', 'Orange', 'Rose', 'Violet', 'Marron', 'Doré', 'Argenté'];
let COL = null;
ACT.colorants = () => { COL = { picks: {}, other: '', price: '', store: '', brand: '', date: E.today() }; sheet('Lot de colorants', colBody); };
function colKeep() { if (!COL) return; for (const k of ['price', 'store', 'brand', 'date', 'other']) { const e = $('#co_' + k); if (e) COL[k] = e.value; } }
function colTotal() { return Object.values(COL.picks).reduce((a, n) => a + n, 0); }
function colBody() {
  const c = COL, n = colTotal(), price = parseFloat(String(c.price).replace(',', '.')), per = n && price >= 0 ? price / n : null;
  const mine = S.ings.filter(i => i.ind).sort(byFr);
  return `<p class="muted sm">Coche les couleurs du lot. Le prix est partagé entre tous les pots. Dans une recette, un colorant compte « quelques gouttes » : le pot n’est pas compté comme vidé.</p>
  <div class="grid2"><label class="f"><span>Prix du lot (€)</span><input class="i" inputmode="decimal" id="co_price" value="${esc(c.price)}" placeholder="ex. 12,90"></label><label class="f"><span>Magasin</span><input class="i" id="co_store" value="${esc(c.store)}"></label>
  <label class="f"><span>Marque</span><input class="i" id="co_brand" value="${esc(c.brand)}" placeholder="facultatif"></label><label class="f"><span>Date d’achat</span><input class="i" type="date" id="co_date" value="${esc(c.date)}"></label></div>
  <div class="sec"><h2 style="font-size:17px">Couleurs</h2><span class="muted sm">${n} pot${n > 1 ? 's' : ''}</span></div>
  <div style="display:flex;flex-wrap:wrap;gap:8px">${[...new Set([...COLORS, ...Object.keys(c.picks)])].map(k => `<button class="chip ${c.picks[k] ? 'g' : ''}" style="min-height:40px;padding:0 14px;font-size:14px" data-act="colTap" data-k="${esc(k)}">${esc(k)}${c.picks[k] ? ' ×' + c.picks[k] : ''}</button>`).join('')}</div>
  <div style="display:flex;gap:8px;margin-top:10px"><input class="i" id="co_other" value="${esc(c.other)}" placeholder="Couleur spéciale (ex. bleu canard)"><button class="btn" data-act="colOther">${ico('plus')} Ajouter</button></div>
  ${n ? `<div class="list" style="margin-top:12px">${Object.entries(c.picks).filter(([, v]) => v > 0).map(([k, v]) => `<div class="row" style="cursor:default"><span class="t"><b>Colorant ${esc(k.toLowerCase())}</b><span>${per != null ? eur(per) + ' le pot' : 'prix à indiquer'}</span></span><span style="display:flex;gap:6px;align-items:center"><button class="ib" data-act="colStep" data-k="${esc(k)}" data-d="-1" aria-label="Un pot de moins">−</button><b class="num" style="min-width:22px;text-align:center">${v}</b><button class="ib" data-act="colStep" data-k="${esc(k)}" data-d="1" aria-label="Un pot de plus">+</button></span></div>`).join('')}</div>` : ''}
  <div class="note ${per != null ? 'g' : ''}" style="margin-top:12px">${n ? `${n} pot${n > 1 ? 's' : ''}${per != null ? ` · ${eur(price)} ÷ ${n} = <b>${eur(per)} le pot</b>` : ' · indique le prix du lot'}` : 'Choisis au moins une couleur.'}</div>
  <button class="btn p w" style="margin-top:14px" data-act="colSave">Ajouter au stock</button>
  ${mine.length ? `<div class="sec"><h2 style="font-size:17px">Tes colorants</h2></div><div class="list">${mine.map(i => `<button class="row" data-go="ing" data-id="${i.id}"><span class="t"><b>${esc(i.name)}</b><span>${E.ingUnitPrice(S, i.id) != null ? eur(E.ingUnitPrice(S, i.id)) + ' le pot' : 'prix inconnu'}</span></span><span class="v">${qst(E.stock(S, i.id), i)}</span></button>`).join('')}</div>` : ''}`;
}
ACT.colTap = el => { colKeep(); const k = el.dataset.k; COL.picks[k] = COL.picks[k] ? 0 : 1; if (!COL.picks[k]) delete COL.picks[k]; refreshSheet(); };
ACT.colStep = el => { colKeep(); const k = el.dataset.k, v = (COL.picks[k] || 0) + +el.dataset.d; if (v > 0) COL.picks[k] = v; else delete COL.picks[k]; refreshSheet(); };
ACT.colOther = () => { colKeep(); const k = COL.other.trim().replace(/^colorant\s+/i, ''); if (!k) return toast('Écris le nom de la couleur.'); const name = k.charAt(0).toUpperCase() + k.slice(1); COL.picks[name] = (COL.picks[name] || 0) + 1; COL.other = ''; refreshSheet(); };
function colorantIng(color) {
  const name = 'Colorant ' + color.toLowerCase(), ex = S.ings.find(i => E.norm(i.name) === E.norm(name));
  if (ex) { ex.ind = true; return ex; }
  const ing = { id: E.uid('i'), name, cat: 'Colorants', unit: 'pc', syn: [], alg: {}, algDoc: false, tech: {}, perish: false, fav: '', ind: true };
  S.ings.push(ing); return ing;
}
ACT.colSave = () => {
  colKeep(); const c = COL, n = colTotal(), price = parseFloat(String(c.price).replace(',', '.'));
  if (!n) return toast('Choisis au moins une couleur.');
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(String(c.price).trim()) || !(price >= 0)) return toast('Indique le prix du lot.');
  const per = price / n, date = c.date || E.today();
  if (!commit(n + ' pot' + (n > 1 ? 's' : '') + ' de colorant ajouté' + (n > 1 ? 's' : ''), () => {
    const pur = { id: E.uid('p'), date, store: c.store || '', total: E.r2(price), key: '', lines: [], note: 'Lot de colorants' };
    for (const [color, packs] of Object.entries(c.picks)) {
      if (!(packs > 0)) continue;
      const ing = colorantIng(color), nm = ing.name + (c.brand ? ' · ' + c.brand.trim() : '');
      let ref = S.refs.find(r => r.ingId === ing.id && !r.archived && E.norm(r.name) === E.norm(nm) && E.norm(r.store || '') === E.norm(c.store || ''));
      if (!ref) { ref = { id: E.uid('r'), ingId: ing.id, name: nm, brand: c.brand.trim(), store: c.store.trim(), size: 1, unit: 'pc', barcode: '', tag: '', prices: [], confirmedAt: '', composition: '', promo: '' }; S.refs.push(ref); if (!ing.fav) ing.fav = ref.id; }
      E.buy(S, ref.id, { packs, total: per * packs, date, store: c.store });
      pur.lines.push({ refId: ref.id, packs, total: E.r2(per * packs) });
    }
    S.purchases.push(pur);
  })) return;
  closeSheet(); toast(eur(per) + ' le pot');
};
