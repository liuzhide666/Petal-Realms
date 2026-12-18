const assert=require('node:assert/strict');
require('../site/field-restyle.js');
const a=globalThis.PetalFieldRestyle,gradient={addColorStop(){}};
let creates=0,paints=0;
const noop=()=>{};
const c=new Proxy({createLinearGradient(){return gradient;},drawImage(){paints++;}},{get:(t,k)=>t[k]??noop,set(t,k,v){t[k]=v;return true}});
const r={x:11,y:25,r:18,kind:0},original=JSON.stringify(r);
assert.equal(a.drawRock(c,r,'garden'),false);
global.document={createElement(name){assert.equal(name,'canvas');creates++;return {getContext:()=>c};}};
assert.deepEqual(a.acceptedRegions,['garden','ocean','desert','jungle','hel','ant','sewer','factory','canopy','blacktide','eclipse','aurora','reef']);
for(const z of a.acceptedRegions)for(const kind of [0,1])for(const low of [false,true]){
 assert.equal(a.drawRock(c,{...r,kind},z,{low}),true);
 assert.ok(a.cacheCount()<=12);
}
assert.equal(creates,52);assert.equal(paints,52);
const before=creates;
for(let i=0;i<20;i++)for(const z of ['aurora','reef'])for(const kind of [0,1])for(const low of [false,true])assert.equal(a.drawRock(c,{...r,kind},z,{low}),true);
assert.equal(creates,before,'neighboring material pair stays warm across grade changes');
assert.equal(JSON.stringify(r),original);
assert.equal(a.drawRock(c,r,'unknown'),false);
assert.equal(a.drawRock(c,{...r,r:0},'garden'),false);
assert.equal(a.limits.maxDecodedBytes,12*128*128*4);
console.log('Regional art: 13 originals, 12-texture live LRU, warm wing seam and read-only state PASS');
