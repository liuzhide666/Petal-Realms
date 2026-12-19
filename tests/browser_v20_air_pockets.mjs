import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__airQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.airPockets,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['skip-reed',1280,800],['skip-arch',390,844],['exhausted',568,320],['withdraw',844,390]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();
  await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__airQA.start());
  const read=()=>page.evaluate(()=>__airQA.read()),before=await read(),go=(p,n=650)=>page.evaluate(([x,y,n])=>__airQA.move(x,y,n),[p.x,p.y,n]);
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click();
  await act('#trainingFromPause');await act('#startAirPockets');await act('#confirmAccept');await page.waitForFunction(()=>__airQA.read().run?.phase==='ready');
  const start=await read(),q=start.run;
  await go(q.sample,25);const lim=await read();
  check(label+' must launch from the real dry platform with undepleted air',Math.hypot(lim.p.x-q.camp.x,lim.p.y-q.camp.y)<=q.camp.r&&lim.run.air===q.air);
  await act('#tideWorkshopAct');
  const dive=await read();check(label+' actual launch starts oxygen clock',dive.run.phase==='diving'&&dive.run.diveTick!==null);
  if(label==='withdraw'){
   await go(q.pockets[0],11);await go(q.camp);await act('#tideWorkshopAct');const left=await read();
   check(label+' truly returns with positive air and no sample',left.report?.airPockets?.result==='withdrawn'&&left.report.airPockets.remainingAir>0&&left.report.airPockets.sampleTick===null&&left.report.result==='interrupted');
  }else if(label==='exhausted'){
   await go(q.sample);await page.evaluate(()=>__airQA.advance(145));const dead=await read();
   check(label+' unrefilled air actually runs out first',dead.report?.airPockets?.remainingAir===0&&dead.report.airPockets.endTick-dead.report.airPockets.diveTick===q.air&&dead.report.airPockets.sampleTick===null&&dead.report.result==='failed');
  }else{
   await go(q.pockets[0]);await act('#tideWorkshopAct');
   const once=await read();
   check(label+' original bubble gives measured reserve and cannot repeat',once.run.events.length===1&&once.run.events[0].after>once.run.events[0].before&&!once.run.pockets[0].remaining&&!(await page.locator('#tideWorkshopAct').isVisible()));
   if(label==='skip-arch'){await go(q.pockets[1]);await act('#tideWorkshopAct');}
   await go(q.sample);await act('#tideWorkshopAct');
   const bag=await read();check(label+' sample is physically reached and not yet banked',bag.run.sampleTick!==null&&bag.report==null&&Math.hypot(bag.p.x-q.sample.x,bag.p.y-q.sample.y)<=q.sample.r);
   if(label==='skip-reed'){await go(q.pockets[2]);await act('#tideWorkshopAct');}
   await go(q.camp);await act('#tideWorkshopAct');const end=await read(),r=end.report?.airPockets;
   check(label+' physically surfaced with a positive reserve '+JSON.stringify(r),r?.result==='sample'&&r.endTick>r.sampleTick&&r.remainingAir>0&&r.pockets.map(x=>x.id).join(',')===('shell,'+(label==='skip-arch'?'reed':'arch')));
   rows.push({label,receipt:r});
  }
  await act('#exitTraining');await page.waitForFunction(()=>__airQA.read().main!==null);
  const after=await read();
  check(label+' isolated start, return, archive and no background writes',before.main===after.main&&before.saved===after.saved&&!writes.length&&!errors.length);
  await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-air-pockets-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
