/* Route exercise progress. The training controller owns movement, combat and transitions. */
(() => {
 'use strict';
 const limit=180, seeds=Object.freeze([1100,2101,4180]);
 const names=Object.freeze({
  returnGarden:Object.freeze({name:'归途试炼 · 带一粒种子回来',description:'去花丛取种，带回花园营地。可从短线穿过，也可沿露铃花径绕行。',skills:null,health:1}),
  returnOcean:Object.freeze({name:'归途试炼 · 回到旧埠',description:'从漂灯埠前往西门，留驻后抵达花园，在接应点确认。',skills:null,health:1}),
 });
 const modes=Object.freeze(['standard','calm']);
 const routes=Object.freeze(['short','long']);
 const supplyProfiles=Object.freeze({
  light:Object.freeze({label:'轻装',route:'short',budget:2,speed:1.12,guard:1,kit:1}),
  guard:Object.freeze({label:'守装',route:'long',budget:2,speed:.96,guard:.78,kit:1})
 });
 function supplyReady(run,actor){
  const gear=run.gear;if(!gear||gear.stock<1||run.done!==null||run.arrived!==null)return false;
  return at(actor,run.points.paths[run.route][1]);
 }
 function supply(run,actor,time,restore){
  if(!supplyReady(run,actor))return false;
  const gained=restore();
  if(!(gained>0))return false;
  run.gear.stock--;run.gear.used=Object.freeze({tick:ticks(time),route:run.route,healed:gained});
  return true;
 }
 const ticks=time=>Math.round(time*60);
 const gap=(actor,point)=>Math.hypot(actor.x-point.x,actor.y-point.y);
 const at=(actor,point)=>!!point&&gap(actor,point)<=point.r;

 function options(input={}){
  return Object.freeze({
   seed:seeds.includes(input.seed)?input.seed:seeds[0],
   mode:modes.includes(input.mode)?input.mode:'standard',
   route:routes.includes(input.route)?input.route:'long',
   segment:input.segment==='gate'?'gate':'full',
   gear:Object.hasOwn(supplyProfiles,input.gear)?input.gear:null,
  });
 }
 function create(type,input,points,time=0){
  if(!Object.hasOwn(names,type)||!points?.start||!points?.paths)return null;
  const cfg=options(input);
  const profile=type==='returnGarden'?supplyProfiles[cfg.gear]:null;
  const route=profile?.route??cfg.route;
  return {type,...cfg,route,initialRoute:route,gear:profile?{key:cfg.gear,stock:profile.kit,used:null}:null,points,start:ticks(time),phase:'outbound',
   cursor:1,collected:null,returning:null,arrived:null,recovered:null,done:null,
   held:0,holds:0,left:0,carrying:false,outboundDamage:0,returnDamage:0,landingDamage:0,routeChanges:0};
 }
 function trail(run){
  if(run.type==='returnGarden'&&run.carrying)return [...run.points.paths[run.route]].reverse();
  if(run.arrived!==null)return [run.points.landing,run.points.receiver];
  return run.points.paths[run.route];
 }
 function target(run){return trail(run)[run.cursor]??null}
 function choose(run,route,actor){
  if(run.done!==null||run.arrived!==null||route===run.route||!routes.includes(route))return false;
  run.route=route;run.routeChanges++;
  const path=trail(run);
  const nearest=path.reduce((best,point,index)=>gap(actor,point)<best.gap?{gap:gap(actor,point),index}:best,{gap:Infinity,index:0});
  run.cursor=Math.min(path.length-1,nearest.index+1);
  return true;
 }
 function interactable(run,actor){
  if(run.done!==null||actor.hp<=0)return null;
  if(run.type==='returnGarden'){
   if(!run.carrying&&at(actor,run.points.seed))return 'collect';
   if(run.carrying&&at(actor,run.points.start))return 'deliver';
  }else if(run.recovered!==null&&at(actor,run.points.receiver))return 'receive';
  return null;
 }
 function step(run,time,dt,actor,interaction) {
  if(run.done!==null||actor.hp<=0)return null;
  const tick=ticks(time);
  const wanted=target(run),path=trail(run);
  if(wanted&&gap(actor,wanted)<=Math.max(wanted.r||0,100)&&run.cursor<path.length-1)run.cursor++;
  const allowed=interactable(run,actor);
  if(run.type==='returnGarden'){
   if(allowed==='collect'&&interaction===allowed){
    run.carrying=true;run.collected=tick;run.phase='holding';run.cursor=1;
    return 'collected';
   }
   if(run.carrying&&run.returning===null&&!at(actor,run.points.seed)){
    run.returning=tick;run.phase='return';
   }
   if(run.carrying&&run.returning!==null)run.phase=allowed==='deliver'?'deliverable':'return';
   if(allowed==='deliver'&&interaction===allowed){finish(run,time,'won');return 'won'}
   return null;
  }
  if(run.arrived!==null){
   if(run.recovered===null&&tick>run.arrived){run.recovered=tick;run.phase='landed'}
   if(allowed==='receive'&&interaction===allowed){finish(run,time,'won');return 'won'}
   return null;
  }
  const journey=globalThis.PetalJourney;
  const inside=journey.portalProximity([run.points.gate],actor).close!==null;
  if(!inside){
   if(run.held>0)run.left++;
   run.held=0;run.phase='outbound';
   return null;
  }
  if(run.held===0)run.holds++;
  run.phase='gate';run.held+=dt;
  if(run.held<journey.portalHold)return null;
  run.arrived=tick;run.phase='landing';run.cursor=1;
  return 'in-garden';
 }
 function damage(run,amount){
  if(run.done!==null||amount<=0)return;
  if(run.arrived!==null)run.landingDamage+=amount;
  else if(run.carrying)run.returnDamage+=amount;
  else run.outboundDamage+=amount;
 }
 function finish(run,time,outcome){
  if(run.done!==null)return false;
  run.endedPhase=run.phase;run.done=ticks(time);run.outcome=outcome;run.phase='ended';
  return true;
 }
 function report(run){
  const turn=run.type==='returnGarden'?run.collected:run.arrived;
  const outboundEnd=turn??run.done;
  return Object.freeze({type:run.type,seed:run.seed,mode:run.mode,segment:run.segment,initialRoute:run.initialRoute,
   route:run.route,...(run.gear?{gear:Object.freeze({...run.gear})}:{}),routeChanges:run.routeChanges,carrying:run.carrying,phase:run.endedPhase??run.phase,outcome:run.outcome??null,
   outboundTicks:outboundEnd===null?null:outboundEnd-run.start,
   returnTicks:run.collected!==null&&run.done!==null?run.done-run.collected:null,
   landingTicks:run.arrived!==null&&run.done!==null?run.done-run.arrived:null,
   collectedTick:run.collected,arrivalTick:run.arrived,controlTick:run.recovered,
   holds:run.holds,left:run.left,outboundDamage:run.outboundDamage,returnDamage:run.returnDamage,landingDamage:run.landingDamage});
 }
 globalThis.PetalReturnTrial=Object.freeze({supplyProfiles,supplyReady,supply,names,limit,seeds,options,create,trail,target,choose,interactable,step,damage,finish,report});
})();
