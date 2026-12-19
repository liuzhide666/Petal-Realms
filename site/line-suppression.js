(function(g){
'use strict';
const d=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
function create(cx,cy,mode){
 return {phase:'active',mode:mode==='draw'?'draw':'guard',line:{x:cx+32,y:cy,half:93},guardStand:{x:cx+126,y:cy,r:109},gateMisses:0,hold:0,pushOnly:0,clear:false,finish:null,
  levers:[{x:cx+146,y:cy-135,r:58},{x:cx+146,y:cy+135,r:58}],
  mobs:[{x:cx-190,y:cy-93,crossed:null,deadAt:null,id:null,woken:null},{x:cx-257,y:cy+111,crossed:null,deadAt:null,id:null,woken:null}],trace:[]};
}
function can(q,p){
 if(q.phase!=='active'||q.mode!=='draw')return null;
 const row=q.levers.findIndex((o,i)=>q.mobs[i].woken===null&&q.mobs[i].deadAt===null&&d(o,p)<=o.r);
 return row<0?null:{row,text:row===0?'引出北闸守卫':'引出南闸守卫'};
}
function act(q,p,t){
 const o=can(q,p);if(!o)return false;
 const tick=Math.round(t*60);q.mobs[o.row].woken=tick;q.trace.push({type:'lured',id:o.row,tick});
 return 'lured';
}
function pace(q,i,m,p,guard,t){
 const row=q.mobs[i],line=q.line;
 if(m.dead||m.stunUntil>t/60)return null;
 if(q.mode==='draw'&&row.woken===null)return null;
 if(q.mode==='guard'&&guard&&d(q.guardStand,p)<q.guardStand.r&&m.x>=line.x-62&&m.x<line.x+7){
  const age=(t+(i?33:0))%89;
  return {x:line.x-64,y:line.y+(i?52:-52),pace:122,pulse:age===88&&d(m,p)<200};
 }
 return {x:line.x+119,y:q.mode==='draw'&&row.crossed!==null?p.y:line.y+(i?55:-55),pace:q.mode==='draw'?159:126,pulse:false};
}
function draw(ctx,q,t,reduced){
 ctx.save();const d=q.line;
 ctx.strokeStyle=q.gateMisses?'#ffd88e':'#cff3ca';ctx.lineWidth=4;
 ctx.setLineDash([9,7]);ctx.beginPath();ctx.moveTo(d.x,d.y-d.half);ctx.lineTo(d.x,d.y+d.half);ctx.stroke();ctx.setLineDash([]);
 ctx.fillStyle='#29372e95';ctx.beginPath();ctx.arc(q.guardStand.x,q.guardStand.y,q.guardStand.r,0,Math.PI*2);if(q.mode==='guard')ctx.fill();
 if(q.mode==='draw')for(const [i,o] of q.levers.entries()){
  ctx.strokeStyle=q.mobs[i].woken===null?'#f0e0ac':'#8aace0';ctx.lineWidth=2;ctx.beginPath();ctx.arc(o.x,o.y,o.r,0,Math.PI*2);ctx.stroke();
 }
 if(q.mode==='guard'&&q.hold>0){
  ctx.strokeStyle='#d8ed94';ctx.beginPath();ctx.arc(q.guardStand.x,q.guardStand.y,q.guardStand.r+(reduced?0:3+(t%20)*.12),-.5*Math.PI,-.5*Math.PI+Math.PI*2*q.hold/128);ctx.stroke();
 }
 ctx.restore();
}
function crossing(line,before,after){
 const dx=after.x-before.x;
 if(!(dx>0&&before.x<line.x&&after.x>=line.x))return null;
 const y=before.y+(line.x-before.x)/dx*(after.y-before.y);
 return Math.abs(y-line.y)<=line.half?y:null;
}
function trace(q,index,b,a,t){
 const row=q.mobs[index];
 if(row.crossed!==null)return false;
 const y=crossing(q.line,b,a);
 if(y===null)return false;
 row.crossed=t;q.trace.push({type:'guard-crossed',id:index,tick:t,y});
 if(q.mode==='guard')q.gateMisses++;
 if(q.mode==='draw'&&q.mobs.some((m,i)=>i!==index&&m.crossed!==null&&m.deadAt===null)){
  q.gateMisses++;q.trace.push({type:'double-pressure',tick:t});
 }
 return true;
}
function contact(q,index,b,a,t){
 const y=crossing(q.line,b,a);
 if(y===null||q.mobs[index].crossed!==null)return false;
 q.pushOnly++;q.trace.push({type:'passive-push-ignored',id:index,tick:t,fromX:b.x,toX:a.x,y});return true;
}
function death(q,index,t){
 const m=q.mobs[index];if(m.deadAt!==null)return false;
 m.deadAt=t;q.trace.push({type:'defeated',id:index,tick:t,afterCross:m.crossed!==null});return true;
}
function step(q,p,defending,live,t){
 if(q.phase!=='active')return false;
 if(q.mode==='guard'){
  const threat=live.some(m=>!m.dead&&m.x<q.line.x&&m.x>q.line.x-128&&Math.abs(m.y-q.line.y)<q.line.half+32);
  if(threat&&defending&&d(q.guardStand,p)<q.guardStand.r)q.hold++;
  else q.hold=Math.max(0,q.hold-1);
  if(q.hold>=128&&q.gateMisses===0){q.clear=true;q.finish=t;q.phase='done';return true;}
 }else if(q.gateMisses===0&&q.mobs.every(m=>m.crossed!==null&&m.deadAt!==null)){
  q.clear=true;q.finish=t;q.phase='done';return true;
 }
 return false;
}
function status(q){return q.mode==='guard'?'守线 '+q.hold+'/128 · 主动越线 '+q.gateMisses:'分放 '+q.mobs.filter(m=>m.crossed!==null&&m.deadAt!==null).length+'/2 · 双重压力 '+q.gateMisses;}
function report(q){return Object.freeze({mode:q.mode,hold:q.hold,gateMisses:q.gateMisses,pushOnly:q.pushOnly,finish:q.finish,mobs:Object.freeze(q.mobs.map(e=>Object.freeze({...e}))),trace:Object.freeze(q.trace.map(e=>Object.freeze({...e})))});}
g.PetalLineSuppression=Object.freeze({create,can,act,pace,draw,crossing,trace,contact,death,step,status,report});
})(globalThis);
