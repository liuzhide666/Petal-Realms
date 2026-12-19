import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__hotQA={
 start(){game.user='hot-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.hotSlot,map=game.mapData[game.zone];return {run:q,time:game.time,report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,equipped:game.equipped.slice(0,2).map(e=>({t:e.t,cd:e.cd,hp:e.hp})),target:map.living.find(m=>m.hotSlotActor)?.hp,drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_hot-fixture')}},
 move(x,y,n=650){const p=game.p;joy.id=-31;
   for(let i=0;i<n;i++){const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<6||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}
   joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 untilReady(){for(let n=0;n<680&&!game.dead&&!game.paused;n++){const q=game.trial.hotSlot;if(q.peak>=72&&q.slowTicks>0&&game.equipped[0].cd>1.55)break;update(1/60);}syncHud(true);},
 warm(){for(let n=0;n<100&&!game.dead&&!game.paused;n++){const q=game.trial.hotSlot;if(q.heat<71&&q.heat>18&&game.equipped[0].cd>1.55)break;update(1/60);}syncHud(true);},
 paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['retained',1280,800],['reordered',390,844]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__hotQA.start());const initial=await page.evaluate(()=>__hotQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__hotQA.read()),wait=n=>page.evaluate(t=>__hotQA.advance(t),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__hotQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startHotSlot');await act('#confirmAccept');await page.waitForFunction(()=>__hotQA.read().run);
  const begin=await read(),{bench,enemy}=begin.run;
  check(label+' actual two different petals in bench and low profile',begin.equipped[0].t==='stinger'&&begin.equipped[1].t==='frost'&&await page.evaluate(()=>__hotQA.paint()));
  await act(label==='retained'?'#tideWorkshopAct':'#tideRefineAct');const chosen=await read();
  check(label+' real initial choice changes equipped hot slot only on exchange',chosen.run.phase==='combat'&&chosen.equipped[0].t===(label==='retained'?'stinger':'frost')&&chosen.run.exchanged===Number(label!=='retained'));
  await go({x:enemy.x-110,y:enemy.y});await page.evaluate(()=>__hotQA.untilReady());const heated=await read();
  check(label+' native contacts actually warm and strain hot-slot recharge '+JSON.stringify({q:heated.run,e:heated.equipped,target:heated.target}),heated.target<begin.target&&heated.run.hotHits>=2&&heated.run.peak>=72&&heated.run.slowTicks>0&&heated.equipped[0].cd>1.55);
  const beforeCool=await read();await wait(1);const afterCool=await read();
  check(label+' overheat truly changes measured engine step rate',Math.abs(beforeCool.equipped[0].cd-afterCool.equipped[0].cd-.66/60)<1e-6);
  if(label==='retained'){
   await page.evaluate(()=>__hotQA.warm());const rawWarm=await read();await wait(1);const checkedWarm=await read();
   check(label+' warm native recharge actually advances faster after cooling',Math.abs(rawWarm.equipped[0].cd-checkedWarm.equipped[0].cd-1.32/60)<1e-6&&checkedWarm.run.hotTicks>0);
  }
  await go(bench);const before=await read();
  check(label+' can physically reach bench while an actual cooldown remains',before.equipped.some(x=>x.cd>0)&&await page.locator('#tideRefineAct').isVisible());
  await act('#tideRefineAct');const after=await read(),last=after.run.events.at(-1);
  check(label+' swapping whole instances preserves exactly their timers and durability',JSON.stringify(after.equipped)===JSON.stringify(before.equipped.slice().reverse())&&last.type==='slot-exchange'&&last.before.some(x=>x>0)&&JSON.stringify(last.after)===JSON.stringify(last.before.slice().reverse()));
  await act('#tideWorkshopAct');const end=await read();
  check(label+' receipt freezes the actual timing result without granting inventory',end.report?.result==='won'&&end.report.hotSlot.peak>=72&&end.report.hotSlot.slowTicks>0&&end.drops===0);
  await act('#exitTraining');const restored=await read();
  check(label+' original flat slots and save byte-for-byte preserved; no HTTP writes',initial.main===restored.main&&initial.saved===restored.saved&&!writes.length&&!errors.length);
  rows.push({label,proof:{peak:end.report.hotSlot.peak,hot:end.report.hotSlot.hotTicks,slow:end.report.hotSlot.slowTicks,lastSwap:last}});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-hot-slot-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
