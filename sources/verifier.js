const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
global.E=require('./engine');
let orig=require('./tests')(); assert(orig.length>=13);assert(orig.every(t=>t.ok));
const {seedState}=require('./seed');
function sample(){
 let s=seedState();s.ings.push({id:'c',name:'Crème',perish:true});
 s.refs.push({id:'r',ingId:'c',size:500,prices:[{price:5}]});
 s.recipes.push({id:'a',yield:500,lines:[{id:'c',qty:500}]},{id:'b',lines:[{id:'a',type:'r',qty:500}]});
 s.projects.push({id:'p',date:E.addDays(E.today(),5),status:'réservé',items:[{id:'1',recipeId:'a',factor:1}]});
 E.addLot(s,{ingId:'c',qty:500,dlc:E.addDays(E.today(),1),unitCost:.01});return s;
}
let s=sample();
assert.equal(E.shopping(s)[0].missing,500);
s.lots[0].qty=200;
let before=JSON.stringify(s);
assert.throws(()=>E.produceItem(s,'p','1'),/insuffisant/);assert.equal(JSON.stringify(s),before);
assert.throws(()=>E.produceBase(s,'a',1),/insuffisant/);assert.equal(JSON.stringify(s),before);
s.preps=[{id:'pp',recipeId:'a',qty:500,unitCost:.002}];
s.projects[0].items=[1,2].map(id=>({id,recipeId:'b',factor:1}));
assert.equal(E.projectCost(s,s.projects[0]).food,6);
assert.equal(E.shopping(s)[0].missing,500);
E.produceItem(s,'p',1);assert.equal(s.moves[0].taken[0].prepId,'pp');
s=sample();s.lots[0].unitCost=null;
assert.throws(()=>E.produceItem(s,'p','1'),/Prix/);
s=sample();E.produceBase(s,'a',1,{actual:{c:300},produced:280});
assert.equal(s.lots[0].qty,200);assert.equal(s.moves[0].taken[0].lotId,s.lots[0].id);
s=sample();s.refs[0].prices=[];assert.equal(E.projectSpend(s,s.projects[0]),null);
s=sample();s.projects.unshift({...s.projects[0],id:'early',date:E.today()});
assert.equal(E.shopping(s)[0].missing,500);
console.log('28 tests initiaux et vérifications complémentaires réussis');
const script=fs.readFileSync('index.html','utf8').split('<script>\n')[1].split('</script>')[0];
new vm.Script(script);
const dom={addEventListener(){},querySelector(){return dom},querySelectorAll(){return []}};
vm.runInNewContext(script.split('/* ---- démarrage ---- */')[0]+['sync','scan','glossary','catalog','cook','plan','timer'].map(x=>fs.readFileSync(x+'.js','utf8').replace('\nsyncInit();','')).join('\n')+`
loadExample();
const m={items:[{planned:30,made:20,sold:15,lost:1,price:3,unitCost:1}],fee:5,other:3};const mt=mkTotals(m);if(mt.result!==17||mt.unsold!==4)throw Error('marché');R={v:'marketday',id:S.markets[0].id};if(!VIEWS.marketday().includes('Fabriqué'))throw Error('saisie');
for(const v of ['home','courses','market','recipes','projects','stocks','recipe','project']){
 R={v,id:v==='recipe'?S.recipes[0].id:S.projects[0].id,sub:''};
 let html=VIEWS[v]();if(!html||html.includes('NaN'))throw Error(v);
 console.log(v,html.length);
}`,{document:dom,window:{},console,setTimeout,clearTimeout});
