import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--no-sandbox'])
        ctx=await b.new_context(viewport={'width':390,'height':844}); pg=await ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
        await pg.goto(''+__import__('pathlib').Path(__file__).resolve().parent.parent.joinpath("public","index.html").as_uri()+''); await pg.wait_for_timeout(400)
        # fabriquer un état « ancienne version » : champs nouveaux retirés
        await pg.evaluate("""()=>{document.querySelector('#obEx').click(); const r=S.recipes.find(x=>x.fromAI==='ai_sirop'); E.produceBase(S,r.id,1,{provisional:true});
          const old=JSON.parse(JSON.stringify(S)); for(const p of old.productions){delete p.taken;delete p.pending;delete p.regs;delete p.status;delete p.costKnown;delete p.provisional} for(const l of old.lots) delete l.lotNo; for(const i of old.ings) delete i.untracked; for(const p of old.projects) delete p.prodDate;
          localStorage.setItem('grameo.v1', JSON.stringify(old)); window.__counts=[old.recipes.length,old.ings.length,old.projects.length,old.lots.length,old.books.length].join('/'); localStorage.setItem('cnt',window.__counts);}""")
        await pg.reload(); await pg.wait_for_timeout(600)
        r=await pg.evaluate("""()=>{const c=[S.recipes.length,S.ings.length,S.projects.length,S.lots.length,S.books.length].join('/'); const bad=[]; for(const v of ['home','projects','recipes','stocks','prods','courses','settings']) { try{go(v)}catch(e){bad.push(v)} } for(const p of S.projects) for (const sub of ['synth','recettes','courses','couts']) go('project',p.id,sub); const eau=S.ings.find(i=>i.name==='Eau'); return {avant:localStorage.getItem('cnt'),après:c,bad,eau:eau&&eau.untracked, prod:S.productions.map(p=>p.status).join(','), onb:!!document.querySelector('#onb')};}""")
        print(r, 'ERRS', errs[:4]); await b.close()
asyncio.run(main())
