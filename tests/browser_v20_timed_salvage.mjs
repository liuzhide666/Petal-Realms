import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__salvageQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.timedSalvage,map=game.mapData[game.zone];return {run:q,time:game.time,report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},paused:game.paused,r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
 move(x,y,n=650){const p=game.p;joy.id=-31;
   for(let i=0;i<n;i++){const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<6||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}
   joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 pausedAttempt(n){for(let i=0;i<n;i++)update(1/60);syncHud(true);return game.time;},
 paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['saved',1280,800],['overdue',390,844]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:mobile?'reduce':'no-preference'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__salvageQA.start());const initial=await page.evaluate(()=>__salvageQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__salvageQA.read()),wait=n=>page.evaluate(t=>__salvageQA.advance(t),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__salvageQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');
  await page.locator('#trainingShelfQuery').fill('限时 救援');await page.waitForFunction(()=>document.querySelector('#trainingShelfCount').innerText.startsWith('显示 1 /'));
  await act('#startTimedSalvage');await act('#confirmAccept');await page.waitForFunction(()=>__salvageQA.read().run);
  const entry=await read(),{camp,bags}=entry.run;
  check(label+' enters via indexed shelf; real collision world has three independent deadlines',entry.run.tick===0&&bags.map(x=>x.deadline).join()==='174,327,475'&&await page.evaluate(()=>__salvageQA.paint()));
  check(label+' accurate opening message; no unearned completion CTA blocking art',!(await page.locator('#tideWorkshopAct').isVisible())&&!(await page.locator('#toast').innerText()).includes('35%生命'));
  if(!mobile&&engine==='chromium'&&process.env.PETAL_SALVAGE_MEDIA){
   fs.mkdirSync(process.env.PETAL_SALVAGE_MEDIA,{recursive:true});await page.screenshot({path:process.env.PETAL_SALVAGE_MEDIA+'/salvage-canvas.png'});
  }
  const ticks=async target=>{const n=Math.round((await read()).time*60);assert.ok(target>=n,[target,n]);await wait(target-n);};
  await go(bags[0]);await act('#tideWorkshopAct');const carried=await read();
  check(label+' picking is not delivering',carried.run.held==='tonic'&&carried.run.score===0&&carried.run.bags[0].state==='held');
  await act('#pauseBtn');const before=await read();await page.waitForTimeout(300);await page.evaluate(()=>__salvageQA.pausedAttempt(450));
  const after=await read();
  check(label+' pause leaves exact native time and expiry unchanged',before.paused&&after.paused&&after.time===before.time&&JSON.stringify(before.run)===JSON.stringify(after.run));
  await act('#panelClose');await page.waitForFunction(()=>!__salvageQA.read().paused);
  if(label==='saved'){
   await go(camp);await act('#tideWorkshopAct');const delivered=await read();
   check('actual delivery arrived before expiry',delivered.run.bags[0].state==='delivered'&&delivered.run.score===3&&delivered.run.events.at(-1).tick<174);
   await go(bags[1]);await act('#tideWorkshopAct');await go(camp);await act('#tideWorkshopAct');const recorded=await read();
   check('other route and other value actually delivered',recorded.run.score===7&&recorded.run.bags[1].state==='delivered'&&recorded.run.events.at(-1).tick<327);
   await ticks(475);
   const expired=await read();
   check('idle final bag expires on boundary without paying again',expired.run.score===7&&expired.run.bags[2].state==='expired'&&expired.run.events.at(-1).tick===475);
  }else{
   await ticks(173);const fresh=await read();
   await ticks(174);const late=await read();
   check('carried sack genuinely expires, including exact before and at boundary',fresh.run.held==='tonic'&&late.run.held===null&&late.run.bags[0].state==='expired'&&late.run.score===0&&late.run.events.at(-1).tick===174&&!(await page.locator('#tideWorkshopAct').isVisible()));
   await go(camp);
  }
  await act('#tideWorkshopAct');const end=await read(),r=end.report?.timedSalvage;
  check(label+' native score yields correct completed or zero-result withdrawal',r?.score===(label==='saved'?7:0)&&end.report.result===(label==='saved'?'won':'interrupted'));
  if(!mobile&&engine==='chromium'&&process.env.PETAL_SALVAGE_MEDIA)await page.screenshot({path:process.env.PETAL_SALVAGE_MEDIA+'/salvage-result.png'});
  await act('#exitTraining');const restored=await read();
  check(label+' no sample awards, same role and no writes',initial.main===restored.main&&initial.saved===restored.saved&&!writes.length&&!errors.length);
  rows.push({label,r});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-timed-salvage-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
