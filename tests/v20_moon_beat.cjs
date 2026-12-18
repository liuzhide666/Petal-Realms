const assert=require('node:assert/strict');require(process.argv[2]||'../site/moon-beat.js');
const M=globalThis.PetalMoonBeat;
for(const id of [0,1]){
 const q=M.create(500,500);
 assert.equal(M.act(q,q.spots[id],50/60),false);
 assert.equal(M.open(q,0,24),false);
 assert.equal(M.open(q,1,24),false);
 assert.equal(M.act(q,q.spots[id],54/60),'shift');
 assert.equal(M.split(q),true);
 for(let t=55;t<288;t++)assert.ok(!(M.open(q,0,t)&&M.open(q,1,t)));
 assert.equal(M.accept(q,id,60,95,true),false);
 assert.equal(M.accept(q,id,102,139,true),true);
 assert.equal(M.can(q,q.spots[id^1],60/60),null);
 assert.equal(M.accept(q,id^1,168,139,true),true);
 assert.deepEqual(M.report(q).down,[true,true]);assert.equal(M.report(q).result,168);
}
const q=M.create(500,500);
assert.equal(M.pulse(q,0,{x:0,y:0,r:16},144),false);
assert.equal(M.pulse(q,0,{...q.bodies[0],r:16},145),true);
assert.equal(M.pulse(q,0,q.bodies[0],146),false);
assert.equal(M.pulse(q,0,q.bodies[0],157),false);
assert.equal(M.pulse(q,0,q.bodies[0],288),true);
console.log('Moon beat: no coincident open states after shift; reversible timing, pulse side, full receipt PASS');
