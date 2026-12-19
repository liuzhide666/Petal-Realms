const assert=require('node:assert/strict');
require('../site/tide-mirror.js');
const M=globalThis.PetalTideMirror;
for(const reverse of [false,true]){
 const run=M.create(7,8,100,10),atk=(target,tick,amount=5,shattered=false,atLens=true)=>M.hit(run,{target,tick,amount,shattered,atLens,channel:'arcane'});
 assert.equal(M.atLens(run,{x:161,y:10}),true);assert.equal(M.atLens(run,{x:162,y:10}),false);
 assert.equal(atk(9,42),null);assert.equal(atk(8,42,0),null);
 const same=[()=>atk(8,42,13,true),()=>atk(7,42,19)];if(reverse)same.reverse();same.forEach(f=>f());
 assert.equal(run.coreDamage,19);assert.equal(run.echoDamage,13);assert.equal(run.confirmTick,null);
 assert.equal(atk(8,43),null);
 assert.equal(atk(7,43,12,false,false).confirmed,false);
 assert.equal(atk(7,44,11).confirmed,true);assert.equal(atk(7,45,11).confirmed,false);
 assert.deepEqual(M.receipt(run).events.map(x=>x.tick),[42,42,43,44,45]);assert.ok(Object.isFrozen(M.receipt(run).events));
}
console.log('Mirror: exact identity, any same-tick ordering, geometric boundary, no repeated reveal, frozen receipt PASS');
