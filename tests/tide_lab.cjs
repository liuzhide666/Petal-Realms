const assert=require('node:assert/strict');require('../site/trials.js');
const t=globalThis.PetalTrials;
for(const [tier,counts] of [['calm',[4,6,8]],['surge',[8,12,16]]]){
 for(let wave=1;wave<=3;wave++){
  const p=t.labPlan(tier,wave,520,0,0),again=t.labPlan(tier,wave,520,0,0);
  assert.deepEqual(p,again);assert.equal(p.spawns.length,counts[wave-1]);
  assert.ok(p.spawns.length<=t.limits.population);
  assert.ok(p.spawns.every(e=>e.x>0&&Math.hypot(e.x,e.y)<t.limits.radius));
  assert.ok(p.spawns.some(e=>e.t==='jelly')&&p.spawns.some(e=>e.t==='crab'));
  assert.equal(p.spawns.some(e=>e.elite),tier==='surge');
 }
}
assert.equal(t.inLabMark({x:-180,y:0},0,0,false),true);
assert.equal(t.inLabMark({x:-180+58,y:0},0,0,false),false);
assert.equal(t.inLabMark({x:-360,y:0},0,0,true),true);
assert.equal(t.inLabMark({x:-360,y:0},0,0,false),false);
assert.ok(t.beach.surge.warning<t.beach.calm.warning);
assert.throws(()=>t.labPlan('no',1,520,0,0));
console.log('Tide Lab formation, clearance, deterministic counts, cap, roles and mark contract PASS');
