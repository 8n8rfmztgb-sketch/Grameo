const E=require('./engine'),{seedState}=require('./seed'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
for(const scope of ['project','recipe']){
const S=seedState(),ACT={},P=id=>E.proj(S,id);
let html='',build,values={};
const ctx=vm.createContext({S,E,P,ACT,document:{addEventListener(){},querySelector:()=>({value:scope})},
 $:id=>values[id.slice(1)]!=null,val:id=>values[id],nf:String,esc:String,qi:String,fdl:String,ico:String,q:String,byFr:(a,b)=>a.name.localeCompare(b.name),
 sheet:(t,b)=>{if(t==='Remplacer')build=b;html=b()},sheetBack:()=>html=build(),refreshSheet:()=>html=build(),closeSheet(){},toast(){},commit:(t,f)=>{f();return true}});
vm.runInContext(fs.readFileSync('remplacer.js','utf8'),ctx);
S.settings.onboarded=true; S.ings=[['a','Beurre doux'],['b','Beurre'],['c','Fleur de sel']].map(([id,name])=>({id,name,unit:'g',cat:'Divers',alg:{},syn:[]}));
S.refs=[{id:'pr',ingId:'b',name:'Belle des prés doux',brand:'Belle des prés',unit:'g',size:250,prices:[]}];
E.addLot(S,{ingId:'b',refId:'pr',qty:250,unitCost:.007});
S.recipes=[{id:'rc',name:'Gâteau',lines:[{id:'a',type:'i',qty:270}],yield:400}];
S.projects=[{id:'p',name:'Test',date:E.today(),items:[{recipeId:'rc',id:'it',factor:1}],extras:[]}];
ACT.subStart({dataset:{id:'a',p:'p'}});
ACT.subOpen({dataset:{i:'0'}});
assert.ok(!html.includes('Fleur de sel'));
assert.match(ctx.subChoices('beurre pres'),/Belle des prés doux/);
ACT.subChoose({dataset:{id:'ref_pr'}});
assert.match(html,/Belle des prés doux/);
assert.match(html,/value="270"/);
values={sbQ0:'270',sbU0:'g'};
ACT.subAdd();ACT.subDel({dataset:{i:1}});
assert.match(html,/Belle des prés doux/);
ACT.subGo();
assert.equal(E.projectNeeds(S,P('p')).ing.ref_pr,270);
assert.equal(S.lots[0].qty,250);
assert.equal(S.recipes[0].lines[0].refId,scope==='recipe'?'pr':undefined);
console.log(scope,'OK');
}
