(function(g){
'use strict';
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),T=t=>Math.round(t*60);
function create(cx,cy){
 return {phase:'rooted',origin:{x:cx,y:cy,r:49},lockedAt:0,cut:null,route:null,end:null,travel:0,attempts:0,arrived:null,
   routes:{short:{x:cx-166,y:cy+12,r:52},cover:{x:cx+286,y:cy+182,r:59}},
   hazard:{y:cy+4,min:cx-230,max:cx-76,h:56},lastPulse:-1,trace:[],hurt:0,lastP:null};
}
function can(q,p){
 if(q.phase==='rooted'&&d(q.origin,p)<=q.origin.r)return {id:'unhook',text:'切断脚下锁环 · 不依赖位移'};
 if(q.phase==='free'){
  for(const [id,g] of Object.entries(q.routes))if(d(p,g)<=g.r&&q.arrived===id)return {id,text:id==='short'?'实际走出近侧危线':'实际走出远侧护线'};
 }
 return null;
}
function act(q,p,t){
 const a=can(q,p);if(!a)return false;
 const tick=T(t);
 if(a.id==='unhook'){
  q.phase='free';q.cut=tick;q.lastP={x:p.x,y:p.y};
  q.trace.push({type:'unhook',tick,x:p.x,y:p.y});return 'unhook';
 }
 q.phase='done';q.route=a.id;q.end=tick;
 q.trace.push({type:'actual-exit',tick,route:a.id,travel:q.travel});
 return a.id;
}
function step(q,p,t,voluntary){
 if(q.phase!=='free')return false;
 const tick=T(t),n=Math.floor(tick/98);
 if(q.lastP){const delta=d(q.lastP,p);if(voluntary&&delta>.001){q.travel+=delta;q.attempts++;}}
 const near=Object.entries(q.routes).find(([,o])=>d(p,o)<=o.r)?.[0]??null;
 if(!near)q.arrived=null;else if(voluntary)q.arrived=near;
 q.lastP={x:p.x,y:p.y};
 const h=q.hazard;
 if(tick%98!==67||q.lastPulse===n||!(p.x>h.min-p.r&&p.x<h.max+p.r&&Math.abs(p.y-h.y)<h.h+p.r))return false;
 q.lastPulse=n;return true;
}
function injury(q,t,a){q.hurt+=a;q.trace.push({type:'pulse',tick:t,damage:a});}
function status(q){return q.phase==='rooted'?'低血脱钩 · 已定身 · 可先切断锁环':q.phase==='free'?'锁环已断 · 西近有脉冲，东远有遮挡':'实走撤回 · 无奖励';}
function draw(ctx,q,t,reduced){
 const a=q.origin,h=q.hazard,c=t%98;
 ctx.save();ctx.strokeStyle=q.phase==='rooted'?'#f4ae99':'#b5d19d';ctx.lineWidth=3;ctx.beginPath();ctx.arc(a.x,a.y,a.r,0,Math.PI*2);ctx.stroke();
 if(c>=38&&c<=73){ctx.fillStyle=c===67?'#fca99788':'#e8986a47';ctx.strokeStyle='#ffdcb1';ctx.setLineDash(c===67?[]:[8,8]);ctx.beginPath();ctx.rect(h.min,h.y-h.h,h.max-h.min,h.h*2);ctx.fill();ctx.stroke();ctx.setLineDash([]);}
 for(const [id,p] of Object.entries(q.routes)){ctx.strokeStyle=id==='short'?'#ffd6a7':'#bcf4bf';ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.stroke();}
 ctx.restore();
}
function report(q){return Object.freeze({cut:q.cut,route:q.route,finish:q.end,travel:q.travel,loss:q.hurt,trace:Object.freeze(q.trace.map(o=>Object.freeze({...o})))});}
g.PetalTetherEscape=Object.freeze({create,can,act,step,injury,status,draw,report});
})(globalThis);
