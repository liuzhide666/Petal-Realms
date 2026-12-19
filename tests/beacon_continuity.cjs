const assert=require('node:assert/strict');
require('../site/local-coop.js');
const api=globalThis.PetalLocalCoop;
for(const next of ['first','replacement']){
 let now=0;
 const channel={postMessage(){},close(){}};
 const q=api.create(0,0,{mode:'pair',code:'TEST',seat:'self',now:()=>now,channelFactory:()=>channel});
 const receive=(id,seq)=>channel.onmessage({data:{v:1,id,seq,site:'right'}});
 receive('first',1);
 for(let t=1;t<api.hold;t++)api.step(q,q.left,t);
 assert.equal(q.held,api.hold-1);
 now=1501;
 receive(next,2);
 api.step(q,q.left,api.hold);
 assert.equal(q.open,null,'expired partner must not transfer charged ticks');
 assert.equal(q.held,1);
 for(let t=1;t<api.hold;t++)api.step(q,q.left,api.hold+t);
 assert.equal(q.open.mode,'pair');
 api.finish(q);
}
console.log('PASS: late refresh and replacement both require a fresh hold');
