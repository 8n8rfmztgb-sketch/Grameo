import asyncio, subprocess, sys, time, json
sys.path.insert(0, '/home/claude/gramme2')
from playwright.async_api import async_playwright
from smoke6 import SRV, srv, MOCK
st = json.load(open('/tmp/theo_state8.json'))
SRV['state']['u-theo'] = {'data': st, 'rev': 8, 'device': 'iPhone', 'updated_at': 'x'}
log=[]; chk=lambda c,l: log.append(('ok  ' if c else 'XX  ')+l)
AUDIO = """(() => { window.__osc = 0; const C = window.AudioContext; const o = C.prototype.createOscillator; C.prototype.createOscillator = function(){ window.__osc++; return o.call(this); }; })();"""
async def main():
    s = subprocess.Popen([sys.executable,'-m','http.server','8770','-d','/tmp/site9'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            br = await p.chromium.launch(args=['--no-sandbox']); ctx = await br.new_context(viewport={'width':390,'height':844}, has_touch=True)
            await ctx.expose_binding('srv', srv); await ctx.add_init_script(MOCK); await ctx.add_init_script(AUDIO)
            pg = await ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
            await pg.goto('http://localhost:8770/index.html'); await pg.wait_for_timeout(700)
            await pg.click('#obAcc'); await pg.fill('#auE','theo@test.fr'); await pg.fill('#auP','motdepasse1'); await pg.click('#auGo')
            await pg.wait_for_function("S.recipes.length===51", timeout=30000); await pg.wait_for_timeout(1200)
            await pg.evaluate("go('recipe', S.recipes.find(r=>r.name.startsWith('Chantier • Chiffre')).id)"); await pg.wait_for_timeout(300)
            chips = await pg.eval_on_selector_all('.tmchip', 'els => els.map(e => e.textContent.trim())')
            chk('12 h' in chips and '8 min à 10 min' in chips and '12 min à 15 min' in chips and '20 min' in chips, 'boutons lus dans les étapes : ' + ', '.join(chips))
            await pg.screenshot(path='/tmp/tm_steps.png', clip={'x':0,'y':0,'width':390,'height':844}) if False else None
            el = pg.locator('.tmchip', has_text='12 min à 15 min').first; await el.scroll_into_view_if_needed(); await pg.screenshot(path='/tmp/tm_steps.png')
            await el.click(); await pg.wait_for_timeout(500)
            v = await pg.evaluate("['h','m','s'].map(k=>document.querySelector('#tmw'+k).getAttribute('aria-valuenow'))")
            note = await pg.inner_text('#sheet')
            chk(v == ['0','12','0'], 'molettes déjà réglées sur 12 min ' + str(v))
            chk('Écrit dans la recette' in note and '15 min' in note, 'rappel du texte et choix 15 min proposés')
            await pg.screenshot(path='/tmp/tm_pick.png')
            # molette : défilement tactile vers 34 min
            await pg.evaluate("document.querySelector('#tmwm').scrollTo({top: 34*40})"); await pg.wait_for_timeout(400)
            v = await pg.evaluate("document.querySelector('#tmwm').getAttribute('aria-valuenow')")
            chk(v == '34', 'molette des minutes tournée sur 34')
            await pg.click('#tmGo'); await pg.wait_for_timeout(1300)
            pill = await pg.inner_text('#tmdock')
            chk('33:5' in pill or '34:00' in pill, 'pastille visible : ' + pill.replace('\n',' | '))
            # pause / +1 min / reprise
            await pg.click('#tmdock .tmpill'); await pg.wait_for_timeout(400); await pg.screenshot(path='/tmp/tm_run.png')
            await pg.click('#sheet [data-act=tmPause]'); await pg.wait_for_timeout(1500)
            a = await pg.inner_text('#sheet .tmin b'); await pg.wait_for_timeout(1200); b = await pg.inner_text('#sheet .tmin b')
            chk(a == b, 'pause : le temps ne bouge plus (' + a + ')')
            await pg.click('#sheet [data-act=tmPlus]'); await pg.wait_for_timeout(300); c = await pg.inner_text('#sheet .tmin b')
            chk(c.startswith('34:') or c.startswith('35:'), '+1 min : ' + c)
            await pg.click('#sheet [data-act=tmPause]'); await pg.wait_for_timeout(1300); d2 = await pg.inner_text('#sheet .tmin b')
            chk(d2 != c, 'reprise : le compte repart (' + d2 + ')')
            # rechargement : le minuteur continue
            await pg.reload(); await pg.wait_for_timeout(2000)
            chk(await pg.locator('#tmdock .tmpill').count() == 1, 'après rechargement, le minuteur tourne toujours')
            # minuteur court jusqu'à la sonnerie
            await pg.evaluate("ACT.tmNew()"); await pg.wait_for_timeout(400)
            await pg.evaluate("document.querySelector('#tmwh').scrollTo({top:0});document.querySelector('#tmwm').scrollTo({top:0});document.querySelector('#tmws').scrollTo({top:3*40})"); await pg.wait_for_timeout(400)
            await pg.fill('#tmL', 'Test sonnerie'); await pg.click('#tmGo')
            await pg.wait_for_selector('#tmalert', timeout=8000); await pg.wait_for_timeout(1700)
            st_ = await pg.evaluate("({osc: window.__osc, loop: !!AU.loop, ctx: AU.ctx && AU.ctx.state, txt: document.querySelector('#tmalert').innerText, title: document.title})")
            chk(st_['osc'] >= 12 and st_['loop'] and st_['ctx'] == 'running', f"sonnerie : {st_['osc']} notes jouées, contexte audio {st_['ctx']}, en boucle")
            chk('Test sonnerie' in st_['txt'] and 'Arrêter' in st_['txt'], 'alerte plein écran avec le libellé et « Arrêter »')
            await pg.screenshot(path='/tmp/tm_alert.png')
            n1 = st_['osc']; await pg.click('#tmaStop'); await pg.wait_for_timeout(2000)
            st2 = await pg.evaluate("({osc: window.__osc, loop: !!AU.loop, alert: !!document.querySelector('#tmalert'), n: TMR.length})")
            chk(not st2['loop'] and not st2['alert'] and st2['osc'] == n1 and st2['n'] == 1, 'Arrêter : son coupé, alerte fermée, l’autre minuteur continue')
            # mode fabrication : boutons d'étape et pastille au-dessus
            await pg.evaluate("startFab({kind:'free', recipeId: S.recipes.find(r=>r.name.startsWith('Chantier • Rect')).id, factor:1})"); await pg.wait_for_timeout(400)
            await pg.evaluate("FAB.phase='steps';FAB.step=1;renderFab()"); await pg.wait_for_timeout(300)
            fchips = await pg.eval_on_selector_all('#fabv .tmchip', 'els => els.map(e => e.textContent.trim())')
            top = await pg.evaluate("(() => { const r = document.querySelector('#tmdock .tmpill').getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2); return !!(e && e.closest('#tmdock')); })()")
            chk('8 min à 10 min' in fchips and top, 'mode fabrication : ' + ', '.join(fchips) + ' · pastille cliquable par-dessus')
            await pg.screenshot(path='/tmp/tm_fab.png')
            chk(not errs, 'aucune erreur JavaScript ' + str(errs[:2]))
    finally: s.terminate()
asyncio.run(main()); print('\n'.join(log))
