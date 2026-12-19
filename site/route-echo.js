(function(g){
'use strict';
const STEP=6,MAX=720;
const distance=(a,p)=>Math.hypot(a.x-p.x,a.y-p.y);
function create(x,y,prior=null){
 const at=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {start:at(-242,15,43),finish:at(223,48,42),stops:[at(-100,-84,40),at(67,-114,38)],state:'ready',prior,
  trace:[],visits:[],started:null,ended:null,result:null,last:-1,offset:{x,y},cutUsed:false,nextTraceTick:0};
}
function pose(q,t,p){
 if(q.state!=='running'||t<q.started)return;
 const elapsed=t-q.started;
 if(elapsed>=q.nextTraceTick&&q.trace.length<MAX){
  q.trace.push(Object.freeze({tick:elapsed,x:p.x-q.offset.x,y:p.y-q.offset.y}));q.nextTraceTick=elapsed+STEP;
 }
 for(const [n,a] of q.stops.entries())if(!q.visits[n]&&distance(a,p)<=a.r)q.visits[n]=Object.freeze({tick:elapsed});
}
function action(q,p,t){
 if(q.state==='ready'&&distance(q.start,p)<=q.start.r){q.started=t;q.state='running';pose(q,t,p);return 'start';}
 if(q.state==='running'&&distance(q.finish,p)<=q.finish.r){
  pose(q,t,p);q.cutUsed=q.visits.filter(Boolean).length<q.stops.length;q.result=q.cutUsed?'shortcut':'full';
  q.ended=t;q.state='done';return 'finish';
 }
 return null;
}
function ghost(q,t){
 const trace=q.prior?.trace;
 if(q.state!=='running'||!trace?.length)return null;
 const elapsed=t-q.started;
 if(elapsed<0||elapsed>q.prior.duration)return null;
 let lo=0,hi=trace.length-1;
 while(lo<hi){const mid=(lo+hi+1)>>1;if(trace[mid].tick<=elapsed)lo=mid;else hi=mid-1;}
 const a=trace[lo],b=trace[lo+1],u=b?Math.max(0,Math.min(1,(elapsed-a.tick)/(b.tick-a.tick))):0;
 return {x:q.offset.x+a.x+(b?b.x-a.x:0)*u,y:q.offset.y+a.y+(b?b.y-a.y:0)*u};
}
function forDay(serialized,utcDay){
 if(typeof serialized!=='string'||serialized.length>72000||!Number.isInteger(utcDay))return null;
 let e;try{e=JSON.parse(serialized);}catch{return null;}
 const t=e?.trace;
 if(e?.schema!==1||e.day!==utcDay||!Number.isSafeInteger(e.duration)||e.duration<0||e.duration>6000||!Array.isArray(t)||!t.length||t.length>MAX)return null;
 let last=-1;
 for(const p of t){if(!Number.isSafeInteger(p.tick)||p.tick<=last||p.tick>e.duration||!Number.isFinite(p.x)||!Number.isFinite(p.y)||Math.abs(p.x)>2000||Math.abs(p.y)>2000)return null;last=p.tick;}
 return Object.freeze({duration:e.duration,trace:Object.freeze(t.map(p=>Object.freeze({tick:p.tick,x:p.x,y:p.y})))});
}
function archive(r,utcDay){
 if(r?.result!=='full'&&r?.result!=='shortcut')return null;
 const text=JSON.stringify({schema:1,day:utcDay,duration:r.duration,trace:r.trace});
 return forDay(text,utcDay)?text:null;
}
function report(q){
 const complete=q.ended!==null, duration=complete?q.ended-q.started:null;
 return Object.freeze({duration,result:q.result,delta:complete&&q.prior?.duration!==undefined?q.ended-q.started-q.prior.duration:null,visits:Object.freeze(q.visits.slice()),trace:Object.freeze(q.trace.slice())});
}
g.PetalRouteEcho=Object.freeze({create,pose,ghost,action,report,forDay,archive});
})(globalThis);
