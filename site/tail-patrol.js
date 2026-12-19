(function(g){
'use strict';
const near=(p,a)=>Math.hypot(p.x-a.x,p.y-a.y)<=a.r;
function create(x,y,seed){
 const pt=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {camp:pt(-242,0,41),check:pt(224,4,47),axis:x,sy:y,prior:pt(0,0,44),
  exits:[{...pt(0,-143,42),id:'north'},{...pt(0,150,42),id:'south'}],
  clues:[{...pt(148,-100,45),id:'north'},{...pt(138,107,45),id:'south'}],
  valid:((seed>>>0)%2?'north':'south'),read:{},stage:'out',crosses:[],result:null,events:[]};
}
function crossed(q,from,p,t){
 const a=q.axis,old=from.x<a?-1:1,next=p.x<a?-1:1;
 if(old===next||q.result)return false;
 const y=from.y+(p.y-from.y)*(a-from.x)/(p.x-from.x);
 const pass=q.stage==='out'?old===-1&&Math.abs(y-q.prior.y)<q.prior.r:old===1&&q.read[q.valid]!==undefined&&q.exits.some(e=>e.id===q.valid&&Math.abs(y-e.y)<e.r);
 if(!pass){p.x=a+old;p.y=from.y;return false;}
 q.crosses.push(Object.freeze({via:q.stage==='out'?'outbound':q.valid,t,y}));return true;
}
function can(q,p,alt){
 if(q.result)return null;
 if(alt&&near(p,q.camp))return {id:'leave',text:'安全结束，不补写路线'};
 if(alt)return null;
 if(q.stage==='out'&&near(p,q.check))return q.crosses[0]?.via==='outbound'?{id:'begin',text:'确认到达对岸，入场门本局关闭'}:null;
 if(q.stage==='return'){
  const a=q.clues.find(e=>q.read[e.id]===undefined&&near(p,e));
  if(a)return {id:'inspect',side:a.id,text:'读'+(a.id==='north'?'北':'南')+'侧真实路标'};
  if(near(p,q.camp)&&q.crosses.at(-1)?.via===q.valid)return {id:'finish',text:'确认完整逆巡并归档实走路径'};
 }
 return null;
}
function act(q,p,t,alt){
 const a=can(q,p,alt);if(!a)return null;
 if(a.id==='begin')q.stage='return';
 else if(a.id==='inspect')q.read[a.side]=Object.freeze({t,valid:a.side===q.valid});
 else{q.result=a.id;q.stage='done';}
 q.events.push(Object.freeze({id:a.id,t,...(a.side?{side:a.side,valid:q.read[a.side].valid}:{})}));
 return a.id;
}
function report(q){return Object.freeze({crosses:Object.freeze(q.crosses.slice()),evidence:Object.freeze({...q.read}),result:q.result,events:Object.freeze(q.events.slice())});}
g.PetalTailPatrol=Object.freeze({create,crossed,can,act,report});
})(globalThis);
