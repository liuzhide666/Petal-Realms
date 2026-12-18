(function(g){
'use strict';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const reach=65,heat=60,settle=43;
function create(cx,cy){
 return {phase:'align',a:0,b:0,lastTurn:0,startTick:0,liveSince:null,openTick:null,crossTick:null,entered:false,verifyAfter:0,claimTick:null,returnTick:null,
  origin:{x:cx-335,y:cy+20},pillars:[{x:cx-140,y:cy+20,r:reach},{x:cx+53,y:cy-77,r:reach}],
  wall:{x:cx+245,y:cy-41,r:66},mark:{x:cx+327,y:cy-81,r:54},retreat:{x:cx-270,y:cy+200,r:58},turns:[],events:[],damageTick:-120};
}
const dodge=[{x:0,y:-1},null,{x:0,y:1}];
function tip(p,i){
 const v=dodge[i];return {x:p.x+v.x*143,y:p.y+v.y*143};
}
function cast(q){
 const [a,b]=q.pillars;
 const beam=[{id:'source',a:q.origin,b:a}];
 if(q.a!==1){beam.push({id:'west-turn',a:a,b:tip(a,q.a)});return beam;}
 beam.push({id:'bridge-ray',a:a,b:b});
 if(q.b!==1){beam.push({id:'east-turn',a:b,b:tip(b,q.b)});return beam;}
 beam.push({id:'wall-ray',a:b,b:q.wall});return beam;
}
function can(q,p,t){
 if(q.phase==='align'&&Math.round(t*60)-q.lastTurn>=18){
  const i=q.pillars.findIndex(pillar=>dist(p,pillar)<=reach);
  if(i>=0)return {i,text:'旋转'+(i===0?'西':'东')+'柱'};
 }
 if(q.phase==='opened'&&q.crossTick!==null&&dist(p,q.mark)<=q.mark.r)return {i:2,text:'穿过新开沙墙取标'};
 if(q.phase==='return'&&dist(p,q.retreat)<=q.retreat.r)return {i:3,text:'带回沙壁刻印'};
 return null;
}
function act(q,p,t){
 const choice=can(q,p,t);if(!choice)return false;const tick=Math.round(t*60);
 if(choice.i<2){
  const key=choice.i===0?'a':'b';q[key]=(q[key]+1)%3;q.lastTurn=tick;q.liveSince=null;q.verifyAfter=0;
  const op={tick,pillar:key,index:q[key]};q.turns.push(op);q.events.push({...op,type:'rotation'});return 'rotate';
 }
 if(choice.i===2){q.claimTick=tick;q.phase='return';q.events.push({type:'claim',tick});return 'claim';}
 q.returnTick=tick;q.phase='done';q.events.push({type:'return',tick});return 'return';
}
function step(q,p,t,ensureRetreat){
 const tick=Math.round(t*60);
 if(q.phase==='opened'&&q.crossTick===null){
  const x=p.x-q.wall.x,y=Math.abs(p.y-q.wall.y);
  if(y>56||x< -130)q.entered=false;
  if(y<=46&&x>=-130&&x<=-28)q.entered=true;
  if(q.entered&&x>=34&&x<=90&&y<=46){q.crossTick=tick;q.events.push({type:'cross-wall',tick});}
 }
 if(q.phase!=='align')return {open:false,hit:false};
 const armed=tick-q.lastTurn>=settle;
 if(armed&&q.liveSince===null)q.liveSince=tick;
 const beams=cast(q);
 const ready=beams.at(-1).id==='wall-ray';
 if(armed&&ready&&tick-q.liveSince>=heat&&tick>=q.verifyAfter){
  if(ensureRetreat()){
   q.phase='opened';q.openTick=tick;q.events.push({type:'breach',tick,beam:beams.at(-1).id});return {open:true,hit:false};
  }
  q.verifyAfter=tick+16;
 }
 const hit=armed&&tick-q.damageTick>=43&&beams.some(e=>g.PetalIceShelf.segmentDistance(p,e.a,e.b)<25+(p.r||0));
 if(hit)q.damageTick=tick;
 return {open:false,hit};
}
function injury(q,t,amount){if(amount>0)q.events.push({type:'ray-hit',tick:Math.round(t*60),amount});}
function status(q,t){
 if(q.phase==='done')return '沙壁刻印实际带回';
 if(q.phase==='opened')return q.crossTick===null?'从沙墙西缘穿过开口':'已穿沙墙 · 继续到东侧取标';
 if(q.phase==='return')return '实际取得刻印 · 返西南营点';
 const tick=Math.round(t*60),right=q.a===1&&q.b===1;
 return '西柱 '+(q.a+1)+'/3 · 东柱 '+(q.b+1)+'/3 · '+(right?(q.liveSince===null?'等待闭合':'热熔 '+Math.round(Math.min(1,(tick-q.liveSince)/heat)*100)+'%'):'调整反射方向，注意实际束线');
}
function draw(ctx,q,t,reduced){
 const circle=(o,r,col)=>{ctx.lineWidth=2;ctx.strokeStyle=col;ctx.beginPath();ctx.arc(o.x,o.y,r,0,Math.PI*2);ctx.stroke();};
 ctx.save();
 q.pillars.forEach((o,i)=>{
  circle(o,o.r,'#e8c58c');const n=i===0?q.a:q.b;
  ctx.fillStyle='#634c39';ctx.strokeStyle='#ffdc99';ctx.lineWidth=2;ctx.beginPath();
  ctx.moveTo(o.x,o.y-29);ctx.lineTo(o.x+21,o.y-6);ctx.lineTo(o.x+18,o.y+27);ctx.lineTo(o.x-18,o.y+27);ctx.lineTo(o.x-21,o.y-6);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle='#ffe3a5';ctx.font='600 15px system-ui';ctx.textAlign='center';ctx.fillText((i===0?'西':'东')+' '+(n+1)+'/3',o.x,o.y+9);
 });
 if(q.phase==='align'){
  circle(q.wall,q.wall.r,'#e4c9a0');
  const armed=Math.round(t*60)-q.lastTurn>=settle;
  for(const edge of cast(q)){
   const l=dist(edge.a,edge.b)||1,nx=-(edge.b.y-edge.a.y)/l*25,ny=(edge.b.x-edge.a.x)/l*25;
   ctx.fillStyle=armed?'#ffac7955':'#f8cd8a26';ctx.strokeStyle=armed?'#ffbb8a':'#e8d1ac';ctx.lineWidth=2;
   ctx.setLineDash(armed?[]:[6,6]);ctx.beginPath();ctx.moveTo(edge.a.x+nx,edge.a.y+ny);ctx.lineTo(edge.b.x+nx,edge.b.y+ny);ctx.lineTo(edge.b.x-nx,edge.b.y-ny);ctx.lineTo(edge.a.x-nx,edge.a.y-ny);ctx.closePath();ctx.fill();ctx.stroke();ctx.setLineDash([]);
   ctx.strokeStyle=armed?'#ffeed4':'#f2d195';ctx.lineWidth=reduced?2:4;ctx.beginPath();ctx.moveTo(edge.a.x,edge.a.y);ctx.lineTo(edge.b.x,edge.b.y);ctx.stroke();
  }
 }else{if(q.phase==='opened'&&q.crossTick===null){ctx.setLineDash([6,5]);circle(q.wall,49,'#ffe5a4');ctx.setLineDash([]);}else circle(q.phase==='opened'?q.mark:q.retreat,q.phase==='opened'?q.mark.r:q.retreat.r,'#e4f4af');}
 ctx.restore();
}
function receipt(q){return Object.freeze({phase:q.phase,a:q.a,b:q.b,openTick:q.openTick,crossTick:q.crossTick,claimTick:q.claimTick,returnTick:q.returnTick,turns:Object.freeze(q.turns.map(e=>Object.freeze({...e}))),events:Object.freeze(q.events.map(e=>Object.freeze({...e})))});}
g.PetalSandRotor=Object.freeze({create,cast,can,act,step,injury,status,draw,receipt});
})(globalThis);
