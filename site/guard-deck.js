(function(g){
'use strict';
const def=Object.freeze(['sniper','charger','venom']);
const names=Object.freeze({sniper:'窄线狙击',charger:'正面冲锋',venom:'扇形毒弹'});
const near=(p,v)=>Math.hypot(p.x-v.x,p.y-v.y)<=v.r;
function create(x,y){
 const pt=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {camp:pt(-254,0,46),console:pt(-134,-77,45),start:pt(-105,69,44),end:pt(128,135,43),actor:pt(165,-5,26),draft:[],order:def,usedFallback:false,attempt:0,active:null,runs:[],done:null};
}
function add(q,key){
 if(q.active||q.done||!Object.hasOwn(names,key)||q.draft.length===3)return false;
 q.draft.push(key);return true;
}
function clear(q){if(q.active||q.done)return false;q.draft=[];return true;}
function compile(q){
 if(q.active||q.done)return false;
 const ok=q.draft.length===3&&new Set(q.draft).size===3&&q.draft.every(k=>Object.hasOwn(names,k));
 q.order=ok?Object.freeze(q.draft.slice()):def;q.usedFallback=!ok;return true;
}
function start(q,p,t,reset){
 if(q.done||q.active||q.attempt>=4||!near(p,q.start)||!reset())return false;
 q.active={started:t,next:t+50,order:q.order,fallback:q.usedFallback,issued:[],count:0};q.attempt++;return true;
}
function step(q,p,t,emit){
 const a=q.active;if(!a||q.done||t<a.next)return null;
 if(a.count===a.order.length){
  q.runs.push(Object.freeze({started:a.started,ended:t,order:a.order,fallback:a.fallback,issued:Object.freeze(a.issued.slice())}));q.active=null;return {id:'complete'};
 }
 const key=a.order[a.count],receipt=emit(key);
 if(!receipt)return null;
 const e=Object.freeze({t,key,...receipt});a.issued.push(e);a.count++;
 a.next=t+(key==='charger'?185:124);return e;
}
function finish(q,p,alt){
 if(q.done)return false;
 if(alt&&near(p,q.camp)){q.done='leave';return true;}
 if(!alt&&!q.active&&q.runs.length&&near(p,q.end)){q.done='registered';return true;}
 return false;
}
function report(q){return Object.freeze({done:q.done,attempt:q.attempt,runs:Object.freeze(q.runs.slice())});}
g.PetalGuardDeck=Object.freeze({names,create,add,clear,compile,start,step,finish,near,report});
})(globalThis);
