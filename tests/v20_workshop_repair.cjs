const assert=require('node:assert/strict');
require('../site/tide-workshop.js');
const api=globalThis.PetalTideWorkshop;
for(const tool of ['rope','raft'])for(const choice of ['repair','salvage']){
 const run=api.create(tool,0,0,{repair:true}), old=api.create(tool,0,0);
 const step=(id,lane=130,t=2)=>api.act(run,api.ring(run,id,lane),t);
 assert(!api.repairQuote(run,api.ring(run,'build',0)));
 assert(step('build',0));assert(step('divert',-130));assert(step('first',130));
 api.step(run,20);const whole=api.half(run);assert.equal(whole,api.half(old));
 api.bound(run,{x:100,y:130,r:14});assert.equal(run.side,1);assert.equal(api.half(run),whole-16);
 assert(step('second'));assert(step('sample'));assert.equal(run.phase,'repair');
 const point=api.ring(run,'repair',130),original={...run.stock};
 const quote=api.repairQuote(run,point);
 assert.deepEqual(quote,{patchedHalf:whole,salvageHalf:whole-16,salvageFiber:1,salvageReed:1});
 assert.deepEqual(run.stock,original);
 assert(api.service(run,point,30,choice));for(const action of ['repair','salvage'])assert(!api.service(run,point,30,action));
 assert.equal(run.repair.kit,0);
 assert.deepEqual(run.stock,choice==='repair'?original:{fiber:original.fiber+1,reeds:original.reeds+1});
 const edge={x:-200,y:130+(whole-8),r:16};
 api.bound(run,edge);assert.equal(run.side,choice==='repair'?-1:1);
 if(run.side===1)api.bound(run,{x:-200,y:130,r:16});
 assert(step('return',0,40));assert.equal(run.phase,'done');
}
console.log('Repair or salvage: visible exact consequences, one transaction, genuine swimmable geometry, isolated return: PASS');
