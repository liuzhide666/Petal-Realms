(function(g){
'use strict';
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),near=(p,a)=>d(p,a)<=a.r;
function create(x,y){
 const pt=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {camp:pt(-260,1,46),arrivals:[{...pt(-153,-57,42),id:'wet',need:'warm'}, {...pt(-120,111,42),id:'tired',need:'rest'}, {...pt(6,6,41),id:'family',need:'rest'}],
 shelterSites:[{...pt(116,-125,51),id:'warm',cap:1,beds:[]},{...pt(137,136,51),id:'rest',cap:2,beds:[]}],
 stock:2,carry:null,placed:[],retrieved:0,openedLane:null,phase:'place',done:null,events:[]};
}
function alternatives(q,carry){return q.shelterSites.filter(a=>a.beds.length<a.cap).map(a=>({id:a.id,good:a.id===carry?.need}));}
function can(q,p,alt){
 if(q.done)return null;
 if(alt&&near(p,q.camp))return q.carry?{id:'drop',text:'取消携带，原到达者回等候点'}:{id:'retreat',text:'撤回本轮，不变更正式档'};
 if(alt)return null;
 if(q.carry&&q.phase==='place'){
  const a=q.shelterSites.find(a=>near(p,a));
  if(a){
   if(a.beds.length>=a.cap)return {id:'full',text:'此营已满 · '+(alternatives(q,q.carry).some(s=>s.id==='warm')?'可去北暖营':'可去南休息营')};
   return {id:'assign',site:a.id,text:'确认 '+(a.id==='warm'?'北暖营':'南休息营')+' 空位 '+(a.cap-a.beds.length)+'，'+(a.id===q.carry.need?'符合需要':'会消耗一包额外补给')};
  }
 }
 if(!q.carry&&q.phase==='place'){
  const a=q.arrivals.find(a=>near(p,a)&&!q.placed.some(e=>e.arrival===a.id));
  if(a)return {id:'escort',subject:a.id,text:'引导 '+(a.id==='wet'?'受潮来者（需暖）':a.id==='tired'?'疲惫来者（需休息）':'同行家庭（需休息）')};
 }
 if(q.phase==='stock'&&near(p,q.shelterSites.find(a=>a.id===q.openedLane)))return {id:'pack',text:'去可供补给的营地取回整备包'};
 if(q.phase==='back'&&near(p,q.camp))return {id:'finish',text:'登记三人实际到位与补给余量'};
 return null;
}
function act(q,p,t,alt){
 const a=can(q,p,alt);if(!a||a.id==='full')return a?.id??null;
 if(a.id==='escort')q.carry=q.arrivals.find(o=>o.id===a.subject);
 else if(a.id==='drop')q.carry=null;
 else if(a.id==='assign'){
  const shelter=q.shelterSites.find(o=>o.id===a.site),c=q.carry,spent=Number(c.need!==a.site);
  if(q.stock<spent)return 'stock';
  shelter.beds.push(c.id);q.placed.push(Object.freeze({arrival:c.id,site:a.site,t,spent}));
  q.stock-=spent;q.carry=null;
  if(q.placed.length===q.arrivals.length){q.phase='stock';q.openedLane=q.placed.filter(o=>o.site==='rest').some(o=>o.spent>0)?'warm':'rest';}
 }
 else if(a.id==='pack'){q.retrieved++;q.phase='back';}
 else{q.done=a.id;q.phase='done';}
 q.events.push(Object.freeze({id:a.id,t,...(a.site?{site:a.site}:{}),...(a.subject?{subject:a.subject}:{})}));return a.id;
}
function report(q){return Object.freeze({stock:q.stock,openedLane:q.openedLane,retrieved:q.retrieved,result:q.done,placed:Object.freeze(q.placed.slice()),events:Object.freeze(q.events.slice())});}
g.PetalRefugeShelters=Object.freeze({create,can,act,report});
})(globalThis);
