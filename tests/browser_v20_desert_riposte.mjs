import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__riposteQA={
 start(){game.user='riposte-fixture';game.guest=false;const s=baseSave();s.p.level=30;s.slots=Array.from({length:10},()=>({t:'basic',r:1}));initGame(s);game.time=37;saveGame();showModal('pause')},
 state(){return {seed:trainingState?.seed,reads:game.trial?.chargeReads,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_riposte-fixture'),recent:recentTrialReports[0]};},
 step(){update(1/60);},
 steer(dx,dy){joy.id=-1;const d=Math.hypot(dx,dy);joy.dx=d?dx/d:0;joy.dy=d?dy/d:0;},
 setup(seed){
  const map=game.mapData.desert;map.rocks=[];let boss=null;
  for(let i=0;i<360&&!boss;i++){this.step();boss=map.living.find(m=>m.t==='guardianDesert');}
  if(!boss)throw Error('no actual boss spawn');
  const dx=seed%2===0?1:-1,dy=seed%3===0?1:-1,p=game.p;
  p.x=boss.x+dx*230;p.y=boss.y;for(const e of game.equipped){e.x=p.x;e.y=p.y;}p.dashIFrames=99;keys.add('shift');boss.specialAt=game.time;this.steer(0,0);this.step();
  if(!boss.chargeRead)throw Error('actual prewarning did not start');
  for(let i=0;i<170&&(boss.windup>0||boss.chargeFor>0);i++){
   if(Math.abs(p.y-boss.chargeRead.lane.y)<Math.max(187,boss.chargeRead.lane.halfWidth+29)+(seed%3))this.steer(0,dy);else this.steer(0,0);
   this.step();
  }
  const read=boss.chargeRead;if(read.launchTick==null)throw Error('actual charge not reached');
  keys.delete('shift');this.steer(0,0);return {ready:game.equipped.filter(e=>e.cd<=0&&e.hp>0).length,read,geo:ripostePosition(boss,p),until:boss.chargeRecoverUntil,time:game.time};
 },
 approach(){
  const map=game.mapData.desert,boss=map.living.find(m=>m.t==='guardianDesert'),p=game.p,read=boss.chargeRead;
  const trace=[];const hp=boss.hp;for(let i=0;i<155&&!read.riposte.hit&&game.time<boss.chargeRecoverUntil;i++){
   const pos=ripostePosition(boss,p);if(read.riposte.edgeTick!==null)keys.add(' ');
   if(read.riposte.outsideTick===null)this.steer(p.x-boss.x,p.y-boss.y);else if(pos.gap>38)this.steer(boss.x-p.x,boss.y-p.y);else this.steer(0,0);
   this.step();trace.push([Math.round(game.time*60),pos.gap,boss.hp,game.mode,game.equipped.filter(e=>e.cd<=0).length,[...game.equipped.map(e=>Math.round(Math.hypot(e.x-boss.x,e.y-boss.y)))].sort((a,b)=>a-b).slice(0,2)]);
  }
  keys.delete(' ');joy.id=null;joy.dx=joy.dy=0;syncHud(true);
  return {read,geo:ripostePosition(boss,p),end:game.time,until:boss.chargeRecoverUntil,trace,hp};
 },
 noReturn(){
  const boss=game.mapData.desert.living.find(m=>m.t==='guardianDesert'),read=boss.chargeRead;
  this.steer(0,0);const acceptable=activeSkill('storm');
  for(let i=0;i<120&&game.time<=boss.chargeRecoverUntil;i++)this.step();
  syncHud(true);return {read,acceptable,now:game.time,until:boss.chargeRecoverUntil};
 },
 pause(){showModal('pause')},
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};





const rows=[];
try{
 for(let i=0;i<6;i++){
  const seed=520061+i,mobile=i%2===1,width=mobile?390:1280,height=mobile?844:800;
  const page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__riposteQA.start());const before=await page.evaluate(()=>__riposteQA.state());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click();
  await act('#trainingFromPause');await page.locator('#riposteSeed').selectOption(String(seed));await act('#startDesertRiposte');await act('#confirmAccept');await page.waitForFunction(()=>__riposteQA.state().seed);
  const launch=await page.evaluate(s=>__riposteQA.setup(s),seed);
  const fight=await page.evaluate(()=>__riposteQA.approach());
  check(seed+' actual time and lateral charge release preserved',launch.read.sideExit&&launch.read.riposte.chargedContact===0&&launch.until>launch.time);
  if(!fight.read.riposte.hit)console.log('failed trace',JSON.stringify(fight.trace));
  check(seed+' real outer mark cross, genuinely timed orbital hit',fight.read.riposte.outsideTick!==null&&fight.read.riposte.edgeTick>=fight.read.riposte.outsideTick&&fight.read.riposte.hit?.amount>0);
  await page.evaluate(()=>__riposteQA.pause());await act('#exitTraining');const done=await page.evaluate(()=>__riposteQA.state());
  check(seed+' genuine frozen practice receipt, same original main and no site writes',done.recent.seed===seed&&done.recent.chargeReads[0].riposte.hit.amount===fight.read.riposte.hit.amount&&done.saved===before.saved&&done.main===before.main&&!errors.length&&!writes.length);
  await act('#trainingFromPause');await page.locator('#riposteSeed').selectOption(String(seed));await act('#startDesertRiposte');await act('#confirmAccept');await page.waitForFunction(()=>__riposteQA.state().seed);
  await page.evaluate(s=>__riposteQA.setup(s),seed);
  const control=await page.evaluate(()=>__riposteQA.noReturn());
  check(seed+' withheld re-entry and real active spell do not fabricate orbital proof',control.acceptable&&control.now>=control.until&&control.read.riposte.edgeTick===null&&!control.read.riposte.hit&&control.read.riposte.failure==='window');
  await page.evaluate(()=>__riposteQA.pause());await act('#exitTraining');const stopped=await page.evaluate(()=>__riposteQA.state());
  check(seed+' failed counter remains a real ineligible report and no persistent state changed',stopped.recent.chargeReads[0].riposte.failure==='window'&&stopped.main===before.main&&!errors.length&&!writes.length);
  rows.push({seed,engine,launch,fight,receipt:done.recent.chargeReads[0],control});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-desert-riposte-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
