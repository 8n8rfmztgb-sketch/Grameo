/* ===== Codes-barres : caméra, photo ou saisie ; fiche Open Food Facts =====
   Détection : BarcodeDetector natif (Android/Chrome) sinon décodeur ZXing embarqué (vendor/, fonctionne sur iPhone).
   Un code n'est accepté que si sa clé de contrôle est juste. Open Food Facts est une base collaborative :
   ses données sont présentées comme « à vérifier », et le prix n'y figure jamais. */
const BC = { det: null, stream: null, timer: null, lastErr: '' };
const BC_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
const OFF_ALG = { 'en:gluten': 'gluten', 'en:crustaceans': 'crustaces', 'en:eggs': 'oeufs', 'en:fish': 'poissons', 'en:peanuts': 'arachides', 'en:soybeans': 'soja', 'en:milk': 'lait', 'en:nuts': 'fruits_coque', 'en:celery': 'celeri', 'en:mustard': 'moutarde', 'en:sesame-seeds': 'sesame', 'en:sulphur-dioxide-and-sulphites': 'sulfites', 'en:lupin': 'lupin', 'en:molluscs': 'mollusques' };
function eanValid(c) {
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(c)) return false;
  const d = c.split('').map(Number), chk = d.pop(); let s = 0;
  d.reverse().forEach((x, i) => { s += x * (i % 2 === 0 ? 3 : 1); });
  return (10 - s % 10) % 10 === chk;
}
const eanVariants = c => [...new Set([c, c.length === 12 ? '0' + c : c, c.length === 13 && c[0] === '0' ? c.slice(1) : c])];
const refByCode = c => { const v = eanVariants(c); return S.refs.find(r => r.barcode && v.includes(String(r.barcode).trim())); };
function loadScriptOnce(src) {
  return new Promise((res, rej) => { if (document.querySelector(`script[data-src="${src}"]`)) return res(); const s = document.createElement('script'); s.src = src; s.dataset.src = src; s.onload = res; s.onerror = () => rej(new Error('Décodeur introuvable (' + src + ')')); document.head.appendChild(s); });
}
async function getDetector() {
  if (BC.det) return BC.det;
  try {
    if ('BarcodeDetector' in window) { const sup = await BarcodeDetector.getSupportedFormats(); const f = BC_FORMATS.filter(x => sup.includes(x)); if (f.length) return (BC.det = new BarcodeDetector({ formats: f })); }
  } catch (e) { }
  await loadScriptOnce('vendor/barcode-ponyfill.js');
  const api = window.BarcodeDetectionAPI; if (!api) throw new Error('Décodeur non chargé');
  api.setZXingModuleOverrides({ locateFile: (p, pre) => p.endsWith('.wasm') ? new URL('vendor/zxing_reader.wasm', location.href).href : pre + p });
  return (BC.det = new api.BarcodeDetector({ formats: BC_FORMATS }));
}
const camPossible = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && window.isSecureContext !== false;
function stopCam() {
  clearTimeout(BC.timer); BC.timer = null;
  if (BC.stream) { BC.stream.getTracks().forEach(t => t.stop()); BC.stream = null; }
  const box = $('#bcCam'); if (box) box.hidden = true;
}
function bcMsg(html) { const o = $('#eanOut'); if (o) o.innerHTML = html; }
ACT.barcode = () => {
  stopCam();
  sheet('Code-barres', () => `<div id="bcCam" hidden style="position:relative;border-radius:16px;overflow:hidden;background:#1d140c;aspect-ratio:4/3;margin-bottom:10px">
     <video id="bcV" playsinline muted autoplay style="width:100%;height:100%;object-fit:cover;display:block"></video>
     <div aria-hidden="true" style="position:absolute;left:10%;right:10%;top:50%;height:2px;background:#e5b86a;box-shadow:0 0 10px #e5b86a"></div>
     <div class="xs" style="position:absolute;left:0;right:0;bottom:8px;text-align:center;color:#fff7ea">Place le code-barres sur la ligne</div></div>
   <div class="btns"><button class="btn p" id="bcLive" ${camPossible() ? '' : 'disabled'}>${ico('cam')} Scanner avec la caméra</button><button class="btn" id="bcPhoto">Photo du code-barres</button></div>
   ${camPossible() ? '' : '<p class="xs muted">Caméra non accessible ici : utilise la photo ou la saisie.</p>'}
   <label class="f" style="margin-top:12px"><span>Ou saisis le code (8 ou 13 chiffres)</span><input class="i" inputmode="numeric" id="ean" placeholder="Ex. 3017620422003"></label>
   <button class="btn w" style="margin-top:8px" id="eanGo">Rechercher</button><div id="eanOut" style="margin-top:12px"></div>`,
    { mount: b => {
      $('#eanGo', b).onclick = () => { const c = val('ean').replace(/\D/g, ''); if (!eanValid(c)) return bcMsg('<div class="note r">Code invalide : vérifie les chiffres (la clé de contrôle ne correspond pas).</div>'); handleCode(c); };
      $('#bcLive', b).onclick = () => startCam();
      $('#bcPhoto', b).onclick = () => scanPhoto();
    } });
};
async function startCam() {
  bcMsg('<p class="sm muted">Ouverture de la caméra…</p>');
  let det;
  try { det = await getDetector(); } catch (e) { return bcMsg(`<div class="note r">Lecteur de code-barres indisponible : ${esc(e.message)}. Saisis le code à la main.</div>`); }
  try { BC.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }); }
  catch (e) { return bcMsg(`<div class="note r">${e && e.name === 'NotAllowedError' ? 'Accès à la caméra refusé. Autorise-le dans les réglages du navigateur (iPhone : Réglages → Safari → Caméra), ou utilise la photo.' : 'Caméra indisponible (' + esc(e.message || e.name) + '). Utilise la photo ou la saisie.'}</div>`); }
  const v = $('#bcV'), box = $('#bcCam'); if (!v) return stopCam();
  box.hidden = false; v.srcObject = BC.stream; try { await v.play(); } catch (e) { }
  bcMsg('<p class="sm muted">Recherche d’un code-barres…</p>');
  const tick = async () => {
    if (!BC.stream || !document.body.contains(v)) return stopCam();
    try {
      if (v.readyState >= 2) {
        const r = await det.detect(v), hit = (r || []).map(x => String(x.rawValue || '').trim()).find(eanValid);
        if (hit) { stopCam(); try { navigator.vibrate && navigator.vibrate(60); } catch (e) { } return handleCode(hit); }
      }
    } catch (e) { BC.lastErr = e.message; }
    BC.timer = setTimeout(tick, 180);
  };
  tick();
}
async function scanPhoto() {
  stopCam();
  const files = await pickFiles('image/*'); if (!files || !files[0]) return;
  bcMsg('<p class="sm muted">Lecture de la photo…</p>');
  try {
    const det = await getDetector();
    const url = URL.createObjectURL(files[0]); let im; try { im = await loadImage(url); } finally { URL.revokeObjectURL(url); }
    let r = await det.detect(canvasFor(im, 1600));
    let hit = (r || []).map(x => String(x.rawValue || '').trim()).find(eanValid);
    if (!hit) { r = await det.detect(canvasFor(im, 2400)); hit = (r || []).map(x => String(x.rawValue || '').trim()).find(eanValid); }
    if (!hit) return bcMsg('<div class="note a">Aucun code-barres lisible sur cette photo. Rapproche-toi, évite les reflets et le flou, ou saisis le code.</div>');
    handleCode(hit);
  } catch (e) { bcMsg(`<div class="note r">Lecture impossible : ${esc(e.message)}. Saisis le code à la main.</div>`); }
}
async function handleCode(code) {
  const inp = $('#ean'); if (inp) inp.value = code;
  const r = refByCode(code);
  if (r) {
    const lp = E.lastPrice(r);
    return bcMsg(`<div class="note g">Code ${esc(code)} · référence connue : <b>${esc(r.name)}</b>${r.store ? ' (' + esc(r.store) + ')' : ''}${lp ? ', dernier prix ' + eur(lp.price) + ' le ' + fd(lp.date) : ', aucun prix enregistré'}.</div>
      <div class="btns" style="margin-top:8px"><button class="btn" data-go="ing" data-id="${r.ingId}">Ouvrir la fiche</button><button class="btn" data-act="bcPrice" data-id="${r.id}">Nouveau prix</button><button class="btn s" data-act="bcBuy" data-id="${r.id}">Acheté : au stock</button></div>`);
  }
  bcMsg(`<p class="sm muted">Code ${esc(code)} inconnu dans ta bibliothèque. Recherche sur Open Food Facts…</p>`);
  let p = null, status = 'err';
  try {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 9000);
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=generic_name_fr,generic_name,product_name,product_name_fr,brands,quantity,product_quantity,product_quantity_unit,ingredients_text_fr,ingredients_text,allergens_tags,traces_tags`, { signal: ctl.signal });
    clearTimeout(to);
    if (res.status === 404) status = 'none'; else if (!res.ok) throw new Error('HTTP ' + res.status);
    else { const j = await res.json(); if (j && j.status === 1 && j.product) { p = j.product; status = 'ok'; } else status = 'none'; }
  } catch (e) { status = 'err'; }
  BC.code = code; BC.off = p;
  if (status === 'ok') {
    const d = offToRes(code, p);
    return bcMsg(`<div class="note g"><b>${esc(d.name || 'Produit sans nom')}</b>${d.brand ? ' · ' + esc(d.brand) : ''}${d.size ? ' · ' + q(d.size, d.unit) : ''}<br><span class="xs">Trouvé sur Open Food Facts (base collaborative) : à vérifier sur l’emballage. Le prix n’y figure pas.</span></div>
      <button class="btn p w" style="margin-top:8px" data-act="bcCreate" data-src="off">Créer la fiche produit</button>`);
  }
  bcMsg(`<div class="note a">${status === 'none' ? 'Produit absent d’Open Food Facts.' : 'Open Food Facts injoignable (hors connexion ?).'} Tu peux créer la fiche toi-même : le code-barres sera enregistré.</div>
    <div class="btns" style="margin-top:8px"><button class="btn" data-act="bcCreate" data-src="manual">Saisir le produit</button><button class="btn" data-act="photo">Photographier le produit</button></div>`);
}
function offToRes(code, p) {
  let size = p.product_quantity != null && p.product_quantity !== '' ? +p.product_quantity : null, unit = null;
  const u = String(p.product_quantity_unit || '').toLowerCase();
  if (size > 0) { if (u === 'g' || u === 'ml') unit = u; else if (u === 'kg') { size *= 1000; unit = 'g'; } else if (u === 'l') { size *= 1000; unit = 'ml'; } else if (u === 'cl') { size *= 10; unit = 'ml'; } }
  if (!unit) { const ps = p.quantity ? parseSize(String(p.quantity)) : null; if (ps) { size = ps.size; unit = ps.unit; } else size = null; }
  const map = t => [...new Set((t || []).map(x => OFF_ALG[x]).filter(Boolean))], al = map(p.allergens_tags);
  return { genericName:String(p.generic_name_fr||p.generic_name||"").trim(), name: String(p.product_name_fr || p.product_name || '').trim() || null, brand: String(p.brands || '').split(',')[0].trim() || null, size, unit: unit || 'g', price: null, kgShown: null, store: null, barcode: code, promo: null,
    composition: String(p.ingredients_text_fr || p.ingredients_text || '').trim() || null, allergens: al, traces: map(p.traces_tags).filter(a => !al.includes(a)), unsure: size ? [] : ['size'] };
}
ACT.bcCreate = el => {
  const src = el.dataset.src;
  PH = { mode: 'product', imgs: [], res: null, busy: false, sim: false, err: '', src };
  PH.res = normalizeRes(src === 'off' && BC.off ? offToRes(BC.code, BC.off) : { barcode: BC.code, unit: 'g', allergens: [], traces: [] });
  sheet(src === 'off' ? 'Produit · Open Food Facts' : 'Nouveau produit', photoBody);
};
ACT.bcBuy = el => { const r = S.refs.find(x => x.id === el.dataset.id); if (!r) return; const lp = E.lastPrice(r); buySheet(r.id, 1, lp ? lp.price : null); };
ACT.bcPrice = el => { const r = S.refs.find(x => x.id === el.dataset.id); if (!r) return; closeSheet(); priceFill([r.ingId], 'Prix · ' + r.name); };
