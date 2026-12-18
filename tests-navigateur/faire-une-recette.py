import asyncio, subprocess, sys, time, json
sys.path.insert(0, '/home/claude/gramme2')
from playwright.async_api import async_playwright
from smoke6 import SRV, srv, MOCK
st = json.load(open('/tmp/theo_state8.json'))
SRV['state']['u-theo'] = {'data': st, 'rev': 8, 'device': 'iPhone', 'updated_at': 'x'}
log=[]; chk=lambda c,l: log.append(('ok  ' if c else 'XX  ')+l)
async def main():
    s = subprocess.Popen([sys.executable,'-m','http.server','8771','-d','/tmp/site9'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            br = await p.chromium.launch(args=['--no-sandbox']); ctx = await br.new_context(viewport={'width':390,'height':844})
            await ctx.expose_binding('srv', srv); await ctx.add_init_script(MOCK)
            pg = await ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
            await pg.goto('http://localhost:8771/index.html'); await pg.wait_for_timeout(700)
            await pg.click('#obAcc'); await pg.fill('#auE','theo@test.fr'); await pg.fill('#auP','motdepasse1'); await pg.click('#auGo')
            await pg.wait_for_function("S.recipes.length===51", timeout=30000); await pg.wait_for_timeout(1200)
            # 1. depuis la fiche : Faire cette recette
            await pg.evaluate("go('recipe', S.recipes.find(r=>r.name.startsWith('Chantier • Chiffre')).id)"); await pg.wait_for_timeout(300)
            await pg.click('[data-act=fabRecipe]'); await pg.wait_for_timeout(400)
            chk(await pg.locator('#fabv [data-act=fabSteps]').count()==1, 'Faire cette recette : écran « Préparer » (quantités, pesées)')
            # 2. mélanger avec le rectangle
            await pg.click('#fabv [data-act=fabChoose]'); await pg.wait_for_timeout(400)
            await pg.fill('#fchQ', 'rectangle'); await pg.wait_for_timeout(200)
            vis = await pg.eval_on_selector_all('.fchr', "els => els.filter(e=>e.style.display!=='none').map(e=>e.innerText.split('\\n')[0])")
            chk(len(vis)==1 and 'Rectangle' in vis[0], 'recherche dans le choix : ' + str(vis))
            await pg.check('.fchr:not([style*=none]) input'); await pg.click('#fchGo'); await pg.wait_for_timeout(500)
            R = await pg.evaluate("""() => ({ names: FAB.names, eggs: FAB.n.ing[S.ings.find(i=>i.name==='Œufs').id], creme: FAB.n.ing[S.ings.find(i=>i.name==='Crème liquide 35 %').id],
               steps: FAB.steps.map(g => [g.head, g.items.map(x=>x.part).join(''), g.blocks.map(b => b.who.join('') + ':' + b.text.slice(0,48))]) })""")

            chk(R['eggs']==15 and abs(R['creme']-1070)<1, f"quantités additionnées : œufs {R['eggs']} pièces, crème {R['creme']:.0f} ml")
            heads = [x[0] for x in R['steps']]
            chk(heads == ['La veille','Biscuit','Sirop facultatif','Croustillant','Le jour même','Montage','Ganache','Décor','Service'], 'étapes dans le bon ordre : ' + ' > '.join(heads))
            gan = R['steps'][6]; chk(gan[1]=='1', 'Ganache seulement pour le rectangle')
            bis = R['steps'][1][2]; chk(bis[0].startswith('0:Faire deux fois') and bis[1].startswith('1:Faire une seule') and bis[2].startswith('01:Monter 250 g'), 'Biscuit : différences par gâteau puis texte commun une seule fois')
            jm = R['steps'][4][2]; chk(len(jm)==1 and jm[0].startswith('01:'), 'Le jour même : identique, affiché une fois pour les 2')
            await pg.screenshot(path='/tmp/ck_prep.png', full_page=False)
            # 3. étapes une par une
            await pg.click('#fabv [data-act=fabSteps]'); await pg.wait_for_timeout(300)
            await pg.click('#fabv [data-act=fdone]'); await pg.wait_for_timeout(300)
            t = await pg.inner_text('#fabv .fstep'); await pg.evaluate("document.querySelector('#fabv .sec').scrollIntoView()"); await pg.screenshot(path='/tmp/ck_step.png')
            chk(t.startswith('Biscuit') and 'CHIFFRE 3' in t.upper() and 'RECTANGLE' in t.upper(), 'étape 2 « Biscuit » après validation de l’étape 1')
            # 4. reprise après rechargement
            await pg.reload(); await pg.wait_for_timeout(2500)
            await pg.evaluate("go('home')"); await pg.wait_for_timeout(300)
            chk(await pg.locator('[data-act=fabResume]').count()==1, 'accueil : bandeau « Fabrication en cours · Reprendre »')
            await pg.click('[data-act=fabResume]'); await pg.wait_for_timeout(400)
            t = await pg.inner_text('#fabv'); chk('Étape 2 sur 9' in t and 'faites : 1 sur 9' in t, 'reprise à l’étape 2, étape 1 cochée')
            for i in range(8): await pg.click('#fabv [data-act=fdone]'); await pg.wait_for_timeout(150)
            t = await pg.inner_text('#fabv'); chk('Toutes les étapes sont faites' in t, 'fin : toutes les étapes faites')
            # 5. validation : pas de stock -> correction proposée, validation provisoire des 2 recettes
            np0 = await pg.evaluate("S.productions.length")
            await pg.click('#fabv [data-act=fabOk]'); await pg.wait_for_timeout(500)
            sh = await pg.inner_text('#sheet'); chk('Avant de valider' in sh, 'stock vide : choix de correction avant d’enregistrer')
            np1 = await pg.evaluate("S.productions.length"); chk(np1==np0, 'rien déduit tant que ce n’est pas choisi')
            await pg.click('#sheet [data-act=fabProv]'); await pg.wait_for_timeout(600)
            r = await pg.evaluate("({n: S.productions.length, last: S.productions.slice(-2).map(p=>p.label+' '+p.status), saved: localStorage.getItem('grameo.fabrication')})")
            chk(r['n']==np0+2 and r['saved'] is None, 'validé provisoirement : 2 fabrications (' + ' / '.join(r['last']) + '), session effacée')
            await pg.evaluate('closeSheet()'); await pg.wait_for_timeout(400)
            # 6. recette seule, une étape
            await pg.evaluate("go('recipe', S.recipes.find(r=>r.name==='Croissant').id)"); await pg.wait_for_timeout(300)
            await pg.click('[data-act=fabRecipe]'); await pg.click('#fabv [data-act=fabSteps]'); await pg.wait_for_timeout(300)
            t = await pg.inner_text('#fabv .fstep'); chk('Température de base' in t, 'recette seule : étape 1 « Température de base »')
            await pg.click('#fabv [data-act=fabClose]'); await pg.wait_for_timeout(400)
            chk('Reprendre plus tard' in await pg.inner_text('#sheet'), 'quitter en cours : « Reprendre plus tard » ou « Abandonner »')
            await pg.click('#sheet [data-act=fabDrop]'); await pg.wait_for_timeout(300)
            chk(await pg.locator('#fabv').count()==0 and await pg.evaluate("localStorage.getItem('grameo.fabrication')") is None, 'abandon : fermé, rien gardé')
            chk(not errs, 'aucune erreur JavaScript ' + str(errs[:2]))
    finally: s.terminate()
asyncio.run(main()); print('\n'.join(log))
