const assert=require('node:assert/strict');require('../site/tide-phase-choice.js');const a=globalThis.PetalTidePhaseChoice;
const spot={x:20,y:10,r:57},far={x:200,y:10,r:57};
const guard=a.create('guardFirst'),nodes=a.create('nodesFirst');
a.phase(guard,2,100,spot);a.phase(nodes,2,100,spot);
assert(!a.phase(nodes,2,111,spot));
for(let i=0;i<36;i++){assert(!a.observe(nodes,2,140+i,true,true,spot));a.observe(guard,2,140+i,true,true,spot);}
assert.equal(a.current(nodes,2).guardAt,null);
assert.equal(a.current(guard,2).first,'guard');assert(a.node(guard,2,180));assert.equal(a.current(guard,2).nodes,1);
assert.equal(a.ward(guard,2,200,far,true,'tide'),1);assert.equal(a.ward(guard,2,200,spot,false,'tide'),1);assert.equal(a.ward(guard,2,200,spot,true,'star'),1);
assert.equal(a.ward(guard,2,200,spot,true,'tide'),.64);
assert(!a.used(guard,2,200,0,10));assert(a.used(guard,2,200,6.4,10));assert.equal(a.ward(guard,2,205,spot,true,'tide'),1);
assert(a.node(nodes,2,180));for(let i=0;i<36;i++)a.observe(nodes,2,181+i,true,true,spot);
assert.equal(a.current(nodes,2).first,'node');assert.equal(a.ward(nodes,2,218,spot,true,'tide'),.64);
assert.equal(a.ward(nodes,2,607,spot,true,'tide'),1);
a.phase(nodes,3,250,far);assert.equal(a.ward(nodes,2,260,spot,true,'tide'),1);assert.equal(a.ward(nodes,3,260,spot,true,'tide'),1);
for(let i=0;i<36;i++)a.observe(nodes,3,260+i,true,true,far);assert.equal(a.ward(nodes,3,300,far,true,'tide'),.64);
a.countLoss(nodes,2);assert.equal(a.report(nodes).rows.at(-1).loss,2);
const bad=a.create('guardFirst');a.phase(bad,2,0,spot);assert(a.node(bad,2,0));assert(!a.observe(bad,2,1,true,true,spot));assert.match(a.text(bad,20),/已先触节点/);
console.log('Tide phase choice: actual guard readiness, node-first/guard-first, one original wave damage and phase invalidates prior protection PASS');
