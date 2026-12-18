const a=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),E=require('./engine'),{seedState}=require('./seed');
const read=f=>fs.readFileSync(f,'utf8');
const s=seedState();
s.ings.push({id:'c',name:'Chocolat',fav:'a'});
for(const id of ['a','b'])s.refs.push({id,ingId:'c',size:500,prices:[{price:5}],alg:id==='a'?{}:{lait:'P'},algDoc:true});
s.recipes.push({id:'a',yield:500,lines:[{id:'c',qty:500}]},{id:'b',lines:[{id:'a',type:'r',qty:500}]});
E.addLot(s,{ingId:'c',refId:'b',qty:500,unitCost:.01});
const prep=E.produceBase(s,'a',1),p={id:'p',date:E.today(),status:'réservé',items:[{id:'1',recipeId:'b',factor:1}]};
s.projects.push(p);
a.equal(E.checkFree(s,p,'lait').ok,false);
a.equal(E.reserved(s,'c'),0);a.equal(E.shopping(s).length,0);
const done=E.produceItem(s,'p','1');
a.equal(E.checkFree(s,p,'lait').ok,false);
a.equal(E.prodAllergens(s,done).res.lait,'P');
let label,warning;
const extra=read('extra.js');
vm.runInNewContext(extra.slice(extra.indexOf('function batchLabel'),extra.indexOf('ACT.labelBatch'))+';batchLabel(done.id);batchLabel(prep.prodId,prep)',{done,prep,S:s,E,labelSheet:o=>label=o,recName:()=>'',q:()=>'',toast:t=>warning=t});
a.match(label.alg,/lait/i);a.equal(warning,undefined);
// QS (quantité suffisante : fleurage, dorure) reste normal ; une quantité inconnue bloque coût et fabrication
s.recipes.push({id:'qs',yield:10,lines:[{id:'c',qty:10},{id:'c',qty:0,qs:true}]});
a.notEqual(E.knownRecipeCost(s,'qs'),null);
s.recipes.push({id:'unk',lines:[{id:'c',qty:0,unk:true}]});
a.equal(E.knownRecipeCost(s,'unk'),null);
a.throws(()=>E.produceFree(s,'unk',1,{provisional:true}),/Quantité/);
const ticket={store:'test',date:E.today(),total:5,fromTicket:true,lines:[{refId:'a',packs:1,total:5}],photoHash:'one'};
E.importPurchase(s,ticket);
a.throws(()=>E.importPurchase(s,{...ticket,confirmDistinct:true}));
a.throws(()=>E.importPurchase(s,{...ticket,photoHash:'two'}));
E.importPurchase(s,{...ticket,photoHash:'two',confirmDistinct:true});a.equal(E.stock(s,'c'),1000);
a.equal(E.marketSum([{result:20,costKnown:false}]),null);a.equal(E.marketSum([{result:20,costKnown:true}]),20);
const bread=read('app3.js'),b={n:30,w:250,loss:18,hy:68,salt:1.8,yeast:1,lev:0,levh:100},out={};
function calc(values){
 Object.assign(b,values);
 vm.runInNewContext(bread.slice(bread.indexOf('function updBread'),bread.indexOf('function calcConv'))+';updBread()',{$:()=>out,val:k=>String(b[k.slice(3)]),numv:k=>b[k.slice(3)],q:String,nf:String});
}
calc({});a.ok(out.innerHTML);for(const v of [{loss:100},{loss:18,lev:200},{lev:0,n:1.2}]){out.textContent='';calc(v);a.match(out.textContent,/Vérifie/);}
console.log('OK · lots, lait, étiquette, réservations, QS, tickets, marchés et pain');
async function sync(){
 // 1. saisie pendant un envoi : gardée puis renvoyée
 let saved=[],db=new Map(),uid='A';
 const storage={getItem:k=>k.startsWith('sb-')?(uid?JSON.stringify({user:{id:uid}}):null):db.get(k),setItem:(k,v)=>db.set(k,v),removeItem:k=>db.delete(k)};
 const src=read('sync.js').replace('\nsyncInit();','');
 const sb={rpc:async(_,q)=>{saved.push(q.p_data);if(saved.length===1)vm.runInContext("S.recipes.push('seconde');editVersion++",ctx);return {data:{ok:true,rev:saved.length}}}};
 const boot=read('app1.js').split('let S =')[0];
 const ctx=vm.createContext({window:{supabase:{createClient:()=>sb}},navigator:{onLine:true,userAgent:'test'},clearTimeout(){},setTimeout(){},ACT:{},localStorage:storage,sessionStorage:storage,console,S:{imgs:{},recipes:['première']},$:()=>null,document:{body:{}},location:{reload(){}}});
 vm.runInContext(boot+";let saveT,STORE_OK,editVersion=0;function setTimeout(f){} function uploadPhotos(){return {failed:0,missing:0}}"+';'+src.replace(/async function uploadPhotos[\s\S]*?\n}\n/,''),ctx);
 const run=code=>vm.runInContext(code,ctx);
 a.equal(run('KEY'),'grameo.v1');
 await run("SY.user={id:'A'};SYM.uid='A';SY.sb=window.supabase.createClient();syncPush()");
 a.equal(run('SYM.dirty'),true);a.equal(saved[0].recipes.length,1);a.equal(run('SY.status'),'pending');
 await run('syncPush()');a.equal(saved[1].recipes.length,2);a.equal(run('SYM.dirty'),false);a.equal(run('SY.status'),'idle');
 // 2. autre compte sans rechargement : rien n'est envoyé dans son compte
 await run("SY.user={id:'B'};syncPush()");a.equal(saved.length,2);
 // 3. espaces au démarrage : A garde les clés d'origine, B et « déconnecté » ont les leurs
 db.set('grameo.v1','{"donnees":"A"}');
 const keyFor=u=>{uid=u;return JSON.parse(vm.runInNewContext(boot+';JSON.stringify([KEY,LEGACY])',{localStorage:storage}));};
 a.deepEqual(keyFor('A'),['grameo.v1',true]);
 a.deepEqual(keyFor('B'),['grameo.v2.B',false]);
 a.deepEqual(keyFor(''),['grameo.v2.local',false]);
 a.equal(db.get('grameo.v1'),'{"donnees":"A"}');
 // 4. appareil jamais connecté : l'espace d'origine revient au premier compte (données envoyées à la première connexion)
 db.delete('grameo.sync');a.deepEqual(keyFor(''),['grameo.v1',true]);a.deepEqual(keyFor('C'),['grameo.v1',true]);
 console.log('OK · saisie pendant un envoi, espaces par compte sans migration, autre compte bloqué');
}
async function edge(){
 let handler,allowed=false,calls=0;
 const source=read('supabase/functions/grameo-lire/index.ts').replace(/^import .*$/m,'');
 const code=require('node:module').stripTypeScriptTypes(source);
 vm.runInNewContext(code,{Deno:{serve:h=>handler=h,env:{get:k=>k==='GEMINI_MODELS'?'test':'fake'}},Response,atob,Object,AbortController,AbortSignal,TextDecoder,console:{log(){}},setTimeout,clearTimeout,fetch:async url=>{
 calls++;return Response.json({candidates:[{content:{parts:[{text:'{}'}]}}]});}});
 const tok=()=>'Bearer x.'+Buffer.from(JSON.stringify(allowed?{role:'authenticated',sub:'A'}:{role:'anon'})).toString('base64url')+'.y';
 const post=()=>handler(new Request('https://example.invalid',{method:'POST',headers:{Authorization:tok()},body:JSON.stringify({task:'recipe',images:[{mime:'image/jpeg',data:'AA=='}]})}));
 a.equal((await post()).status,401);a.equal(calls,0);allowed=true;
 for(let n=0;n<30;n++)a.equal((await post()).status,200);
 a.equal((await post()).status,429);a.equal(calls,30);
 console.log('OK · fonction IA simulée, authentification et limitation');
}
sync().then(edge).catch(e=>{console.error(e);process.exitCode=1});
