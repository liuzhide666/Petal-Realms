(function(g){
'use strict';
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const presets=Object.freeze({marked:Object.freeze([0,1,2]),reverse:Object.freeze([2,1,0]),crossed:Object.freeze([1,0,2])});
const delays=Object.freeze({open:0,measured:90,strict:150});
function create(x,y){return {phase:'setup',anchor:{x,y},slots:[],order:null,pace:null,next:0,ready:0,opened:null,last:null,events:[],rejected:0,lastRejected:null};}
function placement(q,p,rocks){
 if(q.phase!=='setup')return '已经锁定';
 if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||d(q.anchor,p)>310)return '超出布靶圈';
 if(q.slots.some(a=>d(a,p)<94))return '靶间至少相距 94';
 if(rocks.some(o=>d(o,p)<o.r+38))return '不能放在障碍物或边缘';
 if(q.slots.length>=3)return '三靶已满';
 return null;
}
function put(q,p,tick,rocks){
 const problem=placement(q,p,rocks);
 if(problem)return {ok:false,problem};
 const id=q.slots.length;
 q.slots.push({x:p.x,y:p.y,id,mob:null});q.events.push(Object.freeze({type:'place',id,tick,x:p.x,y:p.y}));return {ok:true,id};
}
function undo(q,tick){
 if(q.phase!=='setup'||!q.slots.length)return false;
 const old=q.slots.pop();q.events.push(Object.freeze({type:'undo',id:old.id,tick}));return true;
}
function lock(q,sequence,pace,tick,spawn){
 if(q.phase!=='setup'||q.slots.length!==3||!Object.hasOwn(presets,sequence)||!Object.hasOwn(delays,pace))return false;
 q.order=presets[sequence];q.pace=pace;q.opened=tick;q.ready=tick;
 for(const p of q.slots)p.mob=spawn(p);
 q.phase='live';q.events.push(Object.freeze({type:'lock',tick,sequence,pace}));return true;
}
function hit(q,mob,tick,amount,channel){
 if(q.phase!=='live'||!Number.isFinite(amount)||amount<=0)return false;
 const id=q.slots.find(a=>a.mob===mob)?.id;if(id===undefined)return false;
 if(id!==q.order[q.next]||tick<q.ready){q.rejected++;q.lastRejected=Object.freeze({type:'rejected',id,tick,channel,reason:id!==q.order[q.next]?'order':'cadence'});if(q.rejected<=24)q.events.push(q.lastRejected);return false;}
 q.events.push(Object.freeze({type:'accepted',id,tick,amount,channel}));++q.next;q.ready=tick+delays[q.pace];
 if(q.next===3){q.phase='done';q.last=tick;}
 return true;
}
function status(q,tick){
 if(q.phase==='setup')return '走到待放位置 · '+q.slots.length+'/3 靶；暂停选择顺序与间隔';
 if(q.phase==='done')return '已按规则命中三靶';
 return '下一个：'+(q.order[q.next]+1)+'号靶 · '+(tick<q.ready?'尚需 '+((q.ready-tick)/60).toFixed(1)+' 秒':'可打')+' · '+q.next+'/3';
}
function draw(ctx,q,tick,reduced){
 const a=q.anchor;ctx.save();
 if(q.phase==='setup'){ctx.beginPath();ctx.arc(a.x,a.y,310,0,Math.PI*2);ctx.strokeStyle='#e7df9b';ctx.lineWidth=2;ctx.setLineDash([6,7]);ctx.stroke();ctx.setLineDash([]);}
 for(const p of q.slots){const passed=q.order?.slice(0,q.next).includes(p.id),expected=q.phase==='live'&&q.order[q.next]===p.id,open=expected&&tick>=q.ready;
  const ink=open?'#ffdc85':expected?'#ffd1ba':'#b0eccc';
  ctx.save();ctx.translate(p.x,p.y);ctx.strokeStyle=ink;ctx.fillStyle=ink+'40';ctx.lineWidth=open?4:2;
  ctx.beginPath();ctx.arc(0,0,32,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.moveTo(-15,0);ctx.lineTo(15,0);ctx.moveTo(0,-15);ctx.lineTo(0,15);ctx.stroke();
  if(!reduced&&open){ctx.strokeStyle='#fff2b5';ctx.beginPath();ctx.arc(0,0,38,-Math.PI/2,-Math.PI/2+Math.PI*2*((tick%75)/75));ctx.stroke();}
  ctx.font='bold 15px sans-serif';ctx.textAlign='center';ctx.fillStyle='#fff2d4';ctx.fillText(passed?'✓ '+(p.id+1):String(p.id+1),0,49);ctx.restore();
 }
 ctx.restore();
}
function report(q){return Object.freeze({stage:q.phase,pace:q.pace,order:q.order,opened:q.opened,last:q.last,next:q.next,rejected:q.rejected,lastRejected:q.lastRejected,slots:Object.freeze(q.slots.map(s=>Object.freeze({...s}))),events:Object.freeze(q.events.slice())});}
g.PetalCustomRange=Object.freeze({create,placement,put,undo,lock,hit,status,draw,report,presets,delays});
})(globalThis);
