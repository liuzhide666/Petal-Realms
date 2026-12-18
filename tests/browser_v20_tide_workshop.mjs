import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__trialQA={start(){game.user='trial-fixture-main';game.guest=false;initGame(null);game.settings.movement='keyboard';game.p.hp=73;game.time=37;game.nextSpawn=Infinity;game.nextEventAt=Infinity;saveGame();showModal('pause');},snapshot(){return JSON.stringify({user:game.user,guest:game.guest,p:game.p,bags:game.bags,slots:game.slots,backup:game.backupSlots,codex:game.codex,journal:game.journal,rng:game.random.snapshot(),time:game.time,combo:game.combo,world:game.mapData,camera:game.camera})},saved(){return localStorage.getItem('petal_realms_save_trial-fixture-main')},trial(){return game.trial?{...game.trial,main:undefined}:null},alive(){return game.mapData[game.zone].living.filter(m=>!m.dead).map(m=>({x:m.x,y:m.y,t:m.t,role:m.trialRole}))},
 advance(dt){game.paused=false;while(dt>1e-9&&!game.paused&&!game.dead){const step=Math.min(dt,1/60);update(step);dt-=step}game.paused=true;},pause(){showModal('pause')},killAll(){for(const m of game.mapData[game.zone].living)if(!m.dead)damageMob(m,1e9,m.x,m.y);game.mapData[game.zone].living=game.mapData[game.zone].living.filter(m=>!m.dead)},breach(){const a=game.trial.plan.opening;game.p.x=cx+280*Math.cos(a);game.p.y=cy+280*Math.sin(a)},center(){game.p.x=cx;game.p.y=cy},draw(){syncHud(true);game.camera={x:game.p.x-game.width/game.zoom/2,y:game.p.y-game.height/game.zoom/2};render()},fatal(){damagePlayer(1e9)},skills(){game.paused=false;for(const id of ['storm','volley','barrier'])activeSkill(id);const denied=!activeSkill('overdrive');updateSkillDock();return {budget:game.trial.skillBudget,denied,cooldown:game.skills.overdrive||0}},save:saveGame,logout,visuals(){return {effects:game.skillEffects.length,buffs:Object.keys(game.skillBuffs)}},nativeLogout:cfLogout,guardedSave(){const guest=game.guest;game.guest=false;const ok=saveGame();game.guest=guest;return ok},
 held:key=>keys.has(key),pending(){return Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.includes('cf_outbox')))},apiIdentity(){cfAccount={id:'native-fixture',username:'native@example.invalid'};cfLockId='native-fixture';cfRevision=1;localStorage.setItem(cfOutboxKey(cfAccount.id),JSON.stringify({format:1,owner:cfAccount.id,baseRevision:1,payload:JSON.parse(this.saved()),time:'2026-10-24T00:00:00Z'}))},deidentify(){cfAccount=null;cfLockId=null},
 driveWorkshop(x,y){const tx=cx+x,ty=cy+y;game.paused=false;joy.id=-12;for(let i=0;i<450;i++){const dx=tx-game.p.x,dy=ty-game.p.y,d=Math.hypot(dx,dy);if(d<7)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);if(game.paused||game.dead)break}joy.dx=joy.dy=0;joy.id=null;syncHud(true);return {x:game.p.x-cx,y:game.p.y-cy,side:game.trial.workshop.side}},
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};

const proof=[];
try{
 for(const [label,width,height,tool,lane] of [['desktop',1280,800,'rope',-130],['phone',390,844,'raft',130]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<600,isMobile:width<600}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();
  await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__trialQA.start());
  const before=await page.evaluate(()=>[__trialQA.snapshot(),__trialQA.saved()]);
  await page.locator('#trainingFromPause').click();await page.locator('#tideRecipe').selectOption(tool);await page.locator('#startTideWorkshop').click();
  await page.locator('#confirmAccept').click();await page.waitForFunction(()=>__trialQA.trial()?.type==='tideWorkshop');
  const action=page.locator('#tideWorkshopAct');
  const move=(x,y)=>page.evaluate(([a,b])=>__trialQA.driveWorkshop(a,b),[x,y]);
  check(label+' unopened crossing physically blocked',(await move(180,0)).x<0);
  await move(-340,0);if(label==='phone')await action.tap();else await action.click();
  const built=await page.evaluate(()=>__trialQA.trial().workshop);
  check(label+' real reserved stock',built.stock.fiber===(tool==='rope'?0:2)&&built.stock.reeds===(tool==='rope'?2:0));
  await move(-235,-lane);await action.click();
  const divert=await page.evaluate(()=>__trialQA.trial().workshop);
  check(label+' diverts water to open opposite lane',divert.divertedTo===-lane&&divert.availableLane===lane);
  await move(-110,-lane);check(label+' bad anchor not interactable',!(await action.isVisible()));
  await move(-110,lane);await action.click();
  const placed=await page.evaluate(()=>__trialQA.trial().workshop);
  check(label+' real location chooses route',placed.lane===lane);
  check(label+' tools have distinct opening behavior',placed.phase===(tool==='raft'?'settle':'second'));
  await move(-115,-lane);
  const wrong=await move(155,-lane);
  check(label+' unopened other lane remains a real obstacle',wrong.x<0);
  await move(-115,lane);
  await page.evaluate(()=>__trialQA.draw());await page.screenshot({path:out+'/v20-workshop-'+label+'.png'});
  const right=await move(116,lane);
  check(label+' correct lane crossed under game movement',right.x>95&&right.side===1);
  await action.click();await move(315,lane);await action.click();
  const checked=await page.evaluate(()=>__trialQA.trial().workshop);
  check(label+' inspection only east and no premature result',checked.phase==='return'&&checked.side===1&&checked.steps.length===5);
  await move(114,lane);await move(-116,lane);await move(-340,0);
  await action.click();
  await page.waitForFunction(()=>__trialQA.trial()?.report?.outcome==='won');
  const result=await page.evaluate(()=>__trialQA.trial().report);
  check(label+' full truthful six-event report',result.workshop.steps.length===6&&result.workshop.side===-1&&result.outcome==='won');
  check(label+' different tools return different observable samples',result.workshop.sample===(tool==='raft'?'原湿水样':'干岸潮痕'));
  await page.locator('#exitTraining').click();
  check(label+' main world and save bytes unchanged',JSON.stringify(await page.evaluate(()=>[__trialQA.snapshot(),__trialQA.saved()]))===JSON.stringify(before));
  check(label+' no network writes or errors',!writes.length&&!errors.length);
  proof.push({label,tool,lane,crossing:right,result});
  await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));fs.writeFileSync(out+'/v20-tide-workshop.json',JSON.stringify({checks,proof},null,2));}
console.log(checks.length+' passed');
