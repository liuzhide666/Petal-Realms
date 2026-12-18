(function(g){
'use strict';
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const tick=t=>Math.round(t*60);
function create(cx,cy){
 const bank=cx+234,start={x:cx-220,y:cy};
 return {phase:'choose',start,bank,choice:null,rope:null,spent:0,snaps:0,last:null,trace:[],finish:null,
  sockets:{head:{x:cx-193,y:cy-105,r:49,meters:545,landing:{x:bank+61,y:cy-132}},tail:{x:cx-193,y:cy+126,r:49,meters:427,landing:{x:bank+56,y:cy+126}}},
  river:{minX:cx-78,maxX:bank,minY:cy-245,maxY:cy+250}};
}
function can(q,p){
 if(q.phase==='choose'||q.phase==='snapped'){
  for(const id of ['head','tail']){const s=q.sockets[id];if(d(s,p)<=s.r)return {id,text:id==='head'?'系上游长绳 · 绕开急漂':'系下游短绳 · 赶在急漂前'};}
 }
 if(q.phase==='pull')return {id:'release',text:'松手放弃这次牵引'};
 if(q.phase==='armed'&&p.x>=q.river.minX-54&&p.x<=q.river.minX+20&&Math.abs(p.y-q.sockets[q.choice].y)<52)return {id:'pull',text:'顺绳开始实拉'};
 return null;
}
function act(q,p,t){
 const a=can(q,p);if(!a)return false;
 const n=tick(t);
 if(a.id==='release'){q.phase='snapped';q.trace.push({type:'release',tick:n,spent:q.spent});return 'release';}
 if(a.id==='pull'){q.phase='pull';q.last={x:p.x,y:p.y};q.trace.push({type:'pull',tick:n});return 'pull';}
 const s=q.sockets[a.id];q.choice=a.id;q.spent=0;q.phase='armed';q.rope={web:s.meters,landing:s.landing,begun:n};
 q.trace.push({type:'tie',tick:n,id:a.id,length:s.meters});return a.id;
}
function current(q,p,t){
 const r=q.river;if(p.x<r.minX||p.x>=r.maxX||p.y<r.minY||p.y>r.maxY)return {x:0,y:0,strength:0};
 const age=t%156,burst=age>=104&&age<=119;
 return {x:burst?-93:-36,y:burst?190:65,strength:burst?1.6:.7};
}
function step(q,p,time,dt,slide){
 if(q.phase==='done')return;
 const n=tick(time),r=q.river;
 const prev=q.last||{x:p.x,y:p.y};
 if(q.phase==='pull'){
  const l=q.rope.landing,dx=l.x-p.x,dy=l.y-p.y,L=Math.hypot(dx,dy);
  if(L>1){
   const w=current(q,p,n);
   const length=Math.min(L,dt*(q.choice==='head'?386:527));
   const pre={x:p.x,y:p.y};
   slide(p,dx/L*length+w.x*dt,dy/L*length+w.y*dt);
   q.spent+=d(p,pre)*(1+(q.choice==='tail'?w.strength*.32:0));
  }
  if(q.spent>=q.rope.web || p.y>r.maxY+3){
   // Resolve break first; there is no crossing credit for the failed tick.
   p.x=Math.min(p.x,q.bank-p.r-1);q.phase='snapped';q.snaps++;
   q.trace.push({type:'snap',tick:n,spent:q.spent});
  }else if(prev.x<q.bank&&p.x>=q.bank&&Math.abs(p.y-l.y)<76){
   q.phase='done';q.finish=n;q.trace.push({type:'land',tick:n,spent:q.spent,x:p.x,y:p.y});
  }
 }else {
  const w=current(q,p,n);if(w.strength)slide(p,w.x*dt,w.y*dt);
  if(p.x>=q.bank)p.x=q.bank-p.r-1;
 }
 q.last={x:p.x,y:p.y};
}
function status(q,n=0){const age=n%156,wind=age>=104&&age<=119?'急漂进行中':age<104?'距急漂 '+((104-age)/60).toFixed(1)+' 秒':'退漂中';if(q.phase==='pull')return '逆流实拉 · '+wind+' · 剩绳 '+Math.max(0,q.rope.web-q.spent).toFixed(0)+' / '+q.rope.web;if(q.phase==='snapped')return (q.trace.at(-1)?.type==='release'?'已松手':'绳断')+'，无渡过判定 · 回西岸重系';if(q.phase==='done')return '岸界已实跨 · '+q.spent.toFixed(0)+' 绳长消耗';return '逆流结绳 · '+(q.choice?'沿近岸走到拉绳点':'选上游长绳或下游短绳')+' · '+wind;}
function draw(ctx,q,t,reduced){
 const r=q.river;
 ctx.save();ctx.fillStyle='#26495b80';ctx.fillRect(r.minX,r.minY,r.maxX-r.minX,r.maxY-r.minY);ctx.strokeStyle='#a4f1da';ctx.setLineDash([6,9]);ctx.beginPath();ctx.moveTo(q.bank,r.minY);ctx.lineTo(q.bank,r.maxY);ctx.stroke();ctx.setLineDash([]);
 ctx.strokeStyle=t%156>=104&&t%156<=119?'#ffeab0':'#b7d7f5';
 for(let ix=0;ix<5;ix++)for(let y=r.minY+33;y<r.maxY;y+=53){
  const x=r.minX+27+ix*55,yy=y+(reduced?0:(t%58)*.29);
  ctx.beginPath();ctx.moveTo(x+5,yy-9);ctx.lineTo(x,yy+7);ctx.lineTo(x-8,yy+1);ctx.stroke();
 }
 for(const [id,o] of Object.entries(q.sockets)){
  ctx.strokeStyle=q.choice===id?'#ffdda1':'#b1d8ce';
  ctx.beginPath();ctx.arc(o.x,o.y,Math.min(o.r,25),0,Math.PI*2);ctx.stroke();
 }
 if(q.rope&&q.phase!=='snapped'){
  const p=q.last||q.sockets[q.choice],l=q.rope.landing;ctx.strokeStyle='#edc487';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(l.x,l.y);ctx.stroke();
 }
 ctx.restore();
}
function report(q){return Object.freeze({phase:q.phase,choice:q.choice,spent:q.spent,snaps:q.snaps,finish:q.finish,trace:Object.freeze(q.trace.map(o=>Object.freeze({...o})))});}
g.PetalCurrentKnot=Object.freeze({create,can,act,current,step,status,draw,report});
})(globalThis);
