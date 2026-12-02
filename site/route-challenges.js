/* Session-only route guidance and review. The ecology rules own progress and awards. */
(() => {
 'use strict';
 const ecology = globalThis.PetalExpansion;
 const pilot = ecology.PILOT_ZONES.garden;
 const fork = pilot.safeRoute.waypoints.indexOf(pilot.riskBranch.waypoints[0]);
 const field = pilot.riskBranch.waypoints.indexOf(pilot.ecologyAnchor);
 const approach = Object.freeze([...pilot.safeRoute.waypoints.slice(0,fork), ...pilot.riskBranch.waypoints.slice(0,field+1)]);
 const garden = Object.freeze({
  id:'garden.pollen_walk', zoneId:pilot.id, name:'花粉寻径',
  entry:approach[0], gate:pilot.safeRoute.waypoints.at(-1), destination:pilot.ecologyAnchor,
  approach, beacons:pilot.ecologyBeacons
 });

 function begin(choice,time) {
  if(!['explore','combat'].includes(choice)||!Number.isFinite(time))return null;
  return {
   stage:'outbound', choice, startedAt:time, eventId:null, outcome:null, reward:null,
   endReason:null, endedAt:null, engagedAt:null, waypoint:0, damage:0, hits:0, healing:0, durability:0,
   activeSkills:0, kills:0, pickups:0, effectiveDamage:0, encounterDamage:0, looted:{}
  };
 }

 function bindEvent(run,event,time) {
  const phase=ecology.ecologyPhase(event,time);
  if(run.stage!=='outbound'||event?.zone!==garden.zoneId||!['warning','active'].includes(phase))return false;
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

 function returnPath(last) {
  return approach.slice(0,last+1).reverse();
 }
 function report(run) {
  if(run.stage!=='report')return null;
  const encounterSeconds=run.engagedAt===null?0:(run.resolvedAt??run.endedAt)-run.engagedAt;
  return {
   kind:'petal-realms-route-review', schema:1, runId:run.id, routeId:garden.id, zoneId:garden.zoneId,
   playerLevel:run.level, eventId:run.eventId, outcome:run.outcome, endReason:run.endReason, choice:run.choice,
   observationSeconds:run.endedAt-run.startedAt, encounterSeconds,
   effectiveDps:encounterSeconds>0?run.encounterDamage/encounterSeconds:null,
   damage:run.damage, hits:run.hits, healing:run.healing, durabilityLost:run.durability, activeSkills:run.activeSkills,
   damageDealt:run.effectiveDamage, kills:run.kills, groundPickups:{...run.looted}, reward:run.reward
  };
 }

 function practiceEvent(seed,x,y){
  const event=ecology.createEcologyEvent('garden',seed,1);
  const spots=[[168,-155],[508,105]];
  return {...event,x:x+320,y:y-36,radius:410,beacons:event.beacons.map((point,i)=>({
   ...point,x:x+spots[i][0],y:y+spots[i][1],r:94
  }))};
 }

 globalThis.PetalRouteChallenges=Object.freeze({garden,begin,bindEvent,retreat,settleRun,finish,interrupt,returnPath,practiceEvent,report});
})();
