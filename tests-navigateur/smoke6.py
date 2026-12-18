import json
"""Synchronisation Supabase : serveur simulé (mêmes règles que la base réelle : révision, historique, dossier photo par utilisateur)."""
import asyncio, json, base64, time, pathlib
from playwright.async_api import async_playwright
URL = pathlib.Path(__file__).resolve().parent.parent.joinpath('public','index.html').as_uri()
SRV = {'state': {}, 'hist': [], 'files': {}}
def srv(source, op, a):
    a = json.loads(a); st = SRV['state']
    if op == 'save':
        uid, cur = a['uid'], st.get(a['uid'])
        if a['base'] == 0:
            if cur: return json.dumps({'ok': False, 'rev': cur['rev'], 'updated_at': cur['updated_at']})
            st[uid] = {'data': a['data'], 'rev': 1, 'device': a['device'], 'updated_at': time.strftime('%Y-%m-%dT%H:%M:%SZ')}
        else:
            if not cur or cur['rev'] != a['base']: return json.dumps({'ok': False, 'rev': cur and cur['rev'], 'updated_at': cur and cur['updated_at']})
            SRV['hist'].append({'id': len(SRV['hist']) + 1, 'uid': uid, 'rev': cur['rev'], 'data': cur['data'], 'device': cur['device'], 'saved_at': cur['updated_at']})
            st[uid] = {'data': a['data'], 'rev': cur['rev'] + 1, 'device': a['device'], 'updated_at': time.strftime('%Y-%m-%dT%H:%M:%SZ')}
        return json.dumps({'ok': True, 'rev': st[uid]['rev'], 'updated_at': st[uid]['updated_at']})
    if op == 'fn':
        SRV.setdefault('fncalls', []).append(a); h = SRV.get('fnhandler')
        return json.dumps(h(a) if h else {'status': 503, 'body': {'ok': False, 'error': 'no_key'}})
    if op == 'get': return json.dumps(st.get(a['uid']))
    if op == 'hist': return json.dumps([{k: h[k] for k in ('id', 'rev', 'device', 'saved_at')} for h in reversed(SRV['hist']) if h['uid'] == a['uid']])
    if op == 'histGet': return json.dumps(next(({'data': h['data']} for h in SRV['hist'] if h['id'] == a['id'] and h['uid'] == a['uid']), None))
    if op == 'up':
        if not a['path'].startswith(a['uid'] + '/'): return json.dumps({'error': 'RLS'})
        SRV['files'][a['path']] = a; return json.dumps({'error': None})
    if op == 'down':
        if not a['path'].startswith(a['uid'] + '/') or a['path'] not in SRV['files']: return json.dumps({'error': 'not found'})
        return json.dumps(SRV['files'][a['path']])
MOCK = r"""
(() => {
 const call = async (op, a) => { if (!navigator.onLine) throw new TypeError('Failed to fetch'); return JSON.parse(await window.srv(op, JSON.stringify(a))); };
 const USER = { id: 'u-theo', email: 'theo@test.fr' };
 const sess = () => localStorage.getItem('mock.sess') ? { user: USER } : null;
 let cbs = [];
 const b64 = async b => { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
 window.supabase = { createClient: () => ({
  auth: {
   onAuthStateChange: cb => { cbs.push(cb); setTimeout(() => cb('INITIAL_SESSION', sess()), 0); return { data: { subscription: { unsubscribe() {} } } }; },
   getSession: async () => ({ data: { session: sess() } }),
   signInWithPassword: async ({ email, password }) => { if (password !== 'motdepasse1') return { error: { message: 'Invalid login credentials' } }; localStorage.setItem('mock.sess', '1'); localStorage.setItem('sb-rhxioidmeffcqzazsxlv-auth-token', JSON.stringify({ user: USER })); cbs.forEach(c => c('SIGNED_IN', sess())); return { data: { session: sess() }, error: null }; },
   signUp: async () => { localStorage.setItem('mock.sess', '1'); localStorage.setItem('sb-rhxioidmeffcqzazsxlv-auth-token', JSON.stringify({ user: USER })); cbs.forEach(c => c('SIGNED_IN', sess())); return { data: { session: sess() }, error: null }; },
   signOut: async () => { localStorage.removeItem('mock.sess'); localStorage.removeItem('sb-rhxioidmeffcqzazsxlv-auth-token'); cbs.forEach(c => c('SIGNED_OUT', null)); return { error: null }; },
   resetPasswordForEmail: async () => ({ error: null }), updateUser: async () => ({ error: null }) },
  rpc: async (fn, p) => { try { const r = await call('save', { uid: USER.id, data: p.p_data, base: p.p_base, device: p.p_device }); return { data: [r], error: null }; } catch (e) { return { data: null, error: e }; } },
  from: t => { const q = { _t: t, _id: null, select() { return q; }, eq() { return q; }, order() { return q; }, limit() { return q.then ? q : q; },
     maybeSingle: async () => { try { if (t === 'grameo_state') return { data: await call('get', { uid: USER.id }), error: null }; return { data: await call('histGet', { uid: USER.id, id: q._id }), error: null }; } catch (e) { return { data: null, error: e }; } },
     then: (res, rej) => call('hist', { uid: USER.id }).then(d => res({ data: d, error: null }), e => res({ data: null, error: e })) };
   q.eq = (k, v) => { if (k === 'id') q._id = v; return q; }; return q; },
  functions: { invoke: async (name, { body }) => { if (!navigator.onLine) return { data: null, error: new TypeError('Failed to fetch') }; const r = JSON.parse(await window.srv('fn', JSON.stringify({ name, task: body.task, n: (body.images || []).length, mime: body.images && body.images[0] && body.images[0].mime, contents: body.contents, tools: (body.tools || []).map(t => t.name) }))); if (r.status !== 200) return { data: null, error: { message: 'Edge Function returned a non-2xx status code', context: { json: async () => r.body } } }; return { data: r.body, error: null }; } },
  storage: { from: () => ({
   upload: async (path, blob, o) => { try { const r = await call('up', { uid: USER.id, path, b64: await b64(blob), type: o.contentType }); return { error: r.error }; } catch (e) { return { error: e }; } },
   download: async path => { try { const r = await call('down', { uid: USER.id, path }); if (r.error) return { data: null, error: r.error }; const bin = atob(r.b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return { data: new Blob([u], { type: r.type }), error: null }; } catch (e) { return { data: null, error: e }; } } }) } }) };
})();"""
async def dev(br, log, name):
    ctx = await br.new_context(viewport={'width': 390, 'height': 844}); await ctx.expose_binding('srv', srv); await ctx.add_init_script(MOCK)
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(name + ': ' + str(e)[:200]))
    await pg.goto(URL); await pg.wait_for_timeout(700); return ctx, pg, errs
def chk(log, cond, label):
    log.append(('ok  ' if cond else 'XX  ') + label)
async def main():
    log = []
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--no-sandbox'])
        A, pa, ea = await dev(br, log, 'A')
        await pa.evaluate("""async () => { document.querySelector('#obEx').click(); await new Promise(r=>setTimeout(r,300));
          const c=document.createElement('canvas');c.width=800;c.height=600;const x=c.getContext('2d');x.fillStyle='#b07040';x.fillRect(0,0,800,600);x.fillStyle='#fff';x.fillRect(50,50,200,90);
          const b=await new Promise(r=>c.toBlob(r,'image/png')); const h=await storeImage(b,'recette'); S.recipes[0].photo=h; save(); window.H=h; }""")
        await pa.evaluate("() => { go('settings'); ACT.syncLogin(); }"); await pa.fill('#auE', 'theo@test.fr'); await pa.fill('#auP', 'faux'); await pa.click('#auGo'); await pa.wait_for_timeout(200)
        chk(log, 'incorrect' in await pa.inner_text('#auMsg'), 'mauvais mot de passe refusé avec message')
        await pa.fill('#auP', 'motdepasse1'); await pa.click('#auGo'); await pa.wait_for_timeout(2500)
        s = SRV['state'].get('u-theo'); chk(log, s and s['rev'] == 1 and len(s['data']['recipes']) > 0, 'A : premier envoi (rev 1, %s recettes)' % (s and len(s['data']['recipes'])))
        chk(log, len(SRV['files']) >= 1, 'A : photo envoyée dans le dossier de l’utilisateur (%d)' % len(SRV['files']))
        chk(log, await pa.evaluate("SY.status") == 'idle', 'A : statut « À jour »')
        await pa.evaluate("() => commit('test', () => { S.recipes[0].name = 'Version A1'; })"); await pa.wait_for_timeout(3500)
        chk(log, SRV['state']['u-theo']['rev'] == 2 and SRV['hist'], 'A : modification envoyée automatiquement (rev 2, version 1 en historique)')
        B, pb, eb = await dev(br, log, 'B')
        chk(log, await pb.is_visible('#obAcc'), 'B : écran d’accueil propose « J’ai déjà un compte »')
        await pb.click('#obAcc'); await pb.fill('#auE', 'theo@test.fr'); await pb.fill('#auP', 'motdepasse1'); await pb.click('#auGo'); await pb.wait_for_timeout(2500)
        rb = await pb.evaluate("({n:S.recipes.length,name:S.recipes[0].name,st:SY.status,ph:null})")
        h = await pa.evaluate("window.H"); okimg = await pb.evaluate("async h => { const b = await idbGet('m:'+h); return !!b && await hashBlob(b) === h; }", h)
        chk(log, rb['name'] == 'Version A1' and rb['st'] == 'idle', 'B : données du compte récupérées (%s)' % rb)
        chk(log, okimg, 'B : photo téléchargée et empreinte vérifiée')
        # conflit : B hors ligne modifie, A modifie, B revient
        await B.set_offline(True); await pb.evaluate("() => commit('t', () => { S.recipes[0].name = 'Version B hors ligne'; })"); await pb.wait_for_timeout(3000)
        chk(log, await pb.evaluate("SY.status") == 'offline' and await pb.evaluate("SYM.dirty"), 'B hors ligne : modification gardée, statut hors connexion')
        await pa.evaluate("() => commit('t', () => { S.recipes[0].name = 'Version A2'; })"); await pa.wait_for_timeout(3500)
        await B.set_offline(False); await pb.wait_for_timeout(2500)
        st = await pb.evaluate("SY.status"); title = await pb.evaluate("document.querySelector('#shT').textContent")
        chk(log, st == 'conflict' and 'Deux versions' in title, 'B retour réseau : conflit détecté, rien écrasé (serveur : %s)' % SRV['state']['u-theo']['data']['recipes'][0]['name'])
        await pb.click('#cfLocal'); await pb.wait_for_timeout(1500)
        chk(log, SRV['state']['u-theo']['data']['recipes'][0]['name'] == 'Version B hors ligne' and any(hh['data']['recipes'][0]['name'] == 'Version A2' for hh in SRV['hist']), 'B garde sa version ; celle de A reste dans l’historique')
        await pa.evaluate("() => syncPull('retour')"); await pa.wait_for_timeout(1500)
        chk(log, await pa.evaluate("S.recipes[0].name") == 'Version B hors ligne', 'A reçoit la version de B au retour sur l’app')
        await pa.evaluate("() => ACT.syncHistory()"); await pa.wait_for_timeout(300)
        n = await pa.evaluate("document.querySelectorAll('[data-act=syncRestore]').length"); chk(log, n >= 3, 'historique : %d versions précédentes' % n)
        await pa.evaluate("() => document.querySelector('[data-act=syncRestore]').click()"); await pa.click('#askOk'); await pa.wait_for_timeout(3500)
        chk(log, SRV['state']['u-theo']['data']['recipes'][0]['name'] == 'Version A2', 'restauration d’une version renvoyée en ligne')
        # photo corrompue sur un nouvel appareil
        for k in SRV['files']: SRV['files'][k]['b64'] = base64.b64encode(b'pas une image').decode()
        C, pc, ec = await dev(br, log, 'C'); await pc.click('#obAcc'); await pc.fill('#auE', 'theo@test.fr'); await pc.fill('#auP', 'motdepasse1'); await pc.click('#auGo'); await pc.wait_for_timeout(2500)
        stc, msg = await pc.evaluate("[SY.status, SY.msg]"); chk(log, stc == 'error' and 'photo' in msg, 'C : photo altérée détectée et signalée (%s)' % msg)
        await pc.evaluate("() => go('settings')"); chk(log, 'Erreur de synchronisation' in await pc.inner_text('#syncLine'), 'C : erreur visible dans Réglages')
        # déconnexion
        await pa.evaluate("() => { go('settings'); ACT.syncLogout(); }"); await pa.click('#askOk'); await pa.wait_for_timeout(2500)
        r = await pa.evaluate("({key: KEY, n: S.recipes.length, kept: JSON.parse(localStorage.getItem('grameo.v1') || '{}').recipes?.length || 0})")
        chk(log, r['key'] == 'grameo.v2.local' and r['n'] == 0 and r['kept'] > 0, 'déconnexion : données masquées mais conservées sur l’appareil (%s)' % json.dumps(r))
        log.append('ERRS ' + str(ea + eb + ec)); await br.close()
    print('\n'.join(log))
if __name__ == '__main__': asyncio.run(main())
