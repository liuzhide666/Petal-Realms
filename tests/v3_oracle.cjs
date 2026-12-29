'use strict';
const assert=require('node:assert/strict');
require('../site/v3-core.js');
const {oracleCost,pityChance,pityBatch,mulberry32}=globalThis.PetalV3;
const random=mulberry32(0x536561);
let steps=0;
for(let rank=0;rank<9;rank++){
 const base=rank===7?1:.64/2**rank;
 for(const assisted of [false,true]){
  const cost=oracleCost(rank,0,assisted);
  // Independently sum the tails of the number of failures before the first success.
  let survival=1,mean=5;
  if(assisted){
   for(let k=0;survival>1e-16;k++){
    survival*=Math.max(0,1-base*(1+.08*k));
    mean+=2.5*survival;
   }
  }else mean+=2.5*(1-base)/base;
  assert.equal(cost,Math.ceil(mean));
  let failures=0,spent=0,wins=0;
  for(let i=0;i<60000;i++){
   const chance=assisted?pityChance(base,failures):base;
   assert.ok(chance>=base&&chance<=1);
   if(random()<chance){wins++;spent+=5;failures=0}
   else{spent+=1+Math.floor(random()*4);failures++}
   steps++;
  }
  assert.ok(wins>0&&spent>=5*wins&&spent<=300000);
  console.log({rank,assisted,cost,wins,spent});
 }
}
assert.equal(steps,1080000);
for(const p of [.0025,.16,.64,1])for(const stock of [0,4,5,9,17,25])for(const space of [0,1,4,5]){
 const distribution=Array(6).fill(0);
 function visit(n,k,w,remaining,mass){
  if(n<5||w>=space||!remaining){distribution[w]+=mass;return}
  const chance=Math.min(1,p*(1+.08*k));
  visit(n-5,0,w+1,remaining-1,mass*chance);
  for(let loss=1;loss<=4;loss++)visit(n-loss,k+1,w,remaining-1,mass*(1-chance)/4);
 }
 visit(stock,3,0,5,1);
 const a=pityBatch(p,3,stock,space);
 distribution.forEach((v,i)=>assert.ok(Math.abs(v-a.outputMass[i])<1e-12));
 assert.ok(Math.abs(a.success-(1-distribution[0]))<1e-12);
}
console.log('PASS 1080000 seeded attempts, 18 quotes and 96 exhaustive inventory distributions');
