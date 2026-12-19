import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__witnessQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 evidence(){const q=game.trial?.witnessCrosscheck,tick=Math.round(game.time*60);return {phase:PetalWitnessCrosscheck.phase(q,tick),tick,anchor:q.tickStart};},
 read(){const q=game.trial?.witnessCrosscheck,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['recover',1280,800],['direct',390,844],['withdraw',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__witnessQA.start());const initial=await page.evaluate(()=>__witnessQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__witnessQA.read()),wait=n=>page.evaluate(t=>__witnessQA.advance(t),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__witnessQA.move(x,y,n),[p.x,p.y,n]),clock=()=>page.evaluate(()=>__witnessQA.evidence());
  await act('#trainingFromPause');await act('#startWitnessCrosscheck');await act('#confirmAccept');await page.waitForFunction(()=>__witnessQA.read().run);
  const {run:{talkers,places,desk}}=await read();
  await go(talkers[0]);await act('#tideWorkshopAct');check(label+' first witness is a true distinct NPC action but no rushed conclusion',!!(await read()).run.notes[0]&&!(await read()).run.notes[1]&&!await page.locator('#tideRefineAct').isVisible());
  await go(talkers[1]);await act('#tideWorkshopAct');check(label+' second witness starts real tide clock',(await clock()).phase==='rise'&&(await read()).run.notes.every(Boolean));
  if(label==='withdraw'){await go(desk);await act('#tideRefineAct');}
  else {
   if(label==='recover'){await go(talkers[0]);await act('#tideRefineAct');await go(places[0]);await act('#tideWorkshopAct');
    check('incorrect testimony check is retained and not a solution',(await read()).run.samples[0]?.correct===false&&!(await read()).run.resolved);await go(talkers[1]);}
   await act('#tideRefineAct');await go(places[1]);let now=await clock();
   if(label==='recover'){
    if(now.phase!=='rise')await wait(241-(now.tick-now.anchor)%240);
    await act('#tideWorkshopAct');
    check('correct place at wrong tide remains recoverable',(await read()).run.samples.at(-1).when==='rise'&&!(await read()).run.resolved);
    now=await clock();
   }
   if(now.phase!=='ebb')await wait(116-(now.tick-now.anchor)%240);
   const checkAt=await clock();assert.equal(checkAt.phase,'ebb');
   await act('#tideWorkshopAct');const proven=await read();
   check(label+' actual location and real tide produce a true witness record only',proven.run.resolved.where===1&&proven.run.resolved.when==='ebb'&&!proven.report&&proven.run.notes[0].claim!==proven.run.notes[1].claim);
   await go(desk);await act('#tideWorkshopAct');
  }
  const end=await read(),proof=end.report?.witnessCrosscheck;
  check(label+' a native receipt retains both accounts and truthful outcome',proof?.outcome===(label==='withdraw'?'withdrawn':'verified')&&proof.notes.every(Boolean)&&(label!=='recover'||proof.mistakes>=2));
  await act('#exitTraining');const restored=await read();
  check(label+' main save unchanged with no page errors or network mutations',restored.main===initial.main&&restored.saved===initial.saved&&!errors.length&&!writes.length);
  rows.push({label,proof});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-witness-crosscheck-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
