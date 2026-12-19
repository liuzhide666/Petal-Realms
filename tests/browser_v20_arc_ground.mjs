import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__arcQA={
 start(){game.user='arc-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.arcGround,map=game.mapData[game.zone];return {run:q,time:game.time,report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,actors:map.living.filter(m=>m.arcGroundActor!=null).map(m=>({id:m.id,hp:m.hp,x:m.x,y:m.y,role:m.arcGroundActor})),selected:game.equipped[0].t,equip:game.equipped.map(e=>({t:e.t,cd:e.cd})),deck:game.deck,arcHit:game.trial?.damageTaken,drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_arc-fixture')}},
 move(x,y,n=650){const p=game.p;joy.id=-31;
   for(let i=0;i<n;i++){const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<6||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}
   joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 guard(n){keys.add('shift');for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);keys.clear();syncHud(true)},
 placeNear(){const q=game.trial.arcGround,p=game.p,o=q.targets[0];joy.id=-10;keys.add(' ');for(let i=0;i<380&&!game.paused&&!game.dead;i++){const dx=o.x-p.x,dy=o.y-p.y,L=Math.hypot(dx,dy);joy.dx=L>97?dx/L:0;joy.dy=L>97?dy/L:0;update(1/60);}keys.clear();joy.id=null;joy.dx=joy.dy=0;syncHud(true);},
 chain(){const map=game.mapData[game.zone],m=map.living.find(o=>o.arcGroundActor===1);if(!m)throw Error(JSON.stringify(map.living.map(a=>[a.arcGroundActor,a.hp,a.x,a.y])));chainLightning(map,m,83);syncHud(true);},
 lowHP(){game.p.hp=4;},
 paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['ground',1280,800],['duel',390,844],['miss',568,320],['lethal',320,568]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__arcQA.start());const initial=await page.evaluate(()=>__arcQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__arcQA.read()),wait=n=>page.evaluate(t=>__arcQA.advance(t),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__arcQA.move(x,y,n),[p.x,p.y,n]),chain=()=>page.evaluate(()=>__arcQA.chain());
  await act('#trainingFromPause');await act('#startArcGround');await act('#confirmAccept');await page.waitForFunction(()=>__arcQA.read().run);
  const start=await read(),{ground,launch}=start.run;
  check(label+' actual equipped lightning, two receivers and hostile source',start.selected==='lightning'&&start.actors.length===3&&await page.evaluate(()=>__arcQA.paint()));
  await wait(62);
  check(label+' warning lock does not damage or give credit',(await read()).arcHit===0&&!(await read()).run.emission);
  if(label==='ground'){
   await go(ground);
   await page.evaluate(()=>__arcQA.guard(122-Math.round(__arcQA.read().time*60)));
   const grounded=await read();
   check(label+' legal jump intercepted at pad; no real HP change or fake player hit',grounded.run.blocked===1&&grounded.run.realHits===0&&grounded.arcHit===0&&grounded.run.emission.x===ground.x);
   const target=grounded.actors[2];
   await chain();const blocked=await read();
   check(label+' own valid target remains absolutely unharmed during ground delay',blocked.run.events.at(-1).type==='own-stored'&&blocked.actors[2].hp===target.hp&&blocked.run.playerHits===0);
   await go({x:launch.x,y:launch.y+29});const m=await read();await wait(Math.max(1,201-Math.round(m.time*60)));
   await page.evaluate(()=>__arcQA.placeNear());
   const won=await read();
   check(label+' ordinary attack contacts actually activate native chain afterwards '+JSON.stringify({events:won.run.events,actors:won.actors,p:won.p,t:won.time,equip:won.equip}),won.report?.result==='won'&&won.report.arcGround.blocks===1&&won.report.arcGround.own>0&&won.report.arcGround.events.some(e=>e.type==='own-jump'&&e.amount>0));
  }else if(label==='duel'){
   await wait(60);const before=await read();
   await chain();await wait(1);const won=await read();
   check(label+' precise same-tick real hostile and friendly damage in distinct entries',before.arcHit>0&&won.report?.arcGround.dual===1&&won.report.arcGround.events.some(e=>e.type==='actual-enemy-jump'&&e.tick===122&&e.amount>0)&&won.report.arcGround.events.some(e=>e.type==='own-jump'&&e.tick===122&&e.amount>0)&&won.actors[2].hp<before.actors[2].hp);
  }else if(label==='lethal'){
   await wait(59);await page.evaluate(()=>__arcQA.lowHP());await wait(1);const loss=await read();
   check(label+' actual lethal damage part of terminal receipt rather than lost after freeze',loss.report?.result==='failed'&&loss.report.arcGround.hits===1&&loss.report.arcGround.events.some(e=>e.type==='actual-enemy-jump'&&e.amount===4)&&loss.p.hp===0);
  }else{
   await go({x:launch.x,y:launch.y-96});const ahead=await read();await wait(122-Math.round(ahead.time*60));
   const miss=await read();
   check(label+' movement out of the line yields zero and no damage effect or fabricated finish',miss.run.zero>=1&&miss.arcHit===0&&miss.run.realHits===0&&miss.run.blocked===0&&!miss.run.emission&&!miss.report);
   rows.push({label,proof:miss.run.events});
   await act('#pauseBtn');await act('#exitTraining');
  }
  if(label!=='miss'){const done=await read();rows.push({label,proof:done.report.arcGround,damage:done.report.damageTaken});await act('#exitTraining');}
  const restored=await read();
  check(label+' no writes and exact original role & save',initial.main===restored.main&&initial.saved===restored.saved&&!writes.length&&!errors.length);
  await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-arc-ground-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
