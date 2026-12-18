/* A session-only journey receipt. No save, inventory, random or rendering dependencies. */
(() => {
 'use strict';
 const limitTicks=600*60;
 const modes=Object.freeze({
  survey:Object.freeze({label:'沿浅潮巡看',point:'ocean.return.shallows',radius:100,hold:1,verb:'踏入浅潮带，记下沿岸潮痕'}),
  guard:Object.freeze({label:'临西门守望',point:'ocean.return.shelf',radius:108,hold:120,verb:'在西门外缘保持守势 2 秒'})
 });
 const outcomes=Object.freeze({complete:'潮痕带回',unrecorded:'已回花园 · 未完成拓印',diverted:'离开了北潮回程',
  defeated:'途中凋零',cancelled:'主动结束',timeout:'超过本次路签时限'});
 const ticks=t=>Math.round(t*60);
 const finitePoint=p=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const observations=m=>({picked:Math.max(0,Math.trunc(m?.picked||0)),damage:Math.max(0,Number(m?.damage)||0)});
 function begin(id,mode,time,actor,start,point,metrics){
  if(!Object.hasOwn(modes,mode)||!Number.isSafeInteger(id)||id<1||!Number.isFinite(time)||time<0||
     !finitePoint(actor)||!finitePoint(start)||!finitePoint(point)||point.id!==modes[mode].point||distance(actor,start)>184)return null;
  return {id,mode,point,startTick:ticks(time),lastTick:ticks(time),phase:'outbound',held:0,
   recordedTick:null,arrivalTick:null,controlTick:null,metrics:observations(metrics),receipt:null};
 }
 function finish(run,outcome,time,metrics,cause=''){
  if(!run||run.receipt||!Object.hasOwn(outcomes,outcome)||!Number.isFinite(time))return null;
  const end=ticks(time);
  if(end<run.startTick||
     outcome==='complete'&&(run.phase!=='landing'||run.recordedTick===null||run.arrivalTick===null||run.controlTick===null))return null;
  const m=observations(metrics),previous=run.phase;
  run.phase='end';
  run.receipt=Object.freeze({id:run.id,mode:run.mode,outcome,previous,startTick:run.startTick,endTick:end,
   elapsedTicks:end-run.startTick,recordedTick:run.recordedTick,arrivalTick:run.arrivalTick,controlTick:run.controlTick,
   genuinePicked:Math.max(0,m.picked-run.metrics.picked),damage:Math.max(0,m.damage-run.metrics.damage),
   cause:String(cause||'').slice(0,160)});
  return {kind:'finished',receipt:run.receipt};
 }
 function step(run,{time,zone,actor,defending=false,control=false,metrics}){
  if(!run||run.receipt||!Number.isFinite(time))return null;
  const tick=ticks(time),previous=run.lastTick;
  if(tick<=previous)return null; // Duplicate input or a repeated render never progresses the run.
  run.lastTick=tick;
  if(tick-run.startTick>=limitTicks)return finish(run,'timeout',time,metrics);
  if(run.phase==='landing'){
   if(zone==='garden'&&control&&tick>run.arrivalTick){run.controlTick=tick;return finish(run,'complete',time,metrics)}
   return null;
  }
  if(run.phase!=='outbound'||zone!=='ocean'||!finitePoint(actor))return null;
  const mode=modes[run.mode];
  if(distance(actor,run.point)>mode.radius||mode.hold>1&&!defending){run.held=0;return null}
  run.held=(tick===previous+1?run.held:0)+1;
  if(run.held<mode.hold)return null;
  run.recordedTick=tick;run.phase='returning';
  return {kind:'marked',point:run.point};
 }
 function transfer(run,{from,to,time,metrics}){
  if(!run||run.receipt||!['outbound','returning'].includes(run.phase)||from!=='ocean'||!Number.isFinite(time))return null;
  if(to!=='garden')return finish(run,'diverted',time,metrics);
  run.arrivalTick=ticks(time);
  if(run.recordedTick===null)return finish(run,'unrecorded',time,metrics);
  run.phase='landing';
  return {kind:'arrived'};
 }
 function releaseGuard(run){
  if(run?.phase==='outbound'&&run.mode==='guard')run.held=0;
 }
 function status(run){
  if(!run)return null;
  const mode=modes[run.mode];
  if(run.phase==='outbound')return {key:'mark',text:mode.verb,held:run.held,max:mode.hold};
  if(run.phase==='returning')return {key:'gate',text:'已拓印 · 经海洋西门返回花园'};
  if(run.phase==='landing')return {key:'land',text:'已抵达花园 · 移动或闪避，确认归途'};
  return {key:'done',text:outcomes[run.receipt?.outcome]};
 }
 globalThis.PetalFieldJournal=Object.freeze({modes,outcomes,limitTicks,begin,step,transfer,finish,releaseGuard,status});
})();
(function(g){
'use strict';
const modes=['survey','guard'];
function create(){return {stamps:{survey:null,guard:null},lastId:0,duplicates:0,full:null};}
const validTick=n=>Number.isSafeInteger(n)&&n>=0;
function add(q,r){
 if(!r||r.outcome!=='complete'||r.previous!=='landing'||!modes.includes(r.mode)||!Number.isSafeInteger(r.id)||r.id<1)return null;
 if(![r.startTick,r.recordedTick,r.arrivalTick,r.controlTick,r.endTick].every(validTick)||r.startTick>=r.recordedTick||r.recordedTick>r.arrivalTick||r.arrivalTick>=r.controlTick||r.controlTick!==r.endTick)return null;
 if(r.id<=q.lastId)return null;
 q.lastId=r.id;
 if(q.stamps[r.mode]){q.duplicates++;return 'known-route';}
 const {id,mode,startTick,recordedTick,arrivalTick,controlTick}=r;
 q.stamps[r.mode]=Object.freeze({id,mode,startTick,recordedTick,arrivalTick,controlTick});
 if(q.stamps.survey&&q.stamps.guard){q.full=Object.freeze({survey:q.stamps.survey.id,guard:q.stamps.guard.id,tick:controlTick});return 'full';}
 return 'stamp';
}
function snapshot(q){return Object.freeze({survey:q.stamps.survey,guard:q.stamps.guard,full:q.full,duplicates:q.duplicates});}
g.PetalDualVisa=Object.freeze({create,add,snapshot});
})(globalThis);
