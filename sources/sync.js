/* ===== Compte et synchronisation (Supabase) =====
   Principe : l'appareil reste la source de travail (fonctionne hors connexion) ; chaque enregistrement
   est envoyé au serveur avec le numéro de révision connu. Si le serveur a changé entre-temps,
   rien n'est écrasé : l'utilisateur choisit quelle version garder. Les 30 versions précédentes
   restent récupérables côté serveur. Photos : dossier privé <utilisateur>/<empreinte>, vérifiées. */
const SB_URL = 'https://rhxioidmeffcqzazsxlv.supabase.co';
const SB_KEY = 'sb_publishable_xE6k5-S7vd3xEim3hiSHQw_c8Vj1UuO'; // clé publique (accès limité par les règles de la base)
const SB_LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';
const SYNC_KEY = spaceKey('grameo.sync');
/* changement de compte : on recharge dans l'espace du nouveau compte (jamais de mélange entre comptes) */
let leaving = false;
const sameOwner = () => !leaving && !!OWNER && !!SY.user && SY.user.id === OWNER;
function switchWorkspace(id) {
  if (leaving) return;
  if (id !== undefined && spaceKeyFor(id) === KEY) { OWNER = id; return false; } // même espace (première connexion sur cet appareil) : pas de rechargement
  leaving = true;
  try { clearTimeout(SY.timer); if (saveT) flushLocal(); } catch (e) { }
  // garde-fou : jamais plus de 3 rechargements en 20 s
  let n = []; try { n = JSON.parse(sessionStorage.getItem('grameo.switch') || '[]').filter(t => Date.now() - t < 20000); } catch (e) { }
  if (n.length >= 3) { leaving = false; return setSync('error', 'Compte et espace local incohérents : déconnecte-toi puis reconnecte-toi.'); }
  n.push(Date.now()); try { sessionStorage.setItem('grameo.switch', JSON.stringify(n)); } catch (e) { }
  document.body.textContent = 'Changement de compte…'; location.reload();
}
if (typeof window.addEventListener === 'function') {
  window.addEventListener('storage', e => { if ((!e.key || e.key === AUTH_SLOT) && cachedOwner() !== OWNER) switchWorkspace(cachedOwner()); });
  window.addEventListener('pagehide', () => { try { if (saveT && flushLocal()) { SYM.dirty = true; symSave(); } } catch (e) { } });
}
const SY = { sb: null, user: null, status: 'off', msg: '', timer: null, busy: false, again: false, conflict: null, lib: 'loading' };
let SYM = { uid: null, rev: 0, dirty: false, last: null, up: {} };
try { const m = JSON.parse(localStorage.getItem(SYNC_KEY) || 'null'); if (m) SYM = Object.assign(SYM, m); } catch (e) { }
const symSave = () => { try { localStorage.setItem(SYNC_KEY, JSON.stringify(SYM)); } catch (e) { } };
const deviceName = () => { const u = navigator.userAgent; return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'PC Windows' : 'navigateur'; };
// vide = aucune liste remplie et aucune photo (un livre ou un achat seul compte comme une donnée)
const localEmpty = st => !st || (!Object.values(st).some(v => Array.isArray(v) && v.length) && !Object.keys(st.imgs || {}).length);
const SYNC_LABEL = { off: 'Non connecté', idle: 'À jour', pending: 'Modifications en attente d’envoi', syncing: 'Synchronisation…', offline: 'Hors connexion : envoi au retour du réseau', error: 'Erreur de synchronisation', conflict: 'Choix nécessaire : deux versions différentes', unavailable: 'Synchronisation indisponible ici' };
function setSync(st, msg) { SY.status = st; SY.msg = msg || ''; if (st === 'idle' || st === 'error') setTimeout(importPacks, 50); const el = $('#syncLine'); if (el) el.innerHTML = syncLineHTML(); }
function syncLineHTML() { const c = { idle: 'g', error: 'r', conflict: 'r', offline: 'a', pending: 'a' }[SY.status] || ''; return `<span class="pill ${c}">${esc(SYNC_LABEL[SY.status] || SY.status)}</span>${SY.msg ? ` <span class="xs muted">${esc(SY.msg)}</span>` : ''}${SYM.last && SY.user ? `<span class="xs muted" style="display:block;margin-top:4px">Dernier envoi ou réception : ${esc(new Date(SYM.last).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }))}</span>` : ''}`; }

function loadLib() {
  return new Promise(res => {
    if (window.supabase && window.supabase.createClient) return res(true);
    const s = document.createElement('script'); s.src = SB_LIB; s.async = true;
    s.onload = () => res(!!(window.supabase && window.supabase.createClient)); s.onerror = () => res(false);
    document.head.appendChild(s); setTimeout(() => res(!!(window.supabase && window.supabase.createClient)), 12000);
  });
}
async function syncInit() {
  if (window.claude && !/netlify\.app$|^grameo\./.test(location.hostname)) { SY.lib = 'absent'; setSync('unavailable', 'Dans Claude, les données restent sur cet appareil.'); return; }
  const ok = await loadLib();
  if (!ok) { SY.lib = 'absent'; setSync('unavailable', 'Bibliothèque de connexion non chargée (réseau ou environnement).'); return; }
  SY.lib = 'ok';
  try { SY.sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { storageKey: AUTH_SLOT, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }); }
  catch (e) { SY.lib = 'absent'; setSync('unavailable', e.message); return; }
  SY.sb.auth.onAuthStateChange((ev, session) => {
    if (ev === 'INITIAL_SESSION') return;
    const u = session && session.user;
    if (ev === 'PASSWORD_RECOVERY') try { sessionStorage.setItem('grameo.recovery', '1'); } catch (e) { }
    if ((u ? u.id : '') !== OWNER && switchWorkspace(u ? u.id : '') !== false) return;
    if (ev === 'PASSWORD_RECOVERY') { try { sessionStorage.removeItem('grameo.recovery'); } catch (e) { } setTimeout(() => ACT.syncNewPwd(), 300); }
    if (u && (!SY.user || SY.user.id !== u.id)) { SY.user = u; setTimeout(() => syncPull('login'), 0); }
    if (!u && ev === 'SIGNED_OUT') { SY.user = null; setSync('off'); if (R.v === 'settings') render(); }
  });
  try { const { data } = await SY.sb.auth.getSession(); const sid = (data && data.session && data.session.user.id) || ''; if (sid !== OWNER && switchWorkspace(sid) !== false) return;
    try { sessionStorage.removeItem('grameo.switch'); if (sessionStorage.getItem('grameo.recovery')) { sessionStorage.removeItem('grameo.recovery'); setTimeout(() => ACT.syncNewPwd(), 300); } } catch (e) { }
    if (data && data.session) { SY.user = data.session.user; await syncPull('start'); } else setSync('off'); }
  catch (e) { setSync('error', 'Session illisible : reconnecte-toi.'); }
  addEventListener('online', () => SY.user && syncPush());
  addEventListener('offline', () => SY.user && setSync('offline'));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && SY.user && !SY.busy && SY.status !== 'conflict') syncPull('retour'); });
  if (R.v === 'settings') render();
}
/* appelé après chaque enregistrement local réussi */
function syncDirty() {
  SYM.dirty = true; symSave();
  if (!SY.user || SY.status === 'conflict') return;
  setSync(navigator.onLine === false ? 'offline' : 'pending');
  clearTimeout(SY.timer); SY.timer = setTimeout(syncPush, 2500);
}
const flushLocal = () => { clearTimeout(saveT); saveT = null; try { localStorage.setItem(KEY, JSON.stringify(S)); STORE_OK = true; return true; } catch (e) { STORE_OK = false; return false; } };

/* ---- photos ---- */
const photoPath = h => SY.user.id + '/' + h;
async function uploadPhotos() {
  const hs = Object.keys(S.imgs || {}); let failed = 0, missing = 0;
  SYM.up = SYM.up || {}; if (SYM.upUid !== SY.user.id) { SYM.up = {}; SYM.upUid = SY.user.id; }
  for (const h of hs) {
    if (SYM.up[h]) continue;
    const b = await imgBlob(h).catch(() => null);
    if (!b) { missing++; continue; }
    const { error } = await SY.sb.storage.from('grameo-photos').upload(photoPath(h), b, { upsert: true, contentType: b.type || 'image/jpeg', cacheControl: '31536000' });
    if (error) failed++; else { SYM.up[h] = 1; symSave(); }
  }
  return { failed, missing };
}
async function downloadPhotos(st) {
  const hs = Object.keys((st && st.imgs) || {}); let ok = 0, failed = [];
  for (const h of hs) {
    try {
      if (await idbGet('m:' + h)) { ok++; continue; }
      const { data, error } = await SY.sb.storage.from('grameo-photos').download(photoPath(h));
      if (error || !data) throw Error('absente');
      if (await hashBlob(data) !== h) throw Error('empreinte différente');
      await idbPut('m:' + h, data);
      const u = URL.createObjectURL(data); try { const im = await loadImage(u); await idbPut('t:' + h, await encode(canvasFor(im, 320), .68)); } finally { URL.revokeObjectURL(u); }
      if (!(await idbGet('m:' + h))) throw Error('écriture non vérifiée');
      SYM.up[h] = 1; ok++;
    } catch (e) { failed.push(h); }
  }
  symSave(); return { ok, failed };
}

/* ---- envoi ---- */
async function syncPush(force) {
  if (!sameOwner() || !SY.sb) return;
  if (SY.status === 'conflict' && !force) return;
  if (SY.busy) { SY.again = true; return; }
  if (navigator.onLine === false) return setSync('offline');
  SY.busy = true; setSync('syncing');
  try {
    if (!flushLocal()) throw Error('enregistrement local impossible');
    // copie figée : une saisie faite pendant l’envoi reste en attente au lieu d’être perdue
    const version = editVersion, snapshot = JSON.parse(JSON.stringify(S));
    const ph = await uploadPhotos();
    if (!sameOwner()) return;
    const { data, error } = await SY.sb.rpc('grameo_save', { p_data: snapshot, p_base: force != null ? force : (SYM.uid === SY.user.id ? SYM.rev : 0), p_device: deviceName() });
    if (error) throw error;
    const r = Array.isArray(data) ? data[0] : data;
    if (!r) throw Error('réponse vide du serveur');
    if (r.ok) {
      SYM.uid = SY.user.id; SYM.rev = r.rev; SYM.dirty = version !== editVersion; SYM.last = Date.now(); symSave();
      if (SYM.dirty) { SY.again = true; setSync('pending'); return; }
      setSync(ph.failed ? 'error' : 'idle', ph.failed ? ph.failed + ' photo(s) non envoyée(s) : nouvel essai au prochain enregistrement.' : ph.missing ? ph.missing + ' photo(s) absente(s) de cet appareil.' : '');
    } else { SY.busy = false; return syncPull('conflit'); }
  } catch (e) {
    const off = navigator.onLine === false || /fetch|network|Failed/i.test(e.message || '');
    setSync(off ? 'offline' : 'error', off ? '' : (e.message || String(e)));
  } finally {
    SY.busy = false;
    if (SY.again) { SY.again = false; if (SYM.dirty) setTimeout(syncPush, 500); }
  }
}
/* ---- réception ---- */
async function syncPull(why) {
  if (!sameOwner() || !SY.sb) return;
  if (SY.busy) { SY.again = true; return; }
  if (navigator.onLine === false) return setSync('offline');
  SY.busy = true; setSync('syncing');
  const started = editVersion; let row;
  try {
    const { data, error } = await SY.sb.from('grameo_state').select('data,rev,device,updated_at').eq('user_id', SY.user.id).maybeSingle();
    if (error) throw error; row = data;
  } catch (e) { SY.busy = false; return setSync(/fetch|network|Failed/i.test(e.message || '') ? 'offline' : 'error', e.message); }
  SY.busy = false;
  if (!sameOwner()) return;
  if (started !== editVersion || saveT) { SYM.dirty = true; symSave(); } // saisie pendant la lecture : ne pas l’écraser
  const sameAcc = SYM.uid === SY.user.id;
  if (!row) {
    if (sameAcc && SYM.rev > 0) return setSync('error', 'Version en ligne introuvable alors que cet appareil en avait reçu une. Rien n’a été envoyé : vérifie ton compte ou exporte tes données.'); // compte vide : on envoie ce qu'il y a sur l'appareil
    SYM.uid = SY.user.id; SYM.rev = 0; symSave();
    if (localEmpty(S) && !SYM.dirty) { SYM.dirty = false; symSave(); return setSync('idle', 'Compte vide : tes prochaines saisies seront enregistrées en ligne.'); }
    return syncPush(0);
  }
  if (sameAcc && row.rev === SYM.rev) { return SYM.dirty ? syncPush() : (SYM.last = Date.now(), symSave(), setSync('idle')); }
  if ((sameAcc && !SYM.dirty && row.rev > SYM.rev) || (localEmpty(S) && !SYM.dirty) || (!sameAcc && localEmpty(S))) return adoptServer(row, why);
  // deux versions différentes : on demande
  SY.conflict = row; setSync('conflict'); conflictSheet(row, sameAcc);
}
async function adoptServer(row, why) {
  const prev = JSON.stringify(S);
  try { if (!localEmpty(JSON.parse(prev))) localStorage.setItem(KEY + '.avant-synchro', prev); } catch (e) { }
  S = row.data; normalizeState(); if (!localEmpty(S)) S.settings.onboarded = true; flushLocal();
  SYM.uid = SY.user.id; SYM.rev = row.rev; SYM.dirty = false; SYM.last = Date.now(); symSave(); SY.conflict = null;
  closeOnboard(); render();
  setSync('syncing', 'Récupération des photos…');
  const ph = await downloadPhotos(S); try { await migrateDataUrls(); } catch (e) { } hydrate();
  setSync(ph.failed.length ? 'error' : 'idle', ph.failed.length ? ph.failed.length + ' photo(s) n’ont pas pu être récupérées ou vérifiées.' : '');
  if (why !== 'retour' || ph.failed.length) toast(why === 'retour' ? 'Données mises à jour depuis ' + (row.device || 'un autre appareil') : 'Données du compte chargées (' + (S.recipes || []).length + ' recette(s))');
  if (R.v === 'settings') render();
}
function normalizeState() {
  if (!S || !S.ings) S = seedState();
  S.aiGen = S.aiGen || []; S.imgs = S.imgs || {}; S.books = S.books || []; S.trials = S.trials || []; S.markets = S.markets || []; S.lablog = S.lablog || [];
  for (const p of S.productions || []) { p.taken = p.taken || []; p.pending = p.pending || []; p.regs = p.regs || []; p.status = p.status || 'validée'; if (p.costKnown == null) p.costKnown = true; }
  for (const l of S.lots || []) if (l.lotNo == null) l.lotNo = '';
}
const stSummary = st => `${(st.recipes || []).length} recette(s), ${(st.ings || []).length} produit(s), ${(st.projects || []).length} projet(s), ${(st.productions || []).length} fabrication(s), ${Object.keys(st.imgs || {}).length} photo(s)`;
function conflictSheet(row, sameAcc) {
  const when = row.updated_at ? new Date(row.updated_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
  sheet('Deux versions différentes', () => `<p class="muted">${sameAcc ? 'Ton compte a été modifié depuis un autre appareil pendant que celui-ci avait des changements non envoyés.' : 'Cet appareil contient déjà des données, et ton compte aussi.'} Choisis la version à garder : l’autre est conservée en secours.</p>
   <div class="panel" style="margin-top:10px"><b>Version en ligne</b><p class="sm muted" style="margin:4px 0 0">${esc(row.device || 'appareil inconnu')} · ${esc(when)}<br>${esc(stSummary(row.data || {}))}</p></div>
   <div class="panel" style="margin-top:10px"><b>Version de cet appareil</b><p class="sm muted" style="margin:4px 0 0">${esc(deviceName())}<br>${esc(stSummary(S))}</p></div>
   <p class="xs muted">La version écartée reste récupérable : en ligne dans « Versions précédentes », ou sur cet appareil jusqu’à la prochaine synchronisation.</p>
   <div class="btns" style="margin-top:12px"><button class="btn" id="cfLocal">Garder cet appareil</button><button class="btn p" id="cfServer">Garder la version en ligne</button></div>`,
    { mount: b => {
      $('#cfServer', b).onclick = async () => { closeSheet(); await adoptServer(row, 'choix'); };
      $('#cfLocal', b).onclick = async () => { closeSheet(); SY.conflict = null; SY.status = 'pending'; await syncPush(row.rev); if (SY.status === 'idle') toast('Version de cet appareil enregistrée en ligne'); };
    } });
}

/* ---- écrans ---- */
const hiddenOwnerNote = () => !LEGACY && SPACE === 'local' ? `<div class="note a" style="margin-bottom:10px">Tu es déconnecté : les données de ton compte restent sur cet appareil mais ne s’affichent qu’une fois connecté.</div>` : '';
function syncPanel() {
  if (SY.lib === 'absent') return `<div class="note a">Synchronisation en ligne indisponible ici : les données restent sur cet appareil. Elle fonctionne sur le site Graméo en ligne.</div>`;
  if (!SY.user) return hiddenOwnerNote() + `<p class="sm muted">Connecte-toi pour retrouver tes recettes, stocks et photos sur tous tes appareils. Sans compte, tout reste sur cet appareil.</p>
   <div class="btns"><button class="btn p" data-act="syncLogin">Se connecter</button><button class="btn" data-act="syncSignup">Créer un compte</button></div><div id="syncLine" style="margin-top:8px">${syncLineHTML()}</div>`;
  return `<p class="sm" style="margin:0 0 6px"><b>${esc(SY.user.email || '')}</b> · ${esc(deviceName())}</p><div id="syncLine">${syncLineHTML()}</div>
   <div class="btns" style="margin-top:10px"><button class="btn" data-act="syncNow">Synchroniser maintenant</button><button class="btn" data-act="syncHistory">Versions précédentes</button><button class="btn" data-act="syncLogout">Se déconnecter</button></div>`;
}
const authForm = (mode) => `<label class="f"><span>E-mail</span><input class="i" id="auE" type="email" autocomplete="email" inputmode="email"></label>
  <label class="f"><span>Mot de passe${mode === 'up' ? ' (8 caractères minimum)' : ''}</span><input class="i" id="auP" type="password" autocomplete="${mode === 'up' ? 'new-password' : 'current-password'}"></label>
  <div id="auMsg"></div>`;
function needSb() { if (!SY.sb) { toast(SY.lib === 'loading' ? 'Connexion en préparation, réessaie dans un instant.' : 'Synchronisation indisponible ici.'); return false; } return true; }
ACT.syncLogin = () => { if (!needSb()) return; closeOnboard();
  sheet('Se connecter', () => `${authForm('in')}<div class="btns" style="margin-top:12px"><button class="btn" id="auForgot">Mot de passe oublié</button><button class="btn p" id="auGo">Se connecter</button></div>`,
    { mount: b => {
      $('#auGo', b).onclick = async () => { const e = val('auE').trim(), p = val('auP'); if (!e || !p) return authMsg('Saisis ton e-mail et ton mot de passe.');
        $('#auGo', b).disabled = true; const { error } = await SY.sb.auth.signInWithPassword({ email: e, password: p }); $('#auGo', b).disabled = false;
        if (error) return authMsg(/confirm/i.test(error.message) ? 'Adresse pas encore confirmée : ouvre le lien reçu par e-mail.' : /Invalid login/i.test(error.message) ? 'E-mail ou mot de passe incorrect.' : error.message);
        closeSheet(); toast('Connecté'); };
      $('#auForgot', b).onclick = async () => { const e = val('auE').trim(); if (!e) return authMsg('Saisis d’abord ton e-mail.');
        const { error } = await SY.sb.auth.resetPasswordForEmail(e, { redirectTo: location.origin + location.pathname }); authMsg(error ? error.message : 'Si un compte existe, un e-mail de réinitialisation vient d’être envoyé.', !error); };
    } }); };
ACT.syncSignup = () => { if (!needSb()) return; closeOnboard();
  sheet('Créer un compte', () => `${authForm('up')}<p class="xs muted">${LEGACY && !LEGACY_OWNER ? 'Tes données actuelles seront envoyées dans ce compte à la première connexion.' : 'Chaque compte a son propre espace sur cet appareil.'}</p><div class="btns" style="margin-top:12px"><button class="btn" data-act="sclose">Annuler</button><button class="btn p" id="auGo">Créer le compte</button></div>`,
    { mount: b => $('#auGo', b).onclick = async () => { const e = val('auE').trim(), p = val('auP'); if (!/^\S+@\S+\.\S+$/.test(e)) return authMsg('Adresse e-mail invalide.'); if (p.length < 8) return authMsg('8 caractères minimum.');
      $('#auGo', b).disabled = true; const { data, error } = await SY.sb.auth.signUp({ email: e, password: p, options: { emailRedirectTo: location.origin + location.pathname } }); $('#auGo', b).disabled = false;
      if (error) return authMsg(/already/i.test(error.message) ? 'Un compte existe déjà avec cet e-mail : connecte-toi.' : error.message);
      if (data && data.session) { closeSheet(); toast('Compte créé et connecté'); } else authMsg('Compte créé. Ouvre le lien de confirmation reçu par e-mail, puis reviens te connecter.', true); } }); };
function authMsg(t, ok) { const m = $('#auMsg'); if (m) m.innerHTML = `<div class="note ${ok ? 'g' : 'r'}" style="margin-top:6px">${esc(t)}</div>`; }
ACT.syncNewPwd = () => sheet('Nouveau mot de passe', () => `<label class="f"><span>Nouveau mot de passe (8 caractères minimum)</span><input class="i" id="auP" type="password" autocomplete="new-password"></label><div id="auMsg"></div><div class="btns" style="margin-top:12px"><button class="btn p" id="auGo">Enregistrer</button></div>`,
  { mount: b => $('#auGo', b).onclick = async () => { const p = val('auP'); if (p.length < 8) return authMsg('8 caractères minimum.'); const { error } = await SY.sb.auth.updateUser({ password: p }); if (error) return authMsg(error.message); closeSheet(); toast('Mot de passe modifié'); } });
ACT.syncNow = () => SYM.dirty ? syncPush() : syncPull('manuel');
ACT.syncLogout = () => ask('Se déconnecter ?', SYM.dirty ? 'Attention : des modifications n’ont pas encore été envoyées. Elles restent sur cet appareil et partiront à ta prochaine connexion.' : 'Tes données restent sur cet appareil. La synchronisation s’arrête jusqu’à ta prochaine connexion.', 'Se déconnecter', async () => { await SY.sb.auth.signOut(); SY.user = null; setSync('off'); render(); });
ACT.syncHistory = async () => {
  const { data, error } = await SY.sb.from('grameo_history').select('id,rev,device,saved_at').order('id', { ascending: false }).limit(30);
  if (error) return toast('Historique indisponible : ' + error.message);
  sheet('Versions précédentes', () => data.length ? `<p class="sm muted">Les 30 dernières versions remplacées. Restaurer une version la renvoie en ligne comme version actuelle (l’actuelle passe dans l’historique).</p>
    <table class="t"><tbody>${data.map(v => `<tr><td>${esc(new Date(v.saved_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }))}<br><span class="xs muted">${esc(v.device || '')} · révision ${v.rev}</span></td><td class="n"><button class="btn sm" data-act="syncRestore" data-id="${v.id}">Restaurer</button></td></tr>`).join('')}</tbody></table>`
    : '<p class="muted">Aucune version précédente pour l’instant.</p>');
};
ACT.syncRestore = el => ask('Restaurer cette version ?', 'Tes données actuelles seront remplacées sur cet appareil et en ligne. Elles resteront récupérables dans cet historique.', 'Restaurer', async () => {
  const { data, error } = await SY.sb.from('grameo_history').select('data').eq('id', +el.dataset.id).maybeSingle();
  if (error || !data) return toast('Version introuvable.');
  const prev = JSON.stringify(S); S = data.data; normalizeState(); save(); render(); closeSheet();
  const ph = await downloadPhotos(S); hydrate();
  toast(ph.failed.length ? 'Version restaurée · ' + ph.failed.length + ' photo(s) indisponible(s)' : 'Version restaurée', () => { S = JSON.parse(prev); save(); render(); });
});
/* ---- fiches préparées pour ce compte (imports/index.json sur le site) ----
   Chaque lot n'est ajouté qu'une fois, au bon compte, sans doublon de nom ; les photos sont ensuite
   converties en photos locales puis envoyées dans le dossier privé du compte. */
let IMPORTING = false;
async function importPacks() {
  if (IMPORTING || !sameOwner() || window.claude) return; IMPORTING = true;
  try {
    const res = await fetch('imports/index.json', { cache: 'no-store' }); if (!res.ok) return;
    const idx = await res.json(); S.settings.imports = S.settings.imports || {};
    for (const p of idx.packs || []) {
      if (p.uid !== SY.user.id || S.settings.imports[p.id]) continue;
      const r2 = await fetch('imports/' + p.file, { cache: 'no-store' }); if (!r2.ok) continue;
      const pack = await r2.json();
      if (pack.version === 2) {
        let rep; commit('Livre importé : ' + (pack.label || p.id), () => { rep = importCatalog(pack); S.settings.imports[p.id] = E.today(); }, false);
        catReport(pack, rep); try { await migrateDataUrls(); } catch (e) { } continue;
      }
      const have = new Set(S.recipes.map(r => E.norm(r.name))); let n = 0;
      commit('Fiches ajoutées : ' + (pack.label || p.id), () => {
        for (const r of pack.recipes || []) if (!have.has(E.norm(r.name))) { S.recipes.push(Object.assign({}, r, { id: E.uid('rc') })); n++; }
        S.settings.imports[p.id] = E.today();
      }, false);
      if (n) { toast(n + ' fiche(s) ajoutée(s) : ' + (pack.label || '')); try { await migrateDataUrls(); } catch (e) { } }
    }
  } catch (e) { } finally { IMPORTING = false; }
}
/* ---- lecture des photos par le serveur (Gemini) ---- */
async function photoForAI(b) {
  const u = URL.createObjectURL(b);
  try { const im = await loadImage(u), c = canvasFor(im, 1600); const bl = await new Promise(r => c.toBlob(r, 'image/jpeg', .82)); const d = await blobToDataURL(bl); return { mime: 'image/jpeg', data: d.slice(d.indexOf(',') + 1) }; }
  finally { URL.revokeObjectURL(u); }
}
async function cloudRead(task, blobs) {
  if (!SY.sb || !SY.user) throw Object.assign(new Error('Connecte-toi (Réglages → Compte) pour la lecture des photos.'), { code: 'login' });
  if (navigator.onLine === false) throw Object.assign(new Error('Pas de connexion : la lecture des photos demande internet.'), { code: 'offline' });
  const images = []; for (const b of blobs.slice(0, 8)) images.push(await photoForAI(b));
  const { data, error } = await SY.sb.functions.invoke('grameo-lire', { body: { task, images } });
  if (error) {
    let j = null; try { j = await error.context.json(); } catch (e) { }
    const c = j && j.error;
    throw Object.assign(new Error(c === 'busy' ? 'Le service de lecture de Google est surchargé en ce moment : réessaie dans une minute.' : c === 'quota' ? 'Limite gratuite de lecture atteinte : réessaie dans une minute (ou demain si la limite du jour est dépassée).' : c === 'no_key' ? 'Lecture des photos pas encore configurée (clé Gemini manquante dans Supabase).' : 'Lecture impossible (' + ((j && j.message) || error.message || 'erreur') + ').'), { code: c || 'err' });
  }
  if (!data || !data.ok || !data.data) throw new Error('Réponse de lecture illisible.');
  return data.data;
}
syncInit();
/* ---- Assistant : conversation avec Gemini via le serveur, outils exécutés dans l'app ----
   L'IA ne voit que ce que les outils lui renvoient ; toute modification passe par proposer_action
   et attend ta validation. */
function gemSchema(x) { if (Array.isArray(x)) return x.map(gemSchema); if (!x || typeof x !== 'object') return x; const o = {}; for (const [k, v] of Object.entries(x)) o[k] = k === 'type' && typeof v === 'string' ? v.toUpperCase() : gemSchema(v); return o; }
async function cloudChat(hist, tools) {
  if (!SY.sb || !SY.user) throw new Error('Connecte-toi pour que l’IA réponde.');
  if (navigator.onLine === false) throw new Error('Pas de connexion : l’IA demande internet.');
  const decl = tools.map(t => ({ name: t.name, description: t.description, parameters: gemSchema(t.inputSchema) }));
  const contents = hist.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
  for (let turn = 0; turn < 6; turn++) {
    const { data, error } = await SY.sb.functions.invoke('grameo-lire', { body: { task: 'chat', contents, tools: decl } });
    if (error) {
      let j = null; try { j = await error.context.json(); } catch (e) { }
      const c = j && j.error;
      throw new Error(c === 'busy' ? 'Le service de Google est surchargé en ce moment : réessaie dans une minute.' : c === 'quota' ? 'Limite gratuite atteinte pour l’instant.' : c === 'no_key' ? 'IA pas encore configurée (clé Gemini manquante).' : 'IA indisponible (' + ((j && j.message) || error.message || 'erreur') + ').');
    }
    const parts = (data && data.parts) || [], calls = parts.filter(p => p.functionCall);
    if (!calls.length) { const t = parts.filter(p => p.text && !p.thought).map(p => p.text).join('').trim(); if (!t) throw new Error('Réponse vide de l’IA.'); return t; }
    contents.push({ role: 'model', parts });
    const answers = [];
    for (const p of calls) {
      const fc = p.functionCall, tool = tools.find(t => t.name === fc.name); let result;
      try { result = tool ? await tool.execute(fc.args || {}) : { erreur: 'outil inconnu' }; } catch (e) { result = { erreur: e.message || String(e) }; }
      answers.push({ functionResponse: { name: fc.name, response: { result: typeof result === 'string' ? result : JSON.parse(JSON.stringify(result ?? null)) } } });
    }
    contents.push({ role: 'user', parts: answers });
  }
  throw new Error('L’IA n’a pas terminé sa réponse.');
}

/* accueil : déconnecté alors que les données appartiennent à un compte */
if (typeof VIEWS !== 'undefined' && VIEWS.home) { const homeS = VIEWS.home; VIEWS.home = () => (!LEGACY && SPACE === 'local' ? `<div class="panel" style="padding:14px 16px;margin-bottom:14px;border-color:var(--go)"><b>Tu es déconnecté</b><div class="sm muted" style="margin:2px 0 10px">Tes recettes, stocks et projets sont gardés sur cet appareil et en ligne : connecte-toi pour les retrouver.</div><button class="btn p" data-act="syncLogin">Se connecter</button></div>` : '') + homeS(); }
