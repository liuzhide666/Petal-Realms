import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__orbitQA={
 start(){game.user='orbit-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.orbitRiposte,map=game.mapData[game.zone];return {run:q,time:game.time,report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,direction:game.p.orbitDirection,angle:game.p.angle,actors:map.living.filter(m=>m.orbitRiposteActor).map(m=>({hp:m.hp,x:m.x,y:m.y})),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_orbit-fixture')}},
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
 for(const [label,width,height] of [['desktop',1280,800],['wrong',390,844],['touch',568,320],['side',320,568]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__orbitQA.start());const initial=await page.evaluate(()=>__orbitQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__orbitQA.read()),wait=n=>page.evaluate(t=>__orbitQA.advance(t),n);
  await act('#trainingFromPause');await act('#startOrbitRiposte');await act('#confirmAccept');await page.waitForFunction(()=>__orbitQA.read().run);
  const first=await read();
  check(label+' actual stationary practice target and true normal rotation',first.actors.length===1&&first.direction===1&&await page.evaluate(()=>__orbitQA.paint()));
  if(label==='side'){
   await page.evaluate(()=>{const q=__orbitQA.read().run;__orbitQA.move(q.launch.x,q.launch.y-98);});
   const step=await read();await wait(72-Math.round(step.time*60));
   const harm=await read();
   check(label+' true side sweep hurts inside visible corridor at real tick',harm.run.sideAt===72&&harm.run.sideLoss>0&&harm.p.hp<first.p.hp&&!harm.report);
   rows.push({label,proof:harm.run.events});
   await act('#pauseBtn');await act('#exitTraining');
  }else if(label==='wrong'){
   await wait(188);const no=await read();
   check(label+' true same target loses health under wrong direction, but no counter',no.actors[0].hp<first.actors[0].hp&&no.run.ordinary>0&&no.run.events.some(e=>e.type==='ordinary'&&e.reason==='direction')&&no.run.used===null&&!no.report);
   rows.push({label,damage:first.actors[0].hp-no.actors[0].hp,proof:no.run.events});
   await act('#pauseBtn');await act('#exitTraining');
  }else{
   await wait(64);const pre=await read();
   if(mobile){if(!await page.locator('#orbitBtn').isVisible())await act('#toolsMenuBtn');await act('#orbitBtn');}
   else await page.keyboard.press('h');
   const changed=await read();check(label+' actual H or dedicated touch button reverses, no click-only credit',changed.direction===-1&&changed.run.observed.tick===64&&changed.run.used===null&&!changed.report);
   await wait(10);
   const counter=await read();check(label+' actual orbit angles reverse without altering damage profile',counter.angle<pre.angle);
   await wait(110);const done=await read(),r=done.report?.orbitRiposte;
   check(label+' native first-slot overlap gives real timed hit '+JSON.stringify({time:done.time,events:done.run.events.slice(-12),p:done.p,actors:done.actors}),r?.used?.slot===1&&r.used.dir===-1&&r.used.tick>=82&&r.used.tick<=191&&r.used.amount>0&&done.actors[0].hp<first.actors[0].hp);
   check(label+' one result and chip not made a reward or kill',done.report.result==='won'&&r.events.filter(x=>x.type==='side-counter').length===1&&done.drops===0&&done.actors.length===1);
   rows.push({label,damage:first.actors[0].hp-done.actors[0].hp,proof:r});
   await act('#exitTraining');
  }
  const restored=await read();check(label+' exact mainline and save bytes, no HTTP writes',initial.main===restored.main&&initial.saved===restored.saved&&!writes.length&&!errors.length);
  await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-orbit-riposte-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
