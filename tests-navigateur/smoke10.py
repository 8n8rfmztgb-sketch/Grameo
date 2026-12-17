import asyncio, base64, subprocess, sys, time, json
from playwright.async_api import async_playwright
st=open('/tmp/s9_state.json').read(); pdf=base64.b64encode(open('/tmp/scan.pdf','rb').read()).decode()
log=[]; chk=lambda c,l: log.append(('ok  ' if c else 'XX  ')+l)
async def main():
    s=subprocess.Popen([sys.executable,'-m','http.server','8769','-d','/tmp/site'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b=await p.chromium.launch(args=['--no-sandbox']); pg=await b.new_page(viewport={'width':390,'height':844}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
            await pg.goto('http://localhost:8769/index.html'); await pg.wait_for_timeout(500)
            await pg.evaluate("st => { S = JSON.parse(st); save(); if ($('#onb')) $('#onb').remove(); render(); }", st)
            # PDF
            await pg.evaluate("b => { window.pickRaw = async () => { const bin = atob(b), u = new Uint8Array(bin.length); for (let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i); return [new File([u],'scan.pdf',{type:'application/pdf'})]; }; photoSheet('recipe'); }", pdf)
            await pg.evaluate("() => ACT.phAdd()"); await pg.wait_for_function("PH.imgs.length >= 2", timeout=20000)
            info=await pg.evaluate("Promise.all(PH.imgs.map(async i => { const im = await loadImage(i.url); return [im.naturalWidth, im.naturalHeight]; }))")
            chk(len(info)==2 and all(w>500 for w,h in info), 'scan PDF de 2 pages → 2 images %s' % info)
            await pg.evaluate("() => closeSheet()")
            one=await pg.evaluate("async () => (await pickFiles('image/*')).length"); chk(one==1, 'choix d’une seule photo depuis un PDF : 1re page')
            # Voir la méthode
            await pg.evaluate("() => go('recipe', S.recipes.find(r => r.name === 'Torsade chocolat').id)"); await pg.wait_for_timeout(400)
            btn=await pg.query_selector("[data-act=seeMethod]:has-text('tour simple')"); txt=await btn.inner_text(); await btn.scroll_into_view_if_needed(); y0=await pg.evaluate('scrollY')
            await btn.click(); await pg.wait_for_timeout(500)
            sh=await pg.evaluate("({t: document.querySelector('#shT').textContent, n: document.querySelectorAll('#shB img').length})")
            chk('1 tour simple et 1 tour double' in txt and sh['t'].startswith('Tourage : 1 tour simple'), 'Torsade : « %s » ouvre la méthode (%d photos)' % (txt.strip(), sh['n']))
            await pg.click('#shB [data-act=sclose]'); await pg.wait_for_timeout(400)
            back=await pg.evaluate("({y: scrollY, f: document.activeElement && document.activeElement.dataset.act})")
            chk(abs(back['y']-y0)<3 and back['f']=='seeMethod', 'retour à la recette, même étape, focus sur le bouton')
            n=await pg.evaluate("() => { go('recipe', S.recipes.find(r => r.name === 'Pain au chocolat').id); return document.querySelectorAll('[data-act=seeMethod]').length; }")
            chk(n>=2, 'Pain au chocolat : boutons méthode (beurre de tourage, tourage) : %d' % n)
            # mode fabrication
            await pg.evaluate("() => { const r = S.recipes.find(r => r.name === 'Torsade chocolat'); startFab({ kind: 'free', recipeId: r.id, factor: 1 }); }"); await pg.wait_for_timeout(500)
            for _ in range(30):
                has=await pg.evaluate("!!document.querySelector('#fabv [data-act=seeMethod]')")
                if has: break
                ok=await pg.evaluate("(() => { const b = document.querySelector('#fabv [data-act=fstep][data-d=\"1\"]'); if (!b || b.disabled) return false; b.click(); return true; })()")
                if not ok: break
                await pg.wait_for_timeout(100)
            chk(has, 'mode fabrication : bouton « Voir la méthode » à l’étape de tourage')
            if has:
                await pg.click('#fabv [data-act=seeMethod]'); await pg.wait_for_timeout(400)
                vis=await pg.evaluate("getComputedStyle(document.querySelector('#sheet')).zIndex > getComputedStyle(document.querySelector('#fabv')).zIndex && document.querySelector('#sheet').classList.contains('on')")
                await pg.click('#shB [data-act=sclose]'); await pg.wait_for_timeout(300)
                still=await pg.evaluate("!!document.querySelector('#fabv') && !!FAB")
                chk(vis and still, 'la méthode s’ouvre par-dessus le mode fabrication, qui reste en cours')
            # retour arrière avec position
            await pg.evaluate("() => { if (FAB) ACT.fabClose && ACT.fabClose(); }"); await pg.wait_for_timeout(300)
            await pg.evaluate("() => { go('recipes','', 'livres'); }"); await pg.evaluate("() => go('recipe', S.recipes.find(r => r.name === 'Croissant aux amandes').id)"); await pg.evaluate("window.scrollTo(0, 600)"); await pg.wait_for_timeout(200)
            await pg.evaluate("() => go('recipe', S.recipes.find(r => r.name === 'Crème d’amande').id)"); await pg.wait_for_timeout(200); await pg.evaluate("() => back()"); await pg.wait_for_timeout(300)
            chk(abs(await pg.evaluate('scrollY') - 600) < 5, 'bouton retour : on revient à la même position dans la recette')
            # titre du livre
            t=await pg.evaluate("""async () => { const pack = await (await fetch('imports/grameo-viennoiseries-v1.json')).json(); const S0 = JSON.parse(JSON.stringify(S)); S.books[0].title = 'Le grand livre de la vienoiserie'; importCatalog(pack); const r = S.books[0].title; S = S0; return r; }""")
            chk(t == 'Le grand livre de la viennoiserie', 'titre du livre corrigé à l’import : %s' % t)
            log.append('ERRS '+str(errs)); await b.close()
    finally: s.terminate()
    print('\n'.join(log))
asyncio.run(main())
