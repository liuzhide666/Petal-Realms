import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?
 process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const probe=`window.balanceQA={
 init(zone,seed,expeditions=false,level=1){
  resetInputs();game.guest=true;game.user='guest';cloudSession=null;cfAccount=null;
  const next=crypto.getRandomValues;
  crypto.getRandomValues=buffer=>{buffer[0]=seed;return buffer};
  try{initGame({...baseSave(),zone,p:{level,xp:0,hp:100},settings:{...DEFAULT_SETTINGS,expeditions,quality:'low',motion:'reduce'}})}
  finally{crypto.getRandomValues=next}
  game.nextEventAt=Infinity;game.nextFrontierAt=Infinity;
 },
 map(){
  const m=game.mapData[game.zone],safe=[...m.portals,...CH.catalog().regions[game.zone].sites.map(s=>chronicleAnchor(game.zone,s.id))];
  const dims=F.geometry(game.zone,false),fields=m.classicFields;
  const reach=E.verifyReachability(m.baseRocks||m.rocks,dims,fields.flatMap(f=>[f.approach,f.retreat,...f.slots.filter(s=>s.actor).map(s=>s.actor)]));
  const candidates=safe.filter(p=>p.x<dims.width&&p.y<dims.height).map(p=>[p,...Array.from({length:12},(_,i)=>({
   x:p.x+Math.cos(i*TAU/12)*Math.min(80,p.r-4),y:p.y+Math.sin(i*TAU/12)*Math.min(80,p.r-4)
  }))]);
  const safeReach=E.verifyReachability([...(m.baseRocks||m.rocks),...fields.map(f=>({x:f.x,y:f.y,r:f.radius}))],dims,candidates.flat());
  const misses=new Set(safeReach.unreachable);
  return {zone:game.zone,total:m.living.length,clearFields:reach.unreachable.length,safeMisses:candidates.filter(points=>points.every(p=>misses.has(p))).map(([p])=>p.name||p.to),
   fields:fields.map(f=>({id:f.id,x:f.x,y:f.y,base:f.base,retreat:f.retreat,approach:f.approach,slots:f.slots.map(s=>s.actor&&{id:s.actor.id,type:s.actor.t,level:s.actor.level,cycle:s.cycle,rank:s.actor.rank,shape:s.actor.r,score:s.actor.dmg,life:s.actor.hp})}))};
 },
 move(x,y){
  game.p.x=x;game.p.y=y;
  followCamera(1);syncHud(true);render();
 },
 recycle(){
  const m=game.mapData[game.zone],f=m.classicFields[0],s=f.slots[0],p=game.p,old=s.actor;
  const tick=()=>{game.nextSpawn=0;update(1/60)};
  p.x=old.x;p.y=old.y;
  damageMob(old,1e6,old.x,old.y,true);
  const cycle=s.cycle,position=[old.x,old.y],ready=s.readyAt,loot=game.drops.length;
  game.time=ready-1;tick();
  const before=s.actor===old&&s.cycle===cycle;
  m.living=[];m.rocks=[];p.dashIFrames=200;p.x=f.x;p.y=f.y;
  game.time=ready;tick();
  const near=s.actor===old&&s.cycle===cycle;
  p.x=cx;p.y=cy;tick();
  return {before,near,loot,cycle,position,newCycle:s.cycle,idChanged:s.actor.id!==old.id,level:s.actor.level,total:m.living.length};
 },
 reentry(){
  const residents=()=>game.mapData.garden.classicFields.flatMap(f=>f.slots.map(s=>[s.actor.id,s.actor.level,s.cycle]));
  const original=residents();
  transition('ocean');const outside=game.zone==='ocean';
  transition('garden');const returned=JSON.stringify(residents())===JSON.stringify(original);
  die();$('respawnBtn').click();
  return {outside,returned,respawned:!game.dead&&JSON.stringify(residents())===JSON.stringify(original)};
 },
 perimeter(){
  const map=game.mapData[game.zone],field=map.classicFields[0],mob=field.slots[0].actor,p=game.p;
  map.living=[mob];map.rocks=[];game.nextSpawn=Infinity;game.equipped=[];game.time=12;
  p.lastHit=-10;p.lastBody=-10;p.x=field.x+field.radius+3;p.y=field.y;
  mob.x=mob.fieldX=field.x+field.radius-mobRockRadius(mob);mob.y=mob.fieldY=field.y;mob.dmg=3000;
  mob.specialType='nova';mob.windup=.001;
  game.bullets=[{x:p.x-11,y:p.y,vx:660,vy:0,r:8,life:2,dmg:3000,field}];
  p.venomUntil=15;p.venomSource='边界实验';p.venomField=field;
  const hp=p.hp;
  update(1/60);
  const outside={loss:hp-p.hp,bullets:game.bullets.length,venom:p.venomUntil,pending:mob.windup};
  p.x=field.x+field.radius-100;p.lastBody=-10;p.lastHit=-10;mob.windup=.001;mob.dmg=20;
  update(1/60);
  return {outside,lawful:hp-p.hp,contained:E.inClassicField(field,mob.x,mob.y,mobRockRadius(mob))};
 },
 pressure(count){
  this.init('garden',1100,true,61);
  const map=game.mapData.garden,random=F.random(1100),p=game.p;
  map.nextTileSync=Infinity;game.nextSpawn=Infinity;p.dashIFrames=100;
  map.living=Array.from({length:count},(_,i)=>{
   const a=i*2.3999632297,r=165+Math.sqrt(i)*62;
   const m=classicActor('garden',zones.garden.mob[i%zones.garden.mob.length],p.x+Math.cos(a)*r,p.y+Math.sin(a)*r,random);
   m.id=++mobUid;return m;
  });
  const timing=()=>performance.now(),updateMs=[],drawMs=[];
  let peakActors=map.living.length,peakBullets=0,peakParticles=0;
  for(let i=0;i<240;i++){
   const start=timing();update(1/60);const then=timing();
   followCamera(1);render();const end=timing();
   if(i>=60){updateMs.push(then-start);drawMs.push(end-then)}
   peakActors=Math.max(peakActors,map.living.length);
   peakBullets=Math.max(peakBullets,game.bullets.length+game.friendlyShots.length);
   peakParticles=Math.max(peakParticles,game.particles.length);
  }
  const summary=rows=>{
   rows.sort((a,b)=>a-b);
   return [0.5,.95,.99].map(q=>rows[Math.ceil(rows.length*q)-1]);
  };
  return {count,peakActors,peakBullets,peakParticles,dead:game.dead,finite:map.living.every(m=>Number.isFinite(m.x)&&Number.isFinite(m.y)),
   updateP50P95P99:summary(updateMs),drawP50P95P99:summary(drawMs),samples:updateMs.length};
 },
 forecast(){
  game.user='guest';game.guest=true;
  const b=baseSave();
  initGame({...b,zone:'blacktide',p:{level:760,xp:0,kills:0,hp:1e9},slots:[{t:'lotusMirror',r:5},{t:'lotusMirror',r:5}],bag:{},settings:{...b.settings,expeditions:true}},101);
  const p=game.p,map=game.mapData.blacktide;
  const m=FW.actor('blacktide','tideWarden',760,'guardian',.7,p.x+190,p.y,0,++mobUid);
  map.living=[m];game.goal={t:'tideNeedle',r:7};p.lastHit=-100;
  const state=()=>JSON.stringify({random:game.random.snapshot(),save:currentSaveSnapshot(),actor:m});
  const before=state(),node=document.createElement('div'),raw=rawPetalDamage;
  rawPetalDamage=()=>100;
  try{for(let i=0;i<12;i++)node.innerHTML=renderProbabilityLab()}finally{rawPetalDamage=raw}
  const safe=state()===before,drop=node.querySelector('[data-goal-chance]'),
        predicted=Number(node.querySelector('[data-forecast-applied]').dataset.forecastApplied);
  const stormRow=node.querySelector('[data-forecast-skill="storm"]');
  const arcane=stormRow?Number(stormRow.querySelector('[data-forecast-applied]').dataset.forecastApplied):null;
  const arcaneLabel=stormRow?.textContent??'';
  const amt=damageMob(m,100,m.x,m.y,true,'physical');
  const beforeStorm=m.hp;
  const cast=activeSkill('storm'),actualStorm=beforeStorm-m.hp;
  const originalX=m.x;m.x=p.x+skillProfile('storm').range+m.r+1;
  node.innerHTML=renderProbabilityLab();
  const outsideStorm=node.querySelector('[data-forecast-skill="storm"]')?.textContent??'';
  m.x=originalX;
  const next=PetalRules.rollCombatLoot(combatDropSource(m),game.random.loot);
  const oracle=PetalRules.streams(game.random.seed);
  for(let n=0;n<JSON.parse(before).random.counts.loot;n++)oracle.loot();
  const matchingLoot=JSON.stringify(next)===JSON.stringify(PetalRules.rollCombatLoot(combatDropSource(m),oracle.loot));
  game.bags['tideNeedle@7']=99999;node.innerHTML=renderProbabilityLab();
  const full=Number(node.querySelector('[data-goal-chance]').dataset.goalChance);
  m.hp=m.max;damageMob(m,1e7,m.x,m.y,true);
  const phase2={phase:m.encounter.phase,hp:m.hp / m.max};
  const guarded=[m.encounter.announceUntil-1/60,m.encounter.announceUntil,m.encounter.announceUntil+1/60].map(time=>{
   game.time=time;return hitContext(m,'physical',true).blocking;
  });
  const afterPhase=m.encounter.phase;
  const [lens,spare]=game.equipped;
  game.time+=10;p.lastHit=-100;p.hp=maxHP();
  const physical=damagePlayer(10,'普通碰撞');
  const physicalUntouched=lens.cd===0&&spare.cd===0;
  const bough=E.FRONTIER_BRANCHES.blacktide.anchor;
  p.x=bough.x+160;p.y=bough.y;p.lastHit=-100;p.hp=maxHP();
  let effect=null;
  for(let t=0;t<80&&!effect;t+=.25){const b=E.branchState('blacktide',p.x,p.y,t,false);if(b?.damage)effect=b}
  const start=p.hp;
  updateBranchEffects(map,effect,1/60);
  const after=p.hp,loss=start-after,firstReload=lens.cd,secondReload=spare.cd;
  updateBranchEffects(map,effect,1/60);
  const idempotent=p.hp===after&&spare.cd===0;
  p.dashIFrames=.2;const immune=!damagePlayer(10,'闪避中的法术','arcane')&&spare.cd===0;
  game.p.dashIFrames=0;game.p.lastHit=-100;game.talents.reload=5;
  damagePlayer(10,'法术复测','arcane');
  return {safe,full,matchingLoot,label:drop.querySelector('b').textContent,drop:Number(drop.dataset.goalChance),predicted,amt,
   arcane,arcaneLabel,cast,actualStorm,outsideStorm,phase2,afterPhase,guarded,
   lotus:{physical,physicalUntouched,loss,base:effect.damage*start,firstReload,secondReload,idempotent,immune,talentReload:spare.cd}};
 },
 hitSources(){
  const R=globalThis.PetalRules;
  const init=(zone,type,item,gap)=>{
   if(zone==='blacktide'){
    const save=baseSave();
    initGame({...save,zone,p:{level:61,xp:0,hp:100},settings:{...save.settings,expeditions:true}},1100);
   }else this.init(zone,1100,false,61);
   const map=game.mapData[game.zone],p=game.p;
   map.rocks=[];map.portals=[];map.nextTileSync=Infinity;game.nextSpawn=Infinity;
   game.nextEventAt=game.nextFrontierAt=Infinity;
   if(zone==='blacktide')p.x+=700;
   const x=p.x+gap,y=p.y;
   const m=zone==='blacktide'?FW.actor(zone,type,620,'champion',.65,x,y,game.time,++mobUid):
    {...classicActor(zone,type,x,y,F.random(1100),{level:61,rank:0}),id:++mobUid};
   Object.assign(m,{speed:0,shoot:Infinity,specialAt:Infinity});
   const e={...game.equipped[0],t:item,r:0,hp:pets[item].hp,shotWait:0,x:p.x+92,y:p.y};
   game.equipped=[e];map.living=[m];
   return m;
  };
  const observed=(m,ticks)=>{
   const hit=damageMob,hits=[];
   damageMob=(...args)=>{
    const applied=hit(...args);
    if(args[0]===m&&applied>0)hits.push({channel:args[5]??'physical',raw:args[1],applied});
    return applied;
   };
   try{for(let i=0;i<ticks;i++)update(1/60)}finally{damageMob=hit}
   return hits;
  };
  const melee=init('garden','bee','basic',92);
  melee.dmg=.5;melee.hp=melee.max=1e6;
  const contact=observed(melee,1);
  const ranged=init('blacktide','trenchRay','tideNeedle',320);
  const arcane=hitContext(ranged,'arcane',true);
  const shots=observed(ranged,60);
  const predictedShot=shots.length?R.resolveHitAmount(outgoingHitPower(ranged,shots[0].raw,'arcane'),arcane).applied:null;
  const poisoned=init('blacktide','trenchRay','basic',320);
  poisoned.poison=12;poisoned.poisonTime=1;
  const poison=observed(poisoned,2);
  return {contact,shots,predictedShot,poison};
 },
 skillBoundary(){
  const map=game.mapData[game.zone];map.living=[];
  const p=game.p;game.time=30;game.trial={skillBudget:4,skillUses:{},activeSkills:0,activeHealing:0};
  p.hp=maxHP();
  const full=activeSkill('heal'),before=game.trial.skillBudget,fullCooldown=skillRemaining('heal');
  p.hp-=2;
  const healing=activeSkill('heal'),duplicate=activeSkill('heal');
  game.time=game.skills.heal-1/60;p.hp-=2;
  const early=activeSkill('heal');
  game.time=game.skills.heal;
  game.paused=true;const paused=activeSkill('heal');game.paused=false;
  game.dead=true;const dead=activeSkill('heal');game.dead=false;
  const ready=activeSkill('heal'),count=game.trial.activeSkills,healed=game.trial.activeHealing;
  game.trial=null;
  return {full,before,fullCooldown,healing,duplicate,early,paused,dead,ready,count,healed};
 },
 advancement(){
  return [30,61,120,400,600,900,999].map(level=>{
   const full=Object.fromEntries(Object.entries(TALENTS).map(([k,t])=>[k,t.max]));
   game.talents=sanitizeTalents(full,level);
   const maxed=talentBudget(level);game.talents=sanitizeTalents({},level);
   return {level,maxed,empty:talentBudget(level),specialization:F.points(level),
    daily:CH.dailyXPBudget({day:4,xp:77},level===999?0:xpNeed(level),5)};
  })
 },
 rollover(){
  const clock=Date.now,day=21300;
  let time=(day+1)*86400000-1;
  Date.now=()=>time;
  try{
   game.chronicle=CH.fresh();game.chronicle.budget={day,xp:415};
   showModal('chronicle');
   const search=$('chronicleSearch');
   search.value='s.garden.b.survey.1';
   search.dispatchEvent(new Event('input'));search.focus();
   const inspect=()=>({remaining:$('chronicleBudget').parentElement.textContent,
    award:Number($('chronicleCards').querySelector('[data-quest-xp]').dataset.questXp),
    search:$('chronicleSearch').value,focused:document.activeElement.id});
   const before=inspect(),snapshot=currentSaveSnapshot();
   time++;
   loop(performance.now());
   return {before,after:inspect(),stateUnchanged:JSON.stringify(snapshot)===JSON.stringify(currentSaveSnapshot())};
  }finally{Date.now=clock;closeModal()}
 },
 trainingReady(){
  const t=game.trial;
  game.time=t.spawnAt;update(1/60);
  const m=game.mapData[game.zone].living[0];
  m.specialType='charger';m.windup=.9;updateBossHud();render();
  return {level:m.level,radius:m.r,hp:m.max,damage:m.dmg,title:$('bossStat').textContent};
 },
 trialWin(){
  const m=game.mapData[game.zone].living[0];
  damageMob(m,1e6,m.x,m.y,true);
  update(1/60);
  return game.trial.result;
 },
 trialFail(){die();return game.trial.result},
 buildSample:()=>({level:game.p.level,deck:game.deck,slots:game.slots,backup:game.backupSlots,guest:game.guest}),
 saved:()=>JSON.stringify(currentSaveSnapshot()),
 refresh:()=>syncHud(true),
 show:showModal,
};`;
const originalHtml=fs.readFileSync('site/index.html','utf8');
const html=originalHtml.replaceAll('requestAnimationFrame(loop);','')
 .replace('})();</script>',probe+'\n})();</script>');
assert.ok(html.includes('window.balanceQA'));
const server=http.createServer((req,res)=>{
 const route=new URL(req.url,'http://localhost').pathname;
 if(route==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);return}
 if(route==='/live'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(originalHtml);return}
 if(route==='/api/session'){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}
 if(!/^\/[\w.-]+$/.test(route)||!fs.existsSync('site'+route)){res.writeHead(404);res.end();return}
 const mimes={js:'text/javascript',json:'application/json'};
 res.setHeader('Content-Type',mimes[route.split('.').pop()]||'application/octet-stream');
 res.end(fs.readFileSync('site'+route));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox']});
const out='artifacts/qa/balance';
const evidence={chromium:browser.version(),maps:[],cases:[]},errors=[];
fs.mkdirSync(out,{recursive:true});
const page=await browser.newPage({viewport:{width:1280,height:800}});
page.on('pageerror',error=>errors.push(error.message));
try{
 for(const [width,height,mobile] of [[1280,800,false],[390,844,true]]){
  const video=mobile?{}:{recordVideo:{dir:out+'/desert-live-video',size:{width:800,height:500}}};
  const live=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,...video});
  const runtimeErrors=[];
  live.on('pageerror',error=>runtimeErrors.push(error.message));
  try{
   await live.goto('http://127.0.0.1:'+server.address().port+'/live');
   await live.locator('#welcomeContinue').click();
   await live.locator('#guestBtn').click();
   const before=await live.evaluate(()=>PetalRealmsInfo.snapshot());
   await live.locator('#pauseBtn').click();
   await live.locator('#trainingFromPause').click();
   await live.locator('#trialSamplePair').selectOption('burst-mobile');
   await live.locator('[data-trial="desert"]').click();
   await live.locator('#confirmAccept').click();
   await live.waitForFunction(()=>PetalRealmsInfo.snapshot()?.level===61&&PetalRealmsInfo.snapshot()?.mobs===1,null,{timeout:8000});
   if(!mobile){
    await live.keyboard.press('z');
    await live.waitForFunction(()=>PetalRealmsInfo.snapshot()?.skills.storm>0);
   }
   await live.locator('#pauseBtn').click();
   await live.locator('#trialInspectTarget').click();
   await live.locator('.contact-details summary').first().click();
   await live.locator('[data-forecast-skill="storm"]').scrollIntoViewIfNeeded();
   assert.match(await live.locator('[data-forecast-skill="storm"]').innerText(),/法术/);
   await live.screenshot({path:out+'/live-desert-target-'+width+'.png'});
   await live.locator('#trialBackToPause').click();
   await live.locator('#exitTraining').click();
   const after=await live.evaluate(()=>PetalRealmsInfo.snapshot());
   assert.deepEqual([after.zone,after.level,after.slots,after.deck],[before.zone,before.level,before.slots,before.deck]);
   evidence.cases.push({id:'BAL-03 real training entrance '+width+'x'+height});
  }finally{
   await live.close();
   assert.deepEqual(runtimeErrors,[],'the unmodified live frame loop ran without an exception');
  }
 }
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.waitForFunction(()=>window.balanceQA);
 for(const zone of ['garden','desert','ocean','jungle','ant','sewer','factory','hel']){
  for(const seed of [42,1100,20261201]){
   for(const expeditions of [false,true]){
    const map=await page.evaluate(([zone,seed,on])=>{balanceQA.init(zone,seed,on);return balanceQA.map()},[zone,seed,expeditions]);
    evidence.maps.push({seed,expeditions,...map});
    assert.deepEqual(map.fields.map(f=>f.base),[100,200,300],zone+' '+seed+' '+expeditions);
    assert.equal(map.clearFields,0,zone);
    assert.deepEqual(map.safeMisses,[],zone+' '+seed+' '+expeditions);
    if(!expeditions)assert.equal(map.total,112,zone);
    for(const f of map.fields){
     assert.equal(f.slots.length,3);
     for(const s of f.slots)assert.ok(s&&s.level>=f.base&&s.level<=f.base+99&&s.cycle===1,zone+' '+seed+' '+JSON.stringify(f));
    }
    if(expeditions){
     const off=evidence.maps.at(-2);
     assert.deepEqual(map.fields.map(f=>[f.x,f.y]),off.fields.map(f=>[f.x,f.y]),zone+' stable anchors');
    }
   }
  }
 }
 const reentry=await page.evaluate(()=>{balanceQA.init('garden',1100,false,12);return balanceQA.reentry()});
 evidence.cases.push({id:'BAL-12-reentry-respawn',...reentry});
 assert.deepEqual(reentry,{outside:true,returned:true,respawned:true});
 const lifecycle=await page.evaluate(()=>{balanceQA.init('garden',1100);return balanceQA.recycle()});
 evidence.cases.push({id:'BAL-12-refresh',...lifecycle});
 assert.ok(lifecycle.before&&lifecycle.near&&lifecycle.idChanged&&lifecycle.cycle+1===lifecycle.newCycle&&lifecycle.loot>=1);
 const boundary=await page.evaluate(()=>{balanceQA.init('desert',1100);return balanceQA.perimeter()});
 evidence.cases.push({id:'BAL-12-perimeter',...boundary});
 assert.deepEqual(boundary.outside,{loss:0,bullets:0,venom:0,pending:0});
 assert.ok(boundary.lawful>0&&boundary.contained);
 for(const count of [112,168]){
  const row=await page.evaluate(n=>balanceQA.pressure(n),count);
  assert.ok(row.peakActors===count&&row.finite&&!row.dead,JSON.stringify(row));
  evidence.cases.push({id:'controlled-'+count,scope:'headless simulation and Canvas calls',...row});
 }
 for(const [width,height] of [[320,568],[390,844],[568,320],[844,390],[1280,800]]){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>{balanceQA.init('garden',1100);balanceQA.show('map')});
  assert.equal(await page.locator('[data-local-route^="garden.field"]').count(),3);
  if(width===390||width===568||width===1280)await page.screenshot({path:out+'/map-'+width+'x'+height+'.png'});
  await page.locator('[data-local-route="garden.field.300"]').click();
  assert.match(await page.locator('#navGuide').textContent(),/老根围场/);
  const slots=await page.locator('#slots').boundingBox();
  assert.ok(slots&&slots.height<=110&&slots.y>height*.57,'combat HUD stays below the play area at '+width+'×'+height);
  if(width===568||width===1280){
   await page.evaluate(()=>{const field=balanceQA.map().fields[2];balanceQA.move(field.approach.x,field.approach.y)});
   assert.match(await page.locator('#zoneTier').textContent(),/Lv 300–399/);
   await page.waitForFunction(()=>!document.querySelector('#toast').classList.contains('show'));
   await page.screenshot({path:out+'/field-'+width+'x'+height+'.png'});
  }
 }
 for(const [width,height] of [[320,568],[390,844],[568,320],[844,390]]){
  const phone=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce',deviceScaleFactor:2});
  phone.on('pageerror',error=>errors.push(error.message));
  try{
   await phone.goto('http://127.0.0.1:'+server.address().port);
   await phone.waitForFunction(()=>window.balanceQA);
   await phone.evaluate(()=>{balanceQA.init('garden',42,false,61);balanceQA.show('map')});
   await phone.locator('[data-local-route="garden.field.200"]').tap();
   const slots=await phone.locator('#slots').boundingBox();
   assert.ok(slots&&slots.height<=125&&slots.y>height*.57&&slots.y+slots.height<=height,'touch HUD at '+width+'×'+height+' '+JSON.stringify(slots));
   await phone.locator('#skillMenuBtn').tap();
   const storm=await phone.locator('[data-active="storm"]').boundingBox();
   assert.ok(storm&&storm.width>=44&&storm.height>=44,'touch skill target at '+width+'×'+height);
   await phone.locator('[data-active="storm"]').tap();
   await phone.evaluate(()=>balanceQA.refresh());
   assert.equal(await phone.locator('[data-active="storm"]').isDisabled(),true);
   evidence.cases.push({id:'touch-'+width+'x'+height,slotsHeight:slots.height,skill:[storm.width,storm.height]});
  }finally{await phone.close()}
 }
 const forecast=await page.evaluate(()=>balanceQA.forecast());
 evidence.cases.push({id:'BAL-01-02-04',...forecast});
 assert.ok(forecast.safe&&forecast.matchingLoot);
 assert.equal(forecast.full,0);
 assert.equal(forecast.label,'0.787%');
 assert.ok(Math.abs(forecast.drop-.007870574668398885)<1e-12);
 assert.ok(Math.abs(forecast.amt-55.17705064993277)<1e-9);
 assert.equal(forecast.predicted,forecast.amt);
 assert.ok(forecast.cast&&forecast.arcane>0,'single-hit forecast covers a ready spell');
 assert.match(forecast.arcaneLabel,/法术/);
 assert.ok(Math.abs(forecast.arcane-forecast.actualStorm)<1e-9,'storm forecast equals real spell damage');
 assert.match(forecast.outsideStorm,/超出风暴范围/);
 assert.deepEqual(forecast.phase2,{phase:2,hp:.7});
 assert.equal(forecast.afterPhase,2);
 assert.deepEqual(forecast.guarded,['announcement','shield','shield']);
 const l=forecast.lotus;
 assert.ok(l.physical&&l.physicalUntouched&&l.idempotent&&l.immune);
 assert.ok(Math.abs(l.loss-l.base*.68)<1e-9);
 assert.equal(l.firstReload,3.8);
 assert.equal(l.secondReload,0);
 assert.ok(Math.abs(l.talentReload-2.85)<1e-9);
 const hitSources=await page.evaluate(()=>balanceQA.hitSources());
 evidence.cases.push({id:'BAL-02 multi-hit, automatic shot, periodic damage',...hitSources});
 assert.equal(hitSources.contact.length,10);
 assert.ok(hitSources.contact.every(hit=>hit.channel==='physical'));
 assert.equal(hitSources.shots.length,1);
 assert.equal(hitSources.shots[0].channel,'arcane');
 assert.equal(hitSources.shots[0].applied,hitSources.predictedShot);
 assert.equal(hitSources.poison.length,2);
 assert.ok(hitSources.poison.every(hit=>hit.channel==='arcane'&&hit.raw===.2));
 await page.evaluate(()=>balanceQA.init('garden',42,false,61));
 const skills=await page.evaluate(()=>balanceQA.skillBoundary());
 evidence.cases.push({id:'BAL-06',...skills});
 assert.deepEqual(skills,{full:false,before:4,fullCooldown:0,healing:true,duplicate:false,early:false,paused:false,dead:false,ready:true,count:2,healed:4});
 const progress=await page.evaluate(()=>balanceQA.advancement());
 evidence.cases.push({id:'BAL-07-09',samples:progress});
 assert.deepEqual(progress.map(p=>p.empty.available),[14,30,30,30,30,30,30]);
 assert.deepEqual(progress.map(p=>p.daily.limit),[415,1344,2000,2000,2000,2000,0]);
 assert.equal(progress.at(-1).maxed.earned,499);
 assert.equal(progress.at(-1).maxed.spent,30);
 assert.equal(progress.at(-1).specialization,312);
 await page.evaluate(()=>balanceQA.init('garden',42,false,30));
 const rollover=await page.evaluate(()=>balanceQA.rollover());
 evidence.cases.push({id:'BAL-09 live daily rollover',...rollover});
 assert.deepEqual([rollover.before.remaining,rollover.after.remaining],['0 / 415 XP','415 / 415 XP']);
 assert.equal(rollover.before.award,0);
 assert.ok(rollover.after.award>0&&rollover.stateUnchanged);
 assert.equal(rollover.after.search,rollover.before.search);
 assert.equal(rollover.after.focused,'chronicleSearch');
 await page.evaluate(()=>{balanceQA.init('garden',42,false,61);balanceQA.show('trials')});
 const main=await page.evaluate(()=>balanceQA.saved());
 await page.locator('#trialBuild').selectOption('0');
 await page.locator('[data-trial="desert"]').click();
 await page.locator('#confirmAccept').click();
 await page.waitForFunction(()=>document.querySelector('#saveText').textContent.includes('训练'));
 const battle=await page.evaluate(()=>balanceQA.trainingReady());
 evidence.cases.push({id:'BAL-03',...battle});
 assert.equal(battle.level,52);assert.equal(battle.radius,122);assert.equal(battle.hp,6034);assert.equal(battle.damage,197);
 assert.match(battle.title,/冲锋前摇/);
 await page.screenshot({path:out+'/desert-training.png'});
 await page.evaluate(()=>balanceQA.show('pause'));
 await page.locator('#trialInspectTarget').click({timeout:3000});
 assert.match(await page.locator('#panelBody').innerText(),/独立演练.*无战利品/);
 assert.ok(await page.locator('#panelLayer .panel-nav').isHidden());
 assert.ok(await page.locator('[data-forecast-skill="volley"]').count());
 await page.locator('.contact-details summary').first().click();
 await page.screenshot({path:out+'/desert-target-forecast.png'});
 await page.locator('#trialBackToPause').click();
 await page.locator('#resumeTraining').click();
 assert.equal(await page.evaluate(()=>balanceQA.trialWin()),'won');
 await page.locator('#compareTraining').click();
 await page.evaluate(()=>balanceQA.trainingReady());
 assert.equal(await page.evaluate(()=>balanceQA.trialFail()),'failed');
 assert.match(await page.locator('#trialComparison').textContent(),/耐久损失/);
 await page.locator('#exitTraining').click();
 assert.equal(await page.evaluate(()=>balanceQA.saved()),main);
 await page.evaluate(()=>{balanceQA.init('garden',42,false,12);balanceQA.show('trials')});
 const beforePreset=await page.evaluate(()=>balanceQA.saved());
 await page.locator('#trialBuild').selectOption('0');
 await page.locator('#trialSamplePair').selectOption('guard-mobile');
 await page.locator('[data-trial="desert"]').click();
 await page.locator('#confirmAccept').click();
 await page.waitForFunction(()=>document.querySelector('#saveText').textContent.includes('训练'));
 const preset=await page.evaluate(()=>balanceQA.buildSample());
 assert.equal(preset.level,61);
 assert.equal(preset.guest,true);
 assert.equal(preset.slots.length,10);
 assert.deepEqual(preset.slots.map(s=>s.r),Array(10).fill(3));
 assert.deepEqual(preset.backup.map(s=>s.r),Array(10).fill(3));
 assert.ok(preset.slots.some(s=>s.t==='shell')&&preset.backup.some(s=>s.t==='wing'));
 await page.evaluate(()=>balanceQA.trainingReady());
 assert.equal(await page.evaluate(()=>balanceQA.trialFail()),'failed');
 await page.locator('#compareTraining').click();
 const other=await page.evaluate(()=>balanceQA.buildSample());
 assert.deepEqual(other.slots,preset.backup);
 assert.deepEqual(other.backup,preset.slots);
 await page.evaluate(()=>balanceQA.show('pause'));
 await page.locator('#exitTraining').click();
 assert.equal(await page.evaluate(()=>balanceQA.saved()),beforePreset);
 evidence.cases.push({id:'BAL-06 temporary comparison',level:preset.level,deckA:preset.slots,deckB:other.slots});
 assert.deepEqual(errors,[]);
 console.log('Balance browser PASS, '+evidence.maps.length+' map configurations, '+evidence.cases.length+' cases, 5 viewports; '+browser.version());
}finally{
 fs.writeFileSync(out+'/browser.json',JSON.stringify({...evidence,errors},null,2)+'\n');
 await browser.close();await new Promise(resolve=>server.close(resolve));
}
