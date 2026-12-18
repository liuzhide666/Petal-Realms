(function(g){
'use strict';
const radius=108,delay=192;
function create(x,y){return {camp:{x:x-226,y:y+1,r:44},pivot:{x,y},phase:'paint',budget:1,mark:null,burst:null,ended:null,events:[]};}
function addMark(q,target,t,amount){
 if(q.phase!=='paint'||q.budget!==1||!target||!target.delayRole||!(amount>0)||!Number.isFinite(amount))return false;
 q.budget=0;q.mark=Object.freeze({target:target.id,hit:t,damage:amount,expires:t+delay});q.phase='armed';
 q.events.push(Object.freeze({id:'mark',t,target:target.id,amount}));return true;
}
function detonate(q,t,actors,apply,cause){
 if(q.phase!=='armed'||q.burst!==null||!q.mark)return null;
 const source=actors.find(a=>a.id===q.mark.target&&!a.dead);
 if(!source){q.phase='lost';q.events.push(Object.freeze({id:'lost',t}));return null;}
 const chosen=actors.filter(a=>a.delayRole&&!a.dead&&Math.hypot(a.x-source.x,a.y-source.y)<=radius);
 q.phase='settling'; // freezes before invoking damage callbacks
 const receipts=chosen.map(a=>Object.freeze({id:a.id,applied:apply(a,76)})).filter(r=>r.applied>0);
 q.burst=Object.freeze({t,cause,target:source.id,radius,expected:chosen.length,hits:Object.freeze(receipts)});
 q.phase='return';q.events.push(Object.freeze({id:'detonate',t,cause,count:receipts.length}));
 return q.burst;
}
function update(q,t,a,fn){if(q.mark&&t>=q.mark.expires)return detonate(q,t,a,fn,'delay');return null;}
function report(q){return Object.freeze({mark:q.mark,burst:q.burst,phase:q.phase,ended:q.ended,events:Object.freeze(q.events.slice())});}
g.PetalDelayMark=Object.freeze({create,addMark,detonate,update,report,radius,delay});
})(globalThis);
