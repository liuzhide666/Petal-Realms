const assert=require('node:assert/strict');require('../site/sand-ridge.js');
const w=globalThis.PetalSandRidge;
for(const name of ['ridge','gorge']){
 const s=w.create(0,0,520),p={x:-200,y:0,r:12};
 assert.equal(w.act(s,p,0),false);
 for(const id of ['north','south']){Object.assign(p,w.pin(s,id));assert.ok(w.act(s,p,.5));assert.equal(w.act(s,p,.6),false);}
 Object.assign(p,w.pin(s,name));assert.ok(w.act(s,p,1));
 for(const [age,state] of [[0,'warning'],[2,'gust'],[4.5,'rest'],[8,'warning']]) assert.equal(w.wind(s,1+age).phase,state);
 p.x=70;p.y=name==='ridge'?-175:0;w.bound(s,p,3);
 assert.equal(s.side,name==='ridge'?1:-1);
 if(name==='gorge'){
  assert.equal(p.x,-36);assert.equal(s.blockCount,1);p.x=70;w.bound(s,p,3.1);assert.equal(s.blockCount,1);
  p.x=70;w.bound(s,p,6);assert.equal(s.side,1);
 }
 Object.assign(p,w.pin(s,'sample'));assert.ok(w.act(s,p,6));
 p.x=-70;p.y=name==='ridge'?-175:0;w.bound(s,p,6);assert.equal(s.side,-1);
 Object.assign(p,w.pin(s,'camp'));assert.ok(w.act(s,p,7));
 assert.deepEqual(s.events.map(e=>e.id),['north','south',name,'sample','camp']);
 assert.notEqual(w.wind(s,1).direction,w.wind(s,9).direction);
}
console.log('Sand ridge: two observed flags, alternate direction, exact timestamps, physical fence and complete return PASS');
