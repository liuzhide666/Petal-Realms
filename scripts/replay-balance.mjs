/* Run the shipped simulation in isolated Chromium at 60 ticks/s. Only the loopback
   test page is instrumented; the checkout and real saves are never written. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';

const [repo, output, format] = process.argv.slice(2);
assert(repo&&output&&(!format||format==='--evidence'),'Usage: node replay-balance.mjs <candidate checkout> <result.json> [--evidence]');
const evidenceDir=format?path.resolve(output+'.evidence'):null;
const root=path.resolve(repo),site=path.join(root,'site');
const sha=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
const dirty=execFileSync('git',['status','--porcelain','--','site','docs/manual/RUNTIME_CATALOG.json'],{cwd:root,encoding:'utf8'}).trim()!=='';
const catalogHash=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'docs/manual/RUNTIME_CATALOG.json'))).digest('hex');
const catalog=JSON.parse(fs.readFileSync(path.join(root,'docs/manual/RUNTIME_CATALOG.json'),'utf8'));
const version=catalog.version;
for (const entry of catalog.files.filter(x=>x.path.startsWith('site/'))) {
  const digest=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,entry.path))).digest('hex');
  assert.equal(digest,entry.sha256,entry.path);
}
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?
  path.join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES,'playwright'):'playwright');
const scenarios=[
 {id:'early',zone:'garden',player:12,rank:1,foe:'bee',band:2,roll:.375,maxSeconds:60},
 {id:'middle',zone:'desert',player:61,rank:3,foe:'guardianDesert',band:5,roll:.375,maxSeconds:95},
 {id:'middle_ordinary',zone:'desert',player:61,rank:3,foe:'scarab',band:5,roll:.375,maxSeconds:95},
 {id:'middle_spacing',zone:'desert',player:61,rank:3,foe:'guardianDesert',band:5,roll:.375,maxSeconds:95,desiredGap:170},
 {id:'middle_v103_radius',zone:'desert',player:61,rank:3,foe:'guardianDesert',band:5,roll:.375,maxSeconds:95,classicOldRadius:true},
 {id:'middle_legend',zone:'desert',player:61,rank:4,foe:'guardianDesert',band:5,roll:.375,maxSeconds:95},
 {id:'middle_mythic',zone:'desert',player:61,rank:5,foe:'guardianDesert',band:5,roll:.375,maxSeconds:95},
 {id:'frontier',zone:'blacktide',player:620,rank:5,foe:'trenchRay',level:620,affix:.65,maxSeconds:120}
];
const desert=scenarios.find(s=>s.id==='middle');
for(const gap of [96,150,190])scenarios.push({...desert,id:'desert_gap_'+gap,desiredGap:gap});
for(const gap of [96,126,150,170,190]){
 scenarios.push({...desert,id:'desert_radius_110_gap_'+gap,desiredGap:gap,mobRadius:110});
}
for(const [base,zone]of [[100,'garden'],[200,'desert'],[300,'ocean']]){
 scenarios.push({id:'classic_field_'+base,zone,fieldBase:base,player:base+25,rank:3,maxSeconds:90,desiredGap:145});
}
const builds={
 burst:['stinger','stinger','claw','fang','prism','iris','basic','rose','magma','claw'],
 guard:['shell','gear','root','cactus','leaf','rose','glass','shell','soil','frost'],
 mobile:['wing','antenna','magnet','glass','missile','rose','prism','grape','windScale','tideNeedle']
};
const seats=[101,202,303,404,505,606],policies=['pressure','read'];
const fixture=String.raw`
window.runBalance = (scene, build, policy, seed, trace) => {
  game.user='isolated-balance-guest';game.guest=true;cloudSession=null;cfAccount=null;
  const basic=baseSave(),frontier=scene.id==='frontier';
  const slots=build.slice(0,slotCapacity(scene.player)).map(t=>({t,r:scene.rank}));
  const talents=scene.player===12?{vitality:2,power:2,stride:1}:Object.fromEntries(Object.keys(TALENTS).map(id=>[id,5]));
  const settings={...basic.settings,expeditions:frontier,movement:'keyboard',quality:'low',motion:'reduced'};
  const start={...basic,zone:scene.zone,settings,p:{level:scene.player,hp:1e9,xp:0,kills:0},
    slots,talents,bag:{},frontier:frontier?F.progress({growth:true},scene.player):undefined};
  if(scene.fieldBase){
    const random=crypto.getRandomValues;
    crypto.getRandomValues=buffer=>{buffer[0]=seed;return buffer};
    try{initGame(start)}finally{crypto.getRandomValues=random}
  }else initGame(start,seed);
  resetInputs();
  const map=game.mapData[game.zone],p=game.p,random=F.random(seed);
  p.lastHit=-10;game.nextSpawn=game.nextEventAt=game.nextFrontierAt=game.uiTime=game.saveTime=Infinity;
  const actual=scene.fieldBase?map.classicFields.find(f=>f.base===scene.fieldBase).slots[0].actor:null;
  map.nextTileSync=Infinity;map.rocks=[];map.portals=[];map.shrines=[];map.living=[];
  if(frontier)p.x+=700;
  const angle=(random()-.5)*1.35,gap=205+105*random(), x=p.x+Math.cos(angle)*gap,y=p.y+Math.sin(angle)*gap;
  let m;
  if(actual){
    m=actual;const field=m.classicField;p.x=field.x;p.y=field.y;
  }else if(frontier)m=FW.actor(scene.zone,scene.foe,scene.level,'champion',scene.affix,x,y,game.time,1);
  else {
    const position=(BAND_THRESHOLDS[scene.band-1]+BAND_THRESHOLDS[scene.band])/2;
    const draws=[scene.roll,.99];
    m=classicActor(scene.zone,scene.foe,cx*(1+position),cy*(1+position),()=>draws.shift()??random());
    Object.assign(m,{id:1,x,y});
    if(scene.classicOldRadius)m.r=mobs[m.t].size;
    if(scene.mobRadius)m.r=Math.min(m.r,scene.mobRadius);
  }
  map.living=[m];
  const startHp=p.hp,startMax=maxHP(),maxEnemy=m.hp;
  let outgoing=0,incoming=0,attempted=0,accepted=0,skillCasts=0,shotsAvoided=0,tick=0;
  let minimumGap=Infinity,contacts=0;
  const sources={};
  const events=[];
  let petalReadyTicks=0,petalTicks=0,durabilityLost=0,healing=0,firstHitTick=null;
  const itemIds=new WeakMap();
  const record=(kind,fields)=>{if(trace)events.push({kind,tick,...fields})};
  const itemEvent=(drop)=>({itemId:itemIds.get(drop),itemKey:inventoryKey(drop.t,drop.r),x:drop.x,y:drop.y});
  const beforeDamage=damageMob,beforeReceived=damagePlayer, beforeSkill=activeSkill;
  const beforeWear=wearPetal,beforeHeal=passiveHeal,beforePickup=addBag;
  damageMob=(...args)=>{
    const count=game.drops.length,wasDead=m.dead;
    const value=beforeDamage(...args);
    if(args[0]===m){
      outgoing+=value;
      if(value>0){
        firstHitTick??=tick;
        record('damage-dealt',{amount:value,nominal:args[1],channel:args[5]??'physical',x:args[2],y:args[3]});
      }
      if(trace&&!wasDead&&m.dead){
        record('enemy-defeated',{x:m.x,y:m.y});
        for(const drop of game.drops.slice(count)){
          itemIds.set(drop,events.length);
          record('drop-generated',itemEvent(drop));
        }
      }
    }
    return value;
  };
  damagePlayer=(...args)=>{
    attempted++;const before=p.hp,value=beforeReceived(...args),amount=value?Math.max(0,before-p.hp):0;
    const source=args[1]||'战斗伤害';
    if(value){accepted++;incoming+=amount;sources[source]=(sources[source]||0)+1;if (/碰撞|冲锋/.test(source))contacts++}
    record('damage-received',{source,amount,nominal:args[0],channel:args[2]??'physical',accepted:!!value,x:p.x,y:p.y});
    return value;
  };
  activeSkill=(id)=>{
    const before=p.hp,value=beforeSkill(id);
    if(value){
      skillCasts++;const amount=id==='heal'?p.hp-before:0;healing+=amount;
      record('skill-used',{skill:id,healing:amount,x:p.x,y:p.y});
    }
    return value;
  };
  if(trace){
    wearPetal=(petal,amount)=>{
      const before=petal.hp,result=beforeWear(petal,amount);
      durabilityLost+=before-petal.hp;
      return result;
    };
    passiveHeal=(amount)=>{const gain=beforeHeal(amount);healing+=gain;return gain};
    addBag=(type,rank,n)=>{
      const key=inventoryKey(type,rank),before=game.bags[key]||0;
      const drop=game.drops.find(d=>itemIds.has(d)&&d.life>0&&d.t===type&&d.r===rank&&dist(d.x,d.y,p.x,p.y)<38);
      beforePickup(type,rank,n);
      if(drop&&game.bags[key]>before)record('drop-collected',{...itemEvent(drop),amount:game.bags[key]-before});
    };
  }
  try{
    for(;tick<scene.maxSeconds*60&&!m.dead&&!game.dead;tick++){
      const x=m.x-p.x,y=m.y-p.y,len=Math.hypot(x,y)||1,dir=tick%420<210?1:-1;
      minimumGap=Math.min(minimumGap,len);
      const desired=scene.desiredGap??(scene.id==='frontier'?153:126),k=clamp((len-desired)/26,-1,1);
      let dx=x/len*k-y/len*.24*dir,dy=y/len*k+x/len*.24*dir;
      let evade=false;
      if(policy==='read'){
        if(m.arcCast){
          const c=m.arcCast;
          if(F.anomalies[c.id].shape==='band'&&Math.abs(p.y-c.y)<c.r+28){
            dx=0;dy=p.y>=c.y?1:-1;evade=true;
          }else if(F.anomalies[c.id].shape==='circle'&&Math.hypot(p.x-c.x,p.y-c.y)<c.r+28){
            dx=p.x-c.x;dy=p.y-c.y;if(Math.hypot(dx,dy)<1)dy=1;evade=true;
          }
        }else if(m.windup>.001&&len<305&&['charger','nova','sniper','venom'].includes(m.specialType)){
          dx=-x/len*.6-y/len*.8*dir;dy=-y/len*.6+x/len*.8*dir;evade=true;
        }else if(len<81){dx=-x/len;dy=-y/len;evade=true;}
      }
      touch.def=policy==='read'&&evade&&p.hp<maxHP()*.72;touch.atk=!touch.def;
      const norm=Math.max(1,Math.hypot(dx,dy));joy.id=99;joy.dx=dx/norm;joy.dy=dy/norm;
      if(tick%6===0){
        if(p.hp<maxHP()*.67)activeSkill('heal');
        if(p.hp<maxHP()*.58)activeSkill('barrier');
        if((!evade||policy==='pressure')&&len<185){
          activeSkill('storm');
          activeSkill('overdrive');
        }
        if((!evade||policy==='pressure')&&len<225)activeSkill('volley');
      }
      if(evade&&p.dashCooldown===0&&m.arcCast&&m.arcCast.impact-game.time<.43){
        if(performDash())shotsAvoided++;
      }
      if(trace){
        petalTicks+=game.equipped.length;
        petalReadyTicks+=game.equipped.filter(e=>e.hp>0&&e.cd<=0).length;
        const hp=m.hp,logged=outgoing;
        update(1/60);
        // Classic poison trims HP directly. Frontier poison goes through damageMob.
        const periodic=Math.min(hp,Math.max(0,hp-m.hp))-(outgoing-logged);
        if(periodic>1e-9){
          firstHitTick??=tick;
          record('periodic-damage',{amount:periodic,x:m.x,y:m.y});
        }
      }else update(1/60);
    }
  }finally{
    resetInputs();damageMob=beforeDamage;damagePlayer=beforeReceived;activeSkill=beforeSkill;
    wearPetal=beforeWear;passiveHeal=beforeHeal;addBag=beforePickup;
  }
  const drops=[...game.drops.filter(d=>d.life>0).map(({t,r})=>({t,r,status:'ground'})),
    ...Object.entries(game.bags).flatMap(([key,n])=>Array.from({length:n},()=>{
      const [t,r]=key.split('@');return {t,r:Number(r),status:'collected'};
    }))];
  const earned=((l,xp)=>{for(let i=scene.player;i<l;i++)xp+=modernXP(i);return xp})(p.level,p.xp);
  return {sample:{enemyLevel:m.level,enemyRadius:m.r,enemyStartHP:maxEnemy,enemyHP:Math.max(0,m.hp),startHp,startMax,finalHp:p.hp,
    equippedHp:m.hp>=0?game.equipped.map(e=>Math.max(0,e.hp)):null,
    elapsed:ticksToElapsed(tick),result:m.dead?'win':game.dead?'death':'timeout',attempted,accepted,
    outgoing:Math.min(maxEnemy,Math.max(0,maxEnemy-Math.max(0,m.hp))),outgoingLogged:outgoing,
    incomingLogged:incoming,skillCasts,dashesOnSpell:shotsAvoided,earnedXP:earned,drops,
    contactHits:contacts,minimumGap,damageSources:sources,foe:m.t,field:m.classicField?.id??null,
    random:game.random.snapshot(),save:currentSaveSnapshot()},
    events,metrics:{firstHitTick,durabilityLost,healing,petalReadyTicks,petalTicks}};
  function ticksToElapsed(n){return n/60;}
};
window.balanceAudit = () => {
  game.user='isolated-balance-guest';game.guest=true;cloudSession=null;cfAccount=null;
  const basic=baseSave(),level=760;
  initGame({...basic,zone:'blacktide',p:{level,hp:1e9,xp:0,kills:0},
    slots:[{t:'lotusMirror',r:5}],bag:{},settings:{...basic.settings,expeditions:true}},101);
  const p=game.p,map=game.mapData[game.zone];
  const m=FW.actor('blacktide','tideWarden',760,'guardian',.7,p.x+190,p.y,game.time,1);
  map.living=[m];game.goal={t:'tideNeedle',r:7};
  const node=document.createElement('div');
  node.innerHTML=renderProbabilityLab();
  const shown=Number(node.querySelector('[data-goal-chance]').dataset.goalChance);
  const live=F.lootTails(760,'guardian',.7,false)[7]/mobs[m.t].drop.length;
  const armorAsShown=armorOf(m);
  const damageAsShown=PetalRules.damageMoments(100,armorAsShown,0).mean;
  const realHit=damageMob(m,100,m.x,m.y,true,'physical');
  const b=E.FRONTIER_BRANCHES.blacktide.anchor;
  let effect=null;
  for(let t=0;t<80&&!effect;t+=.25){
    const sample=E.branchState('blacktide',b.x+160,b.y,t,false);
    if(sample?.damage>0)effect=sample;
  }
  if(!effect)throw Error('No damaging Blacktide branch phase found');
  p.x=b.x+160;p.y=b.y;p.lastHit=-99;
  const mirror=game.equipped.find(e=>e.t==='lotusMirror');
  const beforeHP=p.hp,beforeCD=mirror.cd;
  updateBranchEffects(map,effect,1/60);
  return {
    frontier_super_tideNeedle:{shown,live,enemy:m.t,level:760,kind:'guardian',affix:.7},
    frontier_damage_nominal_100:{armorAsShown,damageAsShown,realHit,channel:'physical',phase:1},
    environment_arcane_lotus:{beforeCD,afterCD:mirror.cd,remainingDurability:mirror.hp,
      base:effect.damage*maxHP(),acceptedHP:beforeHP-p.hp,source:effect.name}
  };
};

`;
const h=fs.readFileSync(path.join(site,'index.html'),'utf8');
assert(h.includes('})();</script>'));
const html=h.replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',fixture+'\n})();</script>');
const mime={js:'text/javascript',css:'text/css',json:'application/json'};
const server=http.createServer((req,res)=>{
  const p=new URL(req.url,'http://localhost').pathname;
  if(p==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);return}
  if(p==='/api/session'){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}
  if(!/^\/[\w.-]+$/.test(p)){res.writeHead(404).end();return}
  const f=path.join(site,p);
  if(!fs.existsSync(f)){res.writeHead(404).end();return}
  res.setHeader('Content-Type',mime[f.split('.').at(-1)]||'application/octet-stream');res.end(fs.readFileSync(f));
});
function exportEvidence(dir,report,measurements){
 const cell=value=>typeof value==='number'?String(value):'"'+String(value??'').replaceAll('"','""')+'"';
 const csv=(columns,rows)=>columns.join(',')+'\n'+rows.map(row=>columns.map(key=>cell(row[key])).join(',')).join('\n')+'\n';
 const quantile=(values,p)=>{
  if(!values.length)return '';
  const sorted=values.toSorted((a,b)=>a-b),index=(sorted.length-1)*p,low=Math.floor(index),high=Math.ceil(index);
  return sorted[low]+(sorted[high]-sorted[low])*(index-low);
 };
 const groups=Map.groupBy(measurements,row=>[row.scene,row.build,row.policy].join('/'));
 const summary=[...groups.entries()].map(([group,rows])=>{
  const won=rows.filter(row=>row.result==='win'),dps=rows.map(row=>row.effectiveDps),ttk=won.map(row=>row.ttkSeconds);
  return {group,runs:rows.length,wins:won.length,deaths:rows.filter(row=>row.result==='death').length,
   timeouts:rows.filter(row=>row.result==='timeout').length,
   dpsP10:quantile(dps,.1),dpsP50:quantile(dps,.5),dpsP90:quantile(dps,.9),
   ttkP10:quantile(ttk,.1),ttkP50:quantile(ttk,.5),ttkP90:quantile(ttk,.9)};
 });
 fs.writeFileSync(path.join(dir,'encounters.csv'),csv(Object.keys(measurements[0]),measurements));
 fs.writeFileSync(path.join(dir,'summary.csv'),csv(Object.keys(summary[0]),summary));
 const files=Object.fromEntries(['events.jsonl','encounters.csv','summary.csv'].map(name=>
  [name,crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,name))).digest('hex')]));
 fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify({
  version:report.version,sha:report.sha,dirty:report.dirty,catalogHash:report.catalogHash,
  browser:report.chromium,viewport:report.viewport,dpr:report.dpr,simulationHz:60,seeds:seats,files,
  scope:'Scripted encounters, including failures. DPS and XP/hour use the full encounter duration. TTK uses successful encounters and includes the tick of the first effective hit. Quantiles use linear interpolation. Material counts are final ground and collected pieces; they exclude later route time.'
 },null,2)+'\n');
}
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox']});
try{
  const viewport={width:1280,height:800},page=await browser.newPage({viewport,deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.locator('#welcomeContinue').click();
  await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  const samples=[],measurements=[];
  const ledger=evidenceDir&&path.join(evidenceDir,'events.jsonl');
  if(ledger){
   fs.mkdirSync(evidenceDir,{recursive:true});
   fs.rmSync(path.join(evidenceDir,'manifest.json'),{force:true});
   fs.writeFileSync(ledger,'');
  }
  for(const case_ of scenarios)for(const [build,items] of Object.entries(builds))for(const policy of policies){
    for(const seed of seats){
      const {sample:r,events,metrics}=await page.evaluate(([scene,items,policy,seed,trace])=>
       window.runBalance(scene,items,policy,seed,trace),[case_,items,policy,seed,!!ledger]);
      assert(r.elapsed>0&&r.elapsed<=case_.maxSeconds);
      assert(r.accepted<=r.attempted&&r.outgoing<=r.enemyStartHP);
      assert(r.drops.every(d=>d.r<=7));
      samples.push({scene:case_.id,build,policy,seed,...r});
      if(ledger){
       const collected=r.drops.filter(d=>d.status==='collected');
       const ground=r.drops.filter(d=>d.status==='ground');
       const runId=[case_.id,build,policy,seed].join('/');
       const header={version,runId,zone:case_.zone,foe:r.foe,enemyLevel:r.enemyLevel};
       const terminal={kind:'encounter-ended',tick:Math.round(r.elapsed*60),result:r.result,earnedXP:r.earnedXP,ground:ground.length,collected:collected.length};
       fs.appendFileSync(ledger,[...events,terminal].map((event,eventId)=>JSON.stringify({...header,eventId,...event})).join('\n')+'\n');
       measurements.push({runId,scene:case_.id,zone:case_.zone,foe:r.foe,enemyLevel:r.enemyLevel,playerLevel:case_.player,
        build,policy,seed,result:r.result,seconds:r.elapsed,effectiveDps:r.outgoing/r.elapsed,
        ttkSeconds:r.result==='win'&&metrics.firstHitTick!==null?r.elapsed-metrics.firstHitTick/60:'',
        damageTaken:r.incomingLogged,hitsTaken:r.accepted,damageChecks:r.attempted,contactHits:r.contactHits,
        skillCasts:r.skillCasts,healing:metrics.healing,durabilityLost:metrics.durabilityLost,
        readyShare:metrics.petalTicks?metrics.petalReadyTicks/metrics.petalTicks:0,
        earnedXP:r.earnedXP,xpPerFightHour:3600*r.earnedXP/r.elapsed,ground:ground.length,collected:collected.length});
      }
    }
  }
  const panelFindings=await page.evaluate(()=>window.balanceAudit());
  assert.ok(Math.abs(panelFindings.frontier_super_tideNeedle.shown-.007870574668398885)<1e-12);
  assert(panelFindings.frontier_super_tideNeedle.live>0);
  assert.ok(Math.abs(panelFindings.frontier_damage_nominal_100.realHit-55.17705064993277)<1e-9);
  assert(panelFindings.environment_arcane_lotus.afterCD>0&&panelFindings.environment_arcane_lotus.remainingDurability===0);
  assert.equal(errors.length,0,errors.join(';'));
  assert.equal(samples.length,scenarios.length*Object.keys(builds).length*policies.length*seats.length);
  for(const scene of scenarios)assert(samples.filter(s=>s.scene===scene.id).every(s=>s.enemyStartHP>0&&(scene.fieldBase?s.enemyLevel>=scene.fieldBase&&s.enemyLevel<scene.fieldBase+100:s.enemyLevel===samples.find(x=>x.scene===scene.id).enemyLevel)));
  const report={version,sha,dirty,catalogHash,chromium:browser.version(),viewport,dpr:1,
    simulationHz:60,device:'headless Chromium loopback on Linux, no timeline rendering',scenarios,builds,seeds:seats,
    policies,notes:'Prescribed inputs and gear, one enemy. Classic field samples use an actual generated resident with other actors and rocks cleared. Radius 110 is isolated. XP and loot cover the encounter.',
    samples,panelFindings,errors};
  fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
  if(evidenceDir)exportEvidence(evidenceDir,report,measurements);
  console.log(JSON.stringify({runs:samples.length,wins:samples.filter(s=>s.result==='win').length,
    deaths:samples.filter(s=>s.result==='death').length,timeouts:samples.filter(s=>s.result==='timeout').length}));
}finally{await browser.close();server.close()}
