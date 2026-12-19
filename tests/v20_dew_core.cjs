const assert=require('node:assert/strict');require(process.argv[2]||'../site/dew-core.js');
const M=globalThis.PetalDewCore;
for(const order of [[0,1,2,'core'],['core',2,1,0],[0,'core',1,2]]){
 const q=M.create(500,500);
 for(const id of order)assert.equal(M.note(q,id,106,id==='core'?17:66,'arcane',true),true);
 assert.equal(M.resolve(q,106).verdict,'failed');
 assert.equal(M.report(q).coreDamage,17);
 assert.deepEqual(M.report(q).down,[true,true,true]);
 assert.equal(M.note(q,'core',107,38,'physical'),false);
}
const q=M.create(500,500);
 for(const id of [0,1,2])M.note(q,id,193+id,85,'arcane',true);
 const r=M.resolve(q,199);
 assert.equal(r.verdict,'preserved');assert.equal(M.resolve(q,202),r);assert.equal(M.report(q).events.length,6);
const b=M.create(500,500);assert.equal(M.beat(b,0,b.center,143),false);assert.equal(M.beat(b,0,b.arms[0],144),true);assert.equal(M.beat(b,0,b.arms[0],145),false);
console.log('Dew integrity: actual simultaneous ordering, no false core-preserve, held verdict and pulse radius PASS');
