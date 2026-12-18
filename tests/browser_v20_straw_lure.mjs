import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__lureQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.strawLure,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['diverted',1280,800],['same-angle',390,844]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__lureQA.start());const initial=await page.evaluate(()=>__lureQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__lureQA.read()),wait=n=>page.evaluate(t=>__lureQA.advance(t),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__lureQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startStrawLure');await act('#confirmAccept');await page.waitForFunction(()=>__lureQA.read().run);
  const start=await read(),{pads,exits,origin}=start.run;
  check(label+' true enemy types and enabled drawn shape',start.actors.map(a=>a.trait).join()==='charger,sniper'&&await page.evaluate(()=>__lureQA.paint()));
  await go(pads[0]);await act('#tideWorkshopAct');const placed=await read();
  check(label+' unique placement uses actual world position with no false lock',placed.run.placed.k===0&&Math.hypot(placed.run.placed.x-placed.p.x,placed.run.placed.y-placed.p.y)<.001&&!placed.run.lock);
  if(label==='diverted'){await go(pads[1]);await wait(100);}
  else await wait(150);
  const after=await read();
  check(label+' real sniper follows the player and never treats straw as a target',after.run.ineligible.length>0&&after.run.ineligible[0].id===start.run.shooterId&&after.run.ineligible[0].trait==='sniper'&&after.run.ineligible[0].target==='player');
  if(label==='diverted'){
   const native=after.actors.find(a=>a.id===start.run.actor);
   check('actual directional lock differs from player aim and produces a real launch and trajectory '+JSON.stringify({phase:after.run.phase,run:after.run}),after.run.phase==='safe'&&after.run.lock.turn>=.30&&after.run.launched.tick>after.run.lock.tick&&after.run.maxAlong>=44&&Math.abs(native.mvx-after.run.lock.direction.x)<1e-8&&Math.abs(native.mvy-after.run.lock.direction.y)<1e-8);
   check('arming alone does not fake crossing or yield a reward',!after.report);
   await go(exits[0]);await act('#tideWorkshopAct');
  }else{
   check('same original angle never pretends to have been diverted',after.run.lock===null&&after.run.launched===null&&after.run.maxAlong===0);
   await wait(67);await go(origin);await act('#tideWorkshopAct');
  }
  const done=await read();
  check(label+' result requires reaching the right safety location',done.report?.strawLure.outcome===(label==='diverted'?'diverted':'not-diverted')&&done.report.result===(label==='diverted'?'won':'interrupted'));
  await act('#exitTraining');const restored=await read();check(label+' clean intact role and save',restored.main===initial.main&&restored.saved===initial.saved&&!errors.length&&!writes.length);
  rows.push({label,proof:done.report.strawLure});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-straw-lure-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
