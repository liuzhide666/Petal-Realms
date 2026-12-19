import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__trialQA={start(){game.user='trial-fixture-main';game.guest=false;initGame(null);game.settings.movement='keyboard';game.p.hp=73;game.time=37;game.nextSpawn=Infinity;game.nextEventAt=Infinity;saveGame();showModal('pause');},snapshot(){return JSON.stringify({user:game.user,guest:game.guest,p:game.p,bags:game.bags,slots:game.slots,backup:game.backupSlots,codex:game.codex,journal:game.journal,rng:game.random.snapshot(),time:game.time,combo:game.combo,world:game.mapData,camera:game.camera})},saved(){return localStorage.getItem('petal_realms_save_trial-fixture-main')},trial(){return game.trial?{...game.trial,main:undefined}:null},alive(){return game.mapData[game.zone].living.filter(m=>!m.dead).map(m=>({x:m.x,y:m.y,t:m.t,role:m.trialRole}))},
 advance(dt){game.paused=false;while(dt>1e-9&&!game.paused&&!game.dead){const step=Math.min(dt,1/60);update(step);dt-=step}game.paused=true;},pause(){showModal('pause')},killAll(){for(const m of game.mapData[game.zone].living)if(!m.dead)damageMob(m,1e9,m.x,m.y);game.mapData[game.zone].living=game.mapData[game.zone].living.filter(m=>!m.dead)},breach(){const a=game.trial.plan.opening;game.p.x=cx+280*Math.cos(a);game.p.y=cy+280*Math.sin(a)},center(){game.p.x=cx;game.p.y=cy},draw(){syncHud(true);game.camera={x:game.p.x-game.width/game.zoom/2,y:game.p.y-game.height/game.zoom/2};render()},fatal(){damagePlayer(1e9)},skills(){game.paused=false;for(const id of ['storm','volley','barrier'])activeSkill(id);const denied=!activeSkill('overdrive');updateSkillDock();return {budget:game.trial.skillBudget,denied,cooldown:game.skills.overdrive||0}},save:saveGame,logout,visuals(){return {effects:game.skillEffects.length,buffs:Object.keys(game.skillBuffs)}},nativeLogout:cfLogout,guardedSave(){const guest=game.guest;game.guest=false;const ok=saveGame();game.guest=guest;return ok},
 held:key=>keys.has(key),pending(){return Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.includes('cf_outbox')))},apiIdentity(){cfAccount={id:'native-fixture',username:'native@example.invalid'};cfLockId='native-fixture';cfRevision=1;localStorage.setItem(cfOutboxKey(cfAccount.id),JSON.stringify({format:1,owner:cfAccount.id,baseRevision:1,payload:JSON.parse(this.saved()),time:'2026-10-24T00:00:00Z'}))},deidentify(){cfAccount=null;cfLockId=null},
 labStart(level,quality){this.start();game.p.level=level;game.settings.quality=quality;resize();saveGame();const before=crypto.getRandomValues.bind(crypto);crypto.getRandomValues=a=>{if(a instanceof Uint32Array&&a.length===1){a[0]=520;return a}return before(a)}},
 viewActor(type){const a=game.mapData.ocean.living.find(m=>m.t===type);if(!a)return;game.p.x=a.x-84;game.p.y=a.y+22;this.draw();$('toast').classList.remove('show')},
 frameExit(){game.p.x=cx-304;game.p.y=cy;this.draw();$('toast').classList.remove('show')},
 forceGuard(n,other){game.paused=false;game.trial.lab.guard=n;touch.def=other},
 stats(){return game.mapData[game.zone].living.map(({t,level,hp,dmg,speed,tideLabElite,shoot})=>({t,level,hp,dmg,speed,elite:tideLabElite,shoot}))},
 guard(ticks,on){game.mapData[game.zone].living=[];game.p.x=cx-180;game.p.y=cy;if(on)keys.add('shift');else keys.delete('shift');for(let i=0;i<ticks;i++)tideLabStep(game.trial,1/60);keys.delete('shift')},
 mark(ticks,near){game.p.x=cx-(near?360:140);game.p.y=cy;for(let i=0;i<ticks;i++)tideLabStep(game.trial,1/60)},
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};

const setup=label=>label==='phone'?[390,844,1,'calm','guard','low']:label==='short'?[568,320,18,'surge','clear','high']:[1280,800,18,'calm','clear','auto'];
const matrix=[];
try{
 for(const label of ['desktop','phone','short']){
  const [width,height,level,tier,intent,quality]=setup(label);
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<600,isMobile:width<600}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();
  await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(([l,q])=>__trialQA.labStart(l,q),[level,quality]);
  const original=await page.evaluate(()=>[__trialQA.snapshot(),__trialQA.saved()]);
  await page.locator('#trainingFromPause').click();await page.locator('#labTier').selectOption(tier);await page.locator('#labIntent').selectOption(intent);await page.locator('#trialLevel').fill('15');
  await page.locator('#startLab').click();await page.locator('#confirmAccept').click();await page.waitForFunction(()=>__trialQA.trial()?.type==='tideLab');
  check(label+' briefing matches tide lab',!/35%生命/.test(await page.locator('#toast').innerText()));
  const waves=[];
  for(let i=0;i<3;i++){
   await page.evaluate(()=>{__trialQA.center();__trialQA.advance(1);__trialQA.draw()});
   check(label+' telegraph '+i,(await page.evaluate(()=>__trialQA.stats())).length===0);
   await page.evaluate(()=>__trialQA.advance(2));
   const actors=await page.evaluate(()=>__trialQA.stats());waves.push(actors);
   check(label+' actual wave size '+i,actors.length===(tier==='surge'?[8,12,16]:[4,6,8])[i]);
   if(label==='short'&&i===0){
    await page.evaluate(()=>__trialQA.viewActor('crab'));await page.screenshot({path:out+'/v16-tide-crab-568x320.png'});
    await page.evaluate(()=>__trialQA.viewActor('jelly'));await page.screenshot({path:out+'/v16-tide-jelly-568x320.png'});
   }
   if(intent==='clear')await page.evaluate(()=>{__trialQA.killAll();__trialQA.advance(.025)});
   else{
    await page.evaluate(()=>__trialQA.guard(119,true));check(label+' 119 ticks insufficient '+i,(await page.evaluate(()=>__trialQA.trial())).wave===i+1);
    await page.evaluate(()=>__trialQA.guard(1,false));check(label+' release cancels '+i,(await page.evaluate(()=>__trialQA.trial())).lab.guard===0);
    await page.evaluate(()=>__trialQA.guard(120,true));
   }
  }
  check(label+' must still extract',(await page.evaluate(()=>__trialQA.trial())).phase==='extraction');
  await page.evaluate(()=>__trialQA.mark(60,false));check(label+' off-mark no success',!(await page.evaluate(()=>__trialQA.trial())).report);
  await page.evaluate(()=>__trialQA.mark(36,true));check(label+' extraction completes',(await page.evaluate(()=>__trialQA.trial())).report.outcome==='won');
  check(label+' actual peak shown',(await page.locator('#panelBody').innerText()).includes('同屏存活峰值'));
  await page.locator('#exitTraining').click();
  const after=await page.evaluate(()=>[__trialQA.snapshot(),__trialQA.saved()]);
  for(let j=0;j<2;j++){const a=JSON.parse(original[j]),b=JSON.parse(after[j]);if(original[j]!==after[j])console.error('DIFF',label,j,Object.keys(a).filter(k=>JSON.stringify(a[k])!==JSON.stringify(b[k])).map(k=>[k,k==='world'||k==='rng'?'...':a[k],k==='world'||k==='rng'?'...':b[k]]));}
  check(label+' original data and save restored',JSON.stringify(after)===JSON.stringify(original));
  if(label==='short'){
   await page.locator('#trainingFromPause').click();await page.locator('#labTier').selectOption('surge');await page.locator('#labIntent').selectOption('guard');
   await page.locator('#startLab').click();await page.locator('#confirmAccept').click();await page.waitForFunction(()=>__trialQA.trial()?.type==='tideLab');
   await page.evaluate(()=>{__trialQA.advance(2.2);__trialQA.forceGuard(97,false)});
   await page.keyboard.down('Shift');await page.keyboard.up('Shift');await page.keyboard.down('Shift');
   check('release + repress without simulation tick resets guard',(await page.evaluate(()=>__trialQA.trial())).lab.guard===0);
   await page.evaluate(()=>__trialQA.forceGuard(97,true));await page.keyboard.up('Shift');
   check('other still-held defend source preserves guard',(await page.evaluate(()=>__trialQA.trial())).lab.guard===97);
   await page.evaluate(()=>{__trialQA.pause();__trialQA.draw()});
   check('pausing clears unfinished guard',(await page.evaluate(()=>__trialQA.trial())).lab.guard===0);
   await page.locator('#labRequestRetreat').click();await page.locator('#confirmCancel').click();
   check('declined retreat leaves combat intact',(await page.evaluate(()=>__trialQA.trial())).phase==='combat');
   await page.locator('#labRequestRetreat').click();await page.locator('#confirmAccept').click();
   await page.waitForFunction(()=>__trialQA.trial()?.phase==='extraction');await page.evaluate(()=>__trialQA.frameExit());await page.screenshot({path:out+'/v16-tide-retreat-568x320.png'});
   check('early retreat not awarded before real exit',!(await page.evaluate(()=>__trialQA.trial())).report);
   await page.evaluate(()=>__trialQA.mark(36,true));
   const end=(await page.evaluate(()=>__trialQA.trial())).report;
   check('early physical extraction records uncompleted run',end.outcome==='withdrawn'&&end.result==='interrupted'&&end.cleared===0);
   await page.locator('#exitTraining').click();
   check('early exit restores the same main snapshot',JSON.stringify(await page.evaluate(()=>[__trialQA.snapshot(),__trialQA.saved()]))===JSON.stringify(original));
  }
  check(label+' no page errors or network writes',!errors.length&&!writes.length);matrix.push({label,level,tier,intent,quality,waves});
  await page.close();
 }
 const a=matrix[0].waves[0].find(x=>x.t==='crab'),b=matrix[2].waves[0].find(x=>x.t==='crab'&&!x.elite);
 check('same seed and requested level: surge elites, increased HP, damage and speed',matrix[2].waves[0].some(x=>x.elite)&&b.hp>a.hp&&b.dmg>a.dmg&&b.speed>a.speed);
}finally{await browser.close();await new Promise(r=>server.close(r));fs.writeFileSync(out+'/v16-tide-lab.json',JSON.stringify({checks,matrix},null,2));}
console.log(checks.length+' passed');
