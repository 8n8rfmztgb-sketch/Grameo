import asyncio, json
from playwright.async_api import async_playwright
JS = r"""
async () => {
 const log=[]; const T=async(n,f)=>{try{await f();log.push('ok '+n)}catch(e){log.push('XX '+n+' '+e.message+' '+(e.stack||'').split('\n')[1])}};
 const d=o=>({dataset:o}); const wait=ms=>new Promise(r=>setTimeout(r,ms));
 await T('onboard shown',()=>{if(!document.querySelector('#onb'))throw new Error('no onb')});
 await T('example',()=>{document.querySelector('#obN').value='Théo';document.querySelector('#obEx').click();});
 log.push('  recettes '+S.recipes.length+' ings '+S.ings.length+' refs '+S.refs.length+' projets '+S.projects.length);
 for(const v of ['home','projects','recipes','stocks','assistant','settings','courses','calc','shop','market','patterns','stats']) await T('view '+v,()=>go(v));
 for(const sub of ['mes','livres','ia']) await T('recettes '+sub,()=>go('recipes',null,sub));
 await T('search galette',()=>{R.q='galette';go('recipes');R.q='';});
 await T('book view',()=>go('book',S.books[0].id));
 for(const r of S.recipes) await T('rec '+r.name,()=>go('recipe',r.id));
 for(const p of S.projects) for(const sub of ['synth','recettes','courses','planning','couts','devis']) await T('proj '+sub,()=>go('project',p.id,sub));
 for(const sub of ['produits','lieux','preps','achats','comparer','materiel','carnet']) await T('stocks '+sub,()=>go('stocks',null,sub));
 for(const sub of ['quant','prix','energie','boul','tour','choco','conv']) await T('calc '+sub,()=>go('calc',null,sub));
 for(const sub of ['1m','6m','1a','tout']) await T('stats '+sub,()=>go('stats',null,sub));
 const gal=S.recipes.filter(r=>/galette/i.test(r.name)).map(r=>'r:'+r.id);
 await T('compare',()=>{go('compare',gal.join(',')+',a:ai_galette'); if(!/Différences principales/.test(document.body.innerText))throw new Error('no summary')});
 log.push('  '+compSummary(gal.map(compItem)).split('\n').slice(0,4).join(' | '));
 await T('compare ask',()=>{ACT.cmpAsk(d({keys:gal.join(',')}));});
 await T('local diff',()=>{log.push('  > '+localAssistant('Différence entre galette du livre classeur et ma galette').slice(0,120))});
 await T('cmpWith',()=>{ACT.cmpWith(d({id:S.recipes[0].id}));closeSheet();});
 await T('trial',()=>{ACT.newTrial(d({id:S.recipes[0].id}));document.querySelector('#trC').value='T45';document.querySelector('#trGo').click();go('recipe',S.recipes[0].id);});
 // image storage
 let h; await T('storeImage',async()=>{const c=document.createElement('canvas');c.width=1600;c.height=1200;const x=c.getContext('2d');x.fillStyle='#c98a4b';x.fillRect(0,0,1600,1200);x.fillStyle='#fff';x.fillRect(200,200,600,400);const b=await new Promise(r=>c.toBlob(r,'image/png'));h=await storeImage(b,'page');const h2=await storeImage(b,'page');if(h!==h2)throw new Error('dedup');log.push('  img '+JSON.stringify(S.imgs[h]));});
 await T('step crop',async()=>{const r=S.recipes.find(x=>x.steps.length);r.pages=[h];r.steps[0].img={ref:h,crop:[.1,.15,.4,.35]};save();go('recipe',r.id);await wait(300);await hydrate();const im=document.querySelector('img[data-img]');if(!im||!im.src)throw new Error('no hydrate');});
 await T('fab with image',async()=>{const r=S.recipes.find(x=>x.steps[0]&&x.steps[0].img);startFab({kind:r.base?'base':'free',recipeId:r.id,factor:1});await wait(300);if(!document.querySelector('#fabv img[src]'))throw new Error('no step img');ACT.fabClose();});
 await T('cropper',()=>{ACT.stepImg(d({id:S.recipes.find(x=>x.pages).id,i:0}));closeSheet();});
 await T('market',()=>{const m=S.markets[0];go('marketday',m.id);ACT.mkStatus(d({k:'en cours'}));ACT.mkSell(d({k:0}));ACT.mkSell(d({k:0}));ACT.mkStatus(d({k:'clos'}));log.push('  market '+JSON.stringify(mkTotals(S.markets[0])));});
 await T('pattern',()=>{go('patterns');updPattern();log.push('  pattern '+document.querySelector('#ptO').innerText.replace(/\n/g,' ').slice(0,140));ACT.patPrint();closeSheet();});
 await T('labels',()=>{ACT.labelR(d({id:S.recipes[0].id}));document.querySelector('#lbGo').click();closeSheet();});
 await T('lab',()=>{ACT.labAdd(d({k:'frigo'}));document.querySelector('#lbV').value='6';document.querySelector('#lbGo').click();go('stocks',null,'carnet');});
 await T('defect',()=>{ACT.defect(d({}));closeSheet();});
 await T('addRecipe sheet',()=>{go('recipes');ACT.addRecipe();closeSheet();});
 await T('addToBook manual',()=>{ACT.addToBook(d({id:S.books[0].id}));closeSheet();ACT.newRecipe();document.querySelector('#reN').value='Test livre';document.querySelector('#reSt').value='Étape 1';closeSheet();});
 await T('import text to book',()=>{DEST={type:'livre',bookId:S.books[0].id};ACT.importRecipe();PH.res=parseRecipeText('Pâte test\n200 g farine\n1 oeuf');PH.sim=false;refreshSheet();ACT.riSave();});
 await T('book has',()=>{const n=S.recipes.filter(r=>srcOf(r).bookId===S.books[0].id).length;log.push('  book recipes '+n);});
 await T('picker',()=>{ACT.addItem(d({id:S.projects[0].id}));closeSheet();});
 await T('ai adopt + pricefill',()=>{go('recipes',null,'ia');ACT.aiOpen(d({id:'ai_quiche'}));document.querySelector('#aiAdd').click();});
 await wait(500);
 await T('pricefill open',()=>{log.push('  sheet: '+document.querySelector('#shT').textContent);closeSheet();});
 await T('settings',()=>go('settings'));
 await T('tests',()=>{const r=runTests();if(!r.every(x=>x.ok))throw new Error('fail')});
 await T('dark',()=>{S.settings.theme='dark';go('home')});
 return log.filter(x=>!x.startsWith('ok')).join('\n')||'all ok';
}"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':390,'height':844},device_scale_factor=2); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
        await pg.goto(''+__import__('pathlib').Path(__file__).resolve().parent.parent.joinpath("public","index.html").as_uri()+''); await pg.wait_for_timeout(700)
        await pg.screenshot(path='shots/onb.png')
        print(await pg.evaluate(JS)); await pg.wait_for_timeout(500)
        await pg.screenshot(path='shots/dark.png')
        for name,js in [('cmp',"S.settings.theme='light';go('compare',S.recipes.filter(r=>/galette/i.test(r.name)).map(r=>'r:'+r.id).join(',')+',a:ai_galette')"),('home',"go('home')"),('book',"go('book',S.books[0].id)"),('stats',"go('stats',null,'tout')"),('pat',"go('patterns')"),('mk',"go('marketday',S.markets[0].id)"),('rec',"go('recipe',S.recipes.find(x=>x.pages).id);scrollTo(0,1400)"),('stor',"go('settings');scrollTo(0,1500)")]:
            await pg.evaluate(js); await pg.wait_for_timeout(500); await pg.screenshot(path=f'shots/{name}.png')
        print('ERRS', errs[:6]); await b.close()
asyncio.run(main())
