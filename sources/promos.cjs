const E=require('./engine'),{seedState}=require('./seed'),a=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const near=(x,y)=>a.ok(Math.abs(x-y)<1e-8,x+' ≠ '+y);
function setup(){
 const s=seedState();s.ings.push({id:'c',name:'Chocolat',unit:'g',fav:'noir'});
 for(const id of ['noir','lait'])s.refs.push({id,ingId:'c',unit:'g',size:200,name:'Chocolat '+id,prices:[],alg:id==='lait'?{lait:'P'}:{},algDoc:true});
 return s;
}
const pair={kind:'pair'},one={kind:'percent',rate:60,count:1};
{
 const s=setup();const old=E.buy(s,'lait',{total:3.1});
 const snap=JSON.stringify(old);
 const p=E.offerBuy(s,'noir',{packs:1,price:3.25,deal:{kind:'mixed',refId:'lait',price:2.99,lotNo:'L2'}});
 near(p.total,4.45);near(p.lines[1].total,1.20);a.equal(JSON.stringify(old),snap);
 near(E.unitPrice(s.refs[1]),2.99/200);near(E.stockValue(s),7.55);
 a.equal(s.lots[2].lotNo,'L2');a.equal(E.stock(s,'ref_lait'),400);
 const bought=E.offerBuy(s,'lait',{packs:1,total:2.99});
 near(bought.total,2.99);a.ok(!s.lots[3].offer);
}
{
 const s=setup();const p=E.offerBuy(s,'noir',{packs:3,price:2.5,deal:pair});
 near(p.total,6);a.equal(s.lots.length,2);near(s.lots[0].init,400);near(s.lots[1].init,200);
 near(E.stockValue(s),6);near(E.unitPrice(s.refs[0]),2.5/200);
 const snapshot=JSON.stringify(s);
 a.throws(()=>E.offerBuy(s,'noir',{packs:1,price:2.5,deal:pair}));
 a.throws(()=>E.offerBuy(s,'noir',{packs:1,price:2.5,deal:{kind:'mixed',refId:'lait',price:2,dlc:'2001-01-01'}}));
 a.equal(JSON.stringify(s),snapshot);
}
{
 const s=setup();const old=E.buy(s,'noir',{total:3});const p=E.offerBuy(s,'noir',{packs:3,total:7.5});
 const l=s.lots[1],other=JSON.stringify(old);
 const target=E.correctOffer(s,l.id,2.5,one);
 near(l.qty,400);near(target.qty,200);near(target.unitCost,1/200);near(p.total,6);
 a.equal(other,JSON.stringify(old));near(E.stock(s,'c'),800);near(E.stockValue(s),9);
 near(p.lines.reduce((n,x)=>n+x.total,0),6);
 E.correctOffer(s,target.id,2.5,one);near(p.total,6);
 E.correctOffer(s,target.id,2.5,null);near(p.total,7.5);near(E.stockValue(s),10.5);
}
{
 const s=setup();const p=E.offerBuy(s,'lait',{packs:1,total:3});
 s.recipes.push({id:'r',name:'Barre',yield:100,lines:[{id:'c',refId:'lait',qty:100}]});
 const prod=E.produceFree(s,'r',1);near(prod.cost,1.5);
 E.correctOffer(s,s.lots[0].id,3,one);near(prod.cost,.6);near(p.total,1.2);
 near(E.stock(s,'c'),100);near(E.stockValue(s),.6);
 near(s.moves.find(m=>m.type==='conso').cost,.6);
 a.equal(E.prodAllergens(s,prod).res.lait,'P');
}
{
 const s=setup();const p=E.importPurchase(s,{date:E.today(),total:5,store:'Test',fromTicket:true,lines:[{refId:'noir',packs:1,total:3},{refId:'lait',packs:1,total:2}]});
 E.correctOffer(s,s.lots[1].id,2,one);near(p.total,3.8);near(p.lines[0].total,3);near(p.lines[1].total,.8);
 a.equal(p.key,E.ticketKey(p));
}
{
 const s=setup();const p=E.offerBuy(s,'noir',{packs:2,total:5});const l=s.lots[0];
 delete l.purchaseId;delete l.paidTotal;delete l.packs;delete l.received;delete p.lines[0].lotId;delete s.refs[0].prices[0].lotId;
 E.correctOffer(s,l.id,2.5,pair);near(p.total,3.5);near(E.stockValue(s),3.5);
}
{
 const s=setup();const p=E.offerBuy(s,'noir',{packs:2,free:1,total:5});
 near(E.stock(s,'c'),600);near(E.unitPrice(s.refs[0]),2.5/200);
 a.throws(()=>E.correctOffer(s,s.lots[0].id,2.5,pair));near(p.total,5);
}
const source=fs.readFileSync('app5.js','utf8');
const els={offerBox:{dataset:{mode:'by'},querySelector:()=>({})},ofKind:{value:'mixed'},ofRef:{value:'lait'},ofPrice:{value:'2,99'},byP:{value:'1'},byU:{value:'3,25'},byT:{},byI:{},byReset:{},ofResult:{}};
const val=k=>els[k]?.value||'';
const ctx={S:setup(),E,$:id=>els[id.slice(1)],val,numv:k=>Number(val(k).replace(',','.')),esc:String,eur:String,frNum:String};
vm.runInNewContext(source.slice(source.indexOf('function offerFields'),source.indexOf("document.addEventListener('change'",source.indexOf('function offerFields'))),ctx);
ctx.offerPreview();near(+els.byT.value,4.45);a.ok(els.byT.readOnly);
els.ofKind.value='';ctx.offerPreview();a.ok(!els.byT.readOnly);
console.log('OK · promotions, références mixtes, prix habituel, anciens lots, correction, annulation et aperçu');

{
 const s=setup();const old=E.buy(s,'lait',{total:4});
 const p=E.offerBuy(s,'lait',{packs:1,price:3,deal:{kind:'single',rate:60,count:1}});
 near(p.total,1.2);near(old.unitCost,.02);near(E.stockValue(s),5.2);
 const d=E.offerQuote(2.99,2,{kind:'amount',count:1,amount:1.8});near(d.total,4.18);
}
{
 const s=setup();E.offerBuy(s,'noir',{packs:3,total:9});E.consume(s,'c',120);
 const l=s.lots[0],x=E.correctOffer(s,l.id,3,one);
 near(l.qty,280);near(x.qty,200);near(l.unitCost,.015);near(E.stock(s,'c'),480);
 near(E.stockValue(s),5.4);near(s.purchases[0].total,7.2);
}
{
 const s=setup();const p=E.offerBuy(s,'lait',{packs:1,total:3});const l=s.lots[0];
 delete l.purchaseId;delete p.lines[0].lotId;
 const other=E.offerBuy(s,'lait',{packs:1,total:3});delete s.lots[1].purchaseId;delete other.lines[0].lotId;
 a.equal(E.offerInfo(s,l).link,null);E.correctOffer(s,l.id,3,one);
 near(other.total,3);near(s.lots[1].unitCost,3/200);near(p.total,3);
}
console.log('OK · deuxième seul, remise en euros, lot entamé et achats historiques ambigus');
