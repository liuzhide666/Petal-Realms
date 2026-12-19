/* Exact ordered candidate enumeration for dense, pure separation passes.
 * Candidate cells conservatively cover every possible center of the moving
 * earlier actor within its current cell, not only its pre-contact position. */
(function(g){
'use strict';
const CELL=96,THRESHOLD=128;
const ix=v=>Math.floor(v/CELL);
function safe(m){
 return Number.isFinite(m.r)&&m.r>0&&m.r<=512&&Math.abs(m.x)<1e7&&Math.abs(m.y)<1e7;
}
function visit(living,wall,pair){
 const n=living.length;
 if(n<THRESHOLD)return false;
 let max=0;
 for(const m of living){if(!m.dead){if(!safe(m))return false;max=Math.max(m.r,max)}}
 if(!max)return true;
 const grid=new Map(),x=new Int32Array(n),y=new Int32Array(n),list=[];
 const key=(a,b)=>a*1048576+b;
 function place(i,first=false){
  const m=living[i],a=ix(m.x),b=ix(m.y);
  if(!first){
   if(a===x[i]&&b===y[i])return false;
   const prev=key(x[i],y[i]),bucket=grid.get(prev);
   bucket.delete(i);if(!bucket.size)grid.delete(prev);
  }
  x[i]=a;y[i]=b;
  const k=key(a,b),bucket=grid.get(k);
  if(bucket)bucket.add(i);else grid.set(k,new Set([i]));
  return true;
 }
 for(let i=0;i<n;i++)if(!living[i].dead)place(i,true);
 for(let i=0;i<n;i++){
  const a=living[i];if(a.dead)continue;
  wall(a);place(i);
  const pad=Math.ceil((a.r+max+2)/CELL);
  let j=i;
  for(;;){
   list.length=0;
   for(let gx=x[i]-pad;gx<=x[i]+pad;gx++)for(let gy=y[i]-pad;gy<=y[i]+pad;gy++){
    const bucket=grid.get(key(gx,gy));
    if(bucket)for(const k of bucket)if(k>j)list.push(k);
   }
   list.sort((a,b)=>a-b);
   let refresh=false;
   for(const k of list){
    const b=living[k];j=k;
    if(pair(a,b)){
     place(k);
     if(place(i)){refresh=true;break;}
    }
   }
   if(!refresh)break;
  }
 }
 return true;
}
g.PetalCrowdSeparation=Object.freeze({visit});
})(globalThis);
