import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__knotQA={
 start(){game.user='knot-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.currentKnot,map=game.mapData[game.zone];return {run:q,time:game.time,report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp,dashTime:game.p.dashTime,dashCooldown:game.p.dashCooldown},r:game.p.r,pressure:game.trial?.damageTaken,walls:map.rocks.filter(r=>r.counterTideWeir).length,drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_knot-fixture')}},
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
 for(const [label,width,height,kind,timer] of [['long',1280,800,'head',103],['short-calm',390,844,'tail',0],['short-burst',568,320,'tail',103]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__knotQA.start());const initial=await page.evaluate(()=>__knotQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__knotQA.read()),wait=n=>page.evaluate(t=>__knotQA.advance(t),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__knotQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startCurrentKnot');await act('#confirmAccept');await page.waitForFunction(()=>__knotQA.read().run);
  const {sockets,river,bank}= (await read()).run;
  check(label+' authored real low quality field',await page.evaluate(()=>__knotQA.paint()));
  check(label+' selected socket approached by movement',await go(sockets[kind])<8);
  await act('#tideWorkshopAct');const tied=await read();
  check(label+' displays real setup before pulling',tied.run.phase==='armed'&&tied.run.choice===kind&&tied.run.rope.web===sockets[kind].meters);
  const lip={x:river.minX-15,y:sockets[kind].y};
  async function start(at){const now=Math.round((await read()).time*60);await wait((at+156-now%156)%156);await act('#tideWorkshopAct');if(label==='long'){await page.keyboard.press('q');const active=await read();check(label+' actual Q is ignored during pull',active.run.phase==='pull'&&active.p.dashTime===0&&active.p.dashCooldown===0);}await wait(81);return read();}
  check(label+' actual entry at river edge',await go(lip)<8);
  let done=await start(timer);
  if(label==='short-burst'){
   check(label+' same route on live surge breaks rope and cannot cross',done.run.snaps===1&&done.p.x<bank&&done.run.finish===null&&!done.report);
   await go({x:river.minX-85,y:sockets.tail.y});check(label+' walk back and re-tie same cheap route',await go(sockets.tail)<8);
   await act('#tideWorkshopAct');await go(lip);
   done=await start(0);
  }
  const q=done.report?.currentKnot;
  check(label+' actual bank crossing and real consumption',q?.phase==='done'&&q.finish!==null&&q.trace.at(-1).type==='land'&&q.spent>250&&done.p.x>=bank);
  check(label+' no material reward injected',done.drops===0);
  await act('#exitTraining');const restored=await read();
  check(label+' exact original role and save, no HTTP writes',initial.main===restored.main&&initial.saved===restored.saved&&!writes.length&&!errors.length);
  rows.push({label,proof:q});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-current-knot-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
