import asyncio
from playwright.async_api import async_playwright
JS = r"""
async () => {
 const log=[]; const T=(n,f)=>{try{f();log.push('ok '+n)}catch(e){log.push('XX '+n+' '+e.message+' '+(e.stack||'').split('\n')[1])}};
 const d=o=>({dataset:o});
 for(const v of ['home','projects','recipes','stocks','assistant','settings','courses','calc','shop']) T('empty '+v,()=>go(v));
 for(const sub of ['produits','lieux','preps','achats','comparer','materiel']) T('empty stocks '+sub,()=>go('stocks',null,sub));
 for(const sub of ['quant','prix','energie','boul','conv']) T('empty calc '+sub,()=>go('calc',null,sub));
 for(const a of ['quick','search','newProject','addRecipe','newRecipe','buy','consumeQuick','inventory','newIng','ticket','barcode','importRecipe','planAll','quotes','clients','fabBase','startProd','photo']) T('empty act '+a,()=>{ACT[a](d({}));closeSheet();});
 T('ai list',()=>go('recipes',null,'ia'));
 let fid; T('adopt fraisier',()=>{fid=adoptAI('ai_fraisier');});
 T('adopt number',()=>adoptAI('ai_number')); T('adopt eclairs',()=>adoptAI('ai_eclairs')); T('adopt galette',()=>adoptAI('ai_galette'));
 log.push('  recipes '+S.recipes.length+' ings '+S.ings.length);
 T('adopt again no dup',()=>{const n=S.recipes.length;adoptAI('ai_fraisier');if(S.recipes.length!==n)throw new Error('dup')});
 T('book',()=>go('recipes'));
 for(const r of S.recipes) T('rec '+r.name,()=>go('recipe',r.id));
 T('price sucre',()=>{const i=S.ings.find(x=>x.name==='Sucre semoule');const ref={id:'rs',ingId:i.id,name:'Sucre 1 kg',brand:'MR',store:'E.Leclerc',size:1000,unit:'g',barcode:'',tag:'',prices:[],confirmedAt:''};S.refs.push(ref);i.fav='rs';E.recordPrice(S,'rs',1,'payé');E.buy(S,'rs',{total:1});});
 for(const i of S.ings) T('ing '+i.name,()=>go('ing',i.id));
 let pid; T('project',()=>{const p={id:'p1',name:'Test',date:E.addDays(E.today(),5),event:'Repas',portions:8,budget:30,budgetScope:'conso',status:'prévu',items:[{id:'i1',recipeId:fid,factor:1,done:false}],extras:[],supplies:[],tools:[],tasks:[],decor:[],notes:'',client:'',free:['fruits_coque'],photos:[]};p.tasks=defaultTasks(p);S.projects.push(p);pid='p1';});
 for(const sub of ['synth','recettes','courses','planning','couts','devis']) T('proj '+sub,()=>go('project','p1',sub));
 T('home full',()=>go('home'));
 T('picker',()=>{ACT.addItem(d({id:'p1'}));closeSheet();});
 T('fab',()=>{ACT.fab(d({p:'p1',i:'i1'}));ACT.fabOk();closeSheet();});
 T('quote',()=>{ACT.newQuote(d({id:'p1'}));ACT.qAccept();});
 T('ticket',()=>{ACT.ticket();ACT.phSim(d({}));ACT.tkConfirm();});
 log.push('  after ticket ings: '+S.ings.map(i=>i.name).join(', '));
 T('scan',()=>{go('shop');ACT.demoScan(d({k:'sucre'}));ACT.scanDo(d({i:0,k:'price'}));});
 T('photo product',()=>{ACT.photo(d({}));ACT.phSim(d({k:'vanille'}));ACT.pdSave(d({k:'price'}));});
 T('import text',()=>{ACT.importRecipe();PH.res=parseRecipeText('Cookies\n200 g farine\n100 g beurre\n1 oeuf\n80 g pépites de chocolat');PH.sim=false;refreshSheet();ACT.riSave();});
 T('stocks all',()=>{for(const sub of ['produits','lieux','preps','achats','comparer','materiel']) go('stocks',null,sub)});
 T('calc all',()=>{for(const sub of ['quant','prix','energie','boul','conv']) go('calc',null,sub)});
 T('settings tests',()=>go('settings',null,'tests'));
 T('tests',()=>{const r=runTests();if(!r.every(x=>x.ok))throw new Error('fail')});
 return log.filter(x=>!x.startsWith('ok')).join('\n')||'all ok';
}"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':390,'height':844}); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
        await pg.goto(''+__import__('pathlib').Path(__file__).resolve().parent.parent.joinpath("public","index.html").as_uri()+''); await pg.wait_for_timeout(500)
        print(await pg.evaluate(JS)); await pg.wait_for_timeout(400)
        await pg.evaluate("go('project','p1','synth')"); await pg.wait_for_timeout(300); await pg.screenshot(path='shots/p1.png',full_page=True)
        await pg.evaluate("go('home')"); await pg.wait_for_timeout(300); await pg.screenshot(path='shots/h1.png')
        print('ERRS', errs[:6]); await b.close()
asyncio.run(main())
