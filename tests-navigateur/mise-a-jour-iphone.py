import asyncio, subprocess, sys, time, json
sys.path.insert(0, '/home/claude/gramme2')
from playwright.async_api import async_playwright
from smoke6 import SRV, srv, MOCK
SRV['state']['u-theo'] = {'data': json.load(open('/tmp/theo_state21.json')), 'rev': 21, 'device': 'iPhone', 'updated_at': 'x'}
log=[]; chk=lambda c,l: log.append(('ok  ' if c else 'XX  ')+l)
async def main():
    s = subprocess.Popen([sys.executable,'-m','http.server','8776','-d','/tmp/site10'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            br = await p.chromium.launch(args=['--no-sandbox']); ctx = await br.new_context(viewport={'width':390,'height':844})
            await ctx.expose_binding('srv', srv); await ctx.add_init_script(MOCK)
            pg = await ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
            navs=[]; pg.on('framenavigated', lambda f: navs.append(f.url) if f == pg.main_frame else None)
            # --- ancienne version (celle en ligne) ---
            await pg.goto('http://localhost:8776/old.html'); await pg.wait_for_timeout(700)
            await pg.click('#obAcc'); await pg.fill('#auE','theo@test.fr'); await pg.fill('#auP','motdepasse1'); await pg.click('#auGo')
            await pg.wait_for_function("S.recipes.length===51 && SY.status!=='syncing'", timeout=30000); await pg.wait_for_timeout(1500)
            await pg.evaluate("(async()=>{const c=document.createElement('canvas');c.width=60;c.height=40;c.getContext('2d').fillRect(0,0,30,20);const b=await new Promise(r=>c.toBlob(r,'image/png'));window.__h=await storeImage(b,'test');commit('photo',()=>{S.tools[0].notes='photo '+window.__h;},false);})()"); await pg.wait_for_timeout(800)
            await pg.evaluate("startFab({kind:'free',recipeId:S.recipes.find(r=>r.name.startsWith('Chantier • Chiffre')).id,factor:1});ACT.fabSteps();ACT.fdone();ACT.fabLater();")
            await pg.evaluate("tmStart(3600,'Repos test')"); await pg.wait_for_timeout(2500)
            before = await pg.evaluate("({n:S.recipes.length, tools:S.tools.length, h:window.__h, rev:SYM.rev, dirty:SYM.dirty, status:SY.status, sig:JSON.stringify(S).length})")
            log.append('    avant : ' + json.dumps(before))
            # --- nouvelle version, même appareil ---
            n0 = len(navs); await pg.goto('http://localhost:8776/new.html'); await pg.wait_for_timeout(4000)
            after = await pg.evaluate("(async()=>({key:KEY, legacy:LEGACY, owner:OWNER, n:S.recipes.length, tools:S.tools.length, rev:SYM.rev, status:SY.status, msg:SY.msg, sig:JSON.stringify(S).length, img:!!(await imgBlob(S.tools[0].notes.split(' ')[1]).catch(()=>null)), fab:!!fabSaved(), tm:TMR.length, home:(go('home'),document.body.innerText.includes('Fabrication en cours'))}))()")
            log.append('    après : ' + json.dumps(after))
            chk(after['key']=='grameo.v1' and after['legacy'] and after['owner']=='u-theo', 'même espace qu’avant (clés d’origine), aucune migration')
            chk(after['n']==before['n'] and after['tools']==before['tools'] and after['rev']==before['rev'], 'données identiques : %d recettes, %d matériels, version %s' % (after['n'], after['tools'], after['rev']))
            chk(after['img'], 'photo locale toujours lisible (pas de re-téléchargement)')
            chk(after['fab'] and after['home'], 'fabrication en cours retrouvée (« Reprendre » sur l’accueil)')
            chk(after['tm']==1 and await pg.locator('#tmdock').count()==1, 'minuteur en cours retrouvé')
            chk(after['status']=='idle', 'synchronisation à jour, pas de conflit (' + after['status'] + ' ' + after['msg'] + ')')
            chk(len(navs)-n0 == 1, 'aucun rechargement en boucle (%d chargement)' % (len(navs)-n0))
            # --- un autre compte sur le même appareil ---
            await pg.evaluate("localStorage.setItem('sb-rhxioidmeffcqzazsxlv-auth-token', JSON.stringify({user:{id:'u-autre'}}))")
            await pg.goto('http://localhost:8776/new.html'); await pg.wait_for_timeout(2500)
            o = await pg.evaluate("({key:KEY, n:S.recipes.length, legacy:localStorage.getItem('grameo.v1').length})")
            chk(o['key']=='grameo.v2.u-autre' and o['n']==0 and o['legacy']>1000, 'autre compte : espace vide séparé, tes données intactes à côté')
            # --- déconnecté ---
            await pg.evaluate("localStorage.removeItem('sb-rhxioidmeffcqzazsxlv-auth-token');localStorage.removeItem('mock.sess')")
            await pg.goto('http://localhost:8776/new.html'); await pg.wait_for_timeout(2000)
            t = await pg.evaluate("({key:KEY, n:S.recipes.length, home:(go('home'),document.body.innerText), onb:!!document.querySelector('#ob, .onboard, [data-onb]')})")
            chk(t['key']=='grameo.v2.local' and t['n']==0 and 'Tu es déconnecté' in t['home'], 'déconnecté : espace vide avec « Tu es déconnecté · Se connecter »')
            # --- reconnexion : retour à tes données ---
            print('\n'.join(log)); n1 = len(navs); await pg.evaluate('ACT.syncLogin()'); await pg.wait_for_timeout(500); await pg.fill('#auE','theo@test.fr'); await pg.fill('#auP','motdepasse1'); await pg.click('#auGo')
            await pg.wait_for_timeout(4500)
            r = await pg.evaluate("({key:KEY, n:S.recipes.length, status:SY.status})")
            chk(r['key']=='grameo.v1' and r['n']==51 and r['status']=='idle', 'reconnexion : un rechargement, puis tes données (%s, %d recettes)' % (r['key'], r['n']))
            chk(not errs, 'aucune erreur JavaScript ' + str(errs[:3]))
    finally: s.terminate()
asyncio.run(main()); print('\n'.join(log))
