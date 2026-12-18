import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__traceQA={
 start(){game.user='trace-fixture';game.guest=false;const sv=baseSave();sv.p.level=18;initGame(sv);game.time=37;saveGame();showModal('pause')},
 state(){const t=game.trial,h=recentTrialReports[0];return {id:t?.runId,time:game.time,loadout:t?.buildSource,track:t?.trajectory?.lastHit,drill:t?.drill,report:t?.report,history:h?.directHitClip,
  seed:trainingState?.seed,hp:game.p.hp,main:t?null:JSON.stringify(currentSaveSnapshot()),local:localStorage.getItem('petal_realms_save_trace-fixture')};},
 moveAndHit(){for(let i=0;i<370&&!game.dead;i++){joy.id=-1;joy.dx=i>220?-1:0;joy.dy=i>220?0:1;update(1/60)}
  joy.id=null;joy.dx=joy.dy=0;game.p.dashIFrames=0;game.p.lastHit=-10;
  damagePlayer(5,'夹具实扣方向判定','physical');return this.state();},
 ignoreHit(){game.p.dashIFrames=8;const ignored=damagePlayer(100,'免伤不入轨迹');game.p.dashIFrames=0;return ignored},
 finish(reason='夹具终局实扣'){game.p.lastHit=-10;damagePlayer(1e6,reason);},
 advance(n){for(let i=0;i<n&&!game.dead;i++)update(1/60);},
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};





const rows=[];
try{
 for(const [label,width,height] of [['desktop',1280,800],['phone',390,844]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__traceQA.start());
  const main=await page.evaluate(()=>__traceQA.state());
  const interact=id=>mobile?page.locator(id).tap():page.locator(id).click();
  await interact('#trainingFromPause');await page.locator('#labSeed').fill('520');await interact('#startLab');await interact('#confirmAccept');
  await page.waitForFunction(()=>__traceQA.state().seed===520);
  const first=await page.evaluate(()=>__traceQA.moveAndHit());
  check(label+' true accepted hit captures bounded actual five-sim-second trace',first.track.duration>=297&&first.track.duration<=300&&first.track.frames.length<=101&&first.track.reason==='夹具实扣方向判定'&&first.track.loss===5);
  check(label+' real movement trajectory not future or flat',new Set(first.track.frames.map(v=>[v.actor.x,v.actor.y].join('/'))).size>20);
  check(label+' immune input ignored, no fake hit',!await page.evaluate(()=>__traceQA.ignoreHit())&&(await page.evaluate(()=>__traceQA.state())).track.loss===5);
  await page.evaluate(()=>__traceQA.finish());
  await page.waitForFunction(()=>__traceQA.state().report?.outcome==='defeated');
  const terminal=await page.evaluate(()=>__traceQA.state());
  check(label+' direct-hit receipt anchors to actual terminal hit',terminal.report.directHitClip.tick===terminal.report.elapsedTicks&&terminal.report.directHitClip.reason==='夹具终局实扣');
  await interact('.atlas-trial-trajectory summary');
  const playback=page.locator('.atlas-trajectory-control input');
  await playback.fill(await playback.getAttribute('max'));
  check(label+' read-only playback at true end and source distinction',(await page.locator('.atlas-trajectory-time').textContent()).includes('0.00 秒')&&(await page.locator('.atlas-trial-trajectory p').textContent()).includes('不一定是这次伤害来源'));
  const after=await page.evaluate(()=>__traceQA.state());
  check(label+' scrubbing no changes to frame, health or storage',JSON.stringify(after)===JSON.stringify(terminal));
  await page.screenshot({path:out+'/v20-trace-'+engine+'-'+label+'.png',animations:'disabled'});
  await page.locator('.atlas-trajectory-fix select').selectOption('side');
  await interact('.atlas-trial-trajectory button');
  await page.waitForFunction(id=>__traceQA.state().id!==id&&__traceQA.state().drill?.method==='side',terminal.id);
  const again=await page.evaluate(()=>__traceQA.state());
  check(label+' selected advice actually attached to same-seed new run',again.drill.from===terminal.id&&again.drill.sourceTick===terminal.report.directHitClip.tick&&again.seed===terminal.seed&&again.loadout===terminal.loadout&&again.time===0);
  if(mobile)await page.evaluate(()=>{__traceQA.advance(400);__traceQA.finish('不同的终局来源')});
  else await page.evaluate(()=>__traceQA.finish());
  const proof=(await page.evaluate(()=>__traceQA.state())).report.followThrough;
  check(label+' actual original cause reference measured',(mobile?proof.result==='not-seen-by-reference':proof.result==='repeated')&&proof.comparisonTick===terminal.report.directHitClip.tick);
  await interact('#exitTraining');
  const restored=await page.evaluate(()=>__traceQA.state());
  check(label+' exact original main data recovered',restored.main===main.main&&restored.local===main.local);
  await interact('#recentTrialReports');
  check(label+' playback remains viewable in recent history',(await page.locator('.atlas-trial-trajectory').count())===2&&await page.locator('.atlas-trial-trajectory button').count()===0);
  check(label+' no page errors or writes',!errors.length&&!writes.length);
  rows.push({label,model:{duration:first.track.duration,frames:first.track.frames.length,result:'defeated',replay:again.drill},engine});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-trial-trajectory-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
