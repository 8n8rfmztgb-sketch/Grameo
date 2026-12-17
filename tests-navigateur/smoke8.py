"""Lecture des photos (Gemini via le serveur, simulé) : recette, méthode, couverture, quota, sans compte."""
import asyncio, json, pathlib
from playwright.async_api import async_playwright
import smoke6
from smoke6 import SRV, srv, MOCK, URL
CROISSANT = {'kind': 'recette', 'name': 'Croissants', 'yield': {'qty': 25, 'unit': 'pièces', 'text': 'Pour 25 pièces'},
  'ingredients': [{'name': 'Farine T55', 'qty': 1000, 'unit': 'g', 'text': '1 kg de farine T55', 'group': 'Détrempe'},
                  {'name': 'Eau', 'qty': 260, 'unit': 'ml', 'text': '26 cl d’eau', 'group': 'Détrempe'},
                  {'name': 'Lait entier', 'qty': 260, 'unit': 'ml', 'text': '26 cl de lait', 'group': 'Détrempe'},
                  {'name': 'Sucre', 'qty': 120, 'unit': 'g', 'text': '120 g de sucre', 'group': 'Détrempe'},
                  {'name': 'Sel', 'qty': 20, 'unit': 'g', 'text': '20 g de sel', 'group': 'Détrempe'},
                  {'name': 'Levure fraîche', 'qty': 40, 'unit': 'g', 'text': '40 g de levure', 'group': 'Détrempe'},
                  {'name': 'Beurre de tourage', 'qty': 500, 'unit': 'g', 'text': '500 g de beurre de tourage', 'group': 'Tourage'},
                  {'name': 'Œufs', 'qty': None, 'unit': 'pc', 'text': 'œufs pour la dorure', 'group': 'Dorure'}],
  'steps': [{'t': 'Pétrir la détrempe', 'min': 8, 'page': 0, 'box': None}, {'t': 'Donner un tour double puis un tour simple', 'min': 0, 'page': 0, 'box': None}], 'temp': '180 °C', 'unsure': []}
METHODE = {'kind': 'methode', 'name': 'Le tourage', 'yield': {'qty': None, 'unit': None, 'text': None}, 'ingredients': [],
  'steps': [{'t': 'Étaler la détrempe en rectangle', 'min': 0, 'page': 0, 'box': None}, {'t': 'Enfermer le beurre et donner un tour double', 'min': 0, 'page': 0, 'box': None}, {'t': 'Repos 30 min au froid', 'min': 30, 'page': 0, 'box': None}], 'temp': None, 'unsure': []}
COVER = {'title': 'Pâtisserie !', 'subtitle': 'L’ultime référence', 'author': 'Christophe Felder', 'publisher': 'Éditions de La Martinière', 'year': '2010', 'unsure': []}
MODE = {'v': 'ok'}
def handler(a):
    if MODE['v'] == 'quota': return {'status': 429, 'body': {'ok': False, 'error': 'quota'}}
    data = {'recipe': CROISSANT if MODE['v'] == 'ok' else METHODE, 'cover': COVER}.get(a['task'])
    return {'status': 200, 'body': {'ok': True, 'model': 'gemini-flash-latest', 'data': data}}
SRV['fnhandler'] = handler
IMG = "async () => { const c=document.createElement('canvas');c.width=900;c.height=1200;const x=c.getContext('2d');x.fillStyle='#f4ead8';x.fillRect(0,0,900,1200);x.fillStyle='#333';x.font='40px serif';x.fillText('Croissants — pour 25 pièces',60,120);x.fillText('1 kg de farine T55',60,220); return await new Promise(r=>c.toBlob(r,'image/jpeg',.8)); }"
async def main():
    log = []; chk = lambda c, l: log.append(('ok  ' if c else 'XX  ') + l)
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--no-sandbox'])
        # sans compte : aucune démo, connexion proposée
        ctx0 = await br.new_context(viewport={'width': 390, 'height': 844}); await ctx0.expose_binding('srv', srv); await ctx0.add_init_script(MOCK)
        p0 = await ctx0.new_page(); await p0.goto(URL); await p0.wait_for_timeout(600)
        await p0.evaluate("() => { document.querySelector('#obGo').click(); photoSheet('recipe'); }"); t0 = await p0.inner_text('#shB')
        chk('simulé' not in t0.lower() and 'Démo' not in t0 and 'Se connecter' in t0 and 'Remplir moi-même' in t0, 'sans compte : pas d’exemple simulé, « Se connecter » et « Remplir moi-même » proposés')
        await p0.click('[data-act=phManual]'); await p0.wait_for_timeout(200)
        chk(await p0.input_value('#riN') == '' and await p0.evaluate("PH.res.ingredients.length") == 0, 'remplir soi-même : fiche vide, rien d’inventé')
        # connecté
        ctx = await br.new_context(viewport={'width': 390, 'height': 844}); await ctx.expose_binding('srv', srv); await ctx.add_init_script(MOCK)
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        await pg.goto(URL); await pg.wait_for_timeout(600)
        await pg.click('#obAcc'); await pg.fill('#auE', 'theo@test.fr'); await pg.fill('#auP', 'motdepasse1'); await pg.click('#auGo'); await pg.wait_for_timeout(1500)
        await pg.evaluate(f"async () => {{ photoSheet('recipe'); const b = await ({IMG})(); PH.imgs.push({{ blob: b, url: URL.createObjectURL(b) }}); refreshSheet(); }}")
        t = await pg.inner_text('#shB'); chk('Gemini' in t and 'Lire 1 photo' in t, 'connecté : lecture Gemini proposée')
        await pg.click('[data-act=phAnalyze]'); await pg.wait_for_function("document.querySelector('#riN')", timeout=10000)
        call = SRV['fncalls'][-1]; chk(call['task'] == 'recipe' and call['mime'] == 'image/jpeg', 'photo compressée en JPEG et envoyée au serveur (tâche recette)')
        r = await pg.evaluate("({n:val('riN'),p:val('riP'),pu:val('riPu'),q0:val('riQ0'),u0:val('riU0'),k:val('riK'),txt:document.querySelector('#shB').innerText})")
        chk(r['n'] == 'Croissants' and r['p'] == '25' and r['pu'] == 'pièces', 'nom et rendement lus : %s, %s %s' % (r['n'], r['p'], r['pu']))
        chk(r['q0'] == '1000' and r['u0'] == 'g' and 'Farine T55' in r['txt'] and '1 kg de farine T55' in r['txt'], 'farine T55 : 1000 g, ligne imprimée affichée')
        chk('Quantité illisible' in r['txt'], 'ligne sans quantité (dorure) signalée, pas de valeur inventée')
        await pg.evaluate("() => document.querySelector('[data-act=riSave]').click()"); await pg.wait_for_timeout(300)
        chk('Quantité manquante' in await pg.inner_text('#toastT'), 'enregistrement bloqué tant qu’une quantité manque')
        await pg.evaluate("() => { const i = PH.res.ingredients.findIndex(x => x.qty == null); document.querySelector('[data-act=riDel][data-i=\"'+i+'\"]').click(); }"); await pg.wait_for_timeout(200)
        chk(await pg.input_value('#riP') == '25', 'modifications gardées après retrait d’une ligne')
        await pg.evaluate("() => document.querySelector('[data-act=riSave]').click()"); await pg.wait_for_timeout(800)
        rec = await pg.evaluate("(() => { const r = S.recipes.find(x => x.name === 'Croissants'); return r && {pu:r.pu,por:r.portions,n:r.lines.length,far:E.ing(S,r.lines[0].id).name,q:r.lines[0].qty,y:r.yield,temp:r.temp,head:document.querySelector('main').innerText.slice(0,600)}; })()")
        chk(rec and rec['pu'] == 'pièces' and rec['por'] == 25 and rec['n'] == 7 and rec['q'] == 1000, 'recette créée : 25 pièces, 7 ingrédients, farine 1000 g (%s)' % (rec and rec['far']))
        chk(rec and '25 pièces' in rec['head'] and 'parts' not in rec['head'], 'fiche affichée en pièces, jamais en parts')
        # méthode de travail
        MODE['v'] = 'methode'
        await pg.evaluate(f"async () => {{ photoSheet('recipe'); const b = await ({IMG})(); PH.imgs.push({{ blob: b, url: URL.createObjectURL(b) }}); refreshSheet(); }}")
        await pg.click('[data-act=phAnalyze]'); await pg.wait_for_function("document.querySelector('#riK')", timeout=10000)
        chk(await pg.input_value('#riK') == 'methode' and await pg.evaluate("document.querySelector('#riRec').hidden"), 'méthode de travail reconnue (pas de liste d’ingrédients)')
        await pg.evaluate("() => document.querySelector('[data-act=riSave]').click()"); await pg.wait_for_timeout(800)
        m = await pg.evaluate("(() => { const r = S.recipes.find(x => x.name === 'Le tourage'); return r && {k:r.kind,cat:r.cat,st:r.steps.length,lines:r.lines.length}; })()")
        chk(m and m['k'] == 'methode' and m['st'] == 3 and m['lines'] == 0, 'méthode enregistrée à part (%s)' % m)
        await pg.evaluate("() => ACT.newProject && ACT.newProject()"); await pg.wait_for_timeout(300)
        chk('Le tourage' not in await pg.inner_text('#shB') and 'Croissants' in await pg.inner_text('#shB'), 'méthode absente du choix de recettes d’un projet')
        await pg.evaluate("() => closeSheet()")
        # quota
        MODE['v'] = 'quota'
        await pg.evaluate(f"async () => {{ photoSheet('recipe'); const b = await ({IMG})(); PH.imgs.push({{ blob: b, url: URL.createObjectURL(b) }}); refreshSheet(); }}")
        await pg.click('[data-act=phAnalyze]'); await pg.wait_for_function("!PH.busy", timeout=10000); t = await pg.inner_text('#shB')
        chk('Limite gratuite' in t and not await pg.evaluate("!!PH.res"), 'quota gratuit dépassé : message clair, aucune donnée remplie')
        await pg.evaluate("() => closeSheet()")
        # couverture
        MODE['v'] = 'ok'
        await pg.evaluate(f"async () => {{ ACT.newBook(); const b = await ({IMG})(); window.pickFiles = async () => [new File([b],'c.jpg',{{type:'image/jpeg'}})]; }}")
        await pg.click('#bkC'); await pg.wait_for_function("document.querySelector('#bkRead') && document.querySelector('#bkRead').innerText.includes('Lu sur')", timeout=10000)
        bk = await pg.evaluate("({t:val('bkT'),a:val('bkA'),e:val('bkE'),y:val('bkY')})")
        chk(bk['t'].startswith('Pâtisserie') and bk['a'] == 'Christophe Felder' and bk['e'].startswith('Éditions') and bk['y'] == '2010', 'couverture lue : %s' % bk)
        log.append('ERRS ' + str(errs)); await br.close()
    print('\n'.join(log))
asyncio.run(main())
