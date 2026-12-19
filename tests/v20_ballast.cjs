const assert=require('node:assert/strict');
require('../site/sand-ridge.js');
const api=globalThis.PetalSandRidge;
const state=load=>api.create(0,0,24,load);
const at=(r,id,t)=>api.act(r,api.pin(r,id),t);
for(const [mode,expected,scale] of [['heavy',3,.8],['light',1,1.2],['normal',1,1]]){
 const r=state(mode);
 assert.equal(r.payload?.dash??1,scale);
 assert.equal(r.payload?.capacity??1,expected);
 assert(!at(r,'gorge',0));
 for(const [i,k] of ['north','south','ridge'].entries())assert(at(r,k,i));
 assert(!at(r,'sample',3));
 api.bound(r,{x:130,y:-175,r:24},3);
 assert(at(r,'sample',4));
 if(r.payload){
  assert.equal(r.phase,'load');assert(!at(r,'camp',5));
  for(const [i,k] of ['amber','mica'].entries()){
   assert.equal(at(r,k,6+i),mode==='heavy');
   assert(!at(r,k,8+i));
  }
  assert(at(r,'seal',10));assert.equal(r.payload.cargo.length,expected);
  assert(!at(r,'amber',11));
  const result=api.receipt(r);assert(Object.isFrozen(result)&&Object.isFrozen(result.cargo));
 }else assert.equal(api.receipt(r),null);
 assert(!at(r,'camp',12));
 api.bound(r,{x:-130,y:-175,r:24},12);assert(at(r,'camp',13));assert.equal(r.phase,'done');assert(!at(r,'camp',14));
}
console.log('Sand ballast: true per-load bounds, duplicate refusal, east-to-west returns, frozen payload, old no-module path PASS');
