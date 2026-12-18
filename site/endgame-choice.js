(function(g){
'use strict';
const far=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const within=(a,b)=>far(a,b)<=b.r;
function create(x,y){
 const at=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {start:at(0,0,45),hold:at(-62,30,56),gear:at(105,-78,40),exit:at(-225,90,58),hazard:at(39,28,97),
  phase:'open',choice:null,begin:null,end:null,qualifyingTicks:0,secured:false,hit:null,swaps:0,completed:null,pressure:0};
}
function can(q,p,alt){
 if(q.phase==='done')return null;
 if(alt&&q.choice===null&&within(p,q.gear))return {id:'swap',text:'在短暂整备点切到保命构筑'};
 if(!alt&&q.choice===null&&within(p,q.hold))return {id:'hold',text:'选择护圈守住这轮冲击'};
 if(!alt&&within(p,q.exit)){
  if(!q.choice)return {id:'evacuate',text:'直接带着剩余生命撤出'};
  if(q.choice==='swap'||q.secured)return {id:'shelter',text:'记录保命措施并撤出'};
 }
 return null;
}
function select(q,p,t,alt){
 const a=can(q,p,alt);if(!a)return null;
 if(a.id==='hold'){q.choice='hold';q.begin=t;return a.id;}
 if(a.id==='swap'){q.choice='swap';q.begin=t;q.swaps++;return a.id;}
 q.phase='done';q.end=t;q.completed=a.id;return a.id;
}
function tick(q,p,t,guard,hp){
 if(q.phase!=='open'||q.choice!=='hold'||q.secured)return false;
 if(within(p,q.hold)&&guard&&hp>0)q.qualifyingTicks++;
 else q.qualifyingTicks=0;
 if(q.qualifyingTicks>=39){q.secured=true;return true;}return false;
}
function report(q){return Object.freeze({choice:q.choice,qualifyingTicks:q.qualifyingTicks,swaps:q.swaps,completed:q.completed,begin:q.begin,end:q.end,pressure:q.pressure});}
g.PetalEndgameChoice=Object.freeze({create,can,select,tick,report});
})(globalThis);
