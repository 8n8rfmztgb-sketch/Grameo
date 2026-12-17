import asyncio, json
from playwright.async_api import async_playwright
VIEWS=["go('home')","go('projects')","go('project',S.projects[0].id,'synth')","go('project',S.projects[0].id,'recettes')","go('project',S.projects[0].id,'courses')","go('project',S.projects[0].id,'planning')","go('project',S.projects[0].id,'couts')","go('project',S.projects[0].id,'devis')",
"go('recipes',null,'mes')","go('recipes',null,'livres')","go('recipes',null,'ia')","go('recipes');R.q='galette';render()","go('book',S.books[0].id)","go('recipe',S.recipes.find(r=>r.fromAI==='ai_fraisier').id)","go('recipe',S.recipes.find(r=>r.fromAI==='ai_number').id)",
"go('compare',S.recipes.filter(r=>/galette/i.test(r.name)).map(r=>'r:'+r.id).join(',')+',a:ai_galette')",
"go('stocks',null,'produits')","go('stocks',null,'lieux')","go('stocks',null,'preps')","go('stocks',null,'achats')","go('stocks',null,'comparer')","go('stocks',null,'materiel')","go('stocks',null,'carnet')","go('ing',S.ings[0].id)",
"go('courses')","go('calc',null,'quant')","go('calc',null,'prix')","go('calc',null,'energie')","go('calc',null,'boul')","go('calc',null,'tour')","go('calc',null,'choco')","go('calc',null,'conv')",
"go('settings')","go('assistant')","go('shop');ACT.demoScan({dataset:{k:'sucre'}})","go('market')","go('marketday',S.markets[0].id)","go('patterns')","go('stats',null,'tout')","go('prods')",
"go('home');ACT.quick()","closeSheet();ACT.newProject()","closeSheet();ACT.addRecipe()","closeSheet();ACT.buy({dataset:{}})","closeSheet();ACT.prod({dataset:{id:S.productions[0]&&S.productions[0].id}})",
"closeSheet();startFab({kind:'free',recipeId:S.recipes.find(r=>r.fromAI==='ai_fraisier').id,factor:1})","ACT.fabOk()","closeSheet();ACT.fabClose();go('quote',S.quotes[0]&&S.quotes[0].id)"]
JS_CHECK = r"""() => { const W = innerWidth, bad = []; for (const el of document.querySelectorAll('body *')) { const st = getComputedStyle(el); if (st.display==='none' || st.visibility==='hidden') continue; if (el.closest('.scroll,.hscroll,.seg,#sheet:not(.on),svg')) continue; const r = el.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1) && st.position!=='fixed' && !el.closest('#sheet:not(.on)')) bad.push((el.id?'#'+el.id:el.tagName.toLowerCase()+'.'+[...el.classList].join('.'))+' '+Math.round(r.left)+'→'+Math.round(r.right)+' «'+(el.textContent||'').trim().slice(0,30)+'»'); } return { sw: document.documentElement.scrollWidth, W, bad: bad.slice(0,4) }; }"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--no-sandbox'])
        for w in (320,375,390):
            pg=await b.new_page(viewport={'width':w,'height':760}); errs=[]
            pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
            await pg.goto(''+__import__('pathlib').Path(__file__).resolve().parent.parent.joinpath("public","index.html").as_uri()+''); await pg.wait_for_timeout(400)
            await pg.evaluate("document.querySelector('#obN').value='Théo';document.querySelector('#obEx').click();ACT.newQuote({dataset:{id:S.projects[0].id}})")
            await pg.wait_for_timeout(200)
            n=0
            for js in VIEWS:
                try: await pg.evaluate(js)
                except Exception as e: print(w,'ERR',js[:50],str(e)[:120]); continue
                await pg.wait_for_timeout(120)
                r=await pg.evaluate(JS_CHECK)
                if r['sw']>w or r['bad']: n+=1; print(w, js[:60], r)
            print(w,'px :',n,'écran(s) avec débordement', 'ERRS',errs[:3])
            await pg.close()
        await b.close()
asyncio.run(main())
