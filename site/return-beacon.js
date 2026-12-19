(function(g){
'use strict';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const F=240;
function create(x,y){
 const at=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {phase:'outbound',origin:at(-250,75,48),clockStart:0,site:at(206,-69,50),
  candidates:[{...at(-165,106,40),name:'营外平地'},{...at(26,136,40),name:'中程背坡'},{...at(117,6,42),name:'风道近处'}],
  gust:at(117,6,78),gustTicks:0,gustDX:0,gustDY:0,kit:1,signal:null,sample:null,rejected:[],done:null,result:null};
}
function risk(q,p,tick){return dist(q.gust,p)<=q.gust.r&&(tick-q.clockStart)%F<170;}
function candidate(q,p){const i=q.candidates.findIndex(o=>dist(o,p)<=o.r);return i<0?null:i;}
function can(q,p,tick,alt){
 if(q.phase==='done')return null;
 if(alt&&q.phase==='outbound'&&q.kit===1&&candidate(q,p)!==null)return {id:'deploy',text:risk(q,p,tick)?'风道正在吹 · 可核对部署拒绝':'部署唯一返程信标'};
 if(!alt&&q.phase==='outbound'&&dist(p,q.site)<=q.site.r)return {id:'sample',text:'实地抄录风纹 · 转为返程'};
 if(!alt&&q.phase==='outbound'&&dist(p,q.origin)<=q.origin.r)return {id:'aborted',text:'安全撤出 · 不交风纹'};
 if(!alt&&q.phase==='return'){
  if(q.signal&&dist(p,q.signal)<=q.signal.r)return {id:'signal',text:'在自己的信标收口'};
  if(dist(p,q.origin)<=q.origin.r)return {id:'home',text:'返回原营 · 不占临时信标'};
 }
 return null;
}
function act(q,p,tick,alt){
 const a=can(q,p,tick,alt);if(!a)return null;
 if(a.id==='deploy'){
  if(risk(q,p,tick)){if(q.rejected.length<12)q.rejected.push(Object.freeze({tick,x:p.x,y:p.y,reason:'gust'}));return 'blocked';}
  const id=candidate(q,p);q.signal=Object.freeze({id,x:p.x,y:p.y,r:52,tick});q.kit=0;return 'deployed';
 }
 if(a.id==='sample'){q.sample=tick;q.phase='return';return 'sample';}
 q.phase='done';q.done=tick;q.result=a.id;return 'done';
}
function status(q,tick){
 if(q.phase==='return')return '风纹已抄录 · 去'+(q.signal?'自己的信标或原营':'原营')+' · 只凭实到收口';
 return '信标 '+q.kit+'/1 · 风道 '+(risk(q,q.gust,tick)?'有阵风':'短停风')+' · 去东侧抄录风纹';
}
function draw(ctx,q,tick){
 ctx.save();
 for(const [p,label,color] of [[q.origin,'营','#d7eab2'],[q.site,'风纹','#edcb9b'],...[...q.candidates].map((v,i)=>[v,i===2?'风道':'可置','#e8d6b1']),...(q.signal?[[q.signal,'返程','#a3efd3']]:[])]){
  ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.lineWidth=2;ctx.strokeStyle=color;ctx.stroke();ctx.fillStyle=color;ctx.font='bold 14px sans-serif';ctx.textAlign='center';ctx.fillText(label,p.x,p.y+6);
 }
 if(risk(q,q.gust,tick)){
  const p=q.gust;ctx.setLineDash([4,8]);ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.strokeStyle='#fbb58e';ctx.lineWidth=2.5;ctx.stroke();
 }
 ctx.restore();
}
function observeWind(q,x,y){if(Number.isFinite(x)&&Number.isFinite(y)&&Math.hypot(x,y)>1e-7){q.gustTicks++;q.gustDX+=x;q.gustDY+=y;}}
function report(q){return Object.freeze({kit:q.kit,gustTicks:q.gustTicks,gustNet:Object.freeze({x:q.gustDX,y:q.gustDY}),signal:q.signal,sample:q.sample,done:q.done,result:q.result,rejected:Object.freeze(q.rejected.slice())});}
g.PetalReturnBeacon=Object.freeze({create,can,act,risk,status,draw,report,observeWind});
})(globalThis);
