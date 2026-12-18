import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__campQA={
 start(){game.user='camp-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.campWarning,map=game.mapData[game.zone];return {run:q,time:game.time,report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,actor:map.living.find(r=>r.warningActor)?.id??null,drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_camp-fixture')}},
 move(x,y,n=650){const p=game.p;joy.id=-31;
   for(let i=0;i<n;i++){const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<6||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}
   joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 wall(){const q=game.trial.campWarning,m=game.mapData[game.zone];m.rocks.push({x:(q.post.x+q.source.x)/2,y:(q.post.y+q.source.y)/2,r:42,kind:1,a:0});indexRocks(m.rocks);},
 paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height,kind] of [['hostile',1280,800,'hostile'],['wind',390,844,'wind'],['unknown',568,320,'hostile'],['hidden',320,568,'hostile']]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__campQA.start());const initial=await page.evaluate(()=>__campQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__campQA.read()),wait=n=>page.evaluate(t=>__campQA.advance(t),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__campQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await page.locator('#campWarningChoice').selectOption(kind);await act('#startCampWarning');await act('#confirmAccept');await page.waitForFunction(()=>__campQA.read().run);
  const {camp,caller}= (await read()).run;
  check(label+' true place initially, no confirmed threat or revealed enemy',await page.evaluate(()=>__campQA.paint())&&(await read()).actor===null&&(await read()).run.confidence==='未确认');
  check(label+' go to actual confirmation/choice point',await go(camp)<8);
  if(label==='unknown'){
   await act('#tideRefineAct');await wait(60);
   const early=await read();check(label+' genuine scout moved back, no fabricated cause',[early.run.confidence,early.run.cause,early.run.stamp,early.actor].join('|')==='未确认|未知||'&&early.run.phase==='home'&&Math.hypot(early.run.caller.x-caller.x,early.run.caller.y-caller.y)>20);
  }else{
   if(label==='hidden')await page.evaluate(()=>__campQA.wall());
   await act('#tideWorkshopAct');await wait(60);
   const outward=await read();
   check(label+' actual moving scout does not get instant confirmation',outward.run.phase==='out'&&outward.run.observed<84&&outward.run.confidence==='未确认'&&Math.hypot(outward.run.caller.x-caller.x,outward.run.caller.y-caller.y)>50);
   await wait(260);
   const seen=await read();
   if(label==='hidden'){
    check(label+' visible enemy object behind a real wall still provides zero sighting evidence',seen.actor!==null&&seen.run.observed===0&&seen.run.confidence==='未确认'&&seen.run.phase==='out');
    await go(seen.run.caller);await act('#tideRefineAct');await go(camp);await wait(120);
   }else {
    check(label+' distinguish actual enemy or actual ambient bell with verified observation',seen.run.confidence==='已确认'&&seen.run.observed>=84&&seen.run.phase==='home'&&seen.run.trace.some(e=>e.type==='confirmed'&&e.source===(kind==='wind'?'loose-bell':seen.actor))&&(kind==='wind'?seen.actor===null:seen.actor!==null));
   }
  }
  const ready=await read();check(label+' not finished even when scout back until player acknowledgement',ready.run.phase==='home'&&ready.run.end===null&&!ready.report);
  await act('#tideWorkshopAct');const end=await read();
  const proof=end.report?.campWarning;
  check(label+' terminal receipt is explicit and no permanent reward',proof?.end!==null&&end.drops===0&&(label==='unknown'||label==='hidden'?end.report.outcome==='withdrawn'&&proof.cause==='未知'&&proof.confidence==='未确认':end.report.result==='won'&&proof.cause===(kind==='wind'?'风击松动的标铃':'生物已现身')));
  await act('#exitTraining');const restored=await read();
  check(label+' exact role and save; no HTTP writes',initial.main===restored.main&&initial.saved===restored.saved&&!writes.length&&!errors.length);
  rows.push({label,proof});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-camp-warning-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
