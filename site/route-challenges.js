/* Session-only route guidance and review. The ecology rules own progress and awards. */
(() => {
 'use strict';
 const ecology = globalThis.PetalExpansion;
 function makeRoute(pilot,id,name,symbol,surveyRoute=null) {
  const {safeRoute,riskBranch,ecologyAnchor,ecologyBeacons}=pilot;
  const fork=safeRoute.waypoints.indexOf(riskBranch.waypoints[0]);
  const field=riskBranch.waypoints.indexOf(ecologyAnchor);
  const approach=Object.freeze([...safeRoute.waypoints.slice(0,fork),...riskBranch.waypoints.slice(0,field+1)]);
  return Object.freeze({
   id,zoneId:pilot.id,name,symbol,entry:approach[0],gate:safeRoute.waypoints.at(-1),
   destination:ecologyAnchor,approach,beacons:ecologyBeacons,surveyRoute
  });
 }
 const garden=makeRoute(ecology.PILOT_ZONES.garden,'garden.pollen_walk','花粉寻径','✿');
 const desertPilot=ecology.PILOT_ZONES.desert;
 const desert=makeRoute(desertPilot,'desert.sandveil_walk','背风寻径','◈',Object.freeze(desertPilot.safeRoute.waypoints.slice(0,-1)));
 const plans=Object.freeze({garden,desert});

 function begin(choice,time,zoneId='garden') {
  const plan=Object.hasOwn(plans,zoneId)?plans[zoneId]:null;
  if(!plan||!(choice==='survey'?plan.surveyRoute:['explore','combat'].includes(choice))||!Number.isFinite(time))return null;
  return {
   stage:'outbound', zoneId, choice, startedAt:time, eventId:null, outcome:null, reward:null,
   endReason:null, endedAt:null, engagedAt:null, waypoint:0, damage:0, hits:0, healing:0, durability:0,
   activeSkills:0, kills:0, pickups:0, effectiveDamage:0, encounterDamage:0, looted:{}
  };
 }

 function bindEvent(run,event,time) {
  const phase=ecology.ecologyPhase(event,time);
  if(run.stage!=='outbound'||run.choice==='survey'||event?.zone!==run.zoneId||!['warning','active'].includes(phase))return false;
  run.eventId=event.eventId;
  run.engagedAt=time;
  run.stage='encounter';
  return true;
 }

 function retreat(run,outcome,time) {
  if(run.stage==='report'||run.stage==='return')return false;
  run.outcome=outcome;
  run.resolvedAt=time;
  run.stage='return';
  return true;
 }

 function settleRun(run,receipt,time) {
  if(run.stage!=='encounter'||!receipt||receipt.eventId!==run.eventId||
    !['explore','combat'].includes(receipt.mode))return false;
  run.reward={...receipt};
  return retreat(run,'cleared',time);
 }

 function end(run,reason,time) {
  run.endReason=reason;
  run.endedAt=time;
  run.stage='report';
  return true;
 }

 function finish(run,time) {
  return run.stage==='return'&&end(run,'camp',time);
 }

 function interrupt(run,reason,time) {
  if(run.stage==='report')return false;
  if(!run.outcome)run.outcome=reason;
  return end(run,reason,time);
 }

 function pathFor(run) {
  const plan=plans[run.zoneId];
  return run.choice==='survey'?plan.surveyRoute:plan.approach;
 }
 function returnPath(last,run={zoneId:'garden'}) {
  return pathFor(run).slice(0,last+1).reverse();
 }
 function report(run) {
  if(run.stage!=='report')return null;
  const plan=plans[run.zoneId];
  const encounterSeconds=run.engagedAt===null?0:(run.resolvedAt??run.endedAt)-run.engagedAt;
  return {
   kind:'petal-realms-route-review', schema:1, runId:run.id, routeId:plan.id, zoneId:plan.zoneId,
   playerLevel:run.level, eventId:run.eventId, outcome:run.outcome, endReason:run.endReason, choice:run.choice,
   observationSeconds:run.endedAt-run.startedAt, encounterSeconds,
   effectiveDps:encounterSeconds>0?run.encounterDamage/encounterSeconds:null,
   damage:run.damage, hits:run.hits, healing:run.healing, durabilityLost:run.durability, activeSkills:run.activeSkills,
   damageDealt:run.effectiveDamage, kills:run.kills, groundPickups:{...run.looted}, reward:run.reward
  };
 }

 function practiceEvent(seed,x,y,zoneId='garden'){
  const event=ecology.createEcologyEvent(zoneId,seed,1);
  const spots=[[168,-155],[508,105]];
  return {...event,x:x+320,y:y-36,radius:410,beacons:event.beacons.map((point,i)=>({
   ...point,x:x+spots[i][0],y:y+spots[i][1],r:94
  }))};
 }

 globalThis.PetalRouteChallenges=Object.freeze({garden,desert,plans,begin,bindEvent,retreat,settleRun,finish,interrupt,pathFor,returnPath,practiceEvent,report});
})();
