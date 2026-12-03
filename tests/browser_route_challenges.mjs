import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const release=JSON.parse(fs.readFileSync('site/release.json','utf8'));
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES
 ?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const probe=`window.routeQA={
 state(){
  const m=game.mapData[game.zone],r=game.pollenRoute,e=m.ecology;
  return {time:game.time,p:{x:game.p.x,y:game.p.y,hp:game.p.hp,level:game.p.level},run:r,dead:game.dead,settings:game.settings,
   event:e&&{id:e.eventId,kind:e.kind,stage:E.ecologyPhase(e,game.time),warningUntil:e.warningUntil,beacons:e.beacons,lit:e.exploreDone,
    kills:e.combatDone,required:e.combatGoal,targets:m.living.filter(a=>a.ecologyId===e.eventId&&!a.dead).map(a=>({id:a.id,x:a.x,y:a.y,hp:a.hp}))},
   bag:game.bags,slot:game.frontier?.eventSlot,fx:game.skillEffects.map(f=>f.type),marker:localWaypoint()?.id,
   training:game.trial&&{type:game.trial.type,phase:game.trial.phase,method:game.trial.method,result:game.trial.result,
    charges:game.trial.chargeReads},
   clueReady:game.chronicle&&CH.currentOptions(game.chronicle,'m.garden.clue').length===0};
 },
 tick(count){
  for(let i=0;i<count&&!game.dead;i++)update(1/60);
  followCamera(1);syncHud(true);render();return this.state();
 },
 walk(point,stop=35,max=3200){
  let n=0;
  joy.id=11;
  for(;n<max&&!game.dead;n++){
   const dx=point.x-game.p.x,dy=point.y-game.p.y,d=Math.hypot(dx,dy);
   if(d<=stop)break;
   joy.dx=dx/d;joy.dy=dy/d;update(1/60);
  }
  joy.id=null;joy.dx=joy.dy=0;
  followCamera(1);syncHud(true);render();
  return {n,d:Math.hypot(point.x-game.p.x,point.y-game.p.y),dead:game.dead,point:point.id,...this.state()};
 },
 plan(zone='garden'){return pollenRoutes.plans[zone]},
 sandSample(wave,dy){
  const event=game.mapData[game.zone].ecology;
  game.p.x=event.x;game.p.y=event.y+dy;
  game.time=event.warningUntil+(wave===1?0:14)-1/120;
  const before=game.p.hp;
  this.tick(1);
  return {loss:before-game.p.hp,cap:maxHP(),hitWave:event.sandHitWave,lastDamage:game.p.lastDamage?.source};
 },
 aimDesertCharge(distance){
  const boss=game.mapData.desert.living.find(m=>m.t==='guardianDesert');
  game.p.x=boss.x-distance;game.p.y=boss.y;
  boss.specialAt=game.time;
  return this.tick(1);
 },
 build(level=85,zone='garden',expanded=true,quality='high'){
  const save=baseSave();
  save.p={level,xp:0,kills:0,hp:10000};
  save.slots=Array.from({length:10},(_,i)=>({t:i%2?'lightning':'stinger',r:3}));
  save.zone=zone;
  save.settings={...DEFAULT_SETTINGS,expeditions:expanded,quality,...(quality==='low'?{motion:'reduce'}:{})};
  initGame(save);
 },
 needGardenClue(){
  const ready=CH.fresh(),arrival='m.garden.arrival',clue='m.garden.clue';
  CH.accept(ready,arrival,()=>true);
  CH.apply(ready,{type:'signal',zone:'garden',site:'a',action:'listen',target:arrival});
  game.chronicle=CH.claim(ready,arrival,modernXP(game.p.level),CH.day(realmNow())).state;
  CH.accept(game.chronicle,clue,()=>true);
  return CH.currentOptions(game.chronicle,clue).length;
 },
 forecastStable(){
  const snapshot=()=>JSON.stringify({rng:game.random.snapshot(),save:currentSaveSnapshot(),state:game.pollenRoute});
  const before=snapshot();
  for(let i=0;i<12;i++)render();
  return before===snapshot();
 },
 lightning(){
  const p=game.p,map=game.mapData[game.zone];
  const create=(x,y)=>classicActor('garden','ladybug',x,y,F.random(31));
  const source=create(p.x-105,p.y),target=create(p.x,p.y-53);
  source.id=++mobUid;target.id=++mobUid;target.hp=target.max=200;
  map.living=[source,target];game.skillEffects=[];
  const hp=target.hp;chainLightning(map,source,100);game.time+=.035;
  followCamera(1);render();
  return {applied:hp-target.hp,fx:game.skillEffects.map(f=>f.type),stable:this.forecastStable()};
 }
};`;
const contentTypes={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 const file=path.join('site',pathname==='/'?'index.html':pathname);
 if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return}
 let bytes=fs.readFileSync(file);
 if(file===path.join('site','index.html'))bytes=bytes.toString('utf8').replace('})();</script>',probe+'\n})();</script>');
 res.writeHead(200,{'content-type':(contentTypes[path.extname(file)]||'application/octet-stream')+'; charset=utf-8'});res.end(bytes);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox']});
const out='artifacts/qa';
fs.mkdirSync(out,{recursive:true});
const errors=[];
const names=[];
let plan;
async function guest(viewport,seed,mobile=false){
 const page=await browser.newPage({viewport,hasTouch:mobile,isMobile:mobile,deviceScaleFactor:1});
 page.on('pageerror',err=>errors.push(err.message));
 await page.addInitScript(value=>{
  window.requestAnimationFrame=()=>0;
  Date.now=()=>480000*(value===2219?3742129:3742128)+1000;
  const native=crypto.getRandomValues.bind(crypto);
  crypto.getRandomValues=array=>{if(array instanceof Uint32Array&&array.length===1){array[0]=value;return array}return native(array)};
 },seed);
 await page.goto(url,{waitUntil:'load'});
 if(await page.locator('#welcomeDialog').isVisible())await page.locator('#welcomeContinue').click();
 await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled,{},{polling:30});
 await page.locator('#guestBtn').click();
 await page.waitForFunction(()=>!!window.routeQA&&window.PetalRealmsInfo.snapshot()?.level===1,{},{polling:30});
 if(!plan)plan=await page.evaluate(()=>routeQA.plan());
 return page;
}
const walk=(page,point,stop=35)=>page.evaluate(([p,s])=>routeQA.walk(p,s),[point,stop]);
async function travel(page,points){
 for(const point of points){
  const state=await walk(page,point);
  assert.ok(!state.dead&&state.d<=35,'Waypoint '+point.id+' '+JSON.stringify(state.p)+' at '+state.time+' d='+state.d);
 }
}
const state=page=>page.evaluate(()=>routeQA.state());
const tick=(page,n)=>page.evaluate(count=>routeQA.tick(count),n);
async function choose(page,mode){
 await page.locator('#routeJourney').click();
 await page.locator('[data-pollen-choice="'+mode+'"]').click();
 const next=await state(page);
 assert.equal(next.run.stage,'outbound');
 if(mode!=='survey')assert.equal(next.settings.expeditions,true);
}
try{
 const observe=await guest({width:1280,height:800},1100);
 const original=await state(observe);
 await observe.locator('#routeJourney').click();
 await observe.screenshot({path:out+'/pollen_route_choices.png'});
 await observe.locator('#pollenPractice').click();
 await observe.locator('#confirmAccept').click();
 await observe.waitForFunction(()=>routeQA.state().training?.type==='pollen',null,{polling:30});
 const exercise=await state(observe);
 assert.equal(exercise.training.type,'pollen');
 assert.equal(exercise.p.level,1);
 await tick(observe,Math.ceil(exercise.event.warningUntil*60)+1);
 await observe.keyboard.down('Shift');
 for(const point of exercise.event.beacons){
  const seen=await walk(observe,point,78);
  assert.ok(!seen.dead,'Lv1 camp practice must be survivable: '+JSON.stringify(seen.p));
 }
 await observe.keyboard.up('Shift');
 assert.equal((await state(observe)).training.phase,'return');
 await walk(observe,{id:'camp',x:exercise.p.x,y:exercise.p.y});
 assert.equal((await state(observe)).training.result,'won');
 await observe.locator('#exitTraining').click();
 if(await observe.locator('#panelClose').isVisible())await observe.locator('#panelClose').click();
 const restored=await state(observe);
 assert.equal(restored.p.level,1);
 assert.equal(restored.settings.expeditions,false);
 assert.deepEqual(restored.bag,original.bag);
 names.push('Lv1 camp practice observes both beacons, returns and keeps main progress');
 await observe.evaluate(()=>routeQA.build());
 assert.ok(await observe.evaluate(()=>routeQA.needGardenClue())>0);
 await choose(observe,'explore');
 await travel(observe,plan.approach.slice(1));
 const ingress=await state(observe);
 assert.equal(ingress.run.stage,'encounter');
 assert.equal(ingress.p.level,85);
 assert.equal(ingress.event.lit,0);
 const remaining=Math.max(0,Math.ceil((ingress.event.warningUntil-ingress.time)*60)+1);
 if(remaining)await tick(observe,remaining);
 await observe.keyboard.down('Shift');
 const first=await walk(observe,plan.beacons[0],108);
 assert.equal(first.event.lit,1);
 assert.ok(first.fx.includes('petals'));
 await observe.screenshot({path:out+'/pollen_route_beacon.png'});
 const second=await walk(observe,plan.beacons[1],105);
 await observe.keyboard.up('Shift');
 assert.equal(second.run.stage,'return',JSON.stringify({p:second.p,run:second.run,event:second.event}));
 assert.equal(second.run.reward.mode,'explore');
 assert.equal(second.run.reward.grantedItem,1);
 assert.equal(second.run.reward.clueCredited,true);
 assert.equal(second.clueReady,true);
 assert.ok(second.run.reward.grantedXP>0);
 await travel(observe,[...plan.approach].reverse());
 const home=await state(observe);
 assert.equal(home.run.stage,'report');
 assert.equal(home.run.endReason,'camp');
 await observe.locator('#routeJourney').click();
 await observe.getByText('实战完成方式',{exact:true}).waitFor();
 await observe.screenshot({path:out+'/pollen_route_receipt.png'});
 assert.equal(await observe.evaluate(()=>routeQA.forecastStable()),true);
 const [download]=await Promise.all([observe.waitForEvent('download'),observe.locator('#pollenDownload').click()]);
 const review=JSON.parse(fs.readFileSync(await download.path(),'utf8'));
 assert.equal(review.eventId,home.event.id);
 assert.deepEqual(review.release,{version:release.version,buildId:release.buildId});
 assert.equal(review.reward.clueCredited,true);
 assert.equal(review.reward.grantedXP,home.run.reward.grantedXP);
 assert.ok(review.observationSeconds>review.encounterSeconds&&review.observationSeconds>0);
 await observe.locator('[data-pollen-choice="explore"]').click();
 assert.equal((await state(observe)).run.survey,true);
 assert.deepEqual((await state(observe)).bag,home.bag);
 names.push('Live observation, return, Chronicle credit and exact award export');
 await observe.close();

 const combat=await guest({width:1280,height:800},2219);
 await combat.evaluate(()=>routeQA.build(200));
 await choose(combat,'combat');
 await travel(combat,plan.approach.slice(1));
 const entry=await state(combat);
 if(entry.event.warningUntil>entry.time)await tick(combat,Math.ceil((entry.event.warningUntil-entry.time)*60)+1);
 await combat.keyboard.down('Space');
 for(let i=0;i<15&&(await state(combat)).run.stage==='encounter';i++){
  const current=await state(combat),d=p=>Math.hypot(p.x-current.p.x,p.y-current.p.y);
  const target=current.event.targets.sort((a,b)=>d(a)-d(b))[0];
  if(target&&d(target)>195)await walk(combat,target,175);
  if(i%5===0)await combat.keyboard.press('f');
  if(i%6===0)await combat.keyboard.press('v');
  if(i%5===2)await combat.keyboard.press('e');
  await combat.keyboard.press('z');
  await tick(combat,117);
 }
 await combat.keyboard.up('Space');
 const clear=await state(combat);
 assert.equal(clear.run.stage,'return',JSON.stringify({event:clear.event,debug:clear.p,outcome:clear.run.outcome}));
 assert.equal(clear.run.reward.mode,'combat');
 assert.equal(clear.event.kills,clear.event.required);
 names.push('Same ecology contract, combat branch');
 const bolt=await combat.evaluate(()=>routeQA.lightning());
 assert.ok(bolt.applied>0);
 assert.deepEqual(bolt.fx,['lightning']);
 assert.equal(bolt.stable,true);
 await combat.screenshot({path:out+'/pollen_route_lightning.png'});
 names.push('Real secondary arcane damage renders a lightning arc without RNG changes');
 await combat.close();

 for(const viewport of [{width:320,height:568},{width:390,height:844},{width:568,height:320},{width:844,height:390}]){
  const page=await guest(viewport,1100,true);
  await page.locator('#routeJourney').tap();
  const button=page.locator('[data-pollen-choice="explore"]');
  await button.waitFor();
  const box=await button.boundingBox();
  assert.ok(box&&box.height>=43.9,JSON.stringify({viewport,box}));
  if(viewport.width===390)await page.screenshot({path:out+'/pollen_route_mobile.png'});
  await button.tap();
  assert.equal((await state(page)).run.choice,'explore');
  await page.close();
 }
 names.push('Four mobile viewports, real touch entry, 44 CSS-pixel controls');

 const sandPlan=await (async()=>{
  const page=await guest({width:1280,height:800},1100);
  try{return await page.evaluate(()=>routeQA.plan('desert'))}finally{await page.close()}
 })();
 for(const seed of [1100,2219,4529]){
  const ridge=await guest({width:844,height:390},seed,true);
  await ridge.evaluate(()=>routeQA.build(12,'desert',false));
  const before=await state(ridge);
  await choose(ridge,'survey');
  await travel(ridge,sandPlan.surveyRoute.slice(1));
  const lookout=await state(ridge);
  assert.equal(lookout.run.stage,'return');
  assert.equal(lookout.run.eventId,null);
  await travel(ridge,[...sandPlan.surveyRoute].reverse());
  const after=await state(ridge);
  assert.equal(after.run.outcome,'surveyed');
  assert.equal(after.run.stage,'report');
  assert.equal(after.settings.expeditions,false);
  assert.equal(after.run.reward,null);
  assert.equal(after.slot,before.slot,'A ridge survey cannot settle an ecology event');
  const gained=Object.fromEntries(Object.entries(after.bag)
   .filter(([key,n])=>n!==(before.bag[key]??0)).map(([key,n])=>[key,n-(before.bag[key]??0)]));
  assert.deepEqual(gained,after.run.looted,'Ordinary pickups are recorded separately from survey rewards');
  await ridge.close();
 }
 names.push('Desert terrain: a round trip from camp to the leeward ridge, three world seeds, expansion disabled');

 const sand=await guest({width:1280,height:800},2219);
 await sand.evaluate(()=>routeQA.build(85,'desert'));
 await sand.locator('#routeJourney').click();
 await sand.screenshot({path:out+'/sandveil_choices.png'});
 const beforePractice=await state(sand);
 await sand.locator('#pollenPractice').click();
 await sand.locator('#confirmAccept').click();
 await sand.waitForFunction(()=>routeQA.state().training?.type==='sandveil',null,{polling:30});
 const drill=await state(sand);
 assert.equal(drill.event.kind,'sandVeil');
 await sand.screenshot({path:out+'/sandveil_warning.png'});
 await tick(sand,Math.ceil(drill.event.warningUntil*60)+1);
 await sand.keyboard.down('Shift');
 for(const point of drill.event.beacons)await walk(sand,point,78);
 await sand.keyboard.up('Shift');
 assert.equal((await state(sand)).training.phase,'return');
 await walk(sand,{id:'camp',x:drill.p.x,y:drill.p.y});
 assert.equal((await state(sand)).training.result,'won');
 await sand.locator('#exitTraining').click();
 if(await sand.locator('#panelClose').isVisible())await sand.locator('#panelClose').click();
 assert.deepEqual((await state(sand)).bag,beforePractice.bag);
 assert.equal((await state(sand)).slot,beforePractice.slot);
 names.push('Desert sand warning, two beacons and camp return in isolated practice');
 await choose(sand,'explore');
 await travel(sand,sandPlan.approach.slice(1));
 const arrival=await state(sand);
 const waiting=Math.ceil((arrival.event.warningUntil-arrival.time)*60)+1;
 if(waiting>0)await tick(sand,waiting);
 await sand.keyboard.down('Shift');
 for(const beacon of sandPlan.beacons)await walk(sand,beacon,105);
 await sand.keyboard.up('Shift');
 const paid=await state(sand);
 assert.equal(paid.run.stage,'return',JSON.stringify({p:paid.p,event:paid.event}));
 assert.equal(paid.run.reward.mode,'explore');
 assert.equal(paid.run.reward.exploreDone,2);
 assert.equal(paid.run.reward.grantedItem,1);
 assert.equal(paid.bag[paid.run.reward.petal+'@1'],1);
 assert.equal(paid.run.eventId,paid.event.id);
 await travel(sand,[...sandPlan.approach].reverse());
 const back=await state(sand);
 assert.equal(back.run.stage,'report');
 assert.equal(back.run.reward.eventId,paid.event.id);
 await sand.locator('#routeJourney').click();
 await sand.screenshot({path:out+'/sandveil_receipt.png'});
 await sand.locator('[data-pollen-choice="explore"]').click();
 assert.equal((await state(sand)).run.survey,true);
 assert.deepEqual((await state(sand)).bag,back.bag);
 assert.equal(await sand.evaluate(()=>routeQA.forecastStable()),true);
 await sand.close();
 names.push('Desert live beacon route, ecology receipt, return, and same-slot reward protection');

 for(const [seed,retreat] of [[1100,true],[2219,false]]){
  const boss=await guest({width:844,height:390},seed);
  await boss.evaluate(()=>routeQA.build(61,'desert',false));
  const original=await state(boss);
  await boss.locator('#routeJourney').click();
  await boss.locator('#sandveilGuardianPractice').click();
  await boss.locator('#confirmAccept').click();
  await boss.waitForFunction(()=>routeQA.state().training?.type==='desert',null,{polling:30});
  await tick(boss,94);
  const initial=await boss.evaluate(()=>routeQA.aimDesertCharge(190));
  const warning=initial.training.charges[0];
  assert.ok(warning.startedInLane,JSON.stringify(warning));
  assert.equal(warning.launchTick,null);
  if(retreat){
   await boss.screenshot({path:out+'/desert_charge_warning.png'});
   await boss.keyboard.down('s');
   await boss.keyboard.press('q');
   await tick(boss,35);
   await boss.keyboard.up('s');
  }
  let last;
  for(let i=0;i<120;i++){
   last=await tick(boss,1);
   if(last.training.charges[0].outcome)break;
  }
  const read=last.training.charges[0];
  assert.ok(read.recoveryTick>read.launchTick&&read.launchTick>read.warningTick,JSON.stringify(read));
  if(retreat){
   assert.equal(read.outcome,'read',JSON.stringify(read));
   assert.equal(read.contactTicks,0);
   assert.ok(last.fx.includes('petals'));
   await boss.screenshot({path:out+'/desert_charge_retreat.png'});
  }else{
   assert.equal(read.outcome,'missed',JSON.stringify(read));
   assert.ok(read.contactTicks>0,JSON.stringify(read));
   assert.ok(last.p.hp<initial.p.hp);
  }
  await boss.keyboard.press('Escape');
  await boss.locator('#exitTraining').click();
  assert.deepEqual((await state(boss)).bag,original.bag);
  await boss.close();
 }
 names.push('Desert boss warns, lunges and recovers; only a collision-free side exit records success');

 const wind=await guest({width:568,height:320},4529);
 await wind.evaluate(()=>routeQA.build(85,'desert',true,'low'));
 await wind.locator('#routeJourney').click();await wind.locator('#pollenPractice').click();
 await wind.locator('#confirmAccept').click();
 await wind.waitForFunction(()=>routeQA.state().training?.type==='sandveil',null,{polling:30});
 assert.equal((await wind.evaluate(()=>routeQA.sandSample(1,110))).loss,0);
 const gust=await wind.evaluate(()=>routeQA.sandSample(1,0));
 assert.equal(gust.hitWave,1);assert.match(gust.lastDamage,/风砂/);
 assert.ok(Math.abs(gust.loss-gust.cap*.06)<1e-9,JSON.stringify(gust));
 assert.equal((await wind.evaluate(()=>routeQA.sandSample(1,0))).loss,0);
 const secondGust=await wind.evaluate(()=>routeQA.sandSample(2,0));
 assert.equal(secondGust.hitWave,2);assert.ok(secondGust.loss>0);
 assert.match(await wind.locator('#eventRibbon').innerText(),/风砂伤害带 2\/2/);
 await wind.screenshot({path:out+'/sandveil_gust_landscape.png'});
 await wind.close();
 names.push('Sand gusts apply physical damage in the displayed strip once per wave');

 assert.deepEqual(errors,[]);
 fs.writeFileSync(out+'/route_challenges_browser.json',JSON.stringify({status:'passed',browser:browser.version(),checks:names},null,2)+'\n');
 console.log('Route challenges browser PASS:',names.join(' · '));
}finally{
 await browser.close();
 await new Promise(resolve=>server.close(resolve));
}
