import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__trialQA={start(){game.user='trial-fixture-main';game.guest=false;initGame(null);game.settings.movement='keyboard';game.p.hp=73;game.time=37;game.nextSpawn=Infinity;game.nextEventAt=Infinity;saveGame();showModal('pause');},snapshot(){return JSON.stringify({user:game.user,guest:game.guest,p:game.p,bags:game.bags,slots:game.slots,backup:game.backupSlots,codex:game.codex,journal:game.journal,rng:game.random.snapshot(),time:game.time,combo:game.combo,world:game.mapData,camera:game.camera})},saved(){return localStorage.getItem('petal_realms_save_trial-fixture-main')},trial(){return game.trial?{...game.trial,main:undefined}:null},alive(){return game.mapData[game.zone].living.filter(m=>!m.dead).map(m=>({x:m.x,y:m.y,t:m.t,role:m.trialRole}))},
 advance(dt){game.paused=false;while(dt>1e-9&&!game.paused&&!game.dead){const step=Math.min(dt,1/60);update(step);dt-=step}game.paused=true;},pause(){showModal('pause')},killAll(){for(const m of game.mapData[game.zone].living)if(!m.dead)damageMob(m,1e9,m.x,m.y);game.mapData[game.zone].living=game.mapData[game.zone].living.filter(m=>!m.dead)},breach(){const a=game.trial.plan.opening;game.p.x=cx+280*Math.cos(a);game.p.y=cy+280*Math.sin(a)},center(){game.p.x=cx;game.p.y=cy},draw(){syncHud(true);game.camera={x:game.p.x-game.width/game.zoom/2,y:game.p.y-game.height/game.zoom/2};render()},fatal(){damagePlayer(1e9)},skills(){game.paused=false;for(const id of ['storm','volley','barrier'])activeSkill(id);const denied=!activeSkill('overdrive');updateSkillDock();return {budget:game.trial.skillBudget,denied,cooldown:game.skills.overdrive||0}},save:saveGame,logout,visuals(){return {effects:game.skillEffects.length,buffs:Object.keys(game.skillBuffs)}},nativeLogout:cfLogout,guardedSave(){const guest=game.guest;game.guest=false;const ok=saveGame();game.guest=guest;return ok},
 held:key=>keys.has(key),pending(){return Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.includes('cf_outbox')))},apiIdentity(){cfAccount={id:'native-fixture',username:'native@example.invalid'};cfLockId='native-fixture';cfRevision=1;localStorage.setItem(cfOutboxKey(cfAccount.id),JSON.stringify({format:1,owner:cfAccount.id,baseRevision:1,payload:JSON.parse(this.saved()),time:'2026-10-24T00:00:00Z'}))},deidentify(){cfAccount=null;cfLockId=null},
 atlasOpen(id){showModal(id)},
 atlasState(name){cfPending=name==='pending'?{}:null;cfConflict=name==='conflict';cfSyncStatus('');},finishAtlas(){finishTraining('interrupted','候选测试：确认为实际撤离','withdrawn')},
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};

try{
 for(const [label,width,height] of [['desktop',1280,800],['phone',390,844],['short',568,320]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<600,isMobile:width<600}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__trialQA.start());
  await page.waitForFunction(()=>document.querySelector('#atlasPauseSave')?.textContent==='本机存档');
  if(label==='desktop'){
   const ids=await page.evaluate(()=>Object.keys(PetalPanelAtlas.registry).filter(x=>!['trialResult','legacyMigration'].includes(x)));
   for(const id of ids){
    await page.evaluate(x=>__trialQA.atlasOpen(x),id);
    check('desktop mounted real panel '+id,(await page.locator('#panelLayer').getAttribute('data-panel'))===id&&!!(await page.locator('#panelAtlasCrumb').innerText()));
   }
   await page.evaluate(()=>__trialQA.pause());
  }
  const pauseControls=await page.locator('.atlas-pause-next button').evaluateAll(a=>a.map(e=>({id:e.id,w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height})));
  check(label+' primary pause controls preserve touch sizes '+JSON.stringify(pauseControls),pauseControls.length===3&&pauseControls.every(r=>r.w>=44&&r.h>=44));
  if(label==='phone')await page.screenshot({animations:'disabled',path:out+'/v20-atlas-pause-phone.png'});
  const first=await page.locator('#resumeBtn').boundingBox();check(label+' resume first screen',!!first&&first.y>=0&&first.y+first.height<=height);
  await page.evaluate(()=>__trialQA.atlasState('pending'));check(label+' pending is no longer shown as ready',(await page.locator('#atlasPauseSave').innerText())==='本机有待同步');
  await page.evaluate(()=>__trialQA.atlasState('conflict'));check(label+' conflict visible without modal refresh',(await page.locator('#atlasPauseSave').innerText()).includes('冲突'));
  await page.evaluate(()=>__trialQA.atlasState('normal'));
  await page.locator('#settingsFromPause').click();
  check(label+' settings routed and labeled',(await page.locator('#panelAtlasCrumb').innerText()).includes('系统 / 操作与显示'));
  await page.keyboard.press('Escape');
  check(label+' Escape leaves settings without creating an unseen transaction',!await page.locator('#panelLayer').isVisible());
  await page.evaluate(()=>__trialQA.pause());await page.locator('#trainingFromPause').click();
  check(label+' practice navigated',(await page.locator('#panelAtlasCrumb').innerText()).includes('演练 / 先选目标、再开局'));
  await page.locator('#startLab').click();await page.locator('#confirmAccept').click();await page.waitForFunction(()=>__trialQA.trial()?.type==='tideLab');
  await page.evaluate(()=>__trialQA.finishAtlas());
  check(label+' actual withdrawal read only summary',(await page.locator('.atlas-result-summary').getAttribute('data-outcome'))==='withdrawn');
  check(label+' result action in sticky footer',await page.locator('#panelFooter #exitTraining').isVisible());
  if(label==='short')await page.screenshot({animations:'disabled',path:out+'/v20-atlas-result-short.png'});
  const rc=await page.locator('#exitTraining').boundingBox();
  check(label+' main return within actual visible viewport',!!rc&&rc.y+rc.height<=height);
  await page.locator('#exitTraining').click();
  check(label+' return reaches only paused main',await page.locator('#resumeBtn').isVisible()&&await page.evaluate(()=>PetalRealmsInfo.snapshot().paused));
  check(label+' no writes or page errors',!errors.length&&!writes.length);
  await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-panel-atlas.json',JSON.stringify({checks},null,2));}
console.log(checks.length+' passed');
