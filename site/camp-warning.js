(function(g){
'use strict';
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function create(cx,cy,kind){
 const camp={x:cx-158,y:cy+95,r:57},post={x:cx-6,y:cy+12,r:65};
 return {phase:'decide',kind:kind==='wind'?'wind':'hostile',camp,post,source:{x:cx+172,y:cy-40,r:38},caller:{x:cx-85,y:cy+55,r:15},origin:{x:cx-204,y:cy+105},confidence:'未确认',cause:'未知',choice:null,observed:0,hp:100,start:null,end:null,trace:[],stamp:null};
}
function can(q,p,t,kind){
 if(q.phase==='decide'||q.phase==='out'&&kind==='retreat'){
  const o=q.phase==='decide'?q.camp:q.caller;
  if(d(p,o)>(q.phase==='decide'?q.camp.r:89))return null;
  return {action:kind==='retreat'?'retreat':'observe',text:kind==='retreat'?'叫侦察员返回营地':q.phase==='decide'?'继续观察以确认警报':'保持安静，继续观察'};
 }
 if(q.phase==='home'&&d(q.camp,p)<=q.camp.r&&d(q.camp,q.caller)<=q.camp.r)return {action:'accept',text:'在营地核对侦察回执'};
 return null;
}
function act(q,p,t,choice){
 const r=can(q,p,t,choice);if(!r)return false;
 const tick=Math.round(t*60);
 if(r.action==='accept'){q.phase='done';q.end=tick;q.trace.push({type:'returned',tick,confidence:q.confidence,cause:q.cause});return 'done';}

 q.phase=r.action==='retreat'?'in':'out';q.choice=r.action;q.start??=tick;
 q.trace.push({type:r.action,tick,confidence:q.confidence});
 return r.action;
}
function los(a,b,rocks){
 const dx=b.x-a.x,dy=b.y-a.y,dd=dx*dx+dy*dy;
 return !rocks.some(o=>{
  const t=dd===0?0:((o.x-a.x)*dx+(o.y-a.y)*dy)/dd;
  return t>0&&t<1&&Math.hypot(a.x+dx*t-o.x,a.y+dy*t-o.y)<o.r+4;
 });
}
function step(q,t,dt,move,rocks,source){
 if(!['out','in'].includes(q.phase))return false;
 const tick=Math.round(t*60),out=q.phase==='out',goal=out?q.post:q.camp,p=q.caller;
 const dx=goal.x-p.x,dy=goal.y-p.y,L=Math.hypot(dx,dy);
 if(L>7){const n=Math.min(L,dt*(out?155:224));move(p,dx/L*n,dy/L*n);}
 if(out){
  const near=d(q.post,p)<q.post.r*.65,real=source&&source.visible===true&&los(p,source,rocks)&&d(p,source)<248;
  if(near&&real)q.observed++;else q.observed=Math.max(0,q.observed-1);
  if(q.observed>=84){
   q.cause=source.kind==='wind'?'风击松动的标铃':'生物已现身';q.confidence='已确认';q.stamp=tick;
   q.trace.push({type:'confirmed',tick,source:source.id,cause:q.cause,observed:q.observed});
   q.phase='in';return true;
  }
 }else if(d(q.camp,p)<41){q.phase='home';q.trace.push({type:'back',tick,confidence:q.confidence});}
 return false;
}
function status(q){return '营地警报 · '+q.confidence+' · '+q.cause+' · '+(q.phase==='decide'?'在营地选撤回或继续':q.phase==='out'?'现场可见 '+q.observed+'/84':q.phase==='in'?'正在实际返营':'回营核对');}
function draw(ctx,q,n,reduced){
 ctx.save();
 for(const [o,c] of [[q.camp,'#efd29a'],[q.post,'#b1f0ce']]){
  ctx.strokeStyle=c;ctx.setLineDash(o===q.post?[6,5]:[]);ctx.lineWidth=2;
  ctx.beginPath();ctx.arc(o.x,o.y,o.r,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
 }
 const p=q.caller;ctx.fillStyle='#294d51';ctx.strokeStyle='#d5efb4';ctx.beginPath();ctx.moveTo(p.x,p.y-15);ctx.lineTo(p.x-14,p.y+13);ctx.lineTo(p.x+14,p.y+13);ctx.closePath();ctx.fill();ctx.stroke();
 if(q.observed>0&&q.phase==='out'){ctx.fillStyle='#ffe6a0';ctx.fillRect(p.x-15,p.y-25,30*q.observed/84,3);}
 if(q.kind==='wind'&&n>=115){const a=q.source;ctx.strokeStyle='#fff4c4';ctx.beginPath();ctx.moveTo(a.x,a.y+11);ctx.lineTo(a.x,a.y-26);ctx.lineTo(a.x+(reduced?13:13+Math.sin(n*.11)*5),a.y-12);ctx.lineTo(a.x,a.y-11);ctx.stroke();}
 ctx.restore();
}
function report(q){return Object.freeze({confidence:q.confidence,cause:q.cause,choice:q.choice,observed:q.observed,confirmation:q.stamp,end:q.end,trace:Object.freeze(q.trace.map(o=>Object.freeze({...o})))});}
g.PetalCampWarning=Object.freeze({create,can,act,los,step,status,draw,report});
})(globalThis);
