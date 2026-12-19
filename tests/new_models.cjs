const a=require('node:assert/strict');
require('../site/new-models.js');
const studio=globalThis.PetalNewModels,shape={rx:19,ry:23};
let baked=0,draws=0;
const noop=()=>{};
const fake=new Proxy({drawImage(){draws++;}},{get(t,k){return k in t?t[k]:noop},set(t,k,v){t[k]=v;return true}});
a.equal(studio.creature(fake,{t:'crab'},shape),false);
global.document={createElement(kind){a.equal(kind,'canvas');baked++;return {getContext:()=>fake}}};
for(const type of studio.types)for(const low of [false,true])a.equal(studio.creature(fake,{t:type},shape,{low}),true);
a.equal(studio.types.length,20);a.equal(draws,40);a.equal(baked,40);
for(const mode of ['normal','attack','defend'])for(const low of [false,true])
 a.equal(studio.avatar(fake,{r:26,x:0,y:0,hpRatio:.8,mode,low}),true);
a.ok(studio.cacheCount()<=34);
a.equal(studio.creature(fake,{t:'unmapped'},shape),false);
a.equal(studio.creature(fake,{t:'crab',colossus:true},shape),false);
a.equal(studio.maxDecodedBytes,34*104*104*4);
console.log('New models: twenty enemy art profiles, three avatar silhouettes, legacy fallback and bounded sprite cache PASS');
