(function(g){
'use strict';
const near=(p,a)=>Math.hypot(p.x-a.x,p.y-a.y)<=a.r;
const period=204,steps=['东风','西风','停风'];
function create(x,y){
 const at=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {origin:at(-239,22,43),switch:at(-94,36,40),specimen:at(142,-6,42),weather:at(0,15,199),phase:'ready',
  begin:null,last:null,wind:0,facing:0,calm:0,sample:null,done:null,result:null,turns:[],refusals:0};
}
function force(q,p){
 if(q.phase!=='wind'||!near(p,q.weather)||q.wind===2||q.facing===q.wind)return 0;
 return q.wind===0?78:-78;
}
function update(q,p,t){
 if(q.phase!=='wind'||!Number.isSafeInteger(t)||t<q.last)return;
 const elapsed=(t-q.begin)%period,next=elapsed<80?0:elapsed<154?1:2,delta=t-q.last;
 const changed=next!==q.wind;q.wind=next;q.last=t;
 if(!changed&&delta<=1&&force(q,p)===0&&near(p,q.specimen))q.calm+=delta;
 else if(changed||delta>1||force(q,p)!==0||!near(p,q.specimen))q.calm=0;
}
function can(q,p,alt){
 if(q.phase==='done')return null;
 if(!alt&&near(p,q.origin))return q.phase==='ready'?{id:'begin',text:'开始风铃棚校准'}:
  q.phase==='return'?{id:'done',text:'返回原棚 · 确认样本'}:{id:'withdraw',text:'回到原棚 · 安全撤出'};
 if(q.phase!=='wind')return null;
 if(alt&&near(p,q.switch))return {id:'turn',text:'翻转挡风叶片 · 当前挡 '+steps[q.facing]};
 if(!alt&&near(p,q.specimen))return {id:'take',text:q.calm>=23?'采集稳定样本':'风纹仍在摆动 · 需要稳定方可采集'};
 return null;
}
function act(q,p,t,alt){
 update(q,p,t);
 const a=can(q,p,alt);if(!a)return null;
 if(a.id==='begin'){q.begin=q.last=t;q.phase='wind';return 'begin';}
 if(a.id==='turn'){q.facing=1-q.facing;if(q.turns.length<64)q.turns.push(Object.freeze({t,code:q.facing}));return 'turn';}
 if(a.id==='take'){
  if(q.calm<23){q.refusals=Math.min(999,q.refusals+1);return 'blocked';}
  q.sample=Object.freeze({x:p.x,y:p.y,t,wind:q.wind,facing:q.facing,calm:q.calm});q.phase='return';return 'take';
 }
 q.done=t;q.phase='done';q.result=a.id;return a.id;
}
function status(q){
 if(q.phase==='ready')return '从原棚开始 · 看自然风向后翻挡板';
 if(q.phase==='return')return '样本已采 · 亲自返回原棚';
 return steps[q.wind]+' · 叶片挡 '+steps[q.facing]+' · 样本稳定 '+Math.min(23,q.calm)+'/23';
}
function report(q){return Object.freeze({result:q.result,sample:q.sample,turns:Object.freeze(q.turns.slice()),refusals:q.refusals,done:q.done});}
g.PetalWindVane=Object.freeze({create,can,act,force,update,status,report});
})(globalThis);
