import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__weeklyQA={
 start(level){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=level;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 clearWithNativeDamage(){for(const m of [...game.mapData[game.zone].living])if(!m.dead)damageMob(m,m.max*20,m.x,m.y,false,'arcane');},
 calm(){for(const actor of game.mapData[game.zone].living){actor.speed=0;actor.dmg=0;actor.specialAt=Infinity;actor.shoot=Infinity;}game.bullets=[];},
 lab(){const t=game.trial;return {cx,cy,r:game.p.r,slot:game.slots.map(x=>[x.t,x.r]),level:game.p.level,paused:game.paused,phase:t?.phase,wave:t?.wave,cleared:t?.cleared,seed:trainingState.seed,plan:t?.plan.spawns,tempo:!!t?.tempo,until:game.skillBuffs.barrier,skillAt:game.skills.barrier,uses:t?.skillUses.barrier||0,source:t?.buildSource,mainLevel:trainingState.main.p.level};},
 read(){const q=game.trial?.weekly,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
 move(x,y,n=650){const p=game.p;joy.id=-31;
   for(let i=0;i<n;i++){const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<6||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}
   joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 let same=null;
 for(const [label,width,height,otherLevel] of [['ward',1280,800,35],['ring',390,844,57]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(level=>__weeklyQA.start(level),otherLevel);const initial=await page.evaluate(()=>__weeklyQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__weeklyQA.read()),wait=n=>page.evaluate(t=>__weeklyQA.advance(t),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__weeklyQA.move(x,y,n),[p.x,p.y,n]),lab=()=>page.evaluate(()=>__weeklyQA.lab());
  await act('#trainingFromPause');await act(label==='ward'?'#startWeeklyWard':'#startWeeklyRing');await act('#confirmAccept');await page.waitForFunction(()=>__weeklyQA.read().run);
  const before=await lab(),start=await read();
  check(label+' frozen standard kit, real 8-enemy plan, no slow mode',before.level===30&&before.mainLevel===otherLevel&&before.source==='weekly-fixed-kit'&&before.plan.length===8&&!before.tempo);
  check(label+' public trace uses same actual seed',before.seed===start.run.seed&&await page.evaluate(()=>__weeklyQA.paint()));
  if(same)check('matches earlier same-week enemy plan and equipment byte-for-byte',JSON.stringify([before.seed,before.plan,before.slot])===same);
  else same=JSON.stringify([before.seed,before.plan,before.slot]);
  await wait(135);const genuine=await read();check(label+' eight native enemies spawn before synthetic damage freeze',genuine.actors.length===8);
  await page.evaluate(()=>__weeklyQA.calm());
  await page.keyboard.press('f');const one=await lab();check(label+' first native barrier took effect and recorded once',one.uses===1&&one.until>0);
  if(label==='ward'){
   await wait(1300);const cooled=await lab();check('native cooldown naturally elapsed',cooled.skillAt<(await read()).time);
   await page.keyboard.press('f');const blocked=await lab();check('weekly cap denies after native cooldown without consuming another use',blocked.uses===1&&blocked.skillAt===one.skillAt&&/许可已用完/.test(await page.locator('#toast').innerText()));
  }else{
   const target={x:before.cx+610,y:before.cy};await go(target,280);const edge=await read();
   check('true player movement cannot cross published 416 ring and touches recorded',edge.run.edgeTouches>0&&Math.hypot(edge.p.x-before.cx,edge.p.y-before.cy)+before.r<=416.00001);
  }
  await act('#pauseBtn');await act('#labRequestRetreat');await act('#confirmAccept');
  await page.waitForFunction(()=>{const g=__weeklyQA.lab();return g.phase==='extraction'&&!g.paused;},null,{timeout:2500});
  if(label==='ring'){await go({x:before.cx+160,y:before.cy-170},250);await go({x:before.cx-255,y:before.cy-135},250);}
  await go({x:before.cx-360,y:before.cy},420);await wait(160);const final=await read(),r=final.report?.weekly;
  check(label+' genuine field retreat marker reachable with exact rule receipt '+JSON.stringify({p:final.p,report:final.report?.result,home:[before.cx-360,before.cy],dead:final.p.hp===0}),r?.kind===label&&r.seed===before.seed&&r.shields===1&&final.report.result==='interrupted');
  await act('#exitTraining');const restored=await read();
  check(label+' original role unchanged with no network mutation',restored.main===initial.main&&restored.saved===initial.saved&&!errors.length&&!writes.length);
  rows.push({label,proof:r,count:genuine.actors.length});await page.close();
 }
 const p=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'});
 await p.goto('http://127.0.0.1:'+server.address().port);await p.locator('#welcomeContinue').click();await p.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
 await p.evaluate(()=>__weeklyQA.start(22));await p.locator('#trainingFromPause').click();await p.locator('#startWeeklyWard').click();await p.locator('#confirmAccept').click();
 await p.waitForFunction(()=>__weeklyQA.read().run);const waveCounts=[];
 for(const planned of [8,12,16]){
  const got=await p.evaluate(()=>{__weeklyQA.advance(137);return __weeklyQA.read().actors.length;});waveCounts.push(got);
  check('deep wave count '+planned,got===planned);
  await p.evaluate(()=>{__weeklyQA.clearWithNativeDamage();__weeklyQA.advance(1);});
 }
 const lane=await p.evaluate(()=>__weeklyQA.lab());
 check('native third-wave clearance is extraction, not an instant win',lane.cleared===3&&lane.phase==='extraction');
 await p.evaluate(([x,y])=>{__weeklyQA.move(x,y,360);__weeklyQA.advance(150);},[lane.cx-360,lane.cy]);
 const ending=await p.evaluate(()=>__weeklyQA.read());
 check('all three native waves and real extraction settle once with fixture damage',ending.report?.result==='won'&&ending.report.weekly.kind==='ward');
 rows.push({label:'deep-wave fixture damage',waveCounts,proof:ending.report.weekly});await p.close();
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-weekly-limits-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
