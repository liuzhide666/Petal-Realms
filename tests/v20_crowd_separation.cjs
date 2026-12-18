const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
require('../site/crowd-separation.js');
const {visit}=globalThis.PetalCrowdSeparation;
const html=fs.readFileSync(require('node:path').join(__dirname,'../site/index.html'),'utf8'),from=html.indexOf('const PETAL_WORLD_SCALE='),to=html.indexOf('function actMode(){',from);
const ctx=vm.createContext({Math,Number,PetalCrowdSeparation});vm.runInContext(html.slice(from,to),ctx);
const pair=vm.runInContext('relaxMobPair',ctx);
function trusted(m,clamp,log){
 for(let i=0;i<m.length;i++){
  const a=m[i];if(a.dead)continue;clamp(a);
  for(let j=i+1;j<m.length;j++){const b=m[j];if(b.dead)continue;if(pair(a,b))log.push(i+'-'+j);}
 }
}
const types=['bee','ant','scorpion','crab','spider','mecha','flower','blank'];
const seeds=[1,42,615,2933,5799,203123];
let matched=0,cases=0,densePairs=0,sparseFrac=[];
const wall=(m)=>{
 if(m.x< -320)m.x=-320;
 if(m.y>1400)m.y=1400;
 if(Math.abs(m.x-383)<7&&m.y>80&&m.y<260)m.x-=41;
};
for(const seed of seeds)for(const n of [128,168,220])for(const shape of ['tightlyPacked','cellEdge','lanes','open','large']){
 let s=seed;
 const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296};
 const spread=shape==='tightlyPacked'?122:shape==='lanes'?1100:shape==='open'?4800:480;
 const m=Array.from({length:n},(_,id)=>({id,dead:rnd()<.022,t:types[Math.floor(rnd()*types.length)],facing:rnd()*7-3.5,r:shape==='large'&&id%9===0?122:13+rnd()*42,x:shape==='cellEdge'?(id%2?1:-1)*(Math.floor(rnd()*7)*96+rnd()*.05):rnd()*spread-400,y:shape==='lanes'?(id%4)*180+rnd()*43:rnd()*spread-300}));
 const a=structuredClone(m),b=structuredClone(m);
 for(let k=0;k<12;k++){
  const l=[],r=[];let checked=0;
  const fx=(m)=>{wall(m);};
  trusted(a,fx,l);
  assert.equal(visit(b,fx,(x,y)=>{checked++;if(!pair(x,y))return false;r.push(x.id+'-'+y.id);return true;}),true);
  assert.deepEqual(l,r,'ordered trace seed '+seed+' '+shape+' '+k);
  assert.deepEqual(a,b,'positions after dynamic updates seed '+seed+' '+shape+' '+k);
  matched+=l.length;cases++;if(shape==='open')sparseFrac.push(checked/(n*(n-1)*.5));if(shape==='tightlyPacked')densePairs+=l.length;
 }
}
assert(densePairs>5000&&sparseFrac.every(x=>x<.2));
assert.equal(visit([{r:5,x:0,y:0}],()=>assert.fail('fallback should not modify'),()=>false),false);
assert.equal(visit(Array.from({length:168},()=>({r:900,x:0,y:0})),()=>assert.fail('invalid path should not modify'),()=>false),false);
console.log(JSON.stringify({cases,matchedOrderedContacts:matched,densePairs,maxOpenFraction:Math.max(...sparseFrac)}));
