/* ===== Gramme — interface : noyau ===== */
/* ---- espaces locaux : un compte = un espace sur cet appareil ----
   Le compte qui utilisait déjà Graméo garde les clés d'origine : aucune migration, rien à recopier ni à perdre.
   Un autre compte, ou l'usage déconnecté une fois l'espace d'origine attribué, obtient un espace séparé. */
const AUTH_SLOT = 'sb-rhxioidmeffcqzazsxlv-auth-token';
function cachedOwner() { try { const o = JSON.parse(localStorage.getItem(AUTH_SLOT) || 'null'); return (o && o.user && o.user.id) || ''; } catch (e) { return ''; } }
let OWNER = cachedOwner();
const LEGACY_OWNER = (() => { try { return (JSON.parse(localStorage.getItem('grameo.sync') || 'null') || {}).uid || ''; } catch (e) { return ''; } })();
const LEGACY = !LEGACY_OWNER || LEGACY_OWNER === OWNER;
const SPACE = LEGACY ? '' : (OWNER || 'local');
const spaceKey = base => LEGACY ? base : base + '.v2.' + SPACE;
const KEY = LEGACY ? 'grameo.v1' : 'grameo.v2.' + SPACE;
// espace d'un compte donné (même règle qu'au démarrage, lue maintenant)
function spaceKeyFor(id) { let lo = ''; try { lo = (JSON.parse(localStorage.getItem('grameo.sync') || 'null') || {}).uid || ''; } catch (e) { } return !lo || lo === id ? 'grameo.v1' : 'grameo.v2.' + (id || 'local'); }
let S = null, STORE_OK = true, editVersion = 0; // editVersion : compteur de modifications (synchronisation)
try { const raw = localStorage.getItem(KEY); if (raw) S = JSON.parse(raw); } catch (e) { STORE_OK = false; }
if (!S || !S.ings) S = seedState();
S.aiGen = S.aiGen || []; S.imgs = S.imgs || {}; S.books = S.books || []; S.trials = S.trials || []; S.markets = S.markets || []; S.lablog = S.lablog || [];
for (const r of S.recipes) if (!r.source) r.source = r.fromAI ? { type: 'ia' } : { type: 'perso' };
for (const p of S.productions || []) { p.taken = p.taken || []; p.pending = p.pending || []; p.regs = p.regs || []; p.status = p.status || 'validée'; if (p.costKnown == null) p.costKnown = true; }
for (const l of S.lots) if (l.lotNo == null) l.lotNo = '';
for (const i of S.ings) if (!('untracked' in i) && /^eau( du robinet)?$/i.test(i.name)) { i.untracked = true; i.algDoc = true; }
let SAMPLE = null, SAMPLE_IMG = false; // capacité « demander à Claude »
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = (x, d = 2) => x == null || isNaN(x) ? '—' : x.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: d, maximumFractionDigits: d });
const nf = (x, d = 0) => x == null || isNaN(x) ? '—' : x.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: d });
const pct = (x, d = 0) => x == null || !isFinite(x) ? '—' : (x > 0 ? '+' : '') + (x * 100).toLocaleString('fr-FR', { maximumFractionDigits: d }) + ' %';
const U = { g: 'g', ml: 'ml', pc: 'pièce' };
/* stock en pots (colorants) et équivalences : pièces et paquets d'après la fiche produit */
function qst(v, ing) {
  if(ing?.ind&&v>0&&Math.abs(v-E.stock(S,ing.id))<1e-8){
    const ls=E.orderLots(S,ing.id);
    if(ls.every(l=>E.ref(S,l.refId)?.bottleMl)){
      const ml=ls.reduce((a,l)=>a+l.qty*E.ref(S,l.refId).bottleMl,0);
      return '≈ '+nf(ml,3)+' ml'+(v<=0.2?' · stock bas':'');
    }
  }
  return ing && ing.ind ? nf(v, 4) + (Math.abs(v) >= 2 ? ' pots' : ' pot') : q(v, ing && ing.unit); }
function stockAlt(ing, v) {
  if (!ing || ing.ind || !(v > 0)) return '';
  const out = [];
  if (ing.unit !== 'pc' && ing.pieceW > 0) out.push(q(v / ing.pieceW, 'pc'));
  if (ing.unit === 'pc' && ing.pieceW > 0) out.push(q(v * ing.pieceW, 'g'));
  const ref = E.refsOf(S, ing.id).find(r => r.bags > 1 && r.size > 0 && r.unit === ing.unit);
  if (ref) { const b = v / (ref.size / ref.bags); out.push(nf(b, 1) + (b >= 2 ? ' paquets' : ' paquet')); }
  return out.length ? '≈ ' + out.join(' · ') : '';
}
/* colorant et autres ingrédients « à avoir » : quantité indicative, jamais pesée */
function qi(v, ing) { return ing && ing.ind ? 'quelques gouttes' : q(v, ing && ing.unit); }
function q(v, unit) {
  if (v == null || isNaN(v)) return '—';
  if (unit === 'pc') return nf(v, 1) + (Math.abs(v) >= 2 ? ' pièces' : ' pièce');
  const big = unit === 'g' ? 'kg' : 'L';
  if (Math.abs(v) >= 1000 && v < 1e8) return nf(v / 1000, 2) + ' ' + big;
  return nf(v, Math.abs(v) < 10 ? 1 : 0) + ' ' + unit;
}
const perUnitLabel = u => u === 'pc' ? '/pièce' : u === 'g' ? '/kg' : '/L';
const perKgOf = (ref) => { const up = E.unitPrice(ref); return up == null ? null : up * (ref.unit === 'pc' ? 1 : 1000); };
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MONTHL = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fd = s => { if (!s) return '—'; const d = pd(s); return d.getDate() + ' ' + MONTHS[d.getMonth()]; };
const fdl = s => { if (!s) return '—'; const d = pd(s); return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHL[d.getMonth()] + ' ' + d.getFullYear(); };
const fdd = s => { if (!s) return '—'; const d = pd(s); return DAYS[d.getDay()].slice(0, 3) + '. ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; };
const rel = s => { const n = E.daysBetween(E.today(), s); return n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : n === -1 ? 'hier' : n > 0 ? 'dans ' + n + ' j' : 'il y a ' + (-n) + ' j'; };
const PU = r => (r && r.pu) || 'parts', PU1 = r => ({ parts: 'part', pièces: 'pièce', personnes: 'personne' })[PU(r)] || PU(r);
const ingName = id => id === 'lot' ? 'lot utilisé ou prévu' : (E.ing(S, id) || {}).name || '?';
const recName = id => (E.rec(S, id) || {}).name || '?';

/* ---- sauvegarde & annulation ---- */
let saveT;
function save() { editVersion++; clearTimeout(saveT); saveT = setTimeout(() => { saveT = null; try { localStorage.setItem(KEY, JSON.stringify(S)); STORE_OK = true; if (typeof syncDirty === 'function') syncDirty(); } catch (e) { STORE_OK = false; toast('Sauvegarde locale impossible : exporte tes données (Réglages).'); } }, 150); }
function commit(label, fn, undoable = true) {
  const prev = JSON.stringify(S); // toujours : une action qui échoue est annulée entièrement
  try { fn(); if (typeof autoReplan === 'function') autoReplan(); } catch (e) { if (prev) S = JSON.parse(prev); toast(e.message || 'Action impossible'); return false; }
  save(); render(); if (sheetOpen) refreshSheet(); if (typeof FAB !== 'undefined' && FAB) renderFab();
  toast(label, undoable ? () => { S = JSON.parse(prev); save(); render(); if (sheetOpen) refreshSheet(); toast('Action annulée'); } : null);
  return true;
}

/* ---- icônes (trait 1,8) ---- */
const IC = {
  home: '<path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>',
  proj: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16M8 14h3M8 17h6"/>',
  book: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19M9 7h6"/>',
  jar: '<path d="M8 3h8M7 6h10v1.5a2 2 0 0 1 1 1.7V19a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9.2a2 2 0 0 1 1-1.7z"/><path d="M6 12h12"/>',
  chat: '<path d="M5 18.5 3.5 21l.6-3.6A8 8 0 1 1 12 20a8 8 0 0 1-3.4-.8z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01"/>',
  cam: '<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.5-2.5h6L16.5 7h2A1.5 1.5 0 0 1 20 8.5V18a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18z"/><circle cx="12" cy="13" r="3.5"/>',
  receipt: '<path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  bar: '<path d="M4 6v12M7 6v12M10 6v12M14 6v12M17 6v12M20 6v12"/>',
  cart: '<path d="M3 4h2.5l2.2 11h10.6L20.5 8H7"/><circle cx="9" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  scale: '<path d="M5 20h14M12 4v16M6 8h12M6 8l-3 6a3 3 0 0 0 6 0zM18 8l-3 6a3 3 0 0 0 6 0z"/>',
  play: '<path d="M7 5v14l11-7z"/>', clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 2"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8 7h8M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>',
  star: '<path d="m12 4 2.4 5 5.4.7-4 3.8 1 5.4L12 16.3 7.2 18.9l1-5.4-4-3.8 5.4-.7z"/>',
  alert: '<path d="M12 4 2.5 20h19z"/><path d="M12 10v4M12 17h.01"/>', snow: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/>',
  tool: '<path d="M14.5 6.5a4 4 0 0 1-5 5L4 17l3 3 5.5-5.5a4 4 0 0 1 5-5l-2 2-2-1-1-2z"/>', doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
  trend: '<path d="m4 16 5-5 4 3 7-7"/><path d="M15 7h5v5"/>', fire: '<path d="M12 21a6 6 0 0 0 6-6c0-4-3-6-4-10-1 3-3 4-4 6-1-1-1.5-2-1.5-3C6 10 6 12.5 6 15a6 6 0 0 0 6 6z"/>',
  back: '<path d="m15 5-7 7 7 7"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', send: '<path d="M4 12 20 4l-6 16-3-7z"/>', down: '<path d="M12 4v12M6 11l6 6 6-6M5 20h14"/>',
  leaf: '<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15M5 19l7-7"/>', pin: '<path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>'
};
const ico = (n, sw = 1.8) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || ''}</svg>`;

/* ---- illustrations de pâtisserie (vectorielles, sans photo externe) ---- */
function kindOf(r) {
  const c = (r && (r.cat + ' ' + r.name)) || '';
  if (/brioche|nanterre/i.test(c)) return 'brioche'; if (/croiss|viennois/i.test(c)) return 'croissant'; if (/pain|baguette/i.test(c)) return 'bread';
  if (/éclair|choux/i.test(c)) return 'eclair'; if (/tarte|galette/i.test(c)) return 'tart';
  if (/number|letter|« 3 »/i.test(c)) return 'number'; if (/crème|ganache|diplomate|pâtissière|sirop|mousse|chantilly/i.test(c)) return 'cream';
  if (/biscuit|génoise|genoise|joconde|dacquoise/i.test(c) && !/entremets|fraisier|gâteau/i.test(c)) return /choc|cacao/i.test(c) ? 'sponge-choc' : 'sponge';
  if (/pâte|pate/i.test(c)) return 'dough';
  return 'cake';
}
const hueOf = id => Math.abs([...String(id)].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7)) % 40 + 8;
function art(kind, hue = 28, big = false) {
  if (kind === 'sponge-choc') return art('sponge', hue, big).replace(/#e2b56e/g, '#6b3b22').replace(/#a8652e/g, '#3f2012').replace(/#c48f4c/g, '#8a5232');
  const h = hue, c1 = '#eee1c9', c2 = '#c98a4b', dk = `hsl(${(h + 10) % 360} 42% 24%)`, md = `hsl(${(h + 8) % 360} 40% 38%)`, cr = '#fbf3e6', sh = 'rgb(90 50 15/.22)';
  const base = `<rect width="200" height="140" fill="${c1}"/><rect y="104" width="200" height="36" fill="#e2d1b3"/><circle cx="168" cy="18" r="70" fill="${c2}" opacity=".16"/><circle cx="168" cy="18" r="44" fill="${c2}" opacity=".12"/><ellipse cx="100" cy="122" rx="80" ry="10" fill="${sh}"/>`;
  const plate = `<ellipse cx="100" cy="116" rx="74" ry="11" fill="#fffaf2"/><ellipse cx="100" cy="114" rx="66" ry="8" fill="#f3e9da"/>`;
  const shapes = {
    cake: `${plate}<path d="M44 66h112v42a6 6 0 0 1-6 6H50a6 6 0 0 1-6-6z" fill="${md}"/><rect x="44" y="80" width="112" height="7" fill="${cr}"/><rect x="44" y="95" width="112" height="6" fill="${cr}" opacity=".9"/><path d="M44 66c0-10 25-16 56-16s56 6 56 16c0 6-10 6-14 10-5-4-9-4-14 0-5-4-10-4-14 0-5-4-10-4-14 0-5-4-9-4-14 0-5-4-10-4-14 0-4-4-10-4-14-10z" fill="${dk}"/><circle cx="72" cy="52" r="6" fill="#d8423c"/><circle cx="100" cy="48" r="6" fill="#d8423c"/><circle cx="128" cy="52" r="6" fill="#d8423c"/><path d="M60 70h3M96 72h3M140 70h3" stroke="${cr}" stroke-width="2"/>`,
    number: `${plate}<path d="M58 40h62a22 22 0 0 1 8 42 22 22 0 0 1-8 32H58v-16h58a7 7 0 0 0 0-14H76V70h40a7 7 0 0 0 0-14H58z" fill="${md}"/><g fill="${cr}">${[0, 1, 2, 3, 4, 5, 6].map(i => `<circle cx="${64 + i * 9}" cy="48" r="4"/>`).join('')}${[0, 1, 2, 3, 4, 5].map(i => `<circle cx="${68 + i * 9}" cy="106" r="4"/>`).join('')}</g><rect x="132" y="92" width="22" height="12" rx="2" fill="#e8b52f"/><rect x="138" y="84" width="12" height="9" rx="2" fill="#e8b52f"/><circle cx="137" cy="106" r="4" fill="${dk}"/><circle cx="151" cy="106" r="4" fill="${dk}"/><path d="M152 86l12-10 6 6" stroke="#e8b52f" stroke-width="3" fill="none"/><path d="M38 108l7-18 7 18z" fill="#ef7d2c"/><rect x="40" y="99" width="10" height="3" fill="#fff"/>`,
    croissant: `${plate}<path d="M40 98c6-30 40-48 60-48s54 18 60 48c-10 8-22 4-28-2-8 6-22 8-32 8s-24-2-32-8c-6 6-18 10-28 2z" fill="#d99a4e"/><path d="M68 60c6 14 8 30 6 44M100 50v54M132 60c-6 14-8 30-6 44" stroke="#a8642a" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M48 92c8-24 30-38 52-40" stroke="#f2c98a" stroke-width="3" fill="none" opacity=".7"/>`,
    bread: `${plate}<path d="M30 92c0-14 20-26 70-34s76 4 76 18c0 14-24 26-74 32s-72-2-72-16z" fill="#c98a45" transform="rotate(-6 100 84)"/><path d="M62 80l12-8M88 76l12-8M114 72l12-8M140 70l10-7" stroke="#f3d39c" stroke-width="5" stroke-linecap="round" transform="rotate(-6 100 84)"/>`,
    eclair: `${plate}<rect x="36" y="76" width="128" height="30" rx="15" fill="#d6a05c"/><rect x="38" y="70" width="124" height="18" rx="9" fill="${dk}"/><path d="M50 74h100" stroke="#fff" stroke-opacity=".25" stroke-width="3" stroke-linecap="round"/><rect x="50" y="52" width="110" height="22" rx="11" fill="#d6a05c" opacity=".75"/><rect x="52" y="48" width="106" height="12" rx="6" fill="${md}" opacity=".8"/>`,
    tart: `${plate}<ellipse cx="100" cy="92" rx="62" ry="20" fill="#d9a45d"/><ellipse cx="100" cy="86" rx="62" ry="20" fill="#e7bb72"/><ellipse cx="100" cy="84" rx="50" ry="14" fill="#f0cf8b"/><path d="M58 84q42-24 84 0M66 92q34-18 68 0" stroke="#c8873e" stroke-width="2.5" fill="none"/><circle cx="100" cy="80" r="4" fill="#fff6dd"/>`,
    cream: `${plate}<path d="M62 64h76l-6 46a6 6 0 0 1-6 5H74a6 6 0 0 1-6-5z" fill="#fff" opacity=".85"/><path d="M66 70h68l-4 36H70z" fill="${md}"/><path d="M64 64c4-14 18-22 36-22s32 8 36 22c-6 4-12 0-18 4-6-6-12-6-18 0-6-6-12-6-18 0-6-4-12 0-18-4z" fill="${cr}"/><path d="M100 30c6 6 6 12 0 14-6-2-6-8 0-14z" fill="${dk}"/>`,
    sponge: `${plate}<path d="M36 78h128v26a5 5 0 0 1-5 5H41a5 5 0 0 1-5-5z" fill="#e2b56e"/><path d="M36 78c0-6 4-8 10-8h108c6 0 10 2 10 8z" fill="#a8652e"/>${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<circle cx="${50 + i * 14}" cy="${90 + (i % 3) * 5}" r="1.6" fill="#c48f4c"/>`).join('')}`,
    dough: `${plate}<path d="M48 104c-6-26 20-44 52-44s58 18 52 44z" fill="#f4e3c2"/><path d="M62 82c10-8 22-10 36-10" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".6"/><circle cx="70" cy="58" r="2" fill="#fff" opacity=".7"/><circle cx="128" cy="62" r="1.6" fill="#fff" opacity=".7"/><circle cx="112" cy="50" r="1.4" fill="#fff" opacity=".6"/><path d="M138 52l26-22" stroke="#c99a5b" stroke-width="7" stroke-linecap="round"/><path d="M134 56l-6 5M168 26l6-5" stroke="#a8763d" stroke-width="5" stroke-linecap="round"/>`,
    brioche: `${plate}<path d="M50 106c-8-30 16-46 50-46s58 16 50 46z" fill="#b96a2b"/><circle cx="100" cy="52" r="17" fill="#c27631"/><path d="M68 84c4-10 12-16 20-18M112 66c10 2 18 8 22 18" stroke="#e7a35b" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="94" cy="46" r="5" fill="#e7a35b" opacity=".6"/>`,
    choc: `${plate}${[0, 1, 2].map(i => `<rect x="${52 + i * 34}" y="64" width="28" height="28" rx="6" fill="${dk}"/><rect x="${55 + i * 34}" y="67" width="22" height="8" rx="3" fill="#fff" opacity=".12"/>`).join('')}`
  };
  return `<svg viewBox="0 0 200 140" preserveAspectRatio="xMidYMid slice" ${big ? 'style="width:100%;height:100%;display:block"' : 'style="width:100%;height:100%;display:block"'} aria-hidden="true">${base}${shapes[kind] || shapes.cake}</svg>`;
}
const recArt = (r, thumb = true) => { const ls = r.kind === 'methode' && (r.steps || []).filter(s => s.img && !s.img.crop).pop(); return r.photo ? imgHTML(r.photo, { thumb }) : ls ? imgHTML(ls.img.ref, { thumb }) : art(kindOf(r), r.hue ?? hueOf(r.fromAI || r.id)); };
const projArt = (p, thumb = true) => { if (p.photos && p.photos[0]) return imgHTML(p.photos[0], { thumb }); const r = E.rec(S, (p.items[0] || {}).recipeId); return art(r ? kindOf(r) : 'cake', p.hue ?? 28); };

const ACT = {};
/* ---- routeur ---- */
let R = { v: 'home', id: null, sub: '' }; const HIST = [];
const TABS = [['home', 'Accueil', 'home'], ['projects', 'Projets', 'proj'], ['recipes', 'Recettes', 'book'], ['stocks', 'Stocks', 'jar'], ['assistant', 'Assistant', 'chat']];
const TAB_OF = { home: 'home', stats: 'home', prods: 'projects', projects: 'projects', project: 'projects', quote: 'projects', courses: 'projects', market: 'projects', marketday: 'projects', patterns: 'recipes', recipes: 'recipes', recipe: 'recipes', book: 'recipes', compare: 'recipes', calc: 'recipes', stocks: 'stocks', ing: 'stocks', shop: 'stocks', assistant: 'assistant', settings: '' };
function go(v, id = null, sub = '') { if (R.v !== v || R.id !== id) HIST.push(Object.assign({}, R, { y: scrollY })); R = { v, id, sub }; render(); scrollTo({ top: 0 }); }
function back() { R = HIST.pop() || { v: 'home' }; const y = R.y || 0; delete R.y; render(); if (y) requestAnimationFrame(() => scrollTo(0, y)); }
const VIEWS = {};
function render() {
  if (!$('#tabs') || !$('#view')) return; // page en cours de rechargement (changement de compte)
  $('#tabs').innerHTML = TABS.map(([v, l, i]) => `<button data-go="${v}" ${TAB_OF[R.v] === v ? 'aria-current="page"' : ''}>${ico(i)}<span>${l}</span></button>`).join('');
  $('#modeb').textContent = S.settings.mode === 'pro' ? 'PRO' : 'PERSO';
  const f = VIEWS[R.v] || VIEWS.home;
  let html; try { html = f(); } catch (e) { console.error(e); html = `<div class="note r" style="margin-top:20px">Erreur d’affichage : ${esc(e.message)}</div>`; }
  $('#view').innerHTML = `<div class="view">${html}</div>`;
  afterRender.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); afterRender.length = 0;
  hydrate($('#view'));
  applyTheme();
  $('.fab').hidden = R.v === 'assistant'; $('.fab').classList.remove('away');
}
const afterRender = [];
function applyTheme() { const t = S.settings.theme || 'auto'; if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = t; }

/* ---- feuille coulissante ---- */
let sheetOpen = false; const SHEETS = [];
function sheet(title, build, opt = {}) { SHEETS.push({ title, build, opt }); sheetOpen = true; refreshSheet(true); }
function refreshSheet(scrollTop) {
  const s = SHEETS[SHEETS.length - 1]; if (!s) return closeSheet();
  $('#shT').textContent = s.title; $('#shBack').hidden = SHEETS.length < 2;
  const b = $('#shB'), st = b.scrollTop; let html;
  try { html = s.build(); } catch (e) { console.error(e); html = `<div class="note r">${esc(e.message)}</div>`; }
  b.innerHTML = html; b.scrollTop = scrollTop ? 0 : st;
  $('#sheet').classList.add('on'); $('#scrim').classList.add('on');
  if (s.opt.mount) try { s.opt.mount(b); } catch (e) { console.error(e); }
  hydrate(b);
}
function closeSheet() { SHEETS.length = 0; sheetOpen = false; $('#sheet').classList.remove('on'); $('#scrim').classList.remove('on'); if (typeof METH !== 'undefined' && METH.back) { const b = METH.back; METH.back = null; if (b.from && document.body.contains(b.from)) b.from.focus({ preventScroll: true }); if (b.fy == null && Math.abs(scrollY - b.y) > 2) scrollTo(0, b.y); } }
function sheetBack() { SHEETS.pop(); SHEETS.length ? refreshSheet(true) : closeSheet(); }

let toastT;
function toast(msg, undo) {
  $('#toastT').textContent = msg; const u = $('#toastU'); u.hidden = !undo; u.onclick = () => { $('#toast').classList.remove('on'); undo && undo(); };
  $('#toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('#toast').classList.remove('on'), undo ? 5200 : 2800);
}
/* confirmation intégrée (confirm() est bloqué dans l’Artifact) */
function ask(title, text, okLabel, fn, danger) {
  sheet(title, () => `<p class="muted">${text}</p><div class="btns" style="margin-top:18px"><button class="btn" data-act="sback">Annuler</button><button class="btn ${danger ? 'd' : 'p'}" id="askOk">${esc(okLabel)}</button></div>`,
    { mount: b => $('#askOk', b).onclick = () => { sheetBack(); fn(); } });
}
const val = id => { const e = document.getElementById(id); return e ? e.value : ''; };
const numv = id => { const v = parseFloat(String(val(id)).replace(',', '.').replace(/\s/g, '')); return isNaN(v) ? null : v; };

/* ---- images : compression avant stockage ---- */
function compress(file, max = 720, qual = .72) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); c.toBlob(b => res({ dataUrl: c.toDataURL('image/jpeg', qual), blob: b }), 'image/jpeg', qual); };
    img.onerror = () => rej(new Error('Image illisible (format HEIC ? essaie JPEG ou une capture).')); img.src = url;
  });
}
function pickRaw(accept, multiple) { return new Promise(res => { const inp = accept.startsWith('image/*') ? $('#fileIn') : $('#fileAny'); inp.accept = accept; inp.multiple = !!multiple; inp.value = ''; inp.onchange = () => res([...inp.files]); inp.click(); }); }
/* les scans PDF (Notes ou Fichiers de l'iPhone) sont acceptés partout où l'on choisit une photo : chaque page devient une image */
async function pickFiles(accept, multiple) {
  if (accept !== 'image/*') return pickRaw(accept, multiple);
  const fs = await pickRaw('image/*,application/pdf,.pdf', multiple), out = [];
  for (const f of fs) {
    if (!(f.type === 'application/pdf' || /\.pdf$/i.test(f.name || ''))) { out.push(f); continue; }
    try { toast('Lecture du PDF…'); out.push(...await pdfPages(f, multiple ? 12 : 1)); }
    catch (e) { toast('PDF illisible : ' + (e.message || 'erreur') + '. Envoie plutôt des photos.'); }
  }
  return out;
}
async function pdfPages(file, max) {
  const lib = await import(new URL('vendor/pdf.min.mjs', location.href).href);
  lib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.mjs', location.href).href;
  const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise, out = [], n = Math.min(doc.numPages, max || 12);
  for (let i = 1; i <= n; i++) {
    const p = await doc.getPage(i), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: Math.min(3, 2000 / Math.max(v0.width, v0.height)) });
    const c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    await p.render({ canvasContext: x, viewport: v }).promise;
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .88)); if (!b) throw new Error('page ' + i + ' non convertie');
    out.push(new File([b], String(file.name || 'scan').replace(/\.pdf$/i, '') + '-p' + i + '.jpg', { type: 'image/jpeg' }));
  }
  if (doc.numPages > n) toast(doc.numPages + ' pages dans le PDF : seules les ' + n + ' premières sont prises.');
  return out;
}

/* ---- statut des fonctions ---- */
const orn = () => `<div class="orn" aria-hidden="true"><svg viewBox="0 0 46 10"><rect x="10" y="2" width="26" height="6" rx="3" fill="currentColor"/><rect x="1" y="3.6" width="9" height="2.8" rx="1.4" fill="currentColor"/><rect x="36" y="3.6" width="9" height="2.8" rx="1.4" fill="currentColor"/></svg></div>`;
const STATUS = {
  ok: ['Produits, références et historique des prix', 'Stocks par lots FIFO / FEFO, emplacements, réservations', 'Mes recettes, Livres, Idées IA (39 recettes + génération)', 'Recherche de toutes les versions d’une recette', 'Comparateur de recettes et explication par l’assistant', 'Étapes illustrées (photo ou zone de page), mode fabrication', 'Carnet d’essais, analyse des défauts', 'Projets, budget, coûts, courses, planning, devis', 'Mode marché', 'Patrons à l’échelle et impression A4', 'Étiquettes A4', 'Carnet de laboratoire', 'Statistiques', 'Calculateurs : quantités, prix, énergie, boulangerie, viennoiserie, chocolat', 'Allergènes (14) et contrôle « sans… »', 'Photos compressées, miniatures, anti-doublon, jauge de stockage', 'Exemple et écran d’accueil', 'Compte et synchronisation multi-appareils (site en ligne)', 'Code-barres par la caméra, fiche Open Food Facts', 'Export / import avec photos', 'Scénarios de test A à M'],
  sim: ['Lecture des photos (produit, ticket, recette) et assistant : Claude réel si disponible, sinon exemple simulé ou moteur local', 'Code-barres : caméra ou photo (décodeur embarqué), saisie possible ; fiche Open Food Facts à vérifier'],
  todo: ['Mode hors connexion complet (installation PWA)', 'Notifications et rappels', 'Commandes vocales']
};
