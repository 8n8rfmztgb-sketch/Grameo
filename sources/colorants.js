/* ===== Colorants : un lot (coffret) de plusieurs couleurs, prix réparti par pot =====
   Chaque couleur devient un ingrédient « Colorant <couleur> » compté en pots. Dans une recette il vaut
   « quelques gouttes » : il doit être présent, mais le pot n'est pas compté comme vidé. */
const COLORS = ['Blanc', 'Noir', 'Rouge', 'Jaune', 'Bleu', 'Vert', 'Orange', 'Rose', 'Violet', 'Marron', 'Doré', 'Argenté'];
let COL = null;
ACT.colorants = () => { COL = { picks: {}, ml:'', rate:'', other: '', price: '', store: '', brand: '', date: E.today() }; sheet('Lot de colorants', colBody); };
function colKeep() { if (!COL) return; for (const k of ['dlc','lot','ml','rate','price', 'store', 'brand', 'date', 'other']) { const e = $('#co_' + k); if (e) COL[k] = e.value; } }
function colTotal() { return Object.values(COL.picks).reduce((a, n) => a + n, 0); }
function colBody() {
  const c = COL, n = colTotal(), price = parseFloat(String(c.price).replace(',', '.')), per = n && price >= 0 ? price / n : null;
  const mine = S.ings.filter(i => i.ind).sort(byFr);
  return `<p class="muted sm">Choisis les couleurs. Le prix est réparti à parts égales entre les flacons de même volume.</p>
  <button class="btn w" data-act="belissia">Belissia liquide · 8 × 10 ml</button>
  ${c.kit?`<p class="sm">${n}/8 flacons choisis · <button class="lnk" data-act="kitOff">Autre format</button></p>`:''}
  <div class="grid2"><label class="f">ml par flacon<input class="i" id="co_ml" inputmode="decimal" value="${esc(c.ml)}" placeholder="Facultatif"></label>
  <label class="f">Gouttes par ml<input class="i" id="co_rate" inputmode="decimal" value="${esc(c.rate)}" placeholder="≈ 20"></label></div>
  <p class="xs muted">Sans mesure, 20 gouttes/ml est une estimation. Pour ajuster, compte les gouttes nécessaires pour remplir 1 ml. Sans volume, seul le suivi en pots est disponible.</p>
  <div class="grid2"><label class="f"><span>Prix du lot (€)</span><input class="i" inputmode="decimal" id="co_price" value="${esc(c.price)}" placeholder="ex. 12,90"></label><label class="f"><span>Magasin</span><input class="i" id="co_store" value="${esc(c.store)}"></label>
  <label class="f"><span>Marque</span><input class="i" id="co_brand" value="${esc(c.brand)}" placeholder="facultatif"></label><label class="f"><span>Date d’achat</span><input class="i" type="date" id="co_date" value="${esc(c.date)}"></label></div>
  <div class="grid2"><label class="f">Date limite commune<input type="date" class="i" id="co_dlc" value="${esc(c.dlc||'')}"></label><label class="f">N° de lot commun<input class="i" id="co_lot" placeholder="Facultatif" value="${esc(c.lot||'')}"></label></div>
  <div class="sec"><h2 style="font-size:17px">Couleurs</h2><span class="muted sm">${n} pot${n > 1 ? 's' : ''}</span></div>
  <div style="display:flex;flex-wrap:wrap;gap:8px">${[...new Set([...COLORS, ...Object.keys(c.picks)])].map(k => `<button class="chip ${c.picks[k] ? 'g' : ''}" style="min-height:40px;padding:0 14px;font-size:14px" data-act="colTap" data-k="${esc(k)}">${esc(k)}${c.picks[k] ? ' ×' + c.picks[k] : ''}</button>`).join('')}</div>
  <div style="display:flex;gap:8px;margin-top:10px"><input class="i" id="co_other" value="${esc(c.other)}" placeholder="Couleur spéciale (ex. bleu canard)"><button class="btn" data-act="colOther">${ico('plus')} Ajouter</button></div>
  ${n ? `<div class="list" style="margin-top:12px">${Object.entries(c.picks).filter(([, v]) => v > 0).map(([k, v]) => `<div class="row" style="cursor:default"><span class="t"><b>Colorant ${esc(k.toLowerCase())}</b><span>${per != null ? eur(per) + ' le pot' : 'prix à indiquer'}</span></span><span style="display:flex;gap:6px;align-items:center"><button class="ib" data-act="colStep" data-k="${esc(k)}" data-d="-1" aria-label="Un pot de moins">−</button><b class="num" style="min-width:22px;text-align:center">${v}</b><button class="ib" data-act="colStep" data-k="${esc(k)}" data-d="1" aria-label="Un pot de plus">+</button></span></div>`).join('')}</div>` : ''}
  <div class="note ${per != null ? 'g' : ''}" style="margin-top:12px">${n ? `${n} pot${n > 1 ? 's' : ''}${per != null ? ` · ${eur(price)} ÷ ${n} = <b>${eur(per)} le pot</b>` : ' · indique le prix du lot'}` : 'Choisis au moins une couleur.'}</div>
  <button class="btn p w" style="margin-top:14px" data-act="colSave">Ajouter au stock</button>
  ${mine.length ? `<div class="sec"><h2 style="font-size:17px">Tes colorants</h2></div><div class="list">${mine.map(i => `<button class="row" data-go="ing" data-id="${i.id}"><span class="t"><b>${esc(i.name)}</b><span>${E.ingUnitPrice(S, i.id) != null ? eur(E.ingUnitPrice(S, i.id)) + ' le pot' : 'prix inconnu'}</span></span><span class="v">${qst(E.stock(S, i.id), i)}</span></button>${E.refsOf(S,i.id).map(r=>`<button class="lnk" style="padding:12px" data-act="calBottle" data-id="${esc(r.id)}">${esc(r.name)} · ${r.bottleMl?nf(r.bottleMl,2)+" ml":"Volume à préciser"} · Régler</button>`).join("")}`).join('')}</div>` : ''}`;
}
ACT.colTap = el => { colKeep(); const k = el.dataset.k; COL.picks[k] = COL.picks[k] ? 0 : 1; if (!COL.picks[k]) delete COL.picks[k]; refreshSheet(); };
ACT.colStep = el => { colKeep(); const k = el.dataset.k, v = (COL.picks[k] || 0) + +el.dataset.d; if (v > 0) COL.picks[k] = v; else delete COL.picks[k]; refreshSheet(); };
ACT.colOther = () => { colKeep(); const k = COL.other.trim().replace(/^colorant\s+/i, ''); if (!k) return toast('Écris le nom de la couleur.'); const name = k.charAt(0).toUpperCase() + k.slice(1); COL.picks[name] = (COL.picks[name] || 0) + 1; COL.other = ''; refreshSheet(); };
function colorantIng(color) {
  const name = 'Colorant ' + color.toLowerCase(), ex = S.ings.find(i => E.norm(i.name) === E.norm(name));
  if (ex) { if(ex.unit!=='pc')throw Error('Une fiche porte ce nom dans une autre unité. Vérifie le produit.'); ex.ind = true; return ex; }
  const ing = { id: E.uid('i'), name, cat: 'Colorants', unit: 'pc', syn: [], alg: {}, algDoc: false, tech: {}, perish: false, fav: '', ind: true };
  S.ings.push(ing); return ing;
}
ACT.colSave = () => {
  colKeep(); const c = COL, n = colTotal(), price = parseFloat(String(c.price).replace(',', '.'));
  if (!n) return toast('Choisis au moins une couleur.');
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(String(c.price).trim()) || !(price >= 0)) return toast('Indique le prix du lot.');
  const vol=Number(c.ml.replace(',','.')),rate=Number(c.rate.replace(',','.'));
  if(c.kit&&(n!==8||vol!==10))return toast('Choisis les 8 flacons de 10 ml ou change de format.');
  if((c.ml&&!(Number.isFinite(vol)&&vol>0))||(c.rate&&!(Number.isFinite(rate)&&rate>0&&vol>0)))return toast('Vérifie le volume et les gouttes par ml.');
  const per = price / n, date = c.date || E.today();
  if (!commit(n + ' pot' + (n > 1 ? 's' : '') + ' de colorant ajouté' + (n > 1 ? 's' : ''), () => {
    const pur = { id: E.uid('p'), date, store: c.store || '', total: E.r2(price), key: '', lines: [], note: 'Lot de colorants' };
    let allocated=0;
    for (const [color, packs] of Object.entries(c.picks)) {
      if (!(packs > 0)) continue;
      const ing = colorantIng(color), nm = ing.name + (c.brand ? ' · ' + c.brand.trim() : '');
      let ref = S.refs.find(r => r.ingId === ing.id && r.size===1 && (r.bottleMl||0)===vol && (r.dropsMl||20)===(rate||20) && !r.archived && E.norm(r.name) === E.norm(nm) && E.norm(r.store || '') === E.norm(c.store || ''));
      if (!ref) { ref = { id: E.uid('r'), ingId: ing.id, name: nm, brand: c.brand.trim(), store: c.store.trim(), size: 1, unit: 'pc', barcode: '', tag: '', prices: [], confirmedAt: '', composition: '', promo: '' }; S.refs.push(ref); if (!ing.fav) ing.fav = ref.id; }
      if(vol)Object.assign(ref,{bottleMl:vol,dropsMl:rate||20,calibrated:!!rate||!!ref.calibrated});
      E.buy(S, ref.id, { packs, total: per * packs, date,dlc:c.dlc||'',lotNo:c.lot||'',store: c.store, purchaseId:pur.id });
      const lineTotal=E.r2(E.r2((allocated+packs)*per)-E.r2(allocated*per));allocated+=packs;
      pur.lines.push({ refId: ref.id, packs, total: lineTotal });
    }
    S.purchases.push(pur);
  })) return;
  closeSheet(); toast(eur(per) + ' le pot');
};

ACT.belissia=()=>{colKeep();Object.assign(COL,{kit:true,brand:'Belissia',ml:'10',store:COL.store||'Amazon'});refreshSheet();};
ACT.kitOff=()=>{colKeep();COL.kit=false;refreshSheet();};
ACT.calBottle=el=>{
  const r=E.ref(S,el.dataset.id);
  if(!r)return;
  sheet('Réglage du flacon',()=>`<p>${esc(r.name)}</p><label class="f">Volume du flacon en ml<input class="i" inputmode="decimal" id="bVol" value="${esc(r.bottleMl||'')}"></label><label class="f">Gouttes par ml<input class="i" inputmode="decimal" id="bRate" placeholder="≈ 20" value="${r.calibrated?esc(r.dropsMl):''}"></label>
  <p class="sm">Valeur par défaut estimée à 20 gouttes/ml. Ce réglage concerne le stock restant de cette référence.</p>
  <button class="btn p w" data-act="calSave" data-id="${esc(r.id)}">Enregistrer</button>`);
};
ACT.calSave=el=>{
  const r=E.ref(S,el.dataset.id),v=Number(val('bVol').replace(',','.')),d=val('bRate').trim(),rate=d?Number(d.replace(',','.')):20;
  if(!r||!(v>0&&Number.isFinite(v)&&rate>0&&Number.isFinite(rate)))return toast('Vérifie les deux valeurs.');
  if(commit('Flacon réglé',()=>Object.assign(r,{bottleMl:v,dropsMl:rate,calibrated:!!d})))closeSheet();
};
