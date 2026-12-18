const assert=require('node:assert/strict');require('../site/tide-workshop.js');
const w=globalThis.PetalTideWorkshop;
for(const [tool,lane] of [['raft',130],['rope',-130]]){
 const run=w.create(tool,0,0),p={x:-340,y:0,r:12};
 assert.equal(w.can(run,p,0).key,'build');
 assert.equal(w.act(run,p,0),true);
 assert.equal(w.act(run,p,0),false);
 assert.deepEqual(run.stock,tool==='raft'?{fiber:2,reeds:0}:{fiber:0,reeds:2});
 p.x=90;w.bound(run,p);assert.equal(p.x,-42);
 p.x=-235;p.y=-lane;assert.equal(w.act(run,p,.5),true);assert.equal(run.divertedTo,-lane);assert.equal(run.availableLane,lane);
 p.x=-110;p.y=-lane;assert.equal(w.act(run,p,.75),false);p.y=lane;assert.equal(w.act(run,p,1),true);
 w.step(run,2);assert.equal(run.phase,tool==='raft'?'settle':'second');
 w.step(run,2.25);assert.equal(run.phase,'second');
 p.x=116;p.y=-lane;w.bound(run,p);assert.equal(p.x,-42);
 p.x=116;p.y=lane;w.bound(run,p);assert.equal(run.side,1);
 assert.equal(w.act(run,p,3),true);
 p.x=315;assert.equal(w.act(run,p,4),true);
 p.x=-120;w.bound(run,p);p.x=-340;p.y=0;assert.equal(w.act(run,p,5),true);
 assert.equal(w.act(run,p,6),false);
 assert.equal(run.sample,tool==='raft'?'原湿水样':'干岸潮痕');
 assert.deepEqual(run.steps.map(a=>a.key),['build','divert','first','second','sample','return']);
}
console.log('Tide Workshop inventory, geometry, time boundary and non-repeatable return PASS');
