/* ===== Images : IndexedDB, compression, miniatures, anti-doublon ===== */
const IMG = { db: null, url: new Map(), fmt: null };
function idb() {
  return IMG.db || (IMG.db = new Promise((res, rej) => {
    try { const r = indexedDB.open(LEGACY ? 'grameo-img' : 'grameo-img.v2.' + SPACE, 1); r.onupgradeneeded = () => r.result.createObjectStore('b'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); }
  }));
}
const idbDo = (mode, fn) => idb().then(db => new Promise((res, rej) => { const t = db.transaction('b', mode), st = t.objectStore('b'); const r = fn(st); t.oncomplete = () => res(r && 'result' in r ? r.result : undefined); t.onerror = () => rej(t.error); }));
const idbPut = (k, v) => idbDo('readwrite', s => s.put(v, k));
const idbGet = k => idbDo('readonly', s => s.get(k));
const idbDel = k => idbDo('readwrite', s => s.delete(k));
function loadImage(src) { return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('Image illisible (HEIC ? essaie JPEG ou une capture).')); im.src = src; }); }
function canvasFor(im, max, gray) {
  const k = Math.min(1, max / Math.max(im.naturalWidth || im.width, im.naturalHeight || im.height));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round((im.naturalWidth || im.width) * k)); c.height = Math.max(1, Math.round((im.naturalHeight || im.height) * k));
  const x = c.getContext('2d'); x.drawImage(im, 0, 0, c.width, c.height);
  if (gray) { const d = x.getImageData(0, 0, c.width, c.height), p = d.data; for (let i = 0; i < p.length; i += 4) { const g = p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11; p[i] = p[i + 1] = p[i + 2] = g; } x.putImageData(d, 0, 0); }
  return c;
}
async function encode(c, q) {
  const tryType = t => new Promise(r => c.toBlob(b => r(b), t, q));
  if (IMG.fmt !== 'image/jpeg') { const b = await tryType('image/webp'); if (b && b.type === 'image/webp') { IMG.fmt = 'image/webp'; return b; } IMG.fmt = 'image/jpeg'; }
  return tryType('image/jpeg');
}
async function hashBlob(b) {
  const buf = await b.arrayBuffer();
  try { const h = await crypto.subtle.digest('SHA-256', buf); return [...new Uint8Array(h)].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join(''); }
  catch (e) { let h = 2166136261; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 7) h = Math.imul(h ^ a[i], 16777619); return 'f' + (h >>> 0).toString(16) + a.length.toString(16); }
}
const IMG_PROFILES = { recette: [1280, .78], etape: [1280, .78], page: [1600, .72], projet: [1280, .76], produit: [480, .72], ticket: [1100, .55, true], inspiration: [1280, .74] };
/* enregistre une image compressée + miniature ; renvoie sa référence (anti-doublon par empreinte) */
async function storeImage(src, kind) {
  const [max, q, gray] = IMG_PROFILES[kind] || [1280, .76];
  const url = typeof src === 'string' ? src : URL.createObjectURL(src);
  const im = await loadImage(url); if (typeof src !== 'string') URL.revokeObjectURL(url);
  const c = canvasFor(im, max, gray), main = await encode(c, q), thumb = await encode(canvasFor(c, 320), .68);
  const h = await hashBlob(main);
  S.imgs = S.imgs || {};
  if (!S.imgs[h]) { await idbPut('m:' + h, main); await idbPut('t:' + h, thumb); S.imgs[h] = { w: c.width, h: c.height, size: main.size, tsize: thumb.size, kind, date: E.today(), type: main.type }; }
  return h;
}
async function imgBlob(ref, thumb) { return idbGet((thumb ? 't:' : 'm:') + ref); }
/* balise image : hydratée après affichage */
function imgHTML(ref, opt = {}) {
  if (!ref) return '';
  const st = opt.style || 'width:100%;height:100%;object-fit:cover;display:block';
  if (/^(data:|imports\/)/.test(ref)) return `<img src="${esc(ref)}" alt="${esc(opt.alt || '')}" style="${st}">`;
  return `<img data-img="${esc(ref)}" data-t="${opt.thumb ? 1 : 0}" alt="${esc(opt.alt || '')}" style="${st};background:var(--fl)">`;
}
/* zone recadrée d’une page (étape illustrée) : crop en fractions [x, y, w, h] */
function cropHTML(ref, crop, opt = {}) {
  const m = (S.imgs || {})[ref] || { w: 4, h: 3 }; const [x, y, w, h] = crop || [0, 0, 1, 1];
  const ar = (w * m.w) / Math.max(1e-6, h * m.h);
  return `<div style="position:relative;overflow:hidden;aspect-ratio:${ar.toFixed(4)};border-radius:${opt.r || 16}px;background:var(--fl);${opt.style || ''}"><img data-img="${esc(ref)}" data-t="0" alt="" style="position:absolute;max-width:none;width:${(100 / w).toFixed(3)}%;left:${(-x / w * 100).toFixed(3)}%;top:${(-y / h * 100).toFixed(3)}%"></div>`;
}
async function hydrate(root = document) {
  for (const el of root.querySelectorAll('img[data-img]:not([src])')) {
    const ref = el.dataset.img, t = el.dataset.t === '1', key = (t ? 't:' : 'm:') + ref;
    try {
      let u = IMG.url.get(key);
      if (!u) { const b = await idbGet(key); if (!b) { el.alt = 'image absente'; el.style.opacity = .3; continue; } u = URL.createObjectURL(b); IMG.url.set(key, u); }
      el.src = u;
    } catch (e) { el.alt = 'image indisponible'; }
  }
}
/* références réellement utilisées dans les données */
function usedImgRefs() { const txt = JSON.stringify(Object.assign({}, S, { imgs: null })); return Object.keys(S.imgs || {}).filter(h => txt.includes(h)); }
async function deleteImages(hashes) { for (const h of hashes) { await idbDel('m:' + h); await idbDel('t:' + h); for (const p of ['m:', 't:']) { const u = IMG.url.get(p + h); if (u) { URL.revokeObjectURL(u); IMG.url.delete(p + h); } } delete S.imgs[h]; } }
function storageStats() {
  const im = Object.values(S.imgs || {}), by = {};
  for (const x of im) { by[x.kind] = by[x.kind] || { n: 0, b: 0 }; by[x.kind].n++; by[x.kind].b += x.size + x.tsize; }
  let data = 0; try { data = JSON.stringify(S).length; } catch (e) { }
  return { files: im.reduce((a, x) => a + x.size + x.tsize, 0), data, by, count: im.length };
}
/* migration des anciennes photos enregistrées en texte (data:) */
async function migrateDataUrls() {
  let n = 0;
  const conv = async (o, k, kind) => { if (o && typeof o[k] === 'string' && /^(data:|imports\/)/.test(o[k])) { try { o[k] = await storeImage(o[k], kind); n++; } catch (e) { } } };
  for (const r of S.recipes) { await conv(r, 'photo', 'recette'); for (const st of r.steps || []) if (st.img) await conv(st.img, 'ref', 'etape'); }
  for (const p of S.projects) for (let i = 0; i < (p.photos || []).length; i++) await conv(p.photos, i, 'projet');
  for (const r of S.refs) await conv(r, 'photo', 'produit');
  if (n) { save(); render(); }
}
const fmtB = b => b < 1024 ? b + ' o' : b < 1048576 ? nf(b / 1024, 0) + ' Ko' : nf(b / 1048576, 1) + ' Mo';
