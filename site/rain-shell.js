(function(g){
'use strict';
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const wetAt=(q,p)=>(q.sky==='rain'&&d(q.weather,p)<q.weather.r);
function create(x,y){
 const at=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {camp:at(-240,10,48),weather:at(18,0,184),canopy:at(10,206,58),goal:at(245,8,47),
  slot:at(-202,65,38),phase:'ready',clock:0,protected:false,sky:'dry',wet:0,maxWet:0,strapped:null,delivered:null,outcome:null,trace:[]};
}
function update(q,p,t){
 if(q.phase!=='carrying'||!Number.isInteger(t)||t<q.clock)return;
 const next=t-q.clock;q.clock=t;q.sky=(t-q.strapped)%216<150?'rain':'dry';
 if(d(q.canopy,p)<=q.canopy.r)q.wet=Math.max(0,q.wet-next*2);
 else if(wetAt(q,p)&&!q.protected)q.wet+=next;
 q.maxWet=Math.max(q.maxWet,q.wet);
}
function can(q,p,alt){
 if(q.phase==='done')return null;
 if(q.phase==='ready')return !alt&&d(q.camp,p)<=q.camp.r?{id:'take',text:'领取湿敏样本并开始'}:null;
 if(alt&&d(q.slot,p)<=q.slot.r&&(!q.protected))return {id:'seal',text:'停下扣紧雨壳 · 过雨减速'};
 if(!alt&&d(q.goal,p)<=q.goal.r)return {id:'deliver',text:'交付当前实测干湿状态'};
 if(!alt&&d(q.camp,p)<=q.camp.r)return {id:'retreat',text:'把样本退回起点'};
 return null;
}
function act(q,p,t,alt){
 update(q,p,t);
 const a=can(q,p,alt);if(!a)return null;
 if(a.id==='take'){q.strapped=q.clock=t;q.phase='carrying';}
 else if(a.id==='seal')q.protected=true;
 else{q.phase='done';q.delivered=t;q.outcome=a.id==='retreat'?'retreat':q.wet<=10?'intact':'wet';}
 q.trace.push(Object.freeze({type:a.id,t,x:p.x,y:p.y,wet:q.wet}));
 return a.id;
}
function speed(q,p){return q.phase==='carrying'&&q.protected&&wetAt(q,p)?.74:1;}
function report(q){return Object.freeze({outcome:q.outcome,wet:q.wet,maxWet:q.maxWet,covered:q.protected,delivered:q.delivered,events:Object.freeze(q.trace.slice())});}
g.PetalRainShell=Object.freeze({create,update,can,act,speed,report});
})(globalThis);
