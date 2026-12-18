const assert=require('node:assert/strict');
require('../site/ice-shelf.js');
const M=globalThis.PetalIceShelf;
for(const deny of [false,true]){
 const q=M.create(400,401),dt=1/60,start=20;
 assert.equal(M.act(q,q.retreat,start*dt),false);
 assert.equal(M.act(q,q.lure[0],start*dt),'bait');
 for(let i=start+1;i<start+160;i++)M.step(q,i*dt,{...q.retreat,r:16},p=>!deny||p.id!==1);
 if(deny){assert.equal(q.breaks.length,0);assert.equal(q.stage,0);continue}
 assert.deepEqual(q.breaks,[1]);assert.equal(q.stage,1);
 assert.equal(M.act(q,q.lure[1],180*dt),'bait');
 for(let i=181;i<=345;i++)M.step(q,i*dt,{...q.retreat,r:16},()=>true);
 assert.deepEqual(q.breaks,[1,2]);assert.equal(q.phase,'flank');
 assert.equal(M.sideHit(q,q.retreat,6,345,true),false);
 assert.equal(M.sideHit(q,q.flanks[0],6,346,false),false);
 assert.equal(M.sideHit(q,q.flanks[0],6,347,true),true);
 assert.equal(M.act(q,q.flanks[0],348*dt),false);
 assert.equal(M.act(q,q.retreat,360*dt),'retreat');
 assert.equal(M.act(q,q.retreat,361*dt),false);
 assert.equal(M.receipt(q).phase,'done');
}
assert.equal(M.segmentDistance({x:3,y:2},{x:0,y:0},{x:0,y:0}),Math.hypot(3,2));
console.log('Ice sweep and atomic egress rejection, wrong position, correct retreat PASS');
