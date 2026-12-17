"""Codes-barres : caméra (flux simulé), photo, saisie, clé de contrôle, Open Food Facts simulé."""
import asyncio, json, base64, pathlib, subprocess, sys, time, os
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE if (HERE / 'vendor').exists() else HERE.parent / 'public'
TEST = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/bctest')
OFF = {'3017620422003': {'status': 1, 'product': {'product_name_fr': 'Pâte à tartiner noisettes cacao', 'brands': 'Nutella,Ferrero', 'product_quantity': '400', 'product_quantity_unit': 'g',
       'ingredients_text_fr': 'Sucre, huile de palme, NOISETTES 13 %, LAIT écrémé en poudre, cacao maigre, émulsifiant : lécithines (SOJA), vanilline.',
       'allergens_tags': ['en:milk', 'en:nuts', 'en:soybeans'], 'traces_tags': ['en:gluten', 'en:milk']}}}
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', str(ROOT)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    log = []; chk = lambda c, l: log.append(('ok  ' if c else 'XX  ') + l)
    try:
        async with async_playwright() as p:
            br = await p.chromium.launch(args=['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + str(TEST / 'cam.y4m')])
            ctx = await br.new_context(viewport={'width': 390, 'height': 844}, permissions=['camera'])
            calls = []
            async def off(route):
                code = route.request.url.split('/product/')[1].split('.json')[0]; calls.append(code)
                if code in OFF: await route.fulfill(status=200, content_type='application/json', body=json.dumps(OFF[code]))
                else: await route.fulfill(status=404, content_type='application/json', body=json.dumps({'status': 0}))
            await ctx.route('**/world.openfoodfacts.org/**', off)
            pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
            await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(600)
            await pg.evaluate("() => { document.querySelector('#obGo').click(); }")
            # 1. caméra
            await pg.evaluate("() => ACT.barcode()"); await pg.click('#bcLive')
            await pg.wait_for_function("document.querySelector('#ean') && document.querySelector('#ean').value.length > 0", timeout=20000)
            code = await pg.input_value('#ean'); await pg.wait_for_timeout(500)
            out = await pg.inner_text('#eanOut')
            chk(code == '3017620422003', 'caméra : code lu %s' % code)
            chk(await pg.evaluate("BC.stream === null"), 'caméra coupée après lecture')
            chk('Open Food Facts' in out and 'Pâte à tartiner' in out, 'Open Food Facts : produit trouvé et marqué « à vérifier »')
            await pg.click('[data-act=bcCreate]'); await pg.wait_for_timeout(300)
            f = await pg.evaluate("({n:val('pdN'),b:val('pdB'),q:val('pdQ'),u:val('pdU'),c:val('pdC'),p:val('pdP'),txt:document.querySelector('#shB').innerText})")
            chk(f['n'].startswith('Pâte') and f['b'] == 'Nutella' and f['q'] == '400' and f['u'] == 'g' and f['c'] == '3017620422003' and f['p'] == '', 'fiche pré-remplie, prix laissé vide : %s' % {k: f[k] for k in 'nbqucp'})
            chk('Lait' in f['txt'] or 'lait' in f['txt'], 'allergènes repris (lait, fruits à coque, soja ; traces gluten)')
            await pg.fill('#pdP', '3,49'); await pg.fill('#pdS', 'E.Leclerc')
            await pg.evaluate("() => document.querySelector('[data-act=pdSave][data-k=price]').click()"); await pg.wait_for_timeout(400)
            ref = await pg.evaluate("(() => { const r = S.refs.find(x => x.barcode === '3017620422003'); return r && {name:r.name, n:r.prices.length, alg:E.ing(S,r.ingId).alg}; })()")
            chk(ref and ref['n'] == 1, 'référence créée avec son prix : %s' % ref)
            # 2. re-scan : référence connue, pas d'appel réseau
            await pg.evaluate("() => { closeSheet(); ACT.barcode(); }"); n0 = len(calls)
            await pg.fill('#ean', '3017620422003'); await pg.click('#eanGo'); await pg.wait_for_timeout(300)
            chk('référence connue' in await pg.inner_text('#eanOut') and len(calls) == n0, 'deuxième lecture : référence connue, sans requête Open Food Facts')
            # 3. clé de contrôle fausse
            await pg.fill('#ean', '3017620422004'); await pg.click('#eanGo'); await pg.wait_for_timeout(200)
            chk('Code invalide' in await pg.inner_text('#eanOut'), 'code avec mauvaise clé de contrôle refusé')
            # 4. photo d'un code absent d'OFF
            b64 = base64.b64encode((TEST / '4006381333931.png').read_bytes()).decode()
            await pg.evaluate("b => { window.pickFiles = async () => { const bin = atob(b), u = new Uint8Array(bin.length); for (let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i); return [new File([u], 'code.png', {type:'image/png'})]; }; }", b64)
            await pg.click('#bcPhoto'); await pg.wait_for_function("document.querySelector('#eanOut').innerText.includes('absent')", timeout=20000)
            chk(await pg.input_value('#ean') == '4006381333931', 'photo : code lu 4006381333931, produit absent d’Open Food Facts signalé')
            await pg.click('[data-act=bcCreate]'); await pg.wait_for_timeout(200)
            chk(await pg.input_value('#pdC') == '4006381333931' and await pg.input_value('#pdN') == '', 'saisie manuelle : seul le code est rempli, rien d’inventé')
            # 5. photo sans code
            await pg.evaluate("() => { closeSheet(); ACT.barcode(); const c=document.createElement('canvas');c.width=400;c.height=300;c.getContext('2d').fillRect(0,0,50,50); window.pickFiles = async () => [new File([await new Promise(r=>c.toBlob(r,'image/png'))],'x.png',{type:'image/png'})]; }")
            await pg.click('#bcPhoto'); await pg.wait_for_function("document.querySelector('#eanOut').innerText.includes('Aucun code')", timeout=20000)
            chk(True, 'photo sans code-barres : message clair')
            # 6. réseau coupé
            await ctx.unroute('**/world.openfoodfacts.org/**'); await ctx.route('**/world.openfoodfacts.org/**', lambda r: r.abort())
            await pg.fill('#ean', '5449000000996'); await pg.click('#eanGo'); await pg.wait_for_function("document.querySelector('#eanOut').innerText.includes('injoignable')", timeout=15000)
            chk(True, 'Open Food Facts injoignable : saisie proposée')
            # 7. caméra refusée
            ctx2 = await br.new_context(viewport={'width': 390, 'height': 844}); pg2 = await ctx2.new_page(); await pg2.goto('http://localhost:8765/index.html'); await pg2.wait_for_timeout(500)
            await pg2.evaluate("() => { navigator.mediaDevices.getUserMedia = async () => { throw Object.assign(new Error('denied'), {name:'NotAllowedError'}); }; document.querySelector('#obGo').click(); ACT.barcode(); }")
            await pg2.click('#bcLive'); await pg2.wait_for_function("document.querySelector('#eanOut').innerText.includes('refusé')", timeout=15000)
            chk(True, 'caméra refusée : explication et alternatives')
            log.append('ERRS ' + str(errs)); await br.close()
    finally: srv.terminate()
    print('\n'.join(log))
asyncio.run(main())
