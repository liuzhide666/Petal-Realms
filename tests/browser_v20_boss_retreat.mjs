import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__exitQA={
 start(){game.user='exit-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.bossRetreat,map=game.mapData[game.zone];return {run:q,time:game.time,mode:game.trial?.type,report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},walls:map.rocks.filter(r=>r.retreatCover).length,drops:game.drops.length,guardAlive:map.living.some(m=>m.retreatBoss&&!m.dead),main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_exit-fixture')}},
 move(x,y){const p=game.p,map=game.mapData[game.zone];const lane=E.traceRoute(map.rocks,{width:W,height:H},[{x:p.x,y:p.y},{x,y}],p.r)[0];if(!lane)return -1;
  for(const point of lane.slice(1)){joy.id=-15;for(let i=0;i<650;i++){const dx=point.x-p.x,dy=point.y-p.y,d=Math.hypot(dx,dy);if(d<8||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}if(game.dead||game.paused)break;}
  joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 place(x,y){const p=game.p;joy.id=-21;
  for(let i=0;i<25;i++){const dx=x-p.x,dy=y-p.y;if(Math.hypot(dx,dy)<.01)break;joy.dx=dx/(movementSpeed(p)/60);joy.dy=dy/(movementSpeed(p)/60);update(1/60);}
  joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 crossFatal(){const p=game.p;p.hp=6;p.lastHit=game.time-.323;joy.id=-22;joy.dx=-1;joy.dy=0;update(1/60);joy.id=null;joy.dx=0;syncHud(true);},
 paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height,choice] of [['rail',1280,800,'rail'],['cover',390,844,'cover'],['fatal',568,320,'rail']]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__exitQA.start());const initial=await page.evaluate(()=>__exitQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__exitQA.read()),advance=n=>page.evaluate(t=>__exitQA.advance(t),n),go=({x,y})=>page.evaluate(([x,y])=>__exitQA.move(x,y),[x,y]);
  await act('#trainingFromPause');await page.locator('#retreatGateChoice').selectOption(choice);await act('#startBossRetreat');await act('#confirmAccept');await page.waitForFunction(()=>__exitQA.read().run);
  const ready=await read(),{gate,muster,out:goal}=ready.run;
  check(label+' live boss model, two true cover obstacles and authored low draw',ready.guardAlive&&ready.walls===2&&await page.evaluate(()=>__exitQA.paint()));
  if(label==='rail'){
   await act('#pauseBtn');await advance(170);const paused=await read();
   check(label+' pause alone freezes time and creates no exit',paused.time===ready.time&&paused.run.armedAt===null&&paused.run.finish===null&&!paused.report);
   await act('#resumeTraining');await advance(1);
  }
  check(label+' real pre-warning action is visible',await page.locator('#tideWorkshopAct').isVisible());await act('#tideWorkshopAct');
  const armed=await read();check(label+' armed before attack, but not completion',armed.run.armedAt!==null&&armed.run.armedAt<202&&!armed.report);
  if(label==='fatal'){
   await go({x:gate.x+21,y:gate.y});
   check(label+' align just inside the exit plane with real stick steps',await page.evaluate(([x,y])=>__exitQA.place(x,y),[gate.x+2,gate.y])<.02);
   const aligned=await read();await advance(201-Math.round(aligned.time*60));
   const p=await read();await page.evaluate(()=>__exitQA.crossFatal());
   await page.waitForFunction(()=>!!__exitQA.read().report);
   const f=await read();check(label+' actual geometric crossing and lethal pulse coincide at tick 202',p.p.x>gate.x&&f.p.x<gate.x&&Math.round(f.time*60)===202&&f.report.bossRetreat.attempt?.tick===202);
   check(label+' coincident lethal hit cannot count as exit',f.report.result==='failed'&&f.report.outcome==='defeated'&&f.report.bossRetreat.exitTick===null&&f.report.bossRetreat.taken===6&&f.p.hp===0);
  }else{
   if(choice==='cover'){
    await go({x:muster.x+323,y:muster.y+12});await go({x:muster.x+337,y:gate.y});
    await advance(245);const cover=await read();
    check(label+' actual occlusion protects the longer staging route',cover.run.covered>0&&cover.run.taken===0&&cover.run.finish===null&&cover.p.hp===ready.p.hp);
   }
   const dist=await go(goal),done=await read(),q=done.report?.bossRetreat;
   check(label+' actual outgoing cross, not pause or merely arriving near line',dist>=0&&dist<80&&q&&q.exitTick!==null&&ready.run.dir*(done.p.x-gate.x)>0&&Math.abs(done.p.y-gate.y)<=gate.half);
   check(label+' escaping is not victory; boss remains and no rewards',done.report.result==='interrupted'&&done.report.outcome==='withdrawn'&&done.guardAlive&&done.drops===0&&q.events.at(-1).type==='crossed');
  }
  const done=await read();await act('#exitTraining');const restored=await read();
  check(label+' exact original role and save, no HTTP writes',initial.main===restored.main&&initial.saved===restored.saved&&!writes.length&&!errors.length);
  rows.push({label,proof:done.report.bossRetreat});await page.close();
 }
 check('covered route really walks substantially farther',rows[1].proof.travel>=1.5*rows[0].proof.travel);
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-boss-retreat-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
