'use strict';
const assert=require('node:assert/strict');
require('../site/ceiling-exit.js');
const x=globalThis.PetalCeilingExit,q=x.create(500,500),p={...q.target};
assert.equal(x.keep(q,p,q.barrier-1),false);
assert.equal(p.x,q.barrier);
assert.equal(x.act(q,q.ceilings[0],1,false),'probe');
assert.equal(x.act(q,q.ceilings[0],2,true),'blocked');
assert.equal(q.layer,'cave');
for(const i of [1,2]){
 const w=x.create(500,500),thin=w.ceilings[i];
 assert.equal(x.act(w,thin,4,true),'blocked');
 assert.equal(x.act(w,thin,5,false),'probe');
 assert.equal(x.act(w,thin,6,true),'ascend');
 assert.deepEqual(w.ascent,{id:thin.id,t:6,x:thin.x,y:thin.y});
 assert.equal(x.keep(w,{...w.target},w.barrier-1),true);
 assert.equal(x.act(w,w.target,90,false),'done');
 assert.equal(x.report(w).layer,'surface');
}
console.log('Ceiling exit: genuine cave barrier, thick/refused unknown ceiling, two physical layer changes and real endpoint.');
