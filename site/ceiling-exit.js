(function(g){
'use strict';
const near=(p,a)=>Math.hypot(p.x-a.x,p.y-a.y)<=a.r;
function create(x,y){
 const at=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {origin:at(-254,19,44),target:at(238,-5,48),
  ceilings:[{...at(-76,-100,42),id:'thick',thin:false},{...at(12,96,42),id:'fault',thin:true},{...at(147,-88,39),id:'crystal',thin:true}],
  layer:'cave',phase:'survey',read:Object.create(null),ascent:null,done:null,result:null,barrier:x+179,blocked:0};
}
function can(q,p,alt){
 if(q.phase==='done')return null;
 if(!alt&&q.layer==='cave'&&near(p,q.origin))return {id:'leave',text:'沿原洞口撤退'};
 if(!alt&&q.layer==='surface'&&near(p,q.target))return {id:'done',text:'实地抵达地表界碑'};
 if(q.layer!=='cave')return null;
 const c=q.ceilings.find(a=>near(p,a));
 if(!c)return null;
 if(!alt)return {id:'examine',point:c,text:'实地探测 '+(c.id==='thick'?'穹顶梁':c.id==='fault'?'层间断面':'晶帽')};
 return {id:c.thin&&q.read[c.id]?'ascend':'failed',point:c,text:c.thin&&q.read[c.id]?'从这层薄盖穿升':'尚未证实可穿升'};
}
function act(q,p,t,alt){
 const a=can(q,p,alt);if(!a)return null;
 if(a.id==='examine'){
  if(q.read[a.point.id])return 'known';
  q.read[a.point.id]=Object.freeze({id:a.point.id,thin:a.point.thin,t,x:p.x,y:p.y});return 'probe';
 }
 if(a.id==='failed'){q.blocked=Math.min(999,q.blocked+1);return 'blocked';}
 if(a.id==='ascend'){q.ascent=Object.freeze({id:a.point.id,t,x:p.x,y:p.y});q.layer='surface';return 'ascend';}
 q.phase='done';q.done=t;q.result=a.id;return a.id;
}
function keep(q,p,before){
 if(q.layer==='cave'&&before<=q.barrier&&p.x>q.barrier){p.x=q.barrier;return false;}
 return true;
}
function status(q){return (q.layer==='cave'?'洞内 · 实地探顶':'地表 · 向界碑走')+' · 已确认 '+Object.keys(q.read).length+'/3 处';}
function report(q){return Object.freeze({layer:q.layer,reads:Object.freeze(Object.values(q.read)),ascent:q.ascent,done:q.done,result:q.result,blocked:q.blocked});}
g.PetalCeilingExit=Object.freeze({create,can,act,keep,status,report});
})(globalThis);
