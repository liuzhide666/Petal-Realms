import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__rotorQA={
 start(){game.user='rotor-fixture';game.guest=false;const s=baseSave();s.p.level=34;initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.sandRotor,map=game.mapData[game.zone];return {rotor:q,walls:map.rocks.filter(r=>r.rotorWall).length,p:{x:game.p.x,y:game.p.y,r:game.p.r},t:game.time,damage:game.trial?.damageTaken,report:game.trial?.report,drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_rotor-fixture')}},
 move(x,y){const p=game.p,map=game.mapData[game.zone];const lane=E.traceRoute(map.rocks,{width:W,height:H},[{x:p.x,y:p.y},{x,y}],p.r)[0];if(!lane)return -1;
  for(const point of lane.slice(1)){joy.id=-15;for(let i=0;i<650;i++){const dx=point.x-p.x,dy=point.y-p.y,d=Math.hypot(dx,dy);if(d<8||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}if(game.dead||game.paused)break;}
  joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 touchWall(){const q=game.trial.sandRotor,rocks=game.mapData[game.zone].rocks;const a={x:q.wall.x-110,y:q.wall.y,r:game.p.r};for(let i=0;i<11;i++)slideCircle(a,10,0,a.r,rocks);return q.wall.x-a.x;},
 paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height,backwards] of [['desktop',1280,800,false],['phone',390,844,true]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__rotorQA.start());const initial=await page.evaluate(()=>__rotorQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__rotorQA.read()),advance=n=>page.evaluate(t=>__rotorQA.advance(t),n),go=({x,y})=>page.evaluate(([x,y])=>__rotorQA.move(x,y),[x,y]),cta=()=>act('#tideWorkshopAct');
  await act('#trainingFromPause');await act('#startSandRotor');await act('#confirmAccept');await page.waitForFunction(()=>__rotorQA.read().rotor);
  const ready=await read(),{pillars,origin,wall,mark,retreat}=ready.rotor;
  check(label+' initial actual sand-wall collision and low graphics draw',ready.walls===1&&await page.evaluate(()=>__rotorQA.touchWall())>80&&await page.evaluate(()=>__rotorQA.paint()));
  const approach=i=>go({x:pillars[i].x+35,y:pillars[i].y+48});
  if(!backwards){
   await go({x:(origin.x+pillars[0].x)/2,y:origin.y});await advance(49);
   const burned=await read();check(label+' ray drawn into path causes actual accepted HP damage',burned.damage>0&&burned.rotor.events.some(x=>x.type==='ray-hit'&&x.amount>0));
  }
  const first=backwards?1:0;
  let d=await approach(first);check(label+' first real pillar physically approachable',d>=0&&d<=10);await cta();await advance(122);
  let stuck=await read();check(label+' one pillar and elapsed time do not fake open',stuck.rotor.openTick===null&&stuck.walls===1);
  if(backwards){
   await cta();await advance(20);
   check(label+' repeated rotation creates a genuinely wrong third direction',(await read()).rotor.b===2);
  }
  d=await approach(1-first);check(label+' can really reach other orientation control',d>=0&&d<=10);
  await cta();
  if(backwards){
   await advance(122);const wrong=await read();check(label+' even both pillars rotated does not open wrong alignment',wrong.rotor.openTick===null&&wrong.walls===1&&wrong.rotor.a===1&&wrong.rotor.b===2);
   await approach(1);await cta();await advance(20);await cta();
  }
  await advance(12);
  check(label+' aligned warning/heat is not instant destructive write',(await read()).walls===1);
  await advance(112);
  const opened=await read();check(label+' actual wall removal only after heat and fixed beam target',opened.rotor.openTick!==null&&opened.walls===0&&opened.rotor.events.find(x=>x.type==='breach').beam==='wall-ray'&&await page.evaluate(()=>__rotorQA.touchWall())<.001);
  await go({x:wall.x-110,y:wall.y+130});await go({x:wall.x+126,y:wall.y+130});await go(mark);
  check(label+' arriving from behind without corridor does not grant cargo',(await read()).rotor.crossTick===null&&!await page.locator('#tideWorkshopAct').isVisible());
  await go({x:wall.x+124,y:wall.y+130});await go({x:wall.x-101,y:wall.y+130});await go({x:wall.x-95,y:wall.y});
  const cross=await go({x:wall.x+72,y:wall.y});
  check(label+' genuine real-time steps through opened space',cross>=0&&cross<=10&&(await read()).rotor.crossTick!==null);
  await go(mark);await cta();const loaded=await read();
  check(label+' claiming only is not the win',loaded.rotor.claimTick!==null&&!loaded.report);
  const end=await go(retreat);check(label+' return region physically accessible',end>=0&&end<retreat.r);await cta();
  await page.waitForFunction(()=>!!__rotorQA.read().report);const done=await read();
  check(label+' physical return yields isolated report, no item grant',done.report.result==='won'&&done.report.sandRotor.events.at(-1).type==='return'&&done.drops===0);
  await act('#exitTraining');const restored=await read();check(label+' original local role restored exactly',initial.main===restored.main&&initial.saved===restored.saved&&!writes.length&&!errors.length);
  rows.push({label,backwards,proof:done.report.sandRotor});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-sand-rotor-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
