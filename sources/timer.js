/* ===== Minuteurs : réglage à molettes et sonnerie, comme l'horloge de l'iPhone =====
   - Les durées écrites dans les étapes (« Cuire 12 à 15 min », « 1 h 30 », « 12 h ») deviennent des boutons :
     un appui ouvre le minuteur déjà réglé, il ne reste qu'à démarrer.
   - Les minuteurs tournent partout dans l'appli (pastille en bas), survivent à un rechargement,
     et sonnent jusqu'à ce qu'on les arrête. Ils restent propres à cet appareil (non synchronisés). */
const TMK = spaceKey('grameo.minuteurs');
let TMR = [];
try { TMR = JSON.parse(localStorage.getItem(TMK) || '[]').filter(t => t && t.id && t.dur > 0); } catch (e) { TMR = []; }
const tmSave = () => { try { localStorage.setItem(TMK, JSON.stringify(TMR)); } catch (e) { toast("Minuteurs non sauvegardés sur cet appareil."); } };
const tmLeft = t => t.end ? Math.max(0, t.end - Date.now()) : Math.max(0, t.left || 0);
const fmtT = ms => { const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(x).padStart(2, '0'); };
const fmtDur = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return [h ? h + ' h' : '', m ? (h ? String(m).padStart(2, '0') : m) + (h ? '' : ' min') : '', x ? x + ' s' : ''].filter(Boolean).join(' ') || '0 s'; };
const hhmm = ms => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

/* ---- lecture des durées dans le texte d'une étape ---- */
function stepDurations(text) {
  const t=String(text||'').replace(/[\u202f\u00a0]/g,' ').replace(/½\s*(?:h(?:eure)?\b)?/gi,'1/2 h ').replace(/demi[e -]*heure/gi,'1/2 h'), out=[];
  const clean=t.replace(/\b(\d+)\s*h\s*(\d{1,2})\s*(?:min)?\s*(à|–|-)\s*(\d+)\s*h(?:\s*(\d{1,2})\s*(?:min)?)?\b/gi,(_,h,m,sep,j,k)=>(+h*60+ +m)+' à '+(+j*60+ +(k||0))+' min');
  const re=/\b(\d+(?:[.,]\d+)?(?:\/\d+)?)\s*(heures?|h|minutes?|min|mn|secondes?|sec|s)?(?:\s*(?:à|-|–|ou)\s*(\d+(?:[.,]\d+)?)\s*(heures?|h|minutes?|min|mn|secondes?|sec|s)|\s*(\d{1,2})(?:\s*(?:minutes?|min|mn))?)?(?![a-zà-ÿ0-9])/gi;
  const seconds=(n,u)=>{const [v,d='1']=n.replace(',','.').split('/');return Math.round(v/d*(/^h/i.test(u)?3600:/^s/i.test(u)?1:60));};
  for(const m of clean.matchAll(re)){
    const unit=m[2]||m[4]; if(!unit)continue;
    if(/^h/i.test(unit)&&/(?:^|\s)(?:à|vers|dès|avant|jusqu’à)\s*$/i.test(clean.slice(0,m.index)) && !/(?:repos|durée|cuisson|pousse|pointage|fermentation)\s+de\s*$/i.test(clean.slice(0,m.index)))continue;
    const extra = m[5] && /^h$/i.test(unit) && +m[5] < 60 ? +m[5] : 0; // « 1 h 30 » (sans « lookbehind », illisible sur les anciens iPhone)
    const sec=seconds(m[1],unit)+60*extra,sec2=m[3]?seconds(m[3],m[4]):0;
    if(sec>0&&sec<604800&&(!sec2||sec2>sec&&sec2<604800))out.push({sec,sec2,raw:m[0].trim()});
  }
  return out;
}
function stepHead(text) { const t = String(text || '').trim(), l1 = t.split('\n')[0]; return (t.includes('\n') && l1.length <= 32 ? l1 : l1.split(/[.,:;]/)[0]).slice(0, 32).trim(); }
/* boutons « minuteur » d'une étape ; min = durée saisie sur l'étape (repli si le texte n'en contient pas) */
function tmChips(text, min, recipeName) {
  let ds = stepDurations(text).filter((d, i, a) => a.findIndex(x => x.sec === d.sec && x.sec2 === d.sec2) === i).slice(0, 4); if (!ds.length && min > 0) ds = [{ sec: min * 60, sec2: 0, raw: fmtMin(min) }];
  if (!ds.length) return '';
  const lab = [stepHead(text), recipeName].filter(Boolean).join(' · ').slice(0, 60);
  return `<span class="tmchips">${ds.map(d => `<button class="tmchip" data-act="tmNew" data-s="${d.sec}" data-s2="${d.sec2 || ''}" data-raw="${esc(d.raw)}" data-l="${esc(lab)}" aria-label="Minuteur ${esc(d.raw)}">${ico('clock')}${esc(d.sec2 ? fmtDur(d.sec) + ' à ' + fmtDur(d.sec2) : fmtDur(d.sec))}</button>`).join('')}</span>`;
}

/* ---- son : carillon synthétisé, en boucle jusqu'à l'arrêt ---- */
const AU = { ctx: null, loop: null, n: 0 };
function audioUnlock() { // à appeler sur un geste (démarrer, tester) : iOS n'autorise le son qu'après une action
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { } // ignore le bouton silencieux sur iPhone récents
  try {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return false;
    AU.ctx = AU.ctx || new C(); if (AU.ctx.state !== 'running') AU.ctx.resume();
    const b = AU.ctx.createBuffer(1, 1, 22050), s = AU.ctx.createBufferSource(); s.buffer = b; s.connect(AU.ctx.destination); s.start(0);
    return true;
  } catch (e) { return false; }
}
function chime(c, t0) { // trois notes claires et une reprise, proche de la sonnerie « Radar »
  [[0, 1568], [.15, 1319], [.3, 1568], [.6, 1568], [.75, 1319], [.9, 1568]].forEach(([d, f]) => {
    const o = c.createOscillator(), g = c.createGain(), o2 = c.createOscillator(), g2 = c.createGain();
    o.type = 'sine'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2;
    g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(.55, t0 + d + .012); g.gain.exponentialRampToValueAtTime(.0001, t0 + d + .42);
    g2.gain.setValueAtTime(0.0001, t0 + d); g2.gain.exponentialRampToValueAtTime(.12, t0 + d + .012); g2.gain.exponentialRampToValueAtTime(.0001, t0 + d + .25);
    o.connect(g); g.connect(c.destination); o2.connect(g2); g2.connect(c.destination);
    o.start(t0 + d); o.stop(t0 + d + .45); o2.start(t0 + d); o2.stop(t0 + d + .3);
  });
}
function ringStart() {
  if (AU.loop) return; AU.n = 0;
  const go = () => {
    const c = AU.ctx; if (c) { try { if (c.state !== 'running') c.resume(); chime(c, c.currentTime + .03); } catch (e) { } }
    try { navigator.vibrate && navigator.vibrate([350, 150, 350]); } catch (e) { }
    if (++AU.n > 200) ringStop(); // environ 5 min, l'alerte reste affichée
  };
  go(); AU.loop = setInterval(go, 1500);
}
function ringStop() { clearInterval(AU.loop); AU.loop = null; try { navigator.vibrate && navigator.vibrate(0); } catch (e) { } }
ACT.tmTest = () => { if (!audioUnlock()) return toast('Son indisponible dans ce navigateur.'); const c = AU.ctx; chime(c, c.currentTime + .05); toast('Sonnerie jouée. Rien entendu ? Monte le volume (boutons du côté).'); };

/* ---- écran allumé tant qu'un minuteur tourne (sinon l'iPhone met l'appli en pause) ---- */
let tmWake = null;
function tmWakeSync() {
  const on = TMR.some(t => t.end);
  try {
    if (on && !tmWake && navigator.wakeLock && document.visibilityState === 'visible') navigator.wakeLock.request('screen').then(w => { tmWake = w; w.addEventListener('release', () => { tmWake = null; }); }).catch(() => { });
    if (!on && tmWake) { tmWake.release(); tmWake = null; }
  } catch (e) { }
}

/* ---- démarrage, pause, arrêt ---- */
function tmStart(sec, label) {
  audioUnlock();
  TMR.push({ id: E.uid('tm'), label: (label || '').trim() || 'Minuteur', dur: sec * 1000, end: Date.now() + sec * 1000 }); tmSave();
  tmRender(); tmWakeSync(); tmTick();
}
ACT.tmPause = el => { const t = TMR.find(x => x.id === el.dataset.id); if (!t) return; audioUnlock(); if (t.end) { t.left = tmLeft(t); t.end = 0; } else { t.end = Date.now() + t.left; t.left = 0; } tmSave(); tmRender(); tmWakeSync(); };
ACT.tmPlus = el => { const t = TMR.find(x => x.id === el.dataset.id); if (!t) return; audioUnlock(); const add = Number(el.dataset.extra)||60000; if (t.end) t.end += add; else t.left += add; t.dur += add; tmSave(); tmRender(); };
ACT.tmCancel = el => { TMR = TMR.filter(x => x.id !== el.dataset.id); tmSave(); tmRender(); tmWakeSync(); };
ACT.tmStop = () => { // arrêter la sonnerie : retire les minuteurs terminés
  ringStop(); TMR = TMR.filter(t => !t.rang); tmSave(); const a = $('#tmalert'); if (a) a.remove(); document.title = TM_TITLE; tmRender(); tmWakeSync();
};
ACT.tmRepeat = el => { // relancer la même durée
  const t = TMR.find(x => x.id === el.dataset.id); ringStop(); if (t) { t.rang = 0; t.end = Date.now() + t.dur; t.left = 0; } tmSave();
  const a = $('#tmalert'); if (a) a.remove(); if (TMR.some(x => x.rang)) tmAlarm(); document.title = TM_TITLE; tmRender(); tmWakeSync();
};

/* ---- alerte de fin, plein écran ---- */
const TM_TITLE = document.title;
function tmAlarm() {
  const ended = TMR.filter(t => t.rang); if (!ended.length) return;
  let a = $('#tmalert'); if (!a) { a = document.createElement('div'); a.id = 'tmalert'; a.setAttribute('role', 'alertdialog'); a.setAttribute('aria-modal', 'true'); a.setAttribute('aria-labelledby', 'tmaT'); document.body.appendChild(a); }
  a.innerHTML = `<div class="tma"><div class="tmabell">${ico('clock')}</div><h2 id="tmaT">Minuteur terminé</h2>
   ${ended.map(t => `<div class="tmarow"><b>${esc(t.label)}</b><span class="muted sm">${fmtDur(Math.round(t.dur / 1000))} · fini à ${hhmm(t.rang)} · <span data-late="${t.rang}"></span></span><button class="lnk" data-act="tmRepeat" data-id="${t.id}">Relancer ${fmtDur(Math.round(t.dur / 1000))}</button></div>`).join('')}
   <button class="tmastop" data-act="tmStop" id="tmaStop">Arrêter</button></div>`;
  setTimeout(() => { const b = $('#tmaStop'); if (b) b.focus(); }, 50);
  ringStart();
}

/* ---- boucle d'affichage ---- */
let tmTimer = null;
function tmTick() {
  clearTimeout(tmTimer);
  let fired = false;
  for (const t of TMR) {
    const l = tmLeft(t);
    $$(`[data-tmt="${t.id}"]`).forEach(e => { e.textContent = fmtT(l); });
    $$(`[data-tmr="${t.id}"]`).forEach(e => { const C = +e.dataset.c; e.style.strokeDashoffset = String(C * (1 - l / t.dur)); });
    if (t.end && l <= 0 && !t.rang) { t.rang = t.end; t.end = 0; t.left = 0; fired = true; }
  }
  if (fired) { tmSave(); tmRender(); tmAlarm(); tmWakeSync(); }
  $$('[data-late]').forEach(x=>x.textContent='dépassé de '+fmtT(Math.max(0,Date.now()-Number(x.dataset.late))));
  if (TMR.some(t => t.rang)) document.title = (Math.floor(Date.now() / 1000) % 2 ? '⏰ ' : '') + 'Minuteur terminé';
  if (TMR.some(t => t.end) || TMR.some(t => t.rang)) tmTimer = setTimeout(tmTick, 250);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { tmTick(); tmWakeSync(); } });

/* ---- pastille flottante : visible partout, y compris en mode fabrication ---- */
const ring = (t, size, w) => { const r = (size - w) / 2, C = 2 * Math.PI * r, l = tmLeft(t); return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--fl)" stroke-width="${w}"/><circle data-tmr="${t.id}" data-c="${C}" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${t.end ? 'var(--go)' : 'var(--mu)'}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - l / t.dur)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`; };
function tmRender() {
  let d = $('#tmdock');
  const live = TMR.filter(t => !t.rang).sort((a, b) => tmLeft(a) - tmLeft(b));
  if (!live.length) { if (d && d.remove) d.remove(); } else {
    if (!d) { d = document.createElement('div'); d.id = 'tmdock'; document.body.appendChild(d); }
    const t = live[0];
    d.innerHTML = `<button class="tmpill ${t.end ? '' : 'paused'}" data-act="tmOpen" aria-label="Minuteurs en cours">${ring(t, 30, 4)}<span class="tmpl"><b data-tmt="${t.id}">${fmtT(tmLeft(t))}</b><small>${esc(t.label)}</small></span>${live.length > 1 ? `<span class="tmn">+${live.length - 1}</span>` : ''}</button>`;
  }
  const top = typeof SHEETS !== 'undefined' && SHEETS[SHEETS.length - 1];
  if (top && top.title === 'Minuteurs' && typeof refreshSheet === 'function') refreshSheet();
  tmTick();
}

/* ---- écran des minuteurs en cours ---- */
ACT.tmOpen = () => { if (typeof SHEETS !== 'undefined' && SHEETS.length && SHEETS[SHEETS.length - 1].title === 'Minuteurs') return; sheet('Minuteurs', () => {
  const live = TMR.filter(t => !t.rang);
  return `${live.map(t => `<div class="tmcard"><div class="tmbig">${ring(t, 230, 9)}<div class="tmin"><b data-tmt="${t.id}">${fmtT(tmLeft(t))}</b><span>${esc(t.label)}</span><small>${t.end ? ico('clock') + ' ' + hhmm(t.end) : 'en pause'}</small></div></div>
    <div class="btns">${[1,5].map(m=>`<button class="btn" data-act="tmPlus" data-extra="${60000*m}" data-id="${t.id}">+${m} min</button>`).join("")}</div><div class="tmbtns"><button class="tmrb grey" data-act="tmCancel" data-id="${t.id}">Annuler</button><button class="tmrb plus" data-act="tmPlus" data-extra="30000" data-id="${t.id}">+30 s</button><button class="tmrb ${t.end ? 'orange' : 'green'}" data-act="tmPause" data-id="${t.id}">${t.end ? 'Pause' : 'Reprendre'}</button></div></div>`).join('') || '<div class="empty">Aucun minuteur en cours.</div>'}
  <button class="btn w" style="margin-top:14px" data-act="tmNew">${ico('plus')} Nouveau minuteur</button>
  <p class="xs muted" style="margin:10px 0 0">Garde Graméo ouvert. ${tmWake&&!tmWake.released?'Maintien de l’écran actif.':'Écran susceptible de se verrouiller. Utilise aussi le minuteur de l’iPhone.'} Si tu verrouilles l’iPhone ou changes d’appli, il sonnera à ton retour dans Graméo.</p>`;
}); };

/* ---- réglage à molettes ---- */
const WH = 40; // hauteur d'une ligne de molette
function wheelHTML(k, max, unit, lab) { let h = ''; for (let i = 0; i <= max; i++) h += `<div class="tmit" data-v="${i}">${i}</div>`; return `<div class="tmwrap"><div class="tmcol" id="tmw${k}" tabindex="0" role="spinbutton" aria-label="${lab}" aria-valuemin="0" aria-valuemax="${max}">${h}</div><span class="tmu">${unit}</span></div>`; }
ACT.tmNew = el => {
  const ds = el && el.dataset || {}, s1 = +ds.s || 0, s2 = +ds.s2 || 0, preset = s1 || 0;
  const lab0 = ds.l || '';
  sheet('Nouveau minuteur', () => `${ds.raw ? `<div class="note g" style="margin-bottom:10px">Écrit dans la recette : « ${esc(ds.raw)} ». Réglé sur ${fmtDur(s1)}${s2 ? ` : vérifie la cuisson à ${fmtDur(s1)}, ou choisis ${fmtDur(s2)}` : ''}.</div>` : ''}
   <div class="tmpick"><div class="tmband" aria-hidden="true"></div>${wheelHTML('h', 167, 'h', 'Heures')}${wheelHTML('m', 59, 'min', 'Minutes')}${wheelHTML('s', 59, 's', 'Secondes')}</div>
   <div class="tmpre">${(s2 ? [s1, s2] : []).concat([60, 180, 300, 600, 900, 1200, 1800, 2700, 3600]).filter((v, i, a) => a.indexOf(v) === i).slice(0, 10).map(v => `<button class="chip" data-tmset="${v}">${fmtDur(v)}</button>`).join('')}</div>
   <label class="f"><span>Libellé</span><input class="i" id="tmL" value="${esc(lab0)}" placeholder="Minuteur"></label>
   <div class="tmbtns" style="margin-top:16px"><button class="tmrb grey" data-act="sclose">Annuler</button><button class="tmrb green" id="tmGo">Démarrer</button></div>
   <button class="lnk sm tmtest" data-act="tmTest">${ico('clock')} Écouter la sonnerie</button>`,
  { mount: b => {
    const cols = { h: $('#tmwh', b), m: $('#tmwm', b), s: $('#tmws', b) }, maxv = { h: 167, m: 59, s: 59 };
    const get = k => Math.max(0, Math.min(maxv[k], Math.round(cols[k].scrollTop / WH)));
    const total = () => get('h') * 3600 + get('m') * 60 + get('s');
    const go = $('#tmGo', b), upd = () => { go.disabled = !total(); for (const k in cols) { const v = get(k); cols[k].setAttribute('aria-valuenow', v); $$('.tmit', cols[k]).forEach(x => x.classList.toggle('on', +x.dataset.v === v)); } };
    const set = (sec, smooth) => { const v = { h: Math.floor(sec / 3600), m: Math.floor(sec % 3600 / 60), s: sec % 60 }; for (const k in cols) cols[k].scrollTo({ top: v[k] * WH, behavior: smooth ? 'smooth' : 'auto' }); setTimeout(upd, smooth ? 350 : 0); };
    for (const k in cols) {
      const c = cols[k]; let tm; c.addEventListener('scroll', () => { clearTimeout(tm); tm = setTimeout(upd, 90); }, { passive: true });
      c.addEventListener('click', e => { const it = e.target.closest('.tmit'); if (it) c.scrollTo({ top: +it.dataset.v * WH, behavior: 'smooth' }); });
      c.addEventListener('keydown', e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); c.scrollTo({ top: (get(k) + (e.key === 'ArrowUp' ? -1 : 1)) * WH, behavior: 'smooth' }); } });
    }
    $$('[data-tmset]', b).forEach(x => x.onclick = () => set(+x.dataset.tmset, true));
    requestAnimationFrame(() => set(preset || 600, false));
    go.onclick = () => { const sec = total(); if (!sec) return; tmStart(sec, val('tmL')); closeSheet(); toast('Minuteur lancé : ' + fmtDur(sec)); };
  } });
};
ACT.tmAdd = el => ACT.tmNew(el && +el.dataset.m ? { dataset: { s: String(+el.dataset.m * 60), l: el.dataset.l || '' } } : null); // ancien bouton

/* ---- reprise après rechargement ---- */
setTimeout(() => { tmRender(); if (TMR.some(t => t.rang)) tmAlarm(); tmWakeSync(); }, 0);
/* iOS n'active le son qu'après un geste : le premier appui dans l'appli le prépare */
document.addEventListener('pointerdown', () => { if (!AU.ctx || AU.ctx.state !== 'running') audioUnlock(); }, { capture: true, passive: true });
