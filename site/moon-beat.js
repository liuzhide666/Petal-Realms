(function(g){
'use strict';
const cycle=144,swap=72,entryStart=52,entryEnd=71,playStart=23,playEnd=56;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const mod=(x,y)=>(x%y+y)%y;
function create(cx,cy){
 return {spots:[{x:cx-257,y:cy+92,r:60},{x:cx+257,y:cy+92,r:60}],
  bodies:[{x:cx-175,y:cy-65},{x:cx+175,y:cy-65}],offset:[0,0],down:[false,false],last:[-1,-1],events:[],result:null};
}
function band(q,i,tick){return mod(tick+q.offset[i],cycle);}
function split(q){return q.offset[0]!==q.offset[1];}
function can(q,p,time){
 if(q.down.some(Boolean))return null;
 const tick=Math.round(time*60),rank=q.spots.findIndex(o=>distance(o,p)<=o.r);
 if(rank<0)return null;
 const local=band(q,rank,tick);
 return local>=entryStart&&local<=entryEnd?{id:rank,text:'错开'+(rank===0?'西':'东')+'守卫的拍点'}:null;
}
function act(q,p,time){
 const target=can(q,p,time);if(!target)return false;
 const id=target.id,tick=Math.round(time*60);
 q.offset[id]=mod(q.offset[id]+swap,cycle);
 q.events.push({type:'shift',id,tick,offset:q.offset[id],separated:split(q)});
 return 'shift';
}
function open(q,id,tick){
 const t=band(q,id,tick);
 return !q.down[id]&&split(q)&&t>=playStart&&t<=playEnd;
}
function pulse(q,id,p,tick){
 if(q.down[id]||band(q,id,tick)>8||distance(q.bodies[id],p)>107+(p.r||0))return false;
 const window=Math.floor((tick+q.offset[id])/cycle);
 if(q.last[id]===window)return false;
 q.last[id]=window;
 return true;
}
function accept(q,id,tick,applied,dead){
 if(applied<=0||!open(q,id,tick))return false;
 q.events.push({type:'hit',id,tick,applied,beat:band(q,id,tick)});
 if(dead){q.down[id]=true;q.events.push({type:'down',id,tick});}
 if(q.down.every(Boolean)&&q.result===null)q.result=tick;
 return true;
}
function note(q,id,tick,applied){if(applied>0)q.events.push({type:'surge',id,tick,applied});}
function status(q,p,time){
 const tick=Math.round(time*60),site=q.spots.findIndex(o=>distance(o,p)<=o.r);
 const describe=(i)=>q.down[i]?'已压制':open(q,i,tick)?'反击窗口':band(q,i,tick)>=cycle-20?'爆发预告':'收招等待';
 if(q.result!==null)return '东西守卫都已实际被压制';
 if(!split(q)&&site>=0)return '已到'+(site?'东':'西')+'拍点 · '+(can(q,p,time)?'现在可拨开':'等第二格后半');
 return '西卫 '+describe(0)+' · 东卫 '+describe(1)+(split(q)?' · 已错拍':' · 先到一边错拍');
}
function field(ctx,q,time,reduced){
 const tick=Math.round(time*60);
 ctx.save();
 for(const [i,p] of q.bodies.entries()){
  const local=band(q,i,tick),tele=local>=cycle-20||local<=8,now=open(q,i,tick),done=q.down[i];
  ctx.strokeStyle=done?'#9bbea7':now?'#ffe5a0':tele?'#ffc0ac':'#b4d7df';ctx.fillStyle=tele&&!done?'#ff8d6944':'#062e3d97';ctx.lineWidth=2;
  if(tele&&!done)ctx.setLineDash(local>=cycle-20?[7,6]:[]);
  ctx.beginPath();ctx.arc(p.x,p.y,tele&&!done?107:43,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.setLineDash([]);
  const k=Math.floor(local/36);
  for(let j=0;j<4;j++){
   ctx.fillStyle=j===k?(now?'#fbe39d':'#cfebdc'):'#294746';ctx.fillRect(p.x-29+j*15,p.y-76,11,9);
  }
  const h=q.spots[i],armed=local>=entryStart&&local<=entryEnd;
  ctx.strokeStyle=armed?'#fbe7ad':'#86caa9';ctx.lineWidth=armed&&!reduced?4:2;ctx.setLineDash(armed?[]:[4,6]);ctx.beginPath();ctx.arc(h.x,h.y,h.r,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
  ctx.fillStyle='#f4ffe0';ctx.font='600 14px system-ui';ctx.textAlign='center';ctx.fillText((i?'东':'西')+(done?' 已压制':now?' · 可击':' · 拍点'),p.x,p.y-87);
 }
 ctx.restore();
}
function report(q){return Object.freeze({offset:Object.freeze([...q.offset]),down:Object.freeze([...q.down]),result:q.result,events:Object.freeze(q.events.map(e=>Object.freeze({...e})))});}
g.PetalMoonBeat=Object.freeze({create,band,split,can,act,open,pulse,accept,note,status,field,report});
})(globalThis);
