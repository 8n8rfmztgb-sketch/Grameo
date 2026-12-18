const fs=require('node:fs'),vm=require('node:vm'),a=require('node:assert/strict'),E=require('./engine.js'),{seedState}=require('./seed.js');
const S=seedState(),ctx=vm.createContext({E,S,ACT:{},toast:()=>{},SPACE:'test'});
function load(f,from,to){
 const s=fs.readFileSync(f+'.js','utf8'),i=s.indexOf(from),j=to?s.indexOf(to,i+1):s.length;
 a.ok(i>=0&&j>i);vm.runInContext(s.slice(i,j),ctx);
}
load('timer','function stepDurations','function tmChips');
load('cook','function stepSplit','function openFab');
load('cook','function runFab','function doFab');
load('plan','const PLAN');
load('app4','function matchRef','function addScan');
load('app4','function saveProduct','/* ---- ticket');
for(const [text,secs] of [['1/2 heure',[1800]],['1 h 30',[5400]],['1h30',[5400]],['à 9 h 30',[]],['12 à 15 min',[900]],['1 h à 2 h',[7200]],['1h30 à 2h',[7200]],['24 h',[86400]],['20 min puis 20 min',[1200,1200]],['100 g à 180 °C',[]]]){
 a.deepEqual(Array.from(ctx.stepDurations(text),x=>x.sec2||x.sec),secs,text);
}
const ing={id:'a',name:'Farine',unit:'g',alg:{gluten:'P'},fav:'',algDoc:true};S.ings.push(ing);
const d={name:'T55',unit:'g',size:1000,barcode:'123',brand:'Test',store:'Ici',allergens:['lait'],traces:['soja']};
const r=ctx.saveProduct(d,'a');
a.equal(r.algDoc,false);a.equal(r.alg.lait,'P');a.equal(r.alg.soja,'T');a.equal(r.alg.gluten,'P');
a.equal(ctx.matchRef({...d,barcode:'321'}),null);a.equal(ctx.matchRef({...d,barcode:''}),r);
a.throws(()=>ctx.saveProduct({...d,size:500},'a'));
for(const o of [{total:null},{total:-1},{total:1,packs:1.5},{total:1,packs:2,received:1}])a.throws(()=>E.buy(S,r.id,o));
a.equal(S.lots.length,0);a.equal(r.prices.length,0);
E.buy(S,r.id,{packs:2,received:3,total:6});a.equal(E.stock(S,'a'),3000);a.equal(E.unitPrice(r),.003);a.equal(S.lots[0].unitCost,.002);
const rec=(id,temp)=>({id,name:id,portions:12,yield:100,lines:[{type:'i',id:'a',qty:100}],steps:[{t:'Pointage\nEnviron 40 min.'},{t:'Rabat\nAprès 20 min de pointage.'},{t:'Cuisson\nCuire 15 min à '+temp+' °C.'}]});
S.recipes.push(rec('a1',160),rec('a2',220));
const parts=S.recipes.map(x=>({kind:'free',recipeId:x.id,factor:1}));
const g=ctx.mergeSteps(parts.map((p,i)=>ctx.partSteps(p,{preps:{}},i)));a.equal(g.length,3);a.equal(g[0].items.length,2);const cu=g[2];a.equal(cu.head,'Cuisson');a.equal(cu.blocks.length,2);a.ok(cu.blocks[0].text.includes('160')&&cu.blocks[1].text.includes('220')&&cu.blocks.every(b=>b.who.length===1)); // même titre regroupé, cuissons différentes attribuées à chaque recette
const p={id:'p',date:E.addDays(E.today(),10),time:'15:00',name:'Test',items:[{id:'i',recipeId:'a1',factor:1}],status:'prévu',tasks:[]};S.projects.push(p);
ctx.applyPlan(p);const prod=()=>p.tasks.filter(t=>t.kind==='prod');
a.equal(prod()[0].wait,20);a.equal(prod()[1].wait,15);a.equal(prod()[2].dur,15);a.equal(ctx.planWarnings(p).length,0);
prod()[1].time=prod()[0].time;prod()[1].moved=true;a.ok(ctx.planWarnings(p).length);
S.settings.ovenCapacity=6;a.notEqual(ctx.planSig(p),p.planSig);ctx.autoReplan();a.equal(prod()[2].dur,30);
const f={parts,per:parts.map(x=>E.expand(S,x.recipeId,1)),n:{ing:{a:200}},actual:{a:205},splits:{a:[110,95]}};
f.signature=ctx.fabSignature(f);S.recipes[0].steps[0].t+='!';a.throws(()=>ctx.runFab(f,false),/modifiée/);a.equal(E.stock(S,'a'),3000);
f.signature=ctx.fabSignature(f);ctx.runFab(f,false);a.equal(E.stock(S,'a'),2795);a.equal(S.productions[0].taken[0].qty,110);a.equal(S.productions[1].taken[0].qty,95);
console.log('OK · durées, fiches, achats, promotions, allergènes, mélange, pesées, planning, rabat, capacité et conflits');
const fields={tkS:'Test',tkD:E.today(),tkT:'6',tl0p:'2',tl0q:'3',tl0t:'6',tl0z:'1000'};
Object.assign(ctx,{val:k=>fields[k],numv:k=>Number(fields[k]),PH:{res:{lines:[{sel:r.id,unit:'g',size:1000,total:6}]},imgs:[]},commit:(label,fn)=>{fn();return true;},closeSheet:()=>{}});
vm.runInContext(fs.readFileSync('app5.js','utf8').match(/ACT\.tkConfirm = [\s\S]*?\n};/)[0],ctx);
(async()=>{
 await ctx.ACT.tkConfirm();a.equal(E.stock(S,'a'),5795);a.equal(S.purchases.at(-1).lines[0].received,3);
 const lot=S.lots.at(-1);r.algDoc=true;ctx.saveProduct({...d,composition:'nouvelle formule',allergens:['oeufs']},'a');
 a.equal(E.lotAlg(S,lot).alg.oeufs,undefined);a.equal(r.alg.oeufs,'P');a.equal(r.algDoc,false);
 Object.assign(ctx,{TMR:[{id:'m',end:1000,dur:500}],Date:{now:()=>4000},document:{},clearTimeout(){},setTimeout(){},$$:()=>[],tmSave(){},tmRender(){},tmAlarm(){},tmWakeSync(){}});
 load('timer','const tmLeft','const fmtT');
 load('timer','let tmTimer','document.addEventListener');
 ctx.tmTick();a.equal(ctx.TMR[0].rang,1000);a.equal(ctx.TMR[0].end,0);
 console.log('OK · ticket corrigé, historique de composition et échéance après suspension simulée');
})().catch(e=>{console.error(e);process.exitCode=1;});
