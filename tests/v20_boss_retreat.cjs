const assert=require('node:assert/strict');require(process.argv[2]||'../site/ice-shelf.js');require(process.argv[3]||'../site/boss-retreat.js');
const R=globalThis.PetalBossRetreat;
for(const mode of ['rail','cover']){
 const q=R.create(500,500,mode),gate=q.gate,sign=q.dir;
 assert.equal(R.act(q,q.muster,5),false);assert.equal(R.act(q,q.muster,1),'withdraw');
 const source={x:gate.x+sign*30,y:gate.y},origin={x:gate.x-sign*30,y:gate.y};
 assert.equal(R.cross(q,source,origin),false);assert.equal(R.cross(q,origin,{x:gate.x,y:gate.y}),false);
 assert.equal(R.cross(q,{x:gate.x,y:gate.y},source),true);assert.equal(R.cross(q,origin,source),true);
 assert.equal(R.cross(q,{...origin,y:gate.y+100},{...source,y:gate.y+100}),false);
 assert.equal(R.complete(q,160,false),false);assert.equal(q.finish,null);
 assert.equal(R.complete(q,160,true),true);assert.equal(R.complete(q,171,true),false);
}
const q=R.create(500,500,'cover');R.act(q,q.muster,1);
const p={x:q.source.x+330,y:q.source.y+77};
assert.equal(R.step(q,p,3.5,q.cover).pulse,0);assert.equal(q.covered,1);
assert.equal(R.step(q,p,4.3,[]).pulse,1);R.injury(q,259,37);assert.equal(R.report(q).taken,37);
console.log('Retreat gate: true directional crossing, wrong band rejection, real occlusion, fatal no exit PASS');
