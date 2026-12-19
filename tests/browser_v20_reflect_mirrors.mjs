import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__mirrorQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.reflectMirrors,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['north-first',1280,800],['south-first',390,844],['early-exit',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__mirrorQA.start());const initial=await page.evaluate(()=>__mirrorQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__mirrorQA.read()),wait=n=>page.evaluate(t=>__mirrorQA.advance(t),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__mirrorQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startReflectMirrors');await act('#confirmAccept');await page.waitForFunction(()=>__mirrorQA.read().run);
  const {run:{camp,mirror}}=await read();
  await go(mirror);
  if(label==='south-first')await act('#tideRefineAct');
  await act('#tideWorkshopAct');const a=await read();
  check(label+' launch is actual entity, not immediately marked',a.run.phase==='flying'&&a.run.shot.x===a.run.source.x&&!a.run.shot.reflectedAt&&a.run.counts.every(x=>x===0));
  await wait(30);const flying=await read();
  check(label+' real travel before mirror remains horizontal and provides no stamp',flying.run.shot.x>flying.run.source.x&&!flying.run.shot.reflectedAt&&flying.run.counts.every(x=>x===0));
  await wait(72);const reflected=await read(),first=label==='south-first'?1:0;
  check(label+' native tick motion reflects and hits exactly the selected mechanism',reflected.run.counts[first]===1&&reflected.run.counts[1-first]===0&&reflected.run.events.find(x=>x.type==='switch').tick>reflected.run.events.find(x=>x.type==='redirect').tick);
  if(label==='early-exit'){await go(camp);await act('#tideRefineAct');}
  else{
   await act('#tideWorkshopAct');await wait(104);
   check(label+' repeated same mechanism earns no second stamp',(await read()).run.counts[1-first]===0&&(await read()).run.events.at(-1).type==='repeat');
   await act('#tideRefineAct');await act('#tideWorkshopAct');await wait(104);
   const both=await read();
   check(label+' both actual traces required, harmless object not damaged',both.run.phase==='return'&&both.run.counts.every(x=>x===1)&&both.run.events.some(x=>x.type==='passed-harmless'&&x.damage===0)&&!both.report);
   await go(camp);await act('#tideWorkshopAct');
  }
  const end=await read(),proof=end.report?.reflectMirrors;
  check(label+' rule produces one authentic result after camp',proof?.outcome===(label==='early-exit'?'withdrawn':'both')&&end.report.result===(label==='early-exit'?'interrupted':'won'));
  await act('#exitTraining');const restored=await read();
  check(label+' main save stays unchanged and no outside writes',restored.main===initial.main&&restored.saved===initial.saved&&!errors.length&&!writes.length);
  rows.push({label,proof});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-reflect-mirrors-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
