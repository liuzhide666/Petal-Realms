import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__trialQA={start(){game.user='trial-fixture-main';game.guest=false;initGame(null);game.settings.movement='keyboard';game.p.hp=73;game.time=37;game.nextSpawn=Infinity;game.nextEventAt=Infinity;saveGame();showModal('pause');},snapshot(){return JSON.stringify({user:game.user,guest:game.guest,p:game.p,bags:game.bags,slots:game.slots,backup:game.backupSlots,codex:game.codex,journal:game.journal,rng:game.random.snapshot(),time:game.time,combo:game.combo,world:game.mapData,camera:game.camera})},saved(){return localStorage.getItem('petal_realms_save_trial-fixture-main')},trial(){return game.trial?{...game.trial,main:undefined}:null},alive(){return game.mapData[game.zone].living.filter(m=>!m.dead).map(m=>({x:m.x,y:m.y,t:m.t,role:m.trialRole}))},
 advance(dt){game.paused=false;while(dt>1e-9&&!game.paused&&!game.dead){const step=Math.min(dt,1/60);update(step);dt-=step}game.paused=true;},pause(){showModal('pause')},killAll(){for(const m of game.mapData[game.zone].living)if(!m.dead)damageMob(m,1e9,m.x,m.y);game.mapData[game.zone].living=game.mapData[game.zone].living.filter(m=>!m.dead)},breach(){const a=game.trial.plan.opening;game.p.x=cx+280*Math.cos(a);game.p.y=cy+280*Math.sin(a)},center(){game.p.x=cx;game.p.y=cy},draw(){syncHud(true);game.camera={x:game.p.x-game.width/game.zoom/2,y:game.p.y-game.height/game.zoom/2};render()},fatal(){damagePlayer(1e9)},skills(){game.paused=false;for(const id of ['storm','volley','barrier'])activeSkill(id);const denied=!activeSkill('overdrive');updateSkillDock();return {budget:game.trial.skillBudget,denied,cooldown:game.skills.overdrive||0}},save:saveGame,logout,visuals(){return {effects:game.skillEffects.length,buffs:Object.keys(game.skillBuffs)}},nativeLogout:cfLogout,guardedSave(){const guest=game.guest;game.guest=false;const ok=saveGame();game.guest=guest;return ok},
 held:key=>keys.has(key),pending(){return Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.includes('cf_outbox')))},apiIdentity(){cfAccount={id:'native-fixture',username:'native@example.invalid'};cfLockId='native-fixture';cfRevision=1;localStorage.setItem(cfOutboxKey(cfAccount.id),JSON.stringify({format:1,owner:cfAccount.id,baseRevision:1,payload:JSON.parse(this.saved()),time:'2026-10-24T00:00:00Z'}))},deidentify(){cfAccount=null;cfLockId=null},
 driveRidge(x,y){const tx=cx+x,ty=cy+y;game.paused=false;joy.id=-12;for(let i=0;i<630;i++){const dx=tx-game.p.x,dy=ty-game.p.y,d=Math.hypot(dx,dy);if(d<7)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);if(game.paused||game.dead)break}joy.dx=joy.dy=0;joy.id=null;syncHud(true);return {x:game.p.x-cx,y:game.p.y-cy,side:game.trial.sandRidge.side}},
 dashAim(){joy.id=-9;joy.dx=-1;joy.dy=0;return game.p.x;},dashTicks(){joy.id=null;joy.dx=joy.dy=0;let n=0,initial=game.p.dashTime;while(game.p.dashTime>0&&n<20){update(1/60);n++}return {x:game.p.x,initial,n,vx:game.p.dashVX,vy:game.p.dashVY,cool:game.p.dashCooldown};},
 testWind(age,attempt=true){const a=game.trial.sandRidge;game.time=a.t0+age;if(attempt){game.p.x=cx-12;game.p.y=cy;constrainTraining();}return {x:game.p.x-cx,phase:PetalSandRidge.wind(a,game.time).phase,side:a.side,blockCount:a.blockCount}},
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};

const proof=[];
try{
 for(const [label,width,height,load] of [['desktop',1280,800,'heavy'],['phone',390,844,'light']]){
  const touch=width<600,page=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();
  await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);await page.evaluate(()=>__trialQA.start());
  const before=await page.evaluate(()=>[__trialQA.snapshot(),__trialQA.saved()]), click=id=>touch?page.locator(id).tap():page.locator(id).click();
  await click('#trainingFromPause');await page.locator('#ridgeLoad').selectOption(load);
  await click('#startSandRidge');await click('#confirmAccept');
  await page.waitForFunction(()=>__trialQA.trial()?.type==='sandRidge');
  const act=()=>click('#tideWorkshopAct'),move=(x,y)=>page.evaluate(([a,b])=>__trialQA.driveRidge(a,b),[x,y]);
  await move(-300,0);const x0=await page.evaluate(()=>__trialQA.dashAim());
  if(touch)await click('#touchDash');else await page.keyboard.press('q');
  const dash=await page.evaluate(()=>__trialQA.dashTicks()),dist=x0-dash.x;
  const expected=dash.n*920/60*(load==='heavy'?.8:1.2);

  check(label+' real displacement matches chosen scale with unchanged .20s timer',dash.initial===.2&&dash.n>=12&&Math.abs(dist-expected)<1e-6);
  await move(-320,-105);await act();await move(-320,105);await act();
  await move(-200,-175);await act();await move(110,-175);await move(320,-175);await act();
  let live=(await page.evaluate(()=>__trialQA.trial())).sandRidge;
  check(label+' same primary wind sample but not yet return',live.payload.cargo.join()==='sample'&&live.phase==='load');
  await move(235,-280);
  if(load==='heavy'){
   await act();check(label+' cannot take same cache twice',!await page.locator('#tideWorkshopAct').isVisible());
   await move(235,-70);await act();
  }else check(label+' capacity denies actual east optional cache',!await page.locator('#tideWorkshopAct').isVisible()&&(await page.locator('#eventRibbon').textContent()).includes('已满'));
  await move(320,-175);await act();live=(await page.evaluate(()=>__trialQA.trial())).sandRidge;
  check(label+' genuine frozen load selection after explicit seal',live.payload.confirmed&&live.payload.cargo.join()===(load==='heavy'?'sample,amber,mica':'sample')&&live.phase==='back');
  await move(110,-175);await move(-112,-175);await move(-370,0);await act();
  await page.waitForFunction(()=>__trialQA.trial()?.report?.outcome==='won');
  const result=(await page.evaluate(()=>__trialQA.trial().report)).sandRidge;
  check(label+' physical complete west return and recorded amount',result.side===-1&&result.events.at(-1).id==='camp'&&result.payload.cargo.length===result.payload.capacity);
  await click('#exitTraining');
  check(label+' same snapshots and exact main save with no runtime or remote writes',JSON.stringify(await page.evaluate(()=>[__trialQA.snapshot(),__trialQA.saved()]))===JSON.stringify(before)&&!writes.length&&!errors.length);
  proof.push({label,engine,load,distance:dist,ticks:dash.n,result});await page.close();
 }
 check('heavy and light offered actual unlike displacement at the same time',Math.abs(proof[1].distance/proof[0].distance-1.5)<1e-6&&proof[0].ticks===proof[1].ticks);
}finally{await browser.close();await new Promise(r=>server.close(r));fs.writeFileSync(out+'/v20-ballast-'+engine+'.json',JSON.stringify({checks,proof},null,2));}
console.log(checks.length+' passed');
