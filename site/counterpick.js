(function(g){
'use strict';
const dtick=t=>Math.round(t*60),d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),interval=104;
const order=Object.freeze([Object.freeze(['left','center','right']),Object.freeze(['right','left','center'])]);
function create(cx,cy){return {phase:'first',center:{x:cx,y:cy},bench:{x:cx,y:cy+164,r:58},plans:order,round:0,opened:0,done:null,choice:null,selected:null,samples:[[],[]],events:[],presses:0};}
function beat(q,t){
 if(!['first','second'].includes(q.phase))return null;
 const elapsed=t-q.opened,ix=Math.floor(elapsed/interval),age=elapsed%interval;
 if(ix<0||ix>=3)return null;
 return {ix,age,kind:q.plans[q.round][ix]};
}
function hit(q,b,p){
 const {y,x}=q.center;
 if(Math.abs(p.y-y)>175)return false;
 if(b.kind==='left')return p.x<x-32&&p.x>x-235;
 if(b.kind==='right')return p.x>x+32&&p.x<x+235;
 return d(p,q.center)<115+p.r;
}
function step(q,p,t){
 if(q.phase!=='first'&&q.phase!=='second')return null;
 const elapsed=t-q.opened;
 if(elapsed>=3*interval){
  if(q.phase==='first'){q.phase='draft';q.events.push({type:'draft',tick:t,announced:q.plans[1][0]});}
  else {q.phase='done';q.done=t;}
  return null;
 }
 const b=beat(q,t);
 return b?.age===72?{...b,inRange:hit(q,b,p)}:null;
}
function note(q,t,b,loss){q.samples[q.round].push(Object.freeze({type:b.kind,tick:t,index:b.ix,inRange:b.inRange,actualLoss:loss}));}
function can(q,p,mode){
 if(q.phase!=='draft'||d(p,q.bench)>q.bench.r)return null;
 return mode==='swap'?{id:'swap',text:'押注：只把第1槽换成莲镜'}:{id:'retain',text:'不换，保持原第1槽'};
}
function act(q,p,time,perform,mode='keep'){
 const o=can(q,p,mode);if(!o)return false;
 const tick=dtick(time),choice=o.id==='swap'?perform():null;
 if(o.id==='swap'&&!choice)return false;
 q.choice=o.id;q.selected=choice;q.round=1;q.opened=tick;q.phase='second';q.presses++;
 q.events.push({type:'chosen',tick,kind:o.id,choice});
 return o.id;
}
function status(q,t){
 if(q.phase==='draft')return '对招备选 · 第二轮先来右线 · 去整备位决定只换第1槽或保留';
 const b=beat(q,t);
 return '对招备选 · 第 '+(q.round+1)+' 轮 · '+(!b?'准备':({left:'左线',center:'中心圈',right:'右线'}[b.kind])+(b.age<72?' 预警':' 已判定'));
}
function draw(ctx,q,t){
 const b=beat(q,t),{x,y}=q.center;
 ctx.save();ctx.strokeStyle='#eacfa4';ctx.beginPath();ctx.arc(q.bench.x,q.bench.y,q.bench.r,0,Math.PI*2);ctx.stroke();
 if(b&&b.age>=35&&b.age<=84){
  ctx.strokeStyle='#ffe1b6';ctx.fillStyle=b.age>=72?'#ed9475a0':'#d382622d';ctx.lineWidth=3;ctx.setLineDash(b.age<72?[7,9]:[]);
  ctx.beginPath();if(b.kind==='center')ctx.arc(x,y,115,0,Math.PI*2);else ctx.rect(b.kind==='left'?x-235:x+32,y-175,203,350);ctx.fill();ctx.stroke();
 }
 ctx.restore();
}
function report(q){return Object.freeze({rounds:Object.freeze(q.samples.map(v=>Object.freeze(v.slice()))),order:q.plans,choice:q.choice,selected:q.selected&&Object.freeze({...q.selected}),done:q.done,actions:q.presses});}
g.PetalCounterpick=Object.freeze({create,beat,hit,step,note,can,act,status,draw,report});
})(globalThis);
