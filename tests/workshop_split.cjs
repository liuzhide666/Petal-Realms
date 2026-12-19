const a=require('node:assert/strict');
require('../site/tide-workshop.js');
const w=globalThis.PetalTideWorkshop;
for(const [tool,success] of [['rope',true],['raft',true],['rope',false],['raft',false]]){
 const r=w.create(tool,0,0,{alternate:true,rate:.64}),p={x:-340,y:0,r:22};
 let calls=0;
 const original=JSON.stringify(r);
 a.ok(w.splitQuote(r,p).canRefine);a.equal(JSON.stringify(r),original);a.equal(calls,0);
 const rng=()=>{calls++;return success?.59:.99};
 a.equal(w.refine(r,{x:80,y:0},0,rng),false);
 a.equal(w.refine(r,p,1,rng),true);
 a.equal(w.refine(r,p,1.1,rng),false);
 a.equal(r.split.braided,Number(success));a.equal(calls,success?1:2);
 a.equal(r.split.attempt.spent,success?5:4);
 a.ok(w.act(r,p,1.3));
 a.equal(r.split.usedBraided,success);a.equal(r.split.braided,0);
 a.equal(w.half(r),tool==='raft'?40:success?70:58);
 a.equal(w.settleDelay(r),tool==='raft'?(success?.85:1.25):0);
}
const old=w.create('rope',0,0);a.equal(w.splitQuote(old,{x:-340,y:0}),null);
console.log('Workshop split: no RNG for preview, one actual bounded roll and material spend per option, meaningful reach or settle, old no-alt path PASS');
