(function(g){
'use strict';
const prompts=Object.freeze([
 Object.freeze({zone:'garden',target:'bee', label:'花园 · 会主动靠近的飞行敌人',rule:'chase'}),
 Object.freeze({zone:'ocean',target:'crab', label:'海洋 · 近岸会实际追上的甲壳敌人',rule:'chase'})
]);
function create(t){return {since:t,index:0,lastByUid:new Map(),witnesses:[],warps:[],done:null};}
function observe(q,zone,p,actors,t,los){
 const stage=prompts[q.index];if(q.done||!stage||stage.zone!==zone)return null;
 const here=[];
 for(const e of actors){
  const gap=Math.hypot(p.x-e.x,p.y-e.y);
  if(e.dead||e.t!==stage.target||gap<85||gap>225||!los(e))continue;
  const id=e.id,key=zone+':'+id;here.push(key);
  let prev=q.lastByUid.get(key);
  if(!prev){q.lastByUid.set(key,{t,x:e.x,y:e.y,d:gap,spent:0,n:0});continue;}
  if(t-prev.t<10)continue;
  const actual=Math.hypot(e.x-prev.x,e.y-prev.y),closing=Math.hypot(p.x-prev.x,p.y-prev.y)-gap;
  prev.spent=actual>4&&closing>1.5?prev.spent+actual:0;prev.n=prev.spent>0?prev.n+1:0;
  prev.t=t;prev.x=e.x;prev.y=e.y;prev.d=gap;
  if(prev.n>=3&&prev.spent>32&&!q.witnesses.some(a=>a.zone===zone&&a.uid===id)){
   const proof=Object.freeze({uid:id,zone,object:e.t,tick:t,measuredApproach:Number(prev.spent.toFixed(2)),samples:prev.n});
   q.witnesses.push(proof);q.index++;q.lastByUid.clear();return proof;
  }
 }
 for(const k of q.lastByUid.keys())if(!here.includes(k))q.lastByUid.delete(k);
 return null;
}
function travel(q,from,to,t){if(q&&!q.done){q.lastByUid.clear();q.warps.push(Object.freeze({from,to,t}));}}
function claim(q,t){if(q.done||q.index!==prompts.length||q.witnesses.length!==2)return false;q.done=Object.freeze({t});return true;}
function report(q){return Object.freeze({witnesses:Object.freeze(q.witnesses.slice()),warps:Object.freeze(q.warps.slice()),done:q.done});}
g.PetalAtlasHunt=Object.freeze({create,observe,travel,claim,report,prompts});
})(globalThis);
