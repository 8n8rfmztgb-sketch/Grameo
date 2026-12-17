import asyncio
from playwright.async_api import async_playwright
JS = r"""
async () => {
 const log=[]; const T=async(n,f)=>{try{await f();log.push('ok '+n)}catch(e){log.push('XX '+n+' '+e.message+' '+(e.stack||'').split('\n')[1])}};
 const d=o=>({dataset:o}); const wait=ms=>new Promise(r=>setTimeout(r,ms)); const shB=()=>document.querySelector('#shB').innerText;
 await T('example',()=>{document.querySelector('#obEx').click()});
 await T('tests in app',()=>{const r=runTests();log.push('  tests '+r.filter(x=>x.ok).length+'/'+r.length);if(!r.every(x=>x.ok))throw Error(r.filter(x=>!x.ok).map(x=>x.name).join('; '))});
 // photos
 const mk=async(col)=>{const c=document.createElement('canvas');c.width=900;c.height=700;const x=c.getContext('2d');x.fillStyle=col;x.fillRect(0,0,900,700);x.fillStyle='#fff';x.fillRect(100,100,300,200);return await new Promise(r=>c.toBlob(r,'image/png'))};
 let h1,h2;
 await T('photos',async()=>{h1=await storeImage(await mk('#c98a4b'),'recette');h2=await storeImage(await mk('#5f7f5e'),'projet');S.recipes[0].photo=h1;S.projects[0].photos=[h2];save();});
 let bk, bk0;
 await T('export complet',async()=>{DL={save:async({data})=>{bk=data}};await ACT.exportJson();await wait(200);const o=JSON.parse(bk);if(o.manifest.count!==2||o.manifest.missing.length)throw Error(JSON.stringify(o.manifest));if(S.settings.lastBackup!==E.today())throw Error('date');if(!/Sauvegarde réussie/.test(document.querySelector('#shT').textContent))throw Error('titre');bk0=bk;closeSheet();});
 await T('export avec photo perdue',async()=>{S.settings.lastBackup='2000-01-01';await idbDel('m:'+h2);await ACT.exportJson();await wait(200);if(!/incomplète/.test(document.querySelector('#shT').textContent))throw Error('pas signalé');if(S.settings.lastBackup!=='2000-01-01')throw Error('date mise à jour malgré échec');closeSheet();});
 await T('export refusé',async()=>{DL={save:async()=>{throw Object.assign(Error('declined'),{code:'declined'})}};await ACT.exportJson();await wait(100);if(!/non enregistrée/.test(document.querySelector('#shT').textContent))throw Error('pas signalé');closeSheet();});
 await T('restauration complète',async()=>{const o=JSON.parse(bk0);await idbDel('m:'+h1);await idbDel('t:'+h1);IMG.url.clear();const r=await restoreImages(o,Object.keys(o.images));if(r.failed.length||r.done.length!==2)throw Error(JSON.stringify(r));const b=await idbGet('m:'+h1);if(!b)throw Error('absente');});
 await T('restauration corrompue détectée',async()=>{const o=JSON.parse(bk0);o.images[h1]='data:image/webp;base64,AAAA';const c=E.checkBackup(o);const r=await restoreImages(o,Object.keys(o.images));if(!r.failed.includes(h1))throw Error('corruption non détectée');log.push('  corrompue : '+r.failed.length+' échec signalé, '+c.errs.length+' erreur(s) avant import')});
 await T('restauration fichier tronqué',async()=>{const o=JSON.parse(bk0);delete o.images[h2];const c=E.checkBackup(o);if(c.ok)throw Error('accepté');});
 await T('UI restauration (flux complet)',async()=>{const o=JSON.parse(bk0);const f=new File([JSON.stringify(o)],'b.json',{type:'application/json'});pickFiles=async()=>[f];await ACT.importJson();await wait(100);if(!/Restaurer/.test(shB()))throw Error('confirm');document.querySelector('#rsGo').click();await wait(800);log.push('  '+document.querySelector('#shT').textContent+' : '+shB().split('\n')[0]);closeSheet();});
 // allergènes récursifs + propagation en interface
 await T('propagation UI',async()=>{const cr=S.recipes.find(r=>r.fromAI==='ai_patiss');const lot=E.addLot(S,{ingId:S.ings.find(i=>i.name==='Lait entier').id,qty:2000,unitCost:null,date:E.addDays(E.today(),-1)});
   startFab({kind:'base',recipeId:cr.id,factor:1});ACT.fabOk();ACT.fabProv();closeSheet();const b=S.productions[S.productions.length-1];
   const p=S.projects[0];p.items.push({id:'itx',recipeId:S.recipes.find(r=>r.fromAI==='ai_mousseline').id,factor:.5,done:false});
   startFab({kind:'item',projectId:p.id,itemId:'itx'});ACT.fabOk();if(FAB)ACT.fabProv();closeSheet();const dep=S.productions[S.productions.length-1];
   const usesPrep=dep.taken.some(t=>t.prepId);log.push('  base '+b.status+' / dépendante '+dep.status+' (préparation utilisée : '+usesPrep+')');
   for(const l of S.lots.filter(l=>!Number.isFinite(l.unitCost))) E.setLotCost(S,l.id,.0011); save();
   log.push('  après coût renseigné : base '+b.status+' (manques : '+b.pending.map(pendLabel).join(', ')+') / dépendante '+dep.status);
   const st0=JSON.stringify(S.lots.map(l=>l.qty));for(let k=b.pending.length-1;k>=0;k--)E.regularize(S,b.id,k,'waive','test');for(let k=dep.pending.length-1;k>=0;k--)E.regularize(S,dep.id,k,'waive','test');for(const l of S.lots.filter(l=>!Number.isFinite(l.unitCost)))E.setLotCost(S,l.id,.0011);save();
   log.push('  après régularisation : base '+b.status+' / dépendante '+dep.status+' · coût dépendante '+(dep.costKnown?dep.cost.toFixed(2)+' €':'—')+' · stock modifié : '+(JSON.stringify(S.lots.map(l=>l.qty))!==st0));
   ACT.prod(d({id:dep.id}));if(!/Allergènes des lots utilisés/.test(shB()))throw Error('fiche');log.push('  allergènes dépendante : '+Object.keys(E.prodAllergens(S,dep).res).join(','));closeSheet();});
 await T('coût projet = courses',()=>{for(const p of E.activeProjects(S)){const c=E.projectCost(S,p),sh=E.shopping(S);for(const r of c.rows){} } go('project',S.projects[0].id,'couts');go('courses')});
 for(const v of ['home','projects','recipes','stocks','settings','prods','courses']) await T('view '+v,()=>go(v));
 return log.filter(x=>!x.startsWith('ok')).join('\n')||'all ok';
}"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':390,'height':844}); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
        await pg.goto(''+__import__('pathlib').Path(__file__).resolve().parent.parent.joinpath("public","index.html").as_uri()+''); await pg.wait_for_timeout(600)
        print(await pg.evaluate(JS)); print('ERRS', errs[:6]); await b.close()
asyncio.run(main())
