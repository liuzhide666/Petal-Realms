import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__supplyQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.supplyStops,map=game.mapData[game.zone];const e=game.equipped[0];return {run:q,usable:e?.hp,cap:e?pets[e.t].hp*rarity[e.r].scale:null,time:game.time,report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['early',1280,800],['late',390,844]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__supplyQA.start());const initial=await page.evaluate(()=>__supplyQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__supplyQA.read()),go=(p,n=650)=>page.evaluate(([x,y,n])=>__supplyQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startSupplyStops');await act('#confirmAccept');await page.waitForFunction(()=>__supplyQA.read().run);
  const started=await read(),{camps,exit}=started.run;const near=(a,b)=>Math.abs(a-b)<1e-6;
  check(label+' one real supply item and a worn native slot',started.run.stock===1&&near(started.usable,.57*started.cap)&&await page.evaluate(()=>__supplyQA.paint()));
  await act(label==='early'?'#tideWorkshopAct':'#tideRefineAct');
  const first=await read();
  check(label+' first station may actually spend or reserve',first.run.ix===1&&first.run.stock===(label==='early'?0:1)&&near(first.usable,started.cap*(label==='early'?.82:.57)));
  await page.keyboard.press('y');
  check(label+' revisiting the same active campsite never reissues supply',(await read()).run.actions.length===1);
  const m2=await go(camps[1]);assert.ok(m2<camps[1].r);const middle=await read();
  check(label+' first hazard reduced actual slot health',middle.run.damage.length===1&&near(first.usable-middle.usable,.19*started.cap));
  await act(label==='early'?'#tideWorkshopAct':'#tideRefineAct');
  const midCalm=await read();check(label+' second camp no automatic refill',midCalm.run.ix===2&&midCalm.run.stock===first.run.stock);
  const m3=await go(camps[2]);assert.ok(m3<camps[2].r);
  const third=await read();check(label+' second hazard is an independently real wear amount',third.run.damage.length===2&&near(midCalm.usable-third.usable,.28*started.cap));
  await act('#tideWorkshopAct');const chosen=await read();
  check(label+' different timing yields different real durability with the same budget',chosen.run.stock===0&&near(chosen.usable,started.cap*(label==='early'?.35:.70))&&chosen.run.actions.filter(e=>e.choice==='use').length===1);
  await go(exit);await act('#tideWorkshopAct');const end=await read();
  check(label+' physically reaches exit and freezes the ledger',end.report?.result==='won'&&end.report.supplyStops.done>0&&end.report.supplyStops.damage.length===2);
  await act('#exitTraining');const restored=await read();
  check(label+' ordinary save, inventory and native slots restored cleanly',initial.main===restored.main&&initial.saved===restored.saved&&!writes.length&&!errors.length);
  rows.push({label,proof:end.report.supplyStops});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-supply-stops-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
