const E=require('./engine'),{seedState}=require('./seed'),a=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const today=E.today(),day=n=>E.addDays(today,n);
function fixture(name='Beurre',unit='g'){
  const S=seedState(),ctx=vm.createContext({S,E,P:id=>E.proj(S,id),ACT:{},q:(v,u)=>v+' '+u,fd:String,esc:String,eur:String,ingName:key=>E.ing(S,key).name});
  S.ings.push({id:'i',name,unit,fav:'a',algDoc:true,alg:{}});
  for(const [id,size] of [['a',150],['b',80],['c',20],['x',100]]){
    S.refs.push({id,name:name+' '+id,ingId:'i',size,unit,prices:[],algDoc:true,alg:id==='b'?{soja:'T'}:{}});
    E.buy(S,id,{total:size*(id==='a'?.01:.02),date:day(-2),dlc:day(id==='x'?-1:4),lotNo:id});
  }
  S.recipes.push({id:'r',name:'Test',yield:200,lines:[{id:'i',refId:'a',type:'i',qty:200}],steps:[]});
  const f=ctx.FAB={parts:[{kind:'free',recipeId:'r',factor:1}],actual:{},fills:[]};
  const source=fs.readFileSync('cook.js','utf8');
  for(const [x,y] of [['function stepSplit','function startFab'],['function runFab','function doFab'],['function fillPanel','function changeFill']])
    vm.runInContext(source.slice(source.indexOf(x),source.indexOf(y,source.indexOf(x))),ctx);
  ctx.fabCalc();f.signature=ctx.fabSignature(f);
  return {S,f,ctx};
}
function choose(S,f,key,index=0){
  const r=E.fillPlan(S,f).rows[index],o=r.options.find(v=>v.to===E.productKey(key));a.ok(o);
  f.fills.push({from:o.from,k:o.k,token:o.token});return o;
}
for(const [name,u] of [['Beurre','g'],['Farine','g'],['Sucre','g'],['Crème','ml'],['Confiture','g'],['Œufs','pc']]){
  const {S,f,ctx}=fixture(name,u),start=JSON.stringify(S),p=E.fillPlan(S,f);
  a.equal(p.rows[0].primary,150);a.equal(p.rows[0].left,50);
  a.equal(p.rows[0].options.length,2);
  a.match(ctx.fillPanel(f,p),/Compléter avec 50/);
  a.match(ctx.fillPanel(f,p),/traces/);
  a.equal(choose(S,f,'b').qty,50);
  a.equal(JSON.stringify(S),start);
  const prod=ctx.runFab(f,false);
  a.deepEqual(prod.taken.map(t=>[t.refId,t.qty]),[['a',150],['b',50]]);
  a.equal(prod.cost,2.5);a.equal(E.prodAllergens(S,prod).res.soja,'T');
  a.equal(E.stock(S,'ref_b'),30);a.equal(S.recipes[0].lines[0].refId,'a');
}
{
 const {S,f,ctx}=fixture();
 a.equal(choose(S,f,'c').qty,20);a.equal(choose(S,f,'b').qty,30);
 f.actual.ref_a=180;a.throws(()=>ctx.runFab(f,false),/changé/);f.actual={};
 const x=ctx.runFab(f,false);a.equal(x.cost,2.5);a.equal(x.taken.length,3);
}
{
 const {S,f,ctx}=fixture();choose(S,f,'b');S.lots[1].dlc=day(-1);
 a.throws(()=>ctx.runFab(f,false),/changé/);a.equal(E.stock(S,'ref_a'),150);
}
{
 const {S,f}=fixture();S.recipes.push({id:'other',name:'Autre',yield:70,lines:[{id:'i',refId:'b',qty:70}]});
 S.projects.push({id:'else',date:today,status:'réservé',items:[{id:'z',recipeId:'other',factor:1}]});
 a.equal(choose(S,f,'b').qty,10);a.equal(E.fillPlan(S,f).rows[0].left,40);
}
{
 const {S,f,ctx}=fixture();
 f.parts.push({...f.parts[0]});ctx.fabCalc();f.signature=ctx.fabSignature(f);
 choose(S,f,'b');a.equal(E.fillPlan(S,f).rows[1].options.find(x=>x.to==='ref_b').qty,30);
 const before=JSON.stringify(S);a.throws(()=>ctx.runFab(f,false),/insuffisant/);a.equal(JSON.stringify(ctx.S),before);
}
{
 const {S}=fixture();const before=JSON.stringify(S);
 a.throws(()=>E.buy(S,'a',{total:1,dlc:day(-1)}));a.throws(()=>E.buy(S,'a',{total:1,dlc:'2027-02-29'}));
 a.equal(JSON.stringify(S),before);
 const t={date:today,total:4,store:'Test',lines:[{refId:'a',total:2,packs:1,dlc:day(1),lotNo:'T1'},{refId:'b',total:2,packs:1,dlc:day(-1)}]};
 a.throws(()=>E.importPurchase(S,t));a.equal(JSON.stringify(S),before);
 t.lines[1].dlc=day(6);E.importPurchase(S,t);
 a.equal(E.orderLots(S,'ref_a')[0].lotNo,'T1');a.equal(E.stock(S,'ref_a',day(2)),150);
 a.equal(E.stock(S,'ref_a',day(5)),0);
 a.equal(E.orderLots(S,'ref_b')[1].dlc,day(6));
}
console.log('OK · compléments facultatifs, plusieurs lots, mélanges, réservations, allergènes et dates individuelles');
