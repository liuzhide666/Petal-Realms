(function(g){
'use strict';
const LOOP=462;
const dist=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
const ease=v=>v*v*(3-2*v);
const blend=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
const T=t=>Math.round(t*60);
function create(cx,cy){
 return {phase:'shore',origin:{x:cx-331,y:cy},left:{x:cx-235,y:cy+18},right:{x:cx+215,y:cy+36},west:cx-245,east:cx+245,
  landing:{x:cx+322,y:cy+36,r:61},r:61,sid:0,boarded:null,alighted:null,finish:null,depart:null,blocks:0,recoveries:0,path:0,trace:[]};
}
function position(q,n){
 const k=((n%LOOP)+LOOP)%LOOP;
 if(k<60)return {...q.left,pose:'west'};
 if(k<187)return {...blend(q.left,{x:q.right.x-34,y:q.right.y-159},ease((k-60)/127)),pose:'out'};
 if(k<221)return {...blend({x:q.right.x-34,y:q.right.y-159},q.right,ease((k-187)/34)),pose:'approach'};
 if(k<282)return {...q.right,pose:'east'};
 if(k<402)return {...blend(q.right,{x:q.left.x+58,y:q.left.y+163},ease((k-282)/120)),pose:'in'};
 return {...blend({x:q.left.x+58,y:q.left.y+163},q.left,ease((k-402)/60)),pose:'return'};
}
function can(q,p,t){
 const n=T(t),a=position(q,n);
 if(q.phase==='shore'&&a.pose==='west'&&p.x<=q.west+11&&dist(p,a)<=q.r-8)return {id:'board',text:'踏上已靠近西岸的莲叶'};
 if(q.phase==='aboard'&&a.pose==='east'&&dist(p,a)<=q.r-p.r&&Math.abs(p.y-q.landing.y)<=43)return {id:'alight',text:'下叶踏上对岸'};
 return null;
}
function act(q,p,t){
 const a=can(q,p,t);if(!a)return false;
 const n=T(t);
 if(a.id==='board'){q.phase='aboard';q.boarded=n;q.trace.push({type:'board',tick:n,x:p.x,y:p.y});}
 else {q.phase='alight';q.depart=n;q.trace.push({type:'alight-intent',tick:n,x:p.x,y:p.y});}
 return a.id;
}
function step(q,p,t,dt,input,speed,slide){
 if(q.phase==='done')return;
 const n=T(t),a=position(q,n),b=position(q,n-1),old={x:p.x,y:p.y};
 if(q.phase==='shore'){
  slide(p,input.dx*speed*dt,input.dy*speed*dt);
  if(p.x>q.west+11)p.x=q.west+11;
  return;
 }
 if(q.phase==='aboard'){
  const soft=Math.min(100,speed*.44)*dt;
  const ax=a.x-b.x,ay=a.y-b.y;
  const dx=ax+input.dx*soft,dy=ay+input.dy*soft;
  slide(p,dx,dy);q.path+=dist(old,p);
  if(Math.hypot(p.x-old.x-dx,p.y-old.y-dy)>.35)q.blocks++;
  if(dist(p,a)>q.r+9){q.phase='recover';q.recoveries++;q.trace.push({type:'lost-support',tick:n});}
  return;
 }
 if(q.phase==='alight'){
  const dx=q.landing.x-p.x,dy=q.landing.y-p.y,L=Math.hypot(dx,dy);
  if(L>1){const l=Math.min(L,370*dt);slide(p,dx/L*l,dy/L*l);}
  q.path+=dist(old,p);
  if(p.x>=q.east&&dist(p,q.landing)<q.landing.r){q.phase='done';q.finish=n;q.alighted=n;q.trace.push({type:'landed',tick:n,x:p.x,y:p.y,walk:q.path});}
  else if(n-q.depart>32){
   if(dist(p,a)<=q.r+9)q.phase='aboard';
   else{q.phase='recover';q.recoveries++;}
   q.trace.push({type:'blocked-exit',tick:n});
  }
  return;
 }
 const dx=q.origin.x-p.x,dy=q.origin.y-p.y,L=Math.hypot(dx,dy);
 if(L>1){const l=Math.min(L,230*dt);slide(p,dx/L*l,dy/L*l);}
 if(dist(q.origin,p)<q.landing.r){q.phase='shore';q.trace.push({type:'eddy-return',tick:n});}
}
function status(q,n){const v=position(q,n),phase=q.phase;if(phase==='shore')return v.pose==='west'?'莲池 · 莲叶靠西岸，从近处上叶':'莲池 · 等莲叶漂回，不能在水上行走';if(phase==='aboard')return v.pose==='east'?'莲池 · 已对岸，可下叶':'莲池 · 保持在叶上，等到正对岸';if(phase==='recover')return '已离开支撑面 · 随回水回到西岸';if(phase==='alight')return '正在实走上岸';return '已从水面实到对岸';}
function draw(ctx,q,n,reduced){
 const a=position(q,n);
 ctx.save();ctx.fillStyle='#31636c80';ctx.fillRect(q.west,q.left.y-182,q.east-q.west,377);ctx.strokeStyle='#dcf5c9';ctx.lineWidth=3;
 ctx.beginPath();ctx.moveTo(q.west,q.left.y-172);ctx.lineTo(q.west,q.left.y+194);ctx.moveTo(q.east,q.left.y-172);ctx.lineTo(q.east,q.left.y+194);ctx.stroke();
 ctx.fillStyle='#5e854f';ctx.strokeStyle='#c7e89a';ctx.beginPath();ctx.arc(a.x,a.y,q.r,.24,Math.PI*2-.24);ctx.lineTo(a.x,a.y);ctx.closePath();ctx.fill();ctx.stroke();
 ctx.strokeStyle='#d2edb473';for(let i=0;i<5;i++){const w=.7+i*.83;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(a.x+Math.cos(w)*49,a.y+Math.sin(w)*49);ctx.stroke();}
 if(!reduced){ctx.globalAlpha=.35;ctx.strokeStyle='#bce8d2';ctx.beginPath();ctx.arc(a.x-9,a.y+3,q.r+11+(n%26)*.13,1.4,4.8);ctx.stroke();}
 ctx.restore();
}
function report(q){return Object.freeze({phase:q.phase,boarded:q.boarded,alighted:q.alighted,finish:q.finish,blocks:q.blocks,recoveries:q.recoveries,path:q.path,trace:Object.freeze(q.trace.map(e=>Object.freeze({...e})))});}
g.PetalLilyCrossing=Object.freeze({create,position,can,act,step,status,draw,report});
})(globalThis);
