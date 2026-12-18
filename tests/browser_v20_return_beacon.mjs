import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__beaconQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.returnBeacon,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['ridge-beacon',1280,800],['gust-then-home',390,844],['early-evacuation',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();
  await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__beaconQA.start());
  const read=()=>page.evaluate(()=>__beaconQA.read()),before=await read(),go=(p,n=650)=>page.evaluate(([x,y,n])=>__beaconQA.move(x,y,n),[p.x,p.y,n]);
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click();
  await act('#trainingFromPause');await act('#startReturnBeacon');await act('#confirmAccept');
  await page.waitForFunction(()=>__beaconQA.read().run?.phase==='outbound');
  const init=await read(),q=init.run;
  const walk=id=>act(id);
  check(label+' one genuine tool and unteleported origin',q.kit===1&&q.signal===null&&init.p.x===q.origin.x&&init.p.y===q.origin.y);
  if(label==='early-evacuation'){
   await walk('#tideWorkshopAct');
   const end=await read();
   check(label+' genuinely withdraws without copying',end.report?.returnBeacon?.result==='aborted'&&end.report.returnBeacon.sample===null);
  }else{
   if(label==='ridge-beacon'){
    await go(q.candidates[1]); const pre=await read();await act('#tideRefineAct');const placed=await read();
    check(label+' deployment preserves position and consumes only kit',placed.run.kit===0&&placed.run.signal?.id===1&&placed.p.x===pre.p.x&&placed.p.y===pre.p.y);
    await go(q.candidates[0]);
    check(label+' second placement unavailable',!(await page.locator('#tideRefineAct').isVisible())&&(await read()).run.signal?.id===1);
   }else{
    let a=await read();const tick=Math.round(a.time*60);
    await page.evaluate(n=>__beaconQA.advance(n),(240-(tick-q.clockStart)%240)%240);
    await go(q.gust);a=await read();
    const delay=(240-(Math.round(a.time*60)-q.clockStart)%240)%240;
    if(delay>0)await page.evaluate(n=>__beaconQA.advance(n),delay);
    await go(q.gust,90); await act('#tideRefineAct');
    const denied=await read();
    check(label+' dangerous real wind and denied deployment preserve tool',denied.run.kit===1&&denied.run.signal===null&&denied.run.rejected.length===1&&denied.run.gustTicks>0&&denied.run.gustDX>0&&denied.run.gustDY<0);
   }
   await go(q.site);await walk('#tideWorkshopAct');
   const copied=await read();
   check(label+' east tracing proves local arrival and does not relocate player',copied.run.phase==='return'&&copied.run.sample!==null&&Math.hypot(copied.p.x-q.site.x,copied.p.y-q.site.y)<=q.site.r&&copied.report==null);
   await go(copied.run.signal||q.origin);await walk('#tideWorkshopAct');
   const end=await read();
   check(label+' settlement at real chosen endpoint',end.report?.returnBeacon?.result===(label==='ridge-beacon'?'signal':'home')&&end.report.returnBeacon.sample!==null);
   rows.push({label,evidence:end.report.returnBeacon});
  }
  await page.locator('#exitTraining').click();
  await page.waitForFunction(()=>__beaconQA.read().main!==null);
  const after=await read();
  check(label+' main character, storage, write and page error unchanged',before.main===after.main&&before.saved===after.saved&&writes.length===0&&errors.length===0);
  await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-return-beacon-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
