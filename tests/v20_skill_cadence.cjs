const assert=require('node:assert/strict');require('../site/skill-cadence.js');
const api=globalThis.PetalSkillCadence;
for(const key of Object.keys(api.order)){
 const pair=api.order[key],r=api.create(key);
 assert(!api.feed(r,pair.second,2));assert.equal(r.wrong,1);
 assert(!api.feed(r,pair.first,3));assert(!api.feed(r,pair.second,3));assert.equal(r.discardedSameTick,1);assert.equal(api.view(r,3).stage,1);
 assert(!api.feed(r,'heal',6));assert.equal(r.lastRelevant,3);
 const good=api.feed(r,pair.second,3+api.span);
 assert.equal(good.field,pair.field);assert.equal(good.bonus,pair.bonus);assert.equal(api.view(r,900).stage,2);
 assert(!api.feed(r,pair.first,901));assert(!api.feed(r,pair.second,902));assert.equal(api.receipt(r).paired,good);assert(Object.isFrozen(good));
 const x=api.create(key);api.feed(x,pair.first,100);assert.equal(api.view(x,461).stage,0);assert(!api.feed(x,pair.second,461));assert.equal(x.wrong,1);
}
console.log('Skill cadence: order, true first-in-tick, inclusive six seconds, irrelevant skill isolation and one real bonus contract PASS');
