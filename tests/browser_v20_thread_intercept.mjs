import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__threadQA={
 start(){game.user='thread-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.threadIntercept,map=game.mapData[game.zone];return {run:q,time:game.time,report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,bullets:game.bullets.filter(b=>b.thread).map(b=>({id:b.thread.nonce,x:b.x,y:b.y,dead:!!b.dead,kind:b.thread.role})),hp:game.p.hp,fx:game.skillEffects.length,drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_thread-fixture')}},
 move(x,y,n=650){const p=game.p;joy.id=-31;
   for(let i=0;i<n;i++){const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<6||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}
   joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 until(kind){for(let n=0;n<420&&!game.dead&&!game.paused;n++){const q=game.trial.threadIntercept;if(kind==='miss'?q.failed>0:q.spent)break;update(1/60);}syncHud(true);},
 paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height,startLane] of [['upper',1280,800,0],['lower',390,844,1],['unarmed',568,320,-1]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__threadQA.start());const initial=await page.evaluate(()=>__threadQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__threadQA.read()),wait=n=>page.evaluate(t=>__threadQA.advance(t),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__threadQA.move(x,y,n),[p.x,p.y,n]),until=k=>page.evaluate(i=>__threadQA.until(i),k);
  await act('#trainingFromPause');await act('#startThreadIntercept');await act('#confirmAccept');await page.waitForFunction(()=>__threadQA.read().run);
  const start=await read(),{anchors,lineX}=start.run;
  check(label+' actual low quality drawing and empty launch',await page.evaluate(()=>__threadQA.paint())&&!start.bullets.length&&!start.run.blocked);
  if(startLane>=0){
   const o=anchors[startLane];check(label+' walk to claimed socket naturally',await go(o)<8);
   await act('#tideWorkshopAct');const armed=await read();check(label+' no result before a moving projectile reaches ring',armed.run.installed===startLane&&!armed.run.spent&&!armed.report);
   await go(start.run.start);
  }
  if(startLane!==0){
   await until('miss');const missed=await read();
   check(label+' actual first target reaches line with no claimed intercept',missed.run.failed===1&&!missed.run.spent&&!missed.report&&missed.bullets.some(e=>e.kind==='marked'&&e.x>=lineX&&!e.dead));
   if(startLane===-1){
    rows.push({label,proof:missed.run.trace});await act('#pauseBtn');await act('#exitTraining');
   }
  }
  if(startLane>=0){
   await until('block');const block=await read();
   check(label+' actual target nonce removed once and older same-lane decoy remains live',block.run.spent&&!block.report&&block.run.blocked.lane===startLane&&block.run.trace.filter(e=>e.type==='unrelated-passed'&&e.shot===startLane+':nearby').length===1&&block.bullets.some(b=>b.kind==='nearby'&&b.id.startsWith(startLane+':')&&b.x>lineX&&!b.dead)&&!block.bullets.some(b=>b.id===block.run.blocked.shot&&!b.dead));
   await wait(18);const won=await read();
   check(label+' frozen once only after real passage window',won.report?.result==='won'&&won.report.threadIntercept.events.filter(e=>e.type==='real-intercept').length===1&&won.report.threadIntercept.done===won.report.threadIntercept.intercept.tick+18&&won.drops===0);
   rows.push({label,proof:won.report.threadIntercept});await act('#exitTraining');
  }
  const restored=await read();check(label+' exact mainline and save bytes, no HTTP writes',initial.main===restored.main&&initial.saved===restored.saved&&!writes.length&&!errors.length);
  await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-thread-intercept-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
