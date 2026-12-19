import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__lineQA={
 start(){game.user='line-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.lineSuppression,map=game.mapData[game.zone];return {run:q,time:game.time,report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,actors:map.living.filter(m=>m.lineGuard!=null).map(m=>({id:m.id,hp:m.hp,r:m.r,dead:!!m.dead,x:m.x,y:m.y})),mode:game.mode,skills:game.trial?.activeSkills,damage:game.trial?.damageDealt,drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_line-fixture')}},
 move(x,y,n=650){const p=game.p;joy.id=-31;
   for(let i=0;i<n;i++){const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<6||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}
   joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 untilCross(i){for(let n=0;n<260&&!game.dead&&!game.paused&&game.trial.lineSuppression.mobs[i].crossed===null;n++)update(1/60);syncHud(true);},
 hold(n){keys.add('shift');for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);keys.clear();syncHud(true);},
 push(){const p=game.p,q=game.trial.lineSuppression,m=game.mapData[game.zone].living.find(o=>o.lineGuard===0);m.x=q.line.x-.2;m.y=q.line.y-20;p.x=q.line.x-9;p.y=m.y;keys.add('shift');update(1/60);keys.clear();syncHud(true);},
 paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height,kind] of [['guard',1280,800,'guard'],['ignore',390,844,'guard'],['separate',390,844,'draw'],['touch-push',568,320,'guard'],['double',320,568,'draw']]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__lineQA.start());const initial=await page.evaluate(()=>__lineQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__lineQA.read()),wait=n=>page.evaluate(t=>__lineQA.advance(t),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__lineQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await page.locator('#lineSuppressionChoice').selectOption(kind);await act('#startLineSuppression');await act('#confirmAccept');await page.waitForFunction(()=>__lineQA.read().run);
  const {line,levers}= (await read()).run;
  check(label+' two actual live guard enemies and quality pass',(await read()).actors.length===2&&await page.evaluate(()=>__lineQA.paint()));
  if(label==='guard'){
   await page.evaluate(()=>__lineQA.hold(440));const r=await read();
   check(label+' defend actually holds pressure without a kill or fake cross',r.report?.result==='won'&&r.report.lineSuppression.hold===128&&r.report.lineSuppression.gateMisses===0&&r.actors.every(a=>!a.dead));
   check(label+' guard stance has actual contact pressure',r.report.damageTaken>0&&r.p.hp>0);
  }else if(label==='ignore'){
   await wait(295);const r=await read();
   check(label+' real same squads cross and actual fail when not guarding',r.report?.outcome==='line-missed'&&r.report.lineSuppression.gateMisses>0&&r.report.lineSuppression.mobs.some(m=>m.crossed!==null));
  }else if(label==='touch-push'){
   await page.evaluate(()=>__lineQA.push());const p=await read();
   check(label+' truthful passive body separation crosses but is not voluntary',p.run.trace.some(e=>e.type==='passive-push-ignored'&&e.fromX<line.x&&e.toX>=line.x)&&p.run.pushOnly===1&&p.run.mobs[0].crossed===null&&p.run.gateMisses===0&&!p.report);
   rows.push({label,proof:p.run.trace});
   await act('#pauseBtn');await act('#exitTraining');
  }else{
   check(label+' reach actual first alert point',await go(levers[0])<8);await act('#tideWorkshopAct');
   if(label==='double'){
    await go(levers[1]);await act('#tideWorkshopAct');await go({x:line.x+424,y:line.y+130});await wait(290);
    const r=await read();
    check(label+' bringing both actual guards out together fails isolation '+JSON.stringify(r.run.trace),r.report?.outcome==='line-missed'&&r.report.lineSuppression.trace.some(e=>e.type==='double-pressure')&&r.report.lineSuppression.mobs.every(m=>m.deadAt===null));
   }else{
    await page.evaluate(()=>__lineQA.untilCross(0));
    const north=await read();
    check(label+' first actual crossing does not summon second',north.run.mobs[0].crossed!==null&&north.run.mobs[1].crossed===null&&north.run.mobs[1].woken===null);
    await page.keyboard.press('z');await wait(1);const dead=await read();
    check(label+' original storm kills first actual guard',north.run.mobs[0].deadAt===null&&dead.run.mobs[0].deadAt>=dead.run.mobs[0].crossed&&dead.run.mobs[1].deadAt===null&&dead.skills===north.skills+1&&dead.damage>north.damage);
    await go(levers[1]);await wait(890);await act('#tideWorkshopAct');await page.evaluate(()=>__lineQA.untilCross(1));
    const s=await read();
    check(label+' second is really beyond line after first kill',s.run.mobs[1].crossed>s.run.mobs[0].deadAt&&!s.report);
    await page.keyboard.press('z');await wait(1);const r=await read();
    check(label+' actual two independently timed kills win',r.report?.result==='won'&&r.report.lineSuppression.mobs.every(m=>m.deadAt!==null)&&r.report.lineSuppression.gateMisses===0&&r.drops===0);
   }
  }
  if(label!=='touch-push'){
   const done=await read();rows.push({label,proof:done.report.lineSuppression,damageTaken:done.report.damageTaken});await act('#exitTraining');
  }
  const restored=await read();
  check(label+' exact original role and save, no HTTP writes',initial.main===restored.main&&initial.saved===restored.saved&&!writes.length&&!errors.length);
  await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-line-suppression-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
