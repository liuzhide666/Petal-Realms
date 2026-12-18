const assert=require('node:assert/strict');
require('../site/tide-workshop.js');
const api=globalThis.PetalTideWorkshop;
for(const [tool,n] of [['rope',1],['raft',3]])for(const method of ['rare','field']){
 const run=api.create(tool,0,0,{substitute:true}),build=api.ring(run,'build',0),harvest=api.ring(run,'harvest',0);
 assert.equal(run.stock.reeds,0);assert.equal(run.substitute.rare,1);
 const snap=JSON.stringify(run);
 assert.deepEqual(api.borrowQuote(run,build),{rare:1,reeds:n,deltaRare:-1,deltaReeds:n});assert.equal(JSON.stringify(run),snap);
 assert(!api.borrowQuote(run,harvest));
 assert(!api.act(run,build,0));
 if(method==='rare')assert(api.substitute(run,build,2));else assert(api.act(run,harvest,2));
 assert(!api.substitute(run,build,2));assert.equal(run.stock.reeds,n);
 assert.equal(run.substitute.rare,method==='rare'?0:1);assert.equal(run.substitute.acquired.method,method);
 assert(!api.act(run,harvest,2));assert(api.act(run,build,3));assert.equal(run.stock.reeds,0);
 assert.equal(run.substitute.acquired.reeds,n);assert.equal(run.phase,'divert');
}
console.log('Rare material substitution: exclusive real field pickup or exact one-rarity debit, non-mutating preview, correct assembled material per tool PASS');
