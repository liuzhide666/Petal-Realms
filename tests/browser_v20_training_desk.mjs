import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__deskQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.timedSalvage,map=game.mapData[game.zone];return {run:q,time:game.time,paused:game.paused,history:recentTrialReports,mode:modal,report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
 move(x,y,n=650){const p=game.p;joy.id=-31;
   for(let i=0;i<n;i++){const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<6||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}
   joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 fatal(){damagePlayer(1e7,'隔离受击例','physical');syncHud(true);},
 paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['desktop',1280,800],['portrait',390,844],['short',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__deskQA.start());const initial=await page.evaluate(()=>__deskQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__deskQA.read()),go=(o,n=650)=>page.evaluate(([x,y,n])=>__deskQA.move(x,y,n),[o.x,o.y,n]);
  const enter=async id=>{await act('#trainingFromPause');await act(id);await act('#confirmAccept');await page.waitForFunction(()=>!__deskQA.read().paused);};
  const footerFits=()=>page.locator('#exitTraining').evaluate(n=>{const r=n.getBoundingClientRect();return n.closest('#panelFooter')&&r.height>=44&&r.y>=0&&r.bottom<=innerHeight&&r.right<=innerWidth;});
  await enter('#startPublicCraft');await act('#pauseBtn');await act('#publicCraftLeave');
  const first=await read();
  check(label+' true sample seal is distinguished from defeat or withdrawal',first.report?.outcome==='sample-only'&&await page.locator('[data-desk-outcome=recorded]').count()===1&&(await page.locator('#panelTitle').innerText()).includes('已封存')&&(await page.locator('.atlas-result-metrics').innerText()).includes('合规试次')&&await footerFits());
  await act('#exitTraining');const pause=await read();
  check(label+' original role remains paused after one explicit return',pause.paused&&pause.mode==='pause'&&pause.main===initial.main&&pause.saved===initial.saved);
  await enter('[data-trial=surround]');await page.evaluate(()=>{__deskQA.advance(45);__deskQA.fatal();});
  const defeated=await read();
  check(label+' native failure shows actual damage cause in its own style '+JSON.stringify({result:defeated.report?.result,phase:defeated.mode,hp:defeated.p.hp}),defeated.report?.result==='failed'&&await page.locator('[data-desk-outcome=failed]').count()===1&&await footerFits());
  await act('#exitTraining');await enter('#startTimedSalvage');
  const salvage=await read();await go(salvage.run.bags[0]);await act('#tideWorkshopAct');await go(salvage.run.camp);await act('#tideWorkshopAct');await act('#tideWorkshopAct');
  const won=await read();
  check(label+' actual recovery receipt exposes separate duration and a reachable explicit return',won.report?.result==='won'&&(await page.locator('.atlas-result-metrics').innerText()).includes('总用时')&&await footerFits());
  if(engine==='chromium'&&process.env.PETAL_DESK_MEDIA&&(label==='desktop'||label==='short')){fs.mkdirSync(process.env.PETAL_DESK_MEDIA,{recursive:true});await page.screenshot({path:process.env.PETAL_DESK_MEDIA+'/brief-'+label+'.png'});}
  await act('#exitTraining');await act('#recentTrialReports');
  check(label+' actual recent three records remain distinct and newest first',await page.locator('.training-desk-history-card:visible').count()===3&&JSON.stringify(await page.locator('.training-desk-history-card').evaluateAll(xs=>xs.map(x=>x.dataset.deskOutcome)))==='["won","failed","recorded"]');
  await act('[data-desk-filter=recorded]');
  check(label+' filtering leaves one visible record with the original export control',await page.locator('.training-desk-history-card:visible [data-trial-report]').count()===1&&(await page.locator('.training-desk-history-card:visible > strong').innerText()).includes('已封存')&&(await page.locator('#trainingDeskHistoryCount').innerText()).includes('1 / 3'));
  if(engine==='chromium'&&process.env.PETAL_DESK_MEDIA&&label==='portrait')await page.screenshot({path:process.env.PETAL_DESK_MEDIA+'/history-portrait.png'});
  await act('[data-desk-filter=left]');
  check(label+' empty category names status honestly',await page.locator('.training-desk-history-card:visible').count()===0&&(await page.locator('#trainingDeskHistoryCount').innerText()).includes('没有记录'));
  await act('[data-desk-filter=all]');
  check(label+' restoring filter keeps paused state, all records and original role without writes',(await read()).paused&&(await read()).saved===initial.saved&&await page.locator('.training-desk-history-card:visible').count()===3&&!errors.length&&!writes.length);
  rows.push({label,rounds:(await read()).history.map(x=>({outcome:x.outcome,elapsed:x.elapsedTicks,waves:x.cleared}))});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-training-desk-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
