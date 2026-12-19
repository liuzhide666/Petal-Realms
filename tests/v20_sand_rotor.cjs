const assert=require('node:assert/strict');
require('../site/ice-shelf.js');require('../site/sand-rotor.js');
const R=globalThis.PetalSandRotor;
for(const order of [[0,1],[1,0]]){
 const q=R.create(500,500);
 assert.equal(R.cast(q).at(-1).id,'west-turn');
 assert.equal(R.act(q,q.retreat,1),false);
 assert.equal(R.act(q,q.pillars[order[0]],1),'rotate');
 assert.equal(R.act(q,q.pillars[order[1]],1.1),false);
 for(let i=61;i<180;i++)assert.equal(R.step(q,q.retreat,i/60,()=>true).open,false);
 assert.equal(R.act(q,q.pillars[order[1]],3),'rotate');
 assert.equal(R.cast(q).at(-1).id,'wall-ray');
 for(let i=181;i<299;i++)assert.equal(R.step(q,q.retreat,i/60,()=>false).open,false);
 assert.equal(R.step(q,q.retreat,320/60,()=>true).open,true);
 assert.equal(R.act(q,q.retreat,5.5),false);assert.equal(R.act(q,q.mark,5.6),false);
 R.step(q,{x:q.wall.x-75,y:q.wall.y},5.7,()=>true);R.step(q,{x:q.wall.x+58,y:q.wall.y},5.8,()=>true);
 assert.equal(R.act(q,q.mark,6),'claim');assert.equal(R.act(q,q.retreat,7),'return');
 assert.deepEqual(R.receipt(q).events.map(x=>x.type),['rotation','rotation','breach','cross-wall','claim','return']);
}
const q=R.create(500,500),beam=R.cast(q)[0],p={x:(beam.a.x+beam.b.x)/2,y:beam.a.y,r:16};
assert.equal(R.step(q,p,.3,()=>true).hit,false);assert.equal(R.step(q,p,.8,()=>true).hit,true);
assert.equal(R.step(q,p,1,()=>true).hit,false);
console.log('Rotor: actual beam receivers, timed gating, physical-safety refusal, single arrival PASS');
