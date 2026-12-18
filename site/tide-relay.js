(function(g){
'use strict';
const d=(p,a)=>Math.hypot(p.x-a.x,p.y-a.y),near=(p,a)=>d(p,a)<=a.r;
const limits=Object.freeze([116,175,136]);
function create(x,y){
 const pt=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {camp:pt(-242,0,43),
  docks:[pt(-152,0,37),pt(-32,-89,41),pt(96,67,41),pt(231,31,43)],
  item:{id:'relay-1',stage:'stage',leg:0,x:x-152,y,deadline:null},carryHistory:[],ended:null,events:[]};
}
function update(q,p,t){
 const a=q.item;if(q.ended||a.stage!=='carry')return false;
 a.x=p.x;a.y=p.y;
 if(t<=a.deadline)return false;
 a.stage='dropped';a.deadline=null;
 q.events.push(Object.freeze({id:'drop',t,leg:a.leg,x:a.x,y:a.y,object:a.id}));return true;
}
function can(q,p,alt){
 if(q.ended)return null;
 const a=q.item;
 if(alt&&near(p,q.camp))return {id:'retreat',text:'撤回营地，放弃这件物'};
 if(alt)return null;
 if(a.stage==='stage'&&near(p,q.docks[a.leg]))return {id:'take',text:'接力站提起这一件物 · '+(limits[a.leg]/60).toFixed(1)+' 秒'};
 if(a.stage==='dropped'&&near(p,{x:a.x,y:a.y,r:39}))return {id:'recover',text:'捡起该件遗落物，重启本段时间'};
 if(a.stage==='carry'&&near(p,q.docks[a.leg+1]))return {id:'hand',text:'实际交给第 '+(a.leg+1)+' 站'};
 if(a.stage==='delivered'&&near(p,q.camp))return {id:'settle',text:'返营归档同一件物的接力'};
 return null;
}
function act(q,p,t,alt){
 update(q,p,t);
 const k=can(q,p,alt);if(!k)return null;
 const a=q.item;
 if(k.id==='take'||k.id==='recover'){
  a.stage='carry';a.deadline=t+limits[a.leg];a.x=p.x;a.y=p.y;
  q.carryHistory.push(Object.freeze({id:k.id,t,deadline:a.deadline,leg:a.leg}));
 }else if(k.id==='hand'){
  q.events.push(Object.freeze({id:'hand',t,leg:a.leg,object:a.id}));
  a.leg++;a.stage=a.leg===limits.length?'delivered':'stage';a.deadline=null;a.x=q.docks[a.leg].x;a.y=q.docks[a.leg].y;return k.id;
 }else{q.ended=k.id;if(q.ended==='retreat'&&a.stage!=='delivered'){a.stage='returned';a.deadline=null;a.x=q.docks[0].x;a.y=q.docks[0].y;}}
 q.events.push(Object.freeze({id:k.id,t,leg:a.leg,object:a.id}));return k.id;
}
function report(q){return Object.freeze({ended:q.ended,item:Object.freeze({...q.item}),events:Object.freeze(q.events.slice()),holds:Object.freeze(q.carryHistory.slice())});}
g.PetalTideRelay=Object.freeze({create,update,can,act,report,limits});
})(globalThis);
