(function(g){
'use strict';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),cue=202;
function create(cx,cy,choice){
 const dir=choice==='cover'?1:-1;
 return {phase:'ready',choice:dir===1?'cover':'rail',dir,source:{x:cx,y:cy-204},
  muster:{x:cx,y:cy+108,r:68},gate:{x:cx+dir*(dir===1?417:278),y:cy+(dir===1?-129:102),half:58},
  out:{x:cx+dir*(dir===1?484:342),y:cy+(dir===1?-129:102)},cover:[{x:cx+174,y:cy-151,r:55},{x:cx+189,y:cy-72,r:47}],
  first:0,armedAt:null,last:null,lastPulse:-1,covered:0,taken:0,length:0,events:[],finish:null,attempt:null};
}
function can(q,p,time){
 const tick=Math.round(time*60);
 return q.phase==='ready'&&tick<q.first+cue&&dist(q.muster,p)<=q.muster.r?{text:'放弃进攻，开始撤出'}:null;
}
function act(q,p,time){
 if(!can(q,p,time))return false;
 const tick=Math.round(time*60);
 q.phase='escaping';q.armedAt=tick;q.last={x:p.x,y:p.y};
 q.events.push({type:'withdraw',tick,route:q.choice});return 'withdraw';
}
function cross(q,a,b){
 if(!a||!b||q.dir*(a.x-q.gate.x)>0||q.dir*(b.x-q.gate.x)<=0||Math.abs(b.x-a.x)<1e-8)return false;
 const t=(q.gate.x-a.x)/(b.x-a.x);
 return Math.abs(a.y+t*(b.y-a.y)-q.gate.y)<=q.gate.half;
}
function step(q,p,time,rocks){
 const tick=Math.round(time*60);if(q.phase!=='escaping')return {pulse:0,crossed:false};
 const crossed=cross(q,q.last,p);
 if(crossed)q.attempt=Object.freeze({tick,from:Object.freeze({...q.last}),to:Object.freeze({x:p.x,y:p.y})});
 if(q.last)q.length+=dist(q.last,p);
 q.last={x:p.x,y:p.y};
 const wave=Math.floor((tick-q.first-cue)/42);
 if(tick<q.first+cue||wave===q.lastPulse||dist(q.source,p)>480)return {pulse:0,crossed};
 q.lastPulse=wave;
 const len=dist(q.source,p)||1,vx=(p.x-q.source.x)/len,vy=(p.y-q.source.y)/len;
 let near=len,wall=false;
 for(const o of rocks){
  const x=o.x-q.source.x,y=o.y-q.source.y,projection=x*vx+y*vy,r=o.r-2;
  const against=r*r-(x*x+y*y-projection*projection);
  if(against<=0)continue;
  const crossAt=projection-Math.sqrt(against);
  if(crossAt<0||crossAt>=near)continue;
  near=crossAt;wall=true;
 }
 q.ray={tick,wall,x:wall?q.source.x+vx*near:p.x,y:wall?q.source.y+vy*near:p.y};
 if(wall){q.covered++;q.events.push({type:'blocked',tick,wave});return {pulse:0,crossed};}
 return {pulse:1,crossed};
}
function injury(q,tick,amount){if(amount>0){q.taken+=amount;q.events.push({type:'hit',tick,amount});}}
function complete(q,tick,live){
 if(q.phase!=='escaping'||!live)return false;
 q.phase='done';q.finish=tick;q.events.push({type:'crossed',tick,route:q.choice});return true;
}
function status(q,t){
 const remaining=Math.max(0,(q.first+cue-Math.round(t*60))/60).toFixed(1);
 if(q.phase==='done')return '已实际跨出撤退线';
 if(q.phase==='ready')return remaining==='0.0'?'出手前撤离窗口已过':'可在开场取消进攻 · 预警还剩 '+remaining+' 秒';
 return (q.choice==='rail'?'走西侧短护栏':'绕过东侧遮挡')+' · '+(remaining==='0.0'?'危险已起':'首波剩 '+remaining+' 秒')+' · 找实线出口';
}
function draw(ctx,q,t,reduced){
 const tick=Math.round(t*60),a=q.gate;
 ctx.save();
 const active=tick>=q.first+cue;
 ctx.strokeStyle='#b4efc4';ctx.fillStyle='#c9facc24';ctx.lineWidth=reduced?2:4;
 ctx.beginPath();ctx.moveTo(a.x,a.y-a.half);ctx.lineTo(a.x,a.y+a.half);ctx.stroke();
 ctx.fillRect(a.x,a.y-a.half,(q.dir===1?14:-14),2*a.half);
 ctx.strokeStyle='#ffeab1';ctx.lineWidth=2;ctx.setLineDash([5,6]);ctx.beginPath();ctx.arc(q.muster.x,q.muster.y,q.muster.r,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
 for(const o of q.cover){ctx.strokeStyle='#badfdb';ctx.beginPath();ctx.arc(o.x,o.y,o.r,0,Math.PI*2);ctx.stroke();}
 ctx.strokeStyle=active?'#ffc1a1':'#ddd6aa';ctx.lineWidth=2;ctx.setLineDash(active?[]:[4,6]);ctx.beginPath();ctx.arc(q.source.x,q.source.y,60,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
 if(q.ray&&tick-q.ray.tick<12){
  ctx.strokeStyle=q.ray.wall?'#a6dbcf':'#ffd2a9';ctx.lineWidth=reduced?3:5;
  ctx.beginPath();ctx.moveTo(q.source.x,q.source.y);ctx.lineTo(q.ray.x,q.ray.y);ctx.stroke();
 }
 ctx.fillStyle='#fff0ca';ctx.font='600 14px system-ui';ctx.textAlign='center';ctx.fillText(q.choice==='cover'?'东侧遮挡撤线':'西侧护栏撤线',a.x,a.y-a.half-9);ctx.restore();
}
function report(q){return Object.freeze({choice:q.choice,armedAt:q.armedAt,exitTick:q.finish,attempt:q.attempt,travel:q.length,blocked:q.covered,taken:q.taken,events:Object.freeze(q.events.map(x=>Object.freeze({...x})))});}
g.PetalBossRetreat=Object.freeze({create,can,act,cross,step,injury,complete,status,draw,report});
})(globalThis);
