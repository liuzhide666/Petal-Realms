(function(g){
'use strict';
const original=new WeakMap();
const near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<=b.r;
function create(x,y){return {camp:{x:x-235,y,r:46},slot:0,phase:'risk',fragment:null,recovery:null,receipt:null,events:[]};}
function broke(q,e,index,t){
 if(q.phase!=='risk'||index!==q.slot||!e||e.hp>0||e.cd<=0)return false;
 q.phase='fragment';original.set(q,e);q.fragment=Object.freeze({x:e.x,y:e.y,r:39,t,expires:t+324,slot:q.slot,type:e.t,rank:e.r});
 q.events.push(Object.freeze({id:'fracture',t,slot:index}));return true;
}
function update(q,t){
 if(q.phase==='fragment'&&t>q.fragment.expires){q.phase='expired';q.events.push(Object.freeze({id:'expiry',t}));}
}
function can(q,p,alt){
 if(q.receipt)return null;
 if(alt&&near(p,q.camp))return {id:'retreat',text:'保命撤回，放弃当前碎片'};
 if(!alt&&q.phase==='fragment'&&near(p,q.fragment))return {id:'pick',text:'拾回碎片，缩短原槽位装填'};
 if(!alt&&q.phase==='recovered'&&near(p,q.camp))return {id:'finish',text:'实地回营，确认临时恢复'};
 return null;
}
function take(q,p,e,t,alt){
 update(q,t);const a=can(q,p,alt);if(!a)return null;
 if(a.id==='pick'){
  const a=q.fragment;
  if(!e||original.get(q)!==e||e.t!==a.type||e.r!==a.rank||e.cd<=0||e.hp>0)return 'unavailable';
  const before=e.cd;const after=before*.42;e.cd=after;
  q.recovery=Object.freeze({t,before,after,slot:q.slot,x:p.x,y:p.y});
  q.phase='recovered';
 }else{q.phase='done';q.receipt=a.id;}
 q.events.push(Object.freeze({id:a.id,t}));return a.id;
}
function report(q){return Object.freeze({fragment:q.fragment,recovery:q.recovery,result:q.receipt,events:Object.freeze(q.events.slice())});}
g.PetalFragment=Object.freeze({create,broke,update,can,take,report});
})(globalThis);
