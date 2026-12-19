const assert=require('node:assert/strict');require('../site/return-trial.js');
const api=globalThis.PetalReturnTrial,h={x:0,y:0,r:50},s={x:100,y:25,r:40},short={x:50,y:40,r:25},long={x:80,y:-60,r:25},points={start:h,seed:s,paths:{short:[h,short,s],long:[h,long,s]}};
for(const [mode,route,here] of [['light','short',short],['guard','long',long]]){
 const run=api.create('returnGarden',{gear:mode,route:route==='short'?'long':'short'},points);
 assert.equal(run.route,route);assert.equal(api.supplyProfiles[mode].budget,2);
 assert(!api.supply(run,s,3,()=>assert.fail('out-of-radius')));
 assert(!api.supply(run,here,3,()=>0));assert.equal(run.gear.stock,1);
 assert(api.supply(run,here,4,()=>17));assert(!api.supply(run,here,4,()=>assert.fail('spent')));
 assert.equal(api.report(run).gear.used.healed,17);assert(Object.isFrozen(api.report(run).gear));
}
assert.equal(api.create('returnGarden',{route:'short'},points).gear,null);
assert.equal(api.create('returnOcean',{gear:'light',route:'long'},points).gear,null);
console.log('Return gear: equal budget, real site restriction, full HP no spend, exact one use and original routes unaffected PASS');
