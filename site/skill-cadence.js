/* Optional mastery: observe the order of already accepted skill inputs. */
(function(g){
'use strict';
const order=Object.freeze({
  shieldFirst:Object.freeze({first:'barrier',second:'storm',name:'护盾 → 风暴',field:'range',bonus:27}),
  stormFirst:Object.freeze({first:'storm',second:'barrier',name:'风暴 → 护盾',field:'duration',bonus:1})
});
const span=360;
function create(k){return Object.hasOwn(order,k)?{key:k,firstTick:null,lastRelevant:null,paired:null,discardedSameTick:0,wrong:0}:null;}
function feed(run,name,tick){
 if(!run||run.paired)return null;
 const pair=order[run.key];
 if(name!==pair.first&&name!==pair.second)return null;
 if(run.lastRelevant===tick){run.discardedSameTick++;return null;}
 run.lastRelevant=tick;
 if(name===pair.first){run.firstTick=tick;return null;}
 if(run.firstTick===null||tick>run.firstTick+span){run.wrong++;run.firstTick=null;return null;}
 run.paired=Object.freeze({first:pair.first,second:pair.second,from:run.firstTick,to:tick,field:pair.field,bonus:pair.bonus});
 return run.paired;
}
function view(run,tick){
 if(run.paired)return {label:order[run.key].name,stage:2,remaining:0};
 const first=run.firstTick!==null&&tick<=run.firstTick+span;
 return {label:order[run.key].name,stage:first?1:0,remaining:first?Math.max(0,(run.firstTick+span-tick)/60):0};
}
function receipt(run){return Object.freeze({...run});}
g.PetalSkillCadence=Object.freeze({create,feed,view,receipt,order,span});
})(globalThis);
