import asyncio
from playwright.async_api import async_playwright
JS = r"""
async () => {
 const log=[]; const T=async(n,f)=>{try{await f();log.push('ok '+n)}catch(e){log.push('XX '+n+' '+e.message+' '+(e.stack||'').split('\n')[1])}};
 const d=o=>({dataset:o}); const wait=ms=>new Promise(r=>setTimeout(r,ms)); const txt=()=>document.body.innerText;
 await T('example',()=>{document.querySelector('#obN').value='Théo';document.querySelector('#obEx').click();});
 await T('tests in app',()=>{const r=runTests();log.push('  tests '+r.filter(x=>x.ok).length+'/'+r.length);if(!r.every(x=>x.ok))throw Error(r.filter(x=>!x.ok).map(x=>x.name).join('; '))});
 // fabrication stricte -> 4 options
 const fr=S.recipes.find(r=>r.fromAI==='ai_fraisier');
 await T('fab shortage sheet',()=>{startFab({kind:'free',recipeId:fr.id,factor:1});const before=JSON.stringify(S.lots);ACT.fabOk();if(!/Achat oublié/.test(document.querySelector('#shB').innerText)||!/Corriger le stock/.test(document.querySelector('#shB').innerText)||!/Quantité réellement utilisée/.test(document.querySelector('#shB').innerText)||!/Valider provisoirement/.test(document.querySelector('#shB').innerText))throw Error('options');if(JSON.stringify(S.lots)!==before)throw Error('déduction avant choix');});
 await T('option corriger stock',()=>{ACT.weigh(d({id:S.ings.find(i=>i.name==='Fraises').id}));document.querySelector('#wgQ').value='600';document.querySelector('#wgGo').click();if(E.stock(S,S.ings.find(i=>i.name==='Fraises').id)!==600)throw Error('correction')});
 await T('option quantité réelle',()=>{const id=S.ings.find(i=>i.name==='Gousses de vanille').id;ACT.fadj(d({id}));document.querySelector('#faQ').value='0';document.querySelector('#faGo').click();if(FAB.actual[id]!==0)throw Error('qty')});
 await T('option achat oublié',()=>{const id=S.ings.find(i=>i.name==='Mascarpone').id;ACT.fxBuy(d({id}));document.querySelector('#byT').value='4.78';document.querySelector('#byN').value='LOT-M42';document.querySelector('#byP').value='2';document.querySelector('#byQ').value='2';document.querySelector('#byGo').click();});
 await wait(200);
 let pr;
 await T('provisoire',()=>{const neg0=S.lots.some(l=>l.qty<0);ACT.fabOk();ACT.fabProv();pr=S.productions[S.productions.length-1];if(pr.status!=='à régulariser'||!pr.pending.length)throw Error('statut '+pr.status);if(S.lots.some(l=>l.qty<-1e-9))throw Error('négatif');log.push('  manque conservé : '+pr.pending.map(pendLabel).join(', ')+' · coût connu '+pr.costKnown);});
 await T('alerte accueil',()=>{closeSheet();go('home');if(!/à régulariser/.test(txt()))throw Error('alerte')});
 await T('fiche fabrication',()=>{ACT.prod(d({id:pr.id}));if(!/Lots utilisés/.test(document.querySelector('#shB').innerText))throw Error('sheet');log.push('  lots fournisseur : '+(/LOT-M42/.test(document.querySelector('#shB').innerText)?'LOT-M42 tracé':'absent'));closeSheet();});
 await T('régularisation',()=>{for(const x of pr.pending.slice()){const ref=E.favRef(S,x.id); if(x.kind==='ing'&&ref){E.buy(S,ref.id,{packs:5,total:20});}} const k0=pr.pending.length; for(let k=pr.pending.length-1;k>=0;k--){ try{E.regularize(S,pr.id,k,'consume')}catch(e){E.regularize(S,pr.id,k,'waive','test')} } save(); log.push('  après régularisation : '+pr.status+', '+pr.regs.length+' correction(s), coût '+(pr.costKnown?pr.cost.toFixed(2)+' €':'non définitif')); if(pr.pending.length)throw Error('reste'); let again=false; try{E.regularize(S,pr.id,0,'consume')}catch(e){again=true} if(!again)throw Error('double');});
 await T('lot coût inconnu',()=>{const i=S.ings[0];const l=E.addLot(S,{ingId:i.id,qty:100,unitCost:null,lotNo:'X1'});ACT.lot(d({id:l.id}));closeSheet();ACT.lotCost(d({id:l.id}));document.querySelector('#lcV').value='2';document.querySelector('#lcGo').click();if(!Number.isFinite(S.lots.find(x=>x.id===l.id).unitCost))throw Error('cost')});
 await T('date préparation',()=>{const p=S.projects[0],it=p.items[0];go('project',p.id,'recettes');ACT.itemDate(d({p:p.id,i:it.id}));document.querySelector('#idD').value=E.addDays(p.date,-2);document.querySelector('#idGo').click();if(it.date!==E.addDays(p.date,-2))throw Error('date')});
 await T('wizard dates',()=>{ACT.newProject();document.querySelector('#npN').value='Test dates';document.querySelector('#npD').value=E.addDays(E.today(),9);document.querySelector('#npPd').value=E.addDays(E.today(),7);document.querySelector('#npGo').click();const p=S.projects.find(x=>x.name==='Test dates');if(p.prodDate!==E.addDays(E.today(),7))throw Error('prodDate')});
 await T('allergènes référence',()=>{const r=S.refs.find(x=>/Farine T55/.test(x.name));ACT.editRef(d({id:r.id}));document.querySelector('#rfa_sesame').value='T';document.querySelector('#rfAd').checked=true;document.querySelector('#rfGo').click();if(!r.alg||r.alg.sesame!=='T'||!r.algDoc)throw Error('ref alg')});
 await T('pertes recette',()=>{const r=S.recipes.find(x=>x.fromAI==='ai_patiss');ACT.editRecipe(d({id:r.id}));document.querySelector('#reLo').value='5';document.querySelector('#reGo').click();if(r.loss!==5)throw Error('loss');go('recipe',r.id)});
 await T('fab base rendement',()=>{const r=S.recipes.find(x=>x.fromAI==='ai_sirop')||S.recipes.find(x=>x.base);startFab({kind:'base',recipeId:r.id,factor:1});ACT.fabOk();if(!FAB){}else{ACT.fabProv();} closeSheet(); log.push('  rendement '+JSON.stringify(E.yieldStats(r)))});
 await T('marché champs',()=>{const m=S.markets[0];go('marketday',m.id);const i=document.querySelector('#mi0m');i.value='20';i.dispatchEvent(new Event('change',{bubbles:true}));const o=document.querySelector('#mkOther');o.value='3';o.dispatchEvent(new Event('change',{bubbles:true}));const h=document.querySelector('#mkHours');h.value='6';h.dispatchEvent(new Event('change',{bubbles:true}));if(m.items[0].made!==20||m.other!==3||m.hours!==6)throw Error('fields '+JSON.stringify(m));const s=document.querySelector('#mi0s');s.value='25';s.dispatchEvent(new Event('change',{bubbles:true}));if(m.items[0].sold===25)throw Error('validation');});
 await T('courses dates',()=>{go('courses');if(!/date de chaque préparation/.test(txt()))throw Error('note')});
 await T('compare sticky',()=>{go('compare',S.recipes.filter(r=>/galette/i.test(r.name)).map(r=>'r:'+r.id).join(','));if(!document.querySelector('.compare'))throw Error('cls')});
 await T('sauvegarde',async()=>{await ACT.exportJson();await wait(300);if(/arrivé/.test(document.querySelector('#shT').textContent)){if(S.settings.lastBackup===E.today())throw Error('compté avant confirmation');document.querySelector('#bkYes').click();}const t=document.querySelector('#shT').textContent;if(S.settings.lastBackup!==E.today())throw Error('date · '+t+' · '+document.querySelector('#shB').innerText.slice(0,200));closeSheet();});
 for(const v of ['home','projects','recipes','stocks','assistant','settings','courses','calc','shop','market','patterns','stats','prods']) await T('view '+v,()=>go(v));
 for(const r of S.recipes) await T('rec '+r.name,()=>go('recipe',r.id));
 for(const p of S.projects) for(const sub of ['synth','recettes','courses','planning','couts','devis']) await T('proj '+sub,()=>go('project',p.id,sub));
 return log.filter(x=>!x.startsWith('ok')).join('\n')||'all ok';
}"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':390,'height':844},device_scale_factor=2); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
        await pg.goto(''+__import__('pathlib').Path(__file__).resolve().parent.parent.joinpath("public","index.html").as_uri()+''); await pg.wait_for_timeout(700)
        print(await pg.evaluate(JS)); await pg.wait_for_timeout(300)
        for name,js in [('n_home',"go('home')"),('n_prod',"go('prods');ACT.prod({dataset:{id:S.productions[0].id}})"),('n_short',"closeSheet();startFab({kind:'free',recipeId:S.recipes.find(r=>r.fromAI==='ai_number').id,factor:1});ACT.fabOk()"),('n_mk',"closeSheet();ACT.fabClose();go('marketday',S.markets[0].id)")]:
            await pg.evaluate(js); await pg.wait_for_timeout(500); await pg.screenshot(path=f'shots/{name}.png')
        print('ERRS', errs[:6]); await b.close()
asyncio.run(main())
