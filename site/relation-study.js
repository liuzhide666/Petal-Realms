(function(g){
'use strict';
const delta=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function create(zone,a,b){return {zone,pair:[a,b],seen:new Set(),consecutive:0,last:null,evidence:null,start:null,receipt:null,maxShift:0,begin:null,attempts:0};}
function step(q,p,living,t,ready,quiet=true){
 if(!quiet){q.consecutive=0;q.last=null;return false;}
 if(q.receipt||q.evidence||t%10!==0)return false;
 const [a,b]=q.pair;
 const active=living.filter(m=>!m.dead&&(m.t===a||m.t===b)&&delta(m,p)<=300&&ready(m));
 for(const m of active)q.seen.add(m.t);
 let best=null;
 for(const x of active)if(x.t===a)for(const y of active)if(y.t===b){
  const open=delta(x,y);if(open>126||open<25)continue;
  if(!best||open<best.distance)best={a:x,b:y,distance:open};
 }
 if(!best){q.consecutive=0;q.last=null;return false;}
 const key=best.a.id+':'+best.b.id;
 const xy={x:(best.a.x+best.b.x)/2,y:(best.a.y+best.b.y)/2};
 if(q.last?.key!==key||delta(q.last.xy,xy)>95){q.consecutive=0;q.start=t;q.begin={...xy,distance:best.distance};q.maxShift=0;q.attempts++;}
 q.maxShift=Math.max(q.maxShift,delta(q.begin,xy),Math.abs(q.begin.distance-best.distance));
 q.consecutive=Math.min(9,q.consecutive+1);q.last={key,xy,distance:best.distance};
 if(q.consecutive>=9&&q.maxShift>=4){
  q.evidence={tick:t,start:q.start,key,x:xy.x,y:xy.y,first:a,second:b,behavior:'共同出现于相邻活动范围',distance:best.distance,witnessMotion:q.maxShift};
  return true;
 }
 return false;
}
function register(q,t,live){
 if(q.receipt||!q.evidence)return false;
 const ids=q.evidence.key.split(':');if(ids.length!==2||!ids.every(id=>live.some(m=>String(m.id)===id&&!m.dead)))return false;
 q.receipt=Object.freeze({...q.evidence,registeredAt:t,zone:q.zone});return true;
}
function status(q,names){
 if(q.receipt)return '已登记共同栖位';
 if(q.evidence)return '已持续观察 · 可回图鉴登记';
 const unseen=q.pair.filter(id=>!q.seen.has(id)).map(names);
 return unseen.length?'未观察到 '+unseen.join(' / '):'相遇观察 '+q.consecutive+'/9';
}
g.PetalRelationStudy=Object.freeze({create,step,register,status});
})(globalThis);
