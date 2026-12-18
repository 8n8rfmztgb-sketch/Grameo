import asyncio, subprocess, sys, time, json
sys.path.insert(0, '/home/claude/gramme2')
from playwright.async_api import async_playwright
from smoke6 import SRV, srv, MOCK
SRV['state']['u-theo'] = {'data': json.load(open('/tmp/theo_state23.json')), 'rev': 23, 'device': 'x', 'updated_at': 'x'}
async def main():
    s = subprocess.Popen([sys.executable,'-m','http.server','8778','-d','/tmp/site9'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    ok = True
    try:
        async with async_playwright() as p:
            br = await p.chromium.launch(args=['--no-sandbox']); ctx = await br.new_context(viewport={'width':390,'height':844})
            await ctx.expose_binding('srv', srv); await ctx.add_init_script(MOCK)
            pg = await ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
            await pg.goto('http://localhost:8778/index.html'); await pg.wait_for_timeout(700)
            await pg.click('#obAcc'); await pg.fill('#auE','theo@test.fr'); await pg.fill('#auP','motdepasse1'); await pg.click('#auGo')
            await pg.wait_for_function("S.projects.length===1", timeout=30000); await pg.wait_for_timeout(1500)
            for view in ["go('home')", "go('project', S.projects[0].id, 'planning')", "go('recipe', S.recipes.find(r=>r.steps.some(s=>/min/.test(s.t))).id)", "go('stocks')"]:
                await pg.evaluate(view); await pg.wait_for_timeout(300)
                await pg.reload(); await pg.wait_for_timeout(2000)
                t = await pg.inner_text('body')
                bad = 'Erreur d’affichage' in t or "Erreur d'affichage" in t
                print(('XX ' if bad else 'ok ') + 'relance sur ' + view.split("'")[1] + (' : ' + t[t.find('Erreur'):t.find('Erreur')+90] if bad else ''))
                ok = ok and not bad
            print('erreurs', errs)
    finally: s.terminate()
asyncio.run(main())
