(function(g){
'use strict';
const d=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
const frozen=(o)=>Object.freeze(o);
function create(x,y){
 const at=(dx,dy,r=36)=>({x:x+dx,y:y+dy,r});
 const camp=at(-260,-5,48),finish=at(265,3,47);
 return {camp,finish,actor:{x:camp.x+28,y:camp.y,hp:100,r:14},stops:[
  {...at(-140,4),need:null},
  {...at(-26,24),need:0},
  {...at(109,-8),need:1},
  {...at(232,0),need:null}
 ], checks:[{...at(-65,-116,39),seen:false}, {...at(68,122,39),seen:false}],index:0,mode:null,phase:'choose',reason:'wait-role',separated:false,expected:null,lastT:null,held:0,events:[],result:null};
}
function event(q,id,t,more={}){q.events.push(frozen({id,t,...more}));}
function latestReason(q,r,t){if(q.reason!==r){q.reason=r;event(q,'state',t,{reason:r});}}
function update(q,p,t,dt){
 if(q.phase!=='escort')return;
 const who=q.actor,near=d(who,p);
 q.lastT=t;
 if(near>145){if(!q.separated){q.separated=true;event(q,'lost',t,{at:q.index});}q.held++;latestReason(q,'player-outside',t);return;}
 if(q.separated){if(near>82){latestReason(q,'player-outside',t);return;}q.separated=false;event(q,'found',t,{at:q.index});}
 const dest=q.stops[q.index];if(!dest)return;
 const range=d(who,dest);
 if(range<9){
  if(dest.need!==null&&!q.checks[dest.need].seen){q.held++;latestReason(q,'unscouted-'+dest.need,t);return;}
  event(q,'checkpoint',t,{index:q.index});q.index++;
  if(q.index===q.stops.length){q.phase='confirm';latestReason(q,'ready',t);}
  return;
 }
 if(near>99){q.held++;latestReason(q,'need-player-near',t);return;}
 latestReason(q,'walking',t);
 const v=Math.min(range,(q.mode==='scout'?145:118)*dt);
 who.x+=(dest.x-who.x)*v/range;who.y+=(dest.y-who.y)*v/range;
}
function can(q,p,alt){
 if(q.phase==='done')return null;
 if(d(p,q.camp)<=q.camp.r){
  if(q.phase==='choose')return {id:alt?'scout':'escort',text:alt?'先巡两处安全标':'贴近巡种员，随行护送'};
  if(alt)return {id:'retreat',text:'安全取消护送'};
 }
 if(alt||q.phase==='choose')return null;
 const i=q.checks.findIndex(s=>!s.seen&&d(p,s)<=s.r);
 if(i>=0&&q.phase==='escort')return {id:'inspect',i,text:'实查险点 '+(i+1)};
 if(q.phase==='confirm'&&d(q.finish,p)<=q.finish.r&&d(q.actor,p)<=65)return {id:'finish',text:'与巡种员实际在终点会合'};
 return null;
}
function act(q,p,t,alt){
 const a=can(q,p,alt);if(!a)return null;
 if(a.id==='escort'||a.id==='scout'){q.mode=a.id;q.phase='escort';q.lastT=t;latestReason(q,'walking',t);}
 else if(a.id==='inspect'){q.checks[a.i].seen=true;event(q,a.id,t,{index:a.i});return a.id;}
 else{q.result=a.id;q.phase='done';}
 event(q,a.id,t);return a.id;
}
function report(q){return frozen({mode:q.mode,arrived:q.index,inspected:q.checks.filter(s=>s.seen).length,result:q.result,held:q.held,events:frozen(q.events.slice())});}
g.PetalSeedEscort=frozen({create,update,can,act,report});
})(globalThis);
