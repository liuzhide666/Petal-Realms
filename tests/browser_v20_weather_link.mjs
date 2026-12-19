import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__weatherQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.weatherLink,map=game.mapData[game.zone];return {run:q,time:game.time,report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
 move(x,y,n=650){const p=game.p;joy.id=-31;
   for(let i=0;i<n;i++){const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<6||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}
   joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 auditReading(sample){const q=game.trial.weatherLink,m=q.near[sample.id],d=PetalWeatherLink.pointReading(sample.id,sample.tick,m.phase);return {trueValue:d,raw:Math.round((d+m.bias)*100)/100};},
 paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['calibrated',1280,800],['raw-only',390,844]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__weatherQA.start());const initial=await page.evaluate(()=>__weatherQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__weatherQA.read()),go=(p,n=650)=>page.evaluate(([x,y,n])=>__weatherQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startWeatherLink');await act('#confirmAccept');await page.waitForFunction(()=>__weatherQA.read().run);
  const started=await read(),{near,base,exit}=started.run;
  check(label+' real authored layout with no automatic calibration',!started.run.reference&&!started.run.samples.length&&await page.evaluate(()=>__weatherQA.paint()));
  assert.ok(await go(near[0])<near[0].r);await act('#tideWorkshopAct');
  const first=await read(),raw=first.run.samples[0],calculated=await page.evaluate(r=>__weatherQA.auditReading(r),raw);
  check(label+' native action captures genuine sampled raw reading only',raw.kind==='raw'&&raw.corrected===null&&raw.observed===calculated.raw&&raw.observed!==calculated.trueValue);
  if(label==='calibrated'){
   await go({x:near[0].x,y:base.y-22});assert.ok(await go(base)<base.r);await act('#tideWorkshopAct');
   const reference=await read();check('only the remote standard supplies two distinct correction values',reference.run.reference.corrections.length===2&&reference.run.reference.corrections[0]!==reference.run.reference.corrections[1]&&reference.run.samples.length===1);
   await go({x:near[0].x,y:base.y-22});await go(near[0]);await act('#tideWorkshopAct');
   const verified=await read(),r=verified.run.samples.at(-1),expected=await page.evaluate(v=>__weatherQA.auditReading(v),r);
   check('fresh northern calibration equals the actual local reference model',r.referenceTick===reference.run.reference.tick&&r.tick>raw.tick&&r.corrected===expected.trueValue&&r.observed===expected.raw);
  }
  await go({x:near[0].x,y:near[1].y+80});assert.ok(await go(near[1])<near[1].r);
  if(label==='calibrated')await act('#tideRefineAct');await act('#tideWorkshopAct');
  const both=await read(),latest=both.run.samples.at(-1);
  check(label+' southern sample distinct; raw choice never creates an automatic calibration',latest.id===1&&latest.kind===(label==='calibrated'?'calibrated':'raw')&&both.run.samples.filter(s=>s.kind==='calibrated').length===(label==='calibrated'?2:0));
  await go({x:near[0].x,y:near[1].y+80});await go(exit);await act('#tideWorkshopAct');
  const done=await read(),r=done.report?.weatherLink;check(label+' safe actual return with independent honest result',r?.outcome===(label==='calibrated'?'calibrated':'uncalibrated')&&done.report.result===(label==='calibrated'?'won':'interrupted'));
  await act('#exitTraining');const restored=await read();check(label+' no state carried back or network writes',restored.main===initial.main&&restored.saved===initial.saved&&!writes.length&&!errors.length);
  rows.push({label,r});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-weather-link-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
