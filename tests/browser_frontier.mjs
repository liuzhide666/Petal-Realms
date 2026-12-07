import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?
 process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const probe=`window.frontierQA={
 init(payload={},seed){
  game.user='isolated-frontier';game.guest=false;cfAccount=null;cloudSession=null;
  const b=baseSave();
  const random=crypto.getRandomValues;
  if(seed!==undefined)crypto.getRandomValues=buffer=>{buffer[0]=seed;return buffer};
  try{initGame({...b,...payload,p:{...b.p,...payload.p},settings:{...b.settings,...payload.settings}})}
  finally{if(seed!==undefined)crypto.getRandomValues=random}
  game.nextSpawn=Infinity;game.nextEventAt=Infinity;saveGame();
 },
 show:showModal, go:transition, state(){
  return {zone:game.zone,geom:[W,H,cx,cy],level:game.p.level,xp:game.p.xp,classic:xpNeed(game.p.level),
   need:modernXP(game.p.level),main:currentSaveSnapshot(),disk:JSON.parse(localStorage.getItem('petal_realms_save_isolated-frontier')),
   actors:game.mapData[game.zone].living.length,meta:game.frontier,mode:game.settings.projection};
 },
 profile(){return JSON.stringify({save:currentSaveSnapshot(),p:game.p,seed:game.random.snapshot()})},
 move(x,y){game.p.x=x;game.p.y=y;game.camera.x=x-game.width/game.zoom/2;game.camera.y=y-viewHeight()/2;syncExpeditionTiles(game.mapData[game.zone]);render()},
 stepAcrossClassicEdge(){
  const map=game.mapData[game.zone],p=game.p;
  const ys=[700,1200,1600,2100,2600,3100,3600,4200];
  for(const y of ys){
   this.move(6799,y);
   if(map.rocks.every(o=>dist(o.x,o.y,6802,y)>o.r+p.r+8))break;
  }
  map.living=[];map.nextTileSync=Infinity;game.nextFrontierAt=Infinity;game.uiTime=0;
  keys.add('d');
  try{update(1/60);render()}finally{resetInputs()}
  return {x:p.x,tier:$('zoneTier').textContent};
 },
 branchSample(x,y,time,defending=false,input='',withReinforcement=false){
  const map=game.mapData[game.zone],p=game.p;
  this.move(x,y);
  game.time=time;game.nextFrontierAt=Infinity;game.frontierEvent=null;
  game.uiTime=0;map.nextTileSync=Infinity;map.living=[];
  map.branchHitCycle=undefined;map.branchBraceCycle=undefined;
  p.lastHit=-100;p.lastDamage=null;p.hp=maxHP();p.dashIFrames=0;
  if(withReinforcement)map.living.push({id:++mobUid,...classicActor('ant','soldier',x+205,y,F.random(42))});
  const hp=p.hp;
  if(defending)keys.add('shift');
  if(input)keys.add(input);
  update(1/60);update(1/60);
  render();
  resetInputs();
  const ribbon=$('eventRibbon'),nav=$('navGuide');
  const a=ribbon.getBoundingClientRect(),b=nav.getBoundingClientRect();
  const overlap=Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*
   Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
  return {dx:p.x-x,dy:p.y-y,loss:(p.lastDamage?.amount||0)/hp,netLoss:(hp-p.hp)/hp,tier:$('zoneTier').textContent,
   hint:ribbon.textContent,overlap,stun:map.living[0]?.stunUntil-game.time || 0};
 },
 offscreenTelegraph(){
  const p=game.p,map=game.mapData[game.zone];
  const x=game.camera.x-110,y=p.y;
  const mob={...classicActor('garden','guardianGarden',x,y,F.random(42)),r:42,windup:.4,specialType:'nova'};
  map.living=[mob];
  const profile=specialProfileFor(mob),arcs=[],arc=ctx.arc;
  ctx.arc=function(...args){arcs.push(args[2]);return arc.apply(this,args)};
  try{render()}finally{ctx.arc=arc}
  return {bodyOnScreen:visible(x,y,mob.r+35),warningOnScreen:arcs.includes(profile.radius)};
 },
 pilotPath(kind,seed){
  const pilot=E.PILOT_ZONES[game.zone],p=game.p;
  const safe=pilot.safeRoute.waypoints,risk=pilot.riskBranch.waypoints;
  const retreat=pilot.guardianArena;
  const points=kind==='portal'?safe:kind==='retreat'?[retreat,retreat.retreatPoint]:
   [...safe.slice(0,safe.indexOf(risk[0])),...risk.slice(0,risk.indexOf(pilot.ecologyAnchor)+1)];
  this.move(points[0].x,points[0].y);
  game.random=PetalRules.streams(seed);game.portalCool=1e6;game.nextFrontierAt=Infinity;
  p.dashIFrames=1e6;
  let ticks=0,length=0;
  if(kind==='retreat')keys.add('shift');
  try {
   for(const target of points.slice(1)){
    const legStart=ticks;
    while(dist(target.x,target.y,p.x,p.y)>8&&ticks-legStart<2400){
     const dx=target.x-p.x,dy=target.y-p.y,d=Math.hypot(dx,dy);
     joy.id=99;joy.dx=dx/d;joy.dy=dy/d;
     const x=p.x,y=p.y;
     update(1/60);ticks++;
     length+=dist(x,y,p.x,p.y);
    }
    if(dist(target.x,target.y,p.x,p.y)>8)throw Error('Blocked at '+target.id);
   }
  } finally{resetInputs()}
  return {zone:game.zone,kind,seed,ticks,seconds:ticks/60,worldUnits:length,label:points.at(-1).label};
 },
 projection(){
  const out=[];
  for(const projection of ['classic','depth']){
   game.settings.projection=projection;
   const a=proj(game.p.x,game.p.y),b=proj(game.p.x,game.p.y+240);
   out.push({dist:dist(game.p.x,game.p.y,game.p.x,game.p.y+240),screen:b[1]-a[1],factor:projectionFactor(),zoom:game.zoom});
  }
  render();return out;
 },
 chunks(){
  const m=game.mapData[game.zone];
  return {cells:m.activeCells?.split('/').length,specs:m.living.filter(a=>a.frontier).map(a=>({level:a.level,kind:a.frontier.kind})),
   rocks:m.rocks.length,extension:m.rocks.filter(o=>o.x>=6800||o.y>=5000).length,
   localActors:m.living.filter(a=>a.chunkActor&&!a.frontier).length,
   ports:m.portals.map(a=>({x:a.x,y:a.y,to:a.to}))};
 },
 ecology(mode,opts={}){
  const map=game.mapData[game.zone],anchor=E.PILOT_ZONES[game.zone].ecologyAnchor;
  game.p.x=anchor.x+165;game.p.y=anchor.y;game.p.dashIFrames=1e6;
  game.nextSpawn=game.nextEventAt=Infinity;
  updateEcology(map);
  const e=map.ecology,early=e.status;
  const key=e.petal+'@1';
  if(opts.full)game.bags[key]=99999;
  const oldXp=game.p.xp;
  game.time=e.warningUntil;
  updateEcology(map);
  if(mode==='expire'){
   game.time=e.expiresAt;
   updateEcology(map);
   return {outcome:e.status,xp:game.p.xp-oldXp,loot:game.bags[key]||0,eventActors:map.living.filter(m=>m.ecologyId===e.eventId).length};
  }
  if(opts.denied)this.denySave(true);
  if(mode==='combat'){
   for(const mob of map.living.filter(m=>m.ecologyId===e.eventId))damageMob(mob,1e8,mob.x,mob.y,true);
  }else{
   game.mode='defend';
   for(const b of e.beacons){game.p.x=b.x;game.p.y=b.y;updateEcology(map)}
  }
  updateEcology(map);
  let denied=null;
  if(opts.denied){
   denied={xp:game.p.xp-oldXp,loot:game.bags[key]||0,receipt:!!map.ecologyReceipt,slot:game.frontier?.eventSlot||0};
   this.denySave(false);game.time+=2;updateEcology(map);
  }
  const receipt=map.ecologyReceipt;
  const awarded=JSON.stringify(currentSaveSnapshot());
  updateEcology(map);
  return {early,outcome:e.status,receipt,denied,stock:game.bags[key]||0,slot:game.frontier?.eventSlot,oldXp,
   id:e.eventId,unchanged:JSON.stringify(currentSaveSnapshot())===awarded,
   beacons:e.exploreDone,kills:e.combatDone,remaining:map.living.filter(m=>!m.dead&&m.ecologyId===e.eventId).length};
 },
 rockSeam(){
  const rocks=[{x:451,y:250,r:52}],m={x:299,y:250};
  indexRocks(rocks);
  slideCircle(m,0,0,105,rocks);
  return Math.hypot(m.x-451,m.y-250);
 },
 variant(){
  const p=game.p,map=game.mapData[game.zone];
  map.living=[];map.rocks=[];game.time=4;game.mode='defend';
  p.hp=100;damagePlayer(100,'test');
  const shield=100-p.hp;
  game.mode='normal';p.hp=100;keys.add('d');
  const start=p.x;update(1/60);keys.clear();
  return {shield,speed:p.x-start,slots:currentSaveSnapshot().slots.slice(0,3),
   reload:petalReloadTime('stinger',2),shell:petalBaseStats('shell@2').damage};
 },
 seededField(){
  const t=game.trial;
  game.time=t.spawnAt;
  game.p.x=cx;game.p.y=cy+570;update(1/60);
  const actors=game.mapData[game.zone].living.map(({t,x,y,tier})=>({t,x,y,tier}));
  return {actors,seed:trainingState.seed,budget:t.skillBudget};
 },
 resourceCycles(){
  game.guest=true;
  let maxChunks=0,maxActors=0;
  for(let i=0;i<20;i++){
   for(const to of ['desert','garden']){
    transition(to);
    if(game.zone!==to)throw Error('Unreachable return gate');
    const map=game.mapData[to];
    for(const [x,y]of [[8000,1700],[8220,3800],[8080,5850],[6400,5800],[3730,6100],[1250,5800]]){
     game.p.x=x;game.p.y=y;game.time+=.35;
     syncExpeditionTiles(map);
     maxChunks=Math.max(maxChunks,map.chunks.size);maxActors=Math.max(maxActors,map.living.length);
    }
   }
  }
  for(let i=0;i<50;i++){
   pulse(game.p.x,game.p.y,'#eee',18);
   game.p.hp=0;die();document.getElementById('respawnBtn').click();
   if(game.dead||game.p.hp<=0)throw Error('Respawn stopped');
  }
  for(let i=0;i<200;i++){showModal('settings');closeModal()}
  return {maxChunks,maxActors,particles:game.particles.length,bullets:game.bullets.length,
   shots:game.friendlyShots.length,hitEffects:game.hitEffects.length,panel:modal};
 },
 finish:()=>finishTraining('failed','测试撤退'), draw:render,
 sampleFrames(){
  const measurements=[];
  for(const projection of ['classic','depth']){
   game.settings.projection=projection;resize();
   const frame=[];
   for(let i=0;i<150;i++){
    const start=performance.now();update(1/60);render();
    ctx.getImageData(4,4,1,1);
    if(i>=30)frame.push(performance.now()-start);
   }
   frame.sort((a,b)=>a-b);
   measurements.push({projection,quality:game.settings.quality,actors:game.mapData[game.zone].living.length,
     count:frame.length,p50:frame[59],p95:frame[113],p99:frame[118]});
  }
  return measurements;
 },
 denySave(on){
  if(on){this.setItem=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('quota')}}
  else Storage.prototype.setItem=this.setItem;
 },
 oneGuardianWrite(){
  const write=Storage.prototype.setItem;
  let writes=0;
  Storage.prototype.setItem=function(key,value){
   if(key==='petal_realms_save_isolated-frontier'&&++writes>1)throw Error('second snapshot refused');
   return write.call(this,key,value);
  };
  try{return {...this.guardian(),writes}}finally{Storage.prototype.setItem=write;}
 },
 event(){
  game.frontierEvent=F.cast('merchant',game.p,W,game.time);
  game.mode='defend'; updateFrontierEvent(); updateFrontierEvent();
  return game.frontierEvent.resolved;
 },
 guardian(){
  const m=game.mapData[game.zone].frontierBoss;
  if(!m)throw Error('boss missing');
  if(m.encounter.phase===1)this.giantPhases(m);
  m.settleRetryAt=0;
  damageMob(m,1e6,m.x,m.y,true);
  return {dead:m.dead,hp:m.hp,bag:{...game.bags},clears:game.guardians[game.zone]||0,meta:game.frontier};
 },
 giantPhases(m=game.mapData[game.zone].frontierBoss){
  const e=m.encounter,hit=()=>damageMob(m,1e6,m.x,m.y,true);
  hit();
  const phase2={phase:e.phase,ratio:m.hp/m.max,until:e.announceUntil-game.time};
  const stacked=hit();
  game.time=e.announceUntil;
  for(const node of e.nodes)F.openNode(e,node,game.time);
  hit();
  const phase3={phase:e.phase,ratio:m.hp/m.max,until:e.announceUntil-game.time};
  const during=hit();
  game.time=e.announceUntil;
  return {phase2,phase3,stacked,during,dead:!!m.dead};
 },
 run(){
  const t=game.trial,map=game.mapData[game.zone],miss=[],sources={};
  for(let i=0;i<25215&&!t.result;i++){
   const p=game.p, m=map.living.find(a=>!a.dead);
   touch.atk=true;touch.def=false;
   let dx=0,dy=0;
   const cast=(game.frontierEvent&&!game.frontierEvent.resolved)?game.frontierEvent:m?.arcCast;
   if(cast&&game.time<cast.impact){
    const lane=F.anomalies[cast.id].shape==='band';
    if(lane&&Math.abs(p.y-cast.y)<cast.r+38){dx=0;dy=p.y>=cast.y?1:-1}
    else if(!lane&&dist(p.x,p.y,cast.x,cast.y)<cast.r+38){dx=p.x-cast.x;dy=p.y-cast.y;if(Math.hypot(dx,dy)<2)dy=1}
    touch.def=p.hp<maxHP()*.57;touch.atk=!touch.def;
   }else if(m?.encounter?.phase===2&&m.encounter.openUntil<=game.time){
    const n=m.encounter.nodes.filter(n=>!n.done).sort((a,b)=>dist(a.x,a.y,p.x,p.y)-dist(b.x,b.y,p.x,p.y))[0];
    if(n){dx=n.x-p.x;dy=n.y-p.y;touch.def=true;touch.atk=false}
   }else if(m){
    const x=m.x-p.x,y=m.y-p.y,len=Math.hypot(x,y)||1;
    const desired=t.loadout===1?181:144;
    const step=clamp((len-desired)/23,-1,1);
    dx=x/len*step-y/len*.25;dy=y/len*step+x/len*.25;
    if(len<95){touch.def=true;touch.atk=false}
    if(i%6===0){
     if(p.hp<maxHP()*.80)activeSkill('heal');
     if(len<165&&t.loadout===0){activeSkill('storm');if(m.encounter)activeSkill('overdrive')}
     if(len<215&&t.loadout===1&&m.encounter)activeSkill('volley');
     if(p.hp<maxHP()*.65)activeSkill('barrier');
    }
   }else{dx=cx-p.x;dy=cy-p.y}
   const norm=Math.max(1,Math.hypot(dx,dy));
   joy.id=99;joy.dx=dx/norm;joy.dy=dy/norm;
   if(i%3600===0)miss.push({t:Math.round(game.time),wave:t.wave,hp:Math.round(p.hp),mob:Math.round(m?.hp??0)});
   const hit=p.lastDamage;
   update(1/60);
   if(p.lastDamage&&p.lastDamage!==hit){
    const source=p.lastDamage.source;
    sources[source]=(sources[source]||0)+Math.round(p.lastDamage.amount);
   }
  }
  const report={result:t.result,cleared:t.cleared,elapsed:t.elapsed,times:t.times,loss:t.damageTaken,
    damage:t.damageDealt,preset:trainingState.preset,miss,deck:t.loadout,sources,tideWaves:t.report?.tideWaves};
  resetInputs();return report;
 },
 failedTide(){
  const t=game.trial,map=game.mapData[game.zone];
  for(let i=0;i<7200&&!t.result;i++){
   const p=game.p,boss=map.living.find(a=>!a.dead);
   if(boss){
    const dx=boss.x-p.x,dy=boss.y-p.y,d=Math.hypot(dx,dy)||1;
    joy.id=99;joy.dx=dx/d;joy.dy=dy/d;
   }
   update(1/60);
  }
  resetInputs();return t.report;
 }
};`;
const html=fs.readFileSync('site/index.html','utf8').replaceAll('requestAnimationFrame(loop);','')
 .replace('seed:crypto.getRandomValues(new Uint32Array(1))[0],reports:[]','seed:157620760,reports:[]')
 .replace('})();</script>',probe+'\n})();</script>');
const mime={js:'text/javascript',css:'text/css',json:'application/json',pdf:'application/pdf'};
const server=http.createServer((req,res)=>{
 const route=new URL(req.url,'http://localhost').pathname;
 if(route==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);return}
 if(route==='/api/session'){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}
 if(!/^\/[\w.-]+$/.test(route)||!fs.existsSync('site'+route)){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',mime[route.split('.').pop()]||'application/octet-stream');
 res.end(fs.readFileSync('site'+route));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox']});
const checks=[],reports=[],errors=[],frames=[],branchScenes=[],pilotRoutes=[];
const out='artifacts/qa';fs.mkdirSync(out,{recursive:true});
async function check(name,fn){
 try{await fn();checks.push({name,pass:true})}
 catch(error){checks.push({name,pass:false,message:error.message});console.error(name,error.stack)}
}
let page;
async function setup(options){
 const p=await browser.newPage(options);
 p.on('pageerror',error=>errors.push(error.message));
 await p.goto('http://127.0.0.1:'+server.address().port);
 await p.locator('#welcomeContinue').click();
 await p.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
 return p;
}
const action=(method,...args)=>page.evaluate(([m,args])=>frontierQA[m](...args),[method,args]);
try{
 page=await setup({viewport:{width:1280,height:820}});
 await check('opt-in migrates XP once and allocation respects budget',async()=>{
  await action('init',{p:{level:64,xp:1200},zone:'ocean',bag:{'leaf@0':3}});
  const before=await action('state');
  assert.equal(before.meta,null);assert.deepEqual(before.geom,[6800,5000,3400,2500]);
  await action('show','expedition');await page.locator('#frontierGrowth').click();await page.locator('#confirmAccept').click();
  await page.waitForFunction(()=>frontierQA.state().meta?.growth===true);
  const grown=await action('state');
  assert.equal(grown.level,64);assert.equal(grown.xp,Math.floor(1200/before.classic*grown.need));
  assert.equal(grown.disk.frontier.growth,true);
  await page.locator('[data-specialize="ring"]').click();
  assert.equal((await action('state')).disk.frontier.ranks.ring,1);
  assert.ok(await page.locator('[data-specialize="ward"]').isDisabled());
  await action('init',(await action('state')).disk);
  assert.equal((await action('state')).xp,grown.xp);
 });
 await check('guarded, connected exploration and classic anchor persist',async()=>{
  await action('show','expedition');await page.locator('#frontierToggle').click();
  assert.deepEqual((await action('state')).geom,[15360,8640,3400,2500]);
  assert.equal(await action('go','blacktide'),false);
  await action('init',{...(await action('state')).disk,guardians:{ocean:1}});
  await action('go','blacktide');
  let row=await action('state');
  assert.equal(row.zone,'blacktide');
  assert.equal(row.disk.zone,'ocean');
  assert.equal(row.disk.frontier.site,'blacktide');
  await action('init',row.disk);
  assert.equal((await action('state')).zone,'blacktide');
  assert.equal(await action('go','eclipse'),false);
  await action('move',5680,3200);const chunk=await action('chunks');
  assert.ok(chunk.cells<=9&&chunk.specs.length<=28);
  assert.ok(chunk.specs.some(m=>m.level===620&&m.kind==='champion'));
 });
 await check('the same world distance projects differently without changing collisions',async()=>{
  const [plain,tilted]=await action('projection');
  assert.equal(plain.dist,tilted.dist);
  assert.ok(Math.abs(tilted.screen/plain.screen-tilted.factor)<1e-8);
  await page.screenshot({path:out+'/v53_frontier_terrain.png'});
  frames.push(...await action('sampleFrames'));
 });
 await check('merchant reward is atomic and settles once',async()=>{
  await action('init',{...(await action('state')).disk,bag:{'leaf@0':3}});
  await action('denySave',true);
  try{assert.equal(await action('event'),false)}finally{await action('denySave',false)}
  assert.equal((await action('state')).disk.bag['leaf@0'],3);
  assert.equal(await action('event'),true);
  const b=(await action('state')).disk.bag;
  assert.equal(b['leaf@0'],1);assert.equal(b['windScale@0'],1);
 });
 await check('giant thresholds and full warnings survive repeated burst hits without early rewards',async()=>{
  await action('move',7600,3744);
  const r=await action('giantPhases');
  assert.equal(r.phase2.phase,2);assert.equal(r.phase3.phase,3);
  assert.ok(Math.abs(r.phase2.ratio-.70)<1e-10);
  assert.ok(Math.abs(r.phase3.ratio-.35)<1e-10);
  assert.ok(Math.abs(r.phase2.until-1.8)<1e-10);
  assert.ok(Math.abs(r.phase3.until-2)<1e-10);
  assert.deepEqual([r.stacked,r.during,r.dead],[0,0,false]);
  assert.equal((await action('state')).disk.guardians.blacktide??0,0);
 });
 await check('guardian receipt survives, and final region has a LV999 encounter',async()=>{
  await action('move',7600,3744);
  await action('denySave',true);
  try{const failed=await action('guardian');assert.equal(failed.clears,0);assert.equal(failed.hp,1)}
  finally{await action('denySave',false)}
  const before=(await action('state')).disk;
  const ok=await action('oneGuardianWrite');assert.equal(ok.dead,true);assert.equal(ok.clears,1);
  const settled=(await action('state')).disk;
  assert.equal(ok.writes,1);assert.equal(settled.p.kills,before.p.kills+1);
  assert.ok(settled.p.xp>before.p.xp||settled.p.level>before.p.level);
  assert.equal(settled.codex.tideWarden.kills,1);
  await action('guardian');assert.deepEqual((await action('state')).disk,settled);
  assert.ok(Object.keys(ok.bag).every(k=>Number(k.split('@')[1])<=7));
  await action('go','eclipse');await action('move',7600,3744);
  assert.ok((await action('chunks')).specs.some(m=>m.level===999&&m.kind==='apex'));
  const row=await action('state');assert.equal(row.disk.zone,'hel');
 });
 await check('paired standard presets enter real encounters and leave the main world untouched',async()=>{
  await action('init',{p:{level:80,xp:875},bag:{'leaf@0':12}});
  const main=await action('profile');
  await action('show','trials');
  await page.locator('#blacktidePreset').click();await page.locator('#confirmAccept').click();
  await page.waitForFunction(()=>document.querySelector('#zoneLabel').textContent.includes('黑潮'));
  await action('draw');
  await page.screenshot({path:out+'/v53_blacktide_preview.png'});
  reports.push(await action('run'));
  await page.locator('#compareTraining').click();
  reports.push(await action('run'));
  assert.ok(await page.locator('#trialComparison').isVisible());
  await page.locator('#exitTraining').click();
  assert.equal(await action('profile'),main);
  for(const r of reports){
   assert.equal(r.result,'won',JSON.stringify(r));assert.equal(r.cleared,2);
   assert.deepEqual(r.tideWaves.map(w=>w.target),['trenchRay','tideWarden']);
   assert.ok(r.tideWaves.every(w=>w.entryTick<w.endTick&&w.hp>0&&w.ready>0&&w.endHP>0));
   const duel=r.tideWaves[1];
   assert.deepEqual(duel.events.filter(e=>e.kind==='phase').map(e=>e.phase),[2,3]);
   assert.ok(duel.events.some(e=>e.kind==='node'&&e.count===2));
   assert.ok(duel.events.some(e=>e.kind==='shield-open'&&e.untilTick>e.tick)&&duel.windowDamage>0);
  }
  for(const deck of [0,1]){
   await action('show','trials');await page.locator('#blacktidePreset').click();await page.locator('#confirmAccept').click();
   await page.waitForFunction(()=>document.querySelector('#zoneLabel').textContent.includes('黑潮'),null,{polling:30});
   if(deck===1){
    const a=await action('run');assert.equal(a.result,'won');
    await page.locator('#compareTraining').click();
   }
   const failed=await action('failedTide');
   assert.equal(failed.deck,deck);
   assert.equal(failed.result,'failed',JSON.stringify(failed));
   assert.equal(failed.outcome,'defeated',JSON.stringify(failed));
   assert.ok(failed.lastDamage&&failed.tideWaves[0].target==='trenchRay');
   await page.locator('#exitTraining').click();assert.equal(await action('profile'),main);
  }
 });
 await check('mobile expedition panel and projection setting are accessible',async()=>{
  page=await setup({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await action('init');await action('show','expedition');
  assert.ok(await page.locator('#frontierToggle').isVisible());
  const before=await action('state');
  await page.locator('#frontierOdds').click();
  assert.match(await page.locator('#frontierOddsResult').textContent(), /Eternal 0\.20%/);
  assert.deepEqual((await action('state')).main.bag,before.main.bag);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth),true);
  await page.screenshot({path:out+'/v53_mobile_panel.png'});
  await action('show','settings');await page.locator('#projectionSelect').selectOption('depth');
  assert.equal((await action('state')).disk.settings.projection,'depth');
  assert.deepEqual(errors,[]);
 });
 await check('expanded classics load surrounding terrain and species without moving old portals',async()=>{
  for(const [zone,x,y,geom] of [
   ['garden',8010,2550,[12800,7200,3400,2500]],
   ['desert',8030,2560,[9600,7200,3400,2500]],
   ['ant',7400,4500,[8400,6200,3400,2500]],
   ['sewer',7400,4500,[8400,6200,3400,2500]],
   ['factory',7400,4500,[8400,6200,3400,2500]],
   ['hel',7400,4500,[8400,6200,3400,2500]],
  ]){
   await action('init',{zone});
   const classic=await action('chunks');
   await action('init',{zone,settings:{expeditions:true}});
   await action('move',x,y);
   const extended=await action('chunks');
   assert.deepEqual((await action('state')).geom,geom);
   assert.ok(extended.cells<=9&&extended.extension>0&&extended.localActors>0,JSON.stringify({zone,extended}));
   assert.deepEqual(extended.ports,classic.ports);
  }
 });
 await check('all eight classic HUDs survive movement across the old boundary',async()=>{
  for(const zone of ['garden','desert','ocean','jungle','ant','sewer','factory','hel']){
   await action('init',{zone,settings:{expeditions:true,quality:'low',movement:'keyboard'}});
   const r=await action('stepAcrossClassicEdge');
   assert.ok(r.x>=6800,JSON.stringify({zone,...r}));
   assert.match(r.tier,/^扩展区域 · LV \d+–\d+$/,zone);
  }
 });
 await check('all nine branch routes are available and their mechanics run in the game update',async()=>{
  const fixtures=[
   ['ocean',10740,4700,4,0,128,false,'',-67,0,0],
   ['jungle',10780,5860,3,0,0,false,'d',252*.74,0,0],
   ['ant',7400,4900,3,0,0,true,'',0,0,0],
   ['sewer',7350,4850,3,0,110,false,'d',252*.66,0,0],
   ['factory',7500,5000,3,0,0,false,'',90,0,0],
   ['hel',7450,4950,4,170,0,false,'',0,0,.08],
   ['canopy',5600,1450,3,0,0,false,'',0,95,0],
   ['blacktide',6400,1600,5,155,0,false,'',0,0,.13],
   ['eclipse',6800,5600,4,0,0,false,'',0,0,.12]
  ];
  for(const [zone,x,y,time,ox,oy,guard,input,vx,vy,loss] of fixtures){
   const anchor={canopy:'jungle',blacktide:'ocean',eclipse:'hel'}[zone];
   const level=200;
   await action('init',{zone:anchor??zone,p:{level},guardians:{jungle:1,ocean:1,blacktide:1},settings:{
    expeditions:true,quality:'low',projection:'depth',movement:'keyboard'
   },...(anchor?{frontier:{ruleset:'frontier-1',site:zone}}:{})});
   assert.equal((await action('state')).zone,zone);
   await action('show','expedition');
   const route=page.locator('[data-local-route]').first();
   assert.ok(await route.isVisible(),zone);
   await route.click();
   const r=await action('branchSample',x+ox,y+oy,time,guard,input,zone==='ant');
   assert.ok(Math.abs(r.dx-vx/30)<1e-8&&Math.abs(r.dy-vy/30)<1e-8,JSON.stringify({zone,...r}));
   assert.ok(Math.abs(r.loss-loss)<1e-8,JSON.stringify({zone,...r}));
   assert.match(r.hint,/生效.*秒/,zone);
   assert.equal(r.overlap,0,zone);
   if(zone==='ant')assert.ok(r.stun>2.9,JSON.stringify(r));
   branchScenes.push({zone,...r});
   if(['ocean','factory','blacktide'].includes(zone)){
    await page.waitForFunction(()=>!document.getElementById('toast').classList.contains('show'));
    await page.screenshot({path:out+'/v110_branch_'+zone+'_390x844.png'});
   }
   if(zone==='factory'){
    const reverse=await action('branchSample',x,y,16);
    assert.ok(Math.abs(reverse.dx+3)<1e-8,JSON.stringify(reverse));
   }
   if(zone==='hel'){
    const shelter=await action('branchSample',x+121,y,time,false,'a');
    assert.equal(shelter.loss,0,'entering shelter first must avoid the active pulse');
   }
   if(zone==='eclipse'){
    assert.equal((await action('branchSample',x,y,time,true)).loss,0);
   }
  }
 });
 await check('low-quality warning remains visible when the attacking body is off-screen',async()=>{
  await action('init',{settings:{quality:'low'}});
  assert.deepEqual(await action('offscreenTelegraph'),{bodyOnScreen:false,warningOnScreen:true});
 });
 await check('guided pilot routes reach the old portal, first ecology site and retreat marker',async()=>{
  for(const zone of ['garden','desert']){
   const load=(expeditions,seed)=>action('init',{zone,settings:{expeditions,quality:'low',movement:'keyboard'}},seed);
   for(const seed of [101,202,303]){
    await load(false,seed);
    const before=await action('pilotPath','portal',seed);
    await load(true,seed);
    const after=await action('pilotPath','portal',seed);
    assert.ok(after.seconds<=before.seconds*1.20,JSON.stringify({before,after}));
    pilotRoutes.push({before,after});
   }
   for(const kind of ['explore','retreat']){
    await load(true,101);
    pilotRoutes.push(await action('pilotPath',kind,101));
   }
  }
 });
 await check('branch warning stays inside five viewports and separate from navigation and player status',async()=>{
  for(const [width,height] of [[320,568],[390,844],[568,320],[844,390],[1280,800]]){
   await page.setViewportSize({width,height});
   await action('init',{zone:'factory',settings:{expeditions:true,quality:'low',motion:'reduced'}});
   await action('show','expedition');
   await page.locator('[data-local-route="factory.field"]').click();
   const branch=await action('branchSample',7500,5000,2);
   assert.match(branch.hint,/预警/);
   assert.equal(branch.overlap,0);
   const layout=await page.evaluate(()=>{
    const a=document.getElementById('eventRibbon').getBoundingClientRect();
    const b=document.querySelector('.player-card').getBoundingClientRect();
    return {fits:a.top>=0&&a.left>=0&&a.bottom<=innerHeight&&a.right<=innerWidth,
     overlap:Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*
      Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top))};
   });
   assert.deepEqual(layout,{fits:true,overlap:0},width+'x'+height);
  }
 });
 await check('cross-cell rock clearance uses the real radius, including giants',async()=>{
  assert.equal(await action('rockSeam'),158);
 });
 await check('pilot ecology advances in the real game, offers both routes and settles once',async()=>{
  await action('init',{zone:'garden',p:{level:30,xp:0},settings:{expeditions:true}});
  await action('show','expedition');
  assert.ok(await page.locator('[data-local-route="garden.safe.pollen_lane"]').isVisible());
  await page.locator('[data-local-route="garden.safe.pollen_lane"]').click();
  await page.waitForFunction(()=>document.getElementById('navGuide').textContent.includes('花粉'));
  const garden=await action('ecology','explore');
  assert.equal(garden.receipt.mode,'explore');assert.equal(garden.beacons,2);assert.equal(garden.kills,0);
  assert.equal(garden.receipt.grantedItem,1);assert.ok(garden.receipt.grantedXP>=130);
  assert.equal(garden.remaining,0);assert.ok(garden.unchanged);
  const saved=(await action('state')).disk;
  assert.equal(saved.frontier.eventSlot,garden.slot);
  await action('init',{zone:'desert',p:{level:55,xp:0},settings:{expeditions:true}});
  const desert=await action('ecology','combat');
  assert.equal(desert.receipt.mode,'combat');assert.ok(desert.kills>=5);assert.equal(desert.beacons,0);
  assert.equal(desert.receipt.grantedItem,1);assert.ok(desert.receipt.grantedXP>=155);
  assert.ok(desert.unchanged);assert.equal(desert.remaining,0);
 });
 await check('ecology expiry, quota failure, retry and full stock preserve one settlement',async()=>{
  const profile={zone:'garden',p:{level:30,xp:0},settings:{expeditions:true}};
  await action('init',profile);
  assert.deepEqual(await action('ecology','expire'),{outcome:'expired',xp:0,loot:0,eventActors:0});
  await action('init',profile);
  const r=await action('ecology','explore',{full:true,denied:true});
  assert.deepEqual(r.denied,{xp:0,loot:99999,receipt:false,slot:0});
  assert.equal(r.stock,99999);assert.equal(r.receipt.grantedItem,0);
  assert.ok(r.receipt.grantedXP>=130&&r.unchanged);
 });
 await check('a maximum-level ecology receipt reports only the reward actually credited',async()=>{
  await action('init',{zone:'desert',p:{level:999,xp:0},settings:{expeditions:true}});
  const r=await action('ecology','explore'),state=await action('state');
  assert.equal(state.level,999);assert.equal(state.xp,0);
  assert.equal(r.receipt.grantedXP,0);
  assert.ok(r.receipt.configuredXP>=155);
  assert.equal(r.receipt.grantedItem,1);
  assert.ok(r.unchanged);
  const profile={zone:'desert',p:{level:998,xp:0},settings:{expeditions:true},frontier:{ruleset:'frontier-1',growth:true}};
  await action('init',profile);
  profile.p.xp=(await action('state')).need-3;
  await action('init',profile);
  const finish=await action('ecology','explore'),capped=await action('state');
  assert.equal(capped.level,999);assert.equal(capped.xp,0);
  assert.equal(finish.receipt.grantedXP,3);
  assert.ok(finish.receipt.configuredXP>=155&&finish.unchanged);
 });
 await check('gear variants change combat at the rarity gate while saving the original item IDs',async()=>{
  const slots=[{t:'stinger',r:2},{t:'shell',r:2},{t:'wing',r:2}];
  await action('init',{p:{level:30},slots,settings:{movement:'keyboard'}});
  const r=await action('variant');
  assert.ok(Math.abs(r.shield-63.48)<1e-9);assert.ok(Math.abs(r.speed-4.41)<1e-8);
  assert.ok(Math.abs(r.reload-4.945)<1e-9);assert.equal(r.shell,23);
  assert.deepEqual(r.slots,slots);
 });
 await check('seeded A/B training has identical foes and restores the main world after a failure',async()=>{
  await action('init',{p:{level:30,xp:100},bag:{'leaf@0':20}});
  const main=await action('profile');
  await action('show','trials');
  await page.locator('#trialBuild').selectOption('0');
  await page.locator('[data-trial="seeded"]').click();await page.locator('#confirmAccept').click();
  await page.waitForFunction(()=>document.getElementById('userBadge').textContent.includes('花径构筑挑战'),{},{timeout:5000});
  const a=await action('seededField');
  assert.equal(a.actors.length,8);assert.equal(a.budget,4);
  await action('finish');await page.locator('#compareTraining').click();
  assert.deepEqual(await action('seededField'),a);
  await action('finish');await page.locator('#exitTraining').click();
  assert.equal(await action('profile'),main);
 });
 await check('20 round trips, 50 respawns and 200 menus leave bounded runtime resources',async()=>{
  await action('init',{p:{level:30},settings:{expeditions:true}});
  const r=await action('resourceCycles');
  assert.ok(r.maxChunks<=18&&r.maxActors<=145,JSON.stringify(r));
  assert.deepEqual([r.particles,r.bullets,r.shots,r.hitEffects,r.panel],[0,0,0,0,null]);
  console.log('RESOURCE_CYCLES '+JSON.stringify(r));
 });
}finally{
 fs.writeFileSync(out+'/frontier_browser.json',JSON.stringify({checks,reports,frames,branchScenes,pilotRoutes,errors},null,2)+'\n');
 console.log(JSON.stringify({passed:checks.filter(x=>x.pass).length,total:checks.length,reports,errors}));
 await browser.close();await new Promise(resolve=>server.close(resolve));
}
assert.ok(checks.every(x=>x.pass)&&errors.length===0);
