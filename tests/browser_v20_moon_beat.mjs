import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__moonQA={
 startMain(){game.user='moon-mouse-fixture';game.guest=true;initGame(baseSave());},
 start(silent){game.user='moon-fixture';game.guest=false;const s=baseSave();s.p.level=31;s.settings.motion=silent?'reduced':'full';s.settings.combatSound=!silent;initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.moonBeat,map=game.mapData[game.zone];return {moon:q,time:game.time,mode:game.trial?.type,report:game.trial?.report,kills:game.p.kills,drops:game.drops.length,render:{sound:game.settings.combatSound,reduce:motionReduced()},main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_moon-fixture'),targets:map.living.filter(a=>a.moonSide!=null).map(a=>[a.moonSide,a.hp,!!a.dead]),p:{x:game.p.x,y:game.p.y},pointerState:{active:pointer.active,x:pointer.x,y:pointer.y,coarse:matchMedia('(pointer:coarse)').matches,fine:matchMedia('(any-pointer:fine)').matches},hint:$('eventRibbon').textContent}},
 move(x,y){const p=game.p;joy.id=-15;for(let i=0;i<650;i++){const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<8||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y)},
 seek(target,beat,skill=false){const q=game.trial.moonBeat;for(let i=0;i<1002;i++){const t=Math.round(game.time*60);if(PetalMoonBeat.band(q,target,t)===beat&&(!skill||skillRemaining('storm')<=0)){syncHud(true);return t;}if(game.dead||game.paused)break;update(1/60);}return -1;},
 tryHit(ix){const m=game.mapData[game.zone].living.find(m=>m.moonSide===ix&&!m.dead);return damageMob(m,200,m.x,m.y,false,'physical');},
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 paint(){render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,silent,side] of [['standard',false,0],['silent',true,0]]){
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:silent?'reduce':'no-preference'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(v=>__moonQA.start(v),silent);const original=await page.evaluate(()=>__moonQA.read());
  const act=id=>page.locator(id).tap(),read=()=>page.evaluate(()=>__moonQA.read()),go=({x,y})=>page.evaluate(([x,y])=>__moonQA.move(x,y),[x,y]),seek=(i,b,k=false)=>page.evaluate(([i,b,k])=>__moonQA.seek(i,b,k),[i,b,k]);
  await act('#trainingFromPause');await act('#startMoonBeat');await act('#confirmAccept');await page.waitForFunction(()=>__moonQA.read().moon);
  const ready=await read();
  check(label+' true two guard identities with intended visual/audio state',ready.targets.length===2&&ready.render.sound===!silent&&ready.render.reduce===silent&&await page.evaluate(()=>__moonQA.paint()));
  check(label+' unshifted synchronized guard rejects actual damage',await page.evaluate(i=>__moonQA.tryHit(i),side)===0);
  const spot=ready.moon.spots[side];
  check(label+' physically walks to chosen control ring',await go(spot)<8);
  const miss=await seek(side,13);check(label+' wrong beat leaves button not activatable and hint visible',miss>=0&&!await page.locator('#tideWorkshopAct').isVisible()&&/等待|等第二格/.test((await read()).hint));
  const afterMiss=await read(),valid=await seek(side,58);check(label+' actual timing recovers on visual second tick without guessing',valid>miss&&await page.locator('#tideWorkshopAct').isVisible()&&Math.hypot(afterMiss.p.x-spot.x,afterMiss.p.y-spot.y)<12&&!afterMiss.pointerState.active);
  await act('#tideWorkshopAct');const shifted=await read();
  check(label+' real adjustment splits the two phase offsets',shifted.moon.offset[side]===72&&shifted.moon.offset[side^1]===0);
  for(const i of [side,side^1]){
   const body=ready.moon.bodies[i];const walk=await go({x:body.x,y:body.y+161});
   check(label+' ring support position '+i,walk<8);
   check(label+' closed shield still denies damage '+i,await seek(i,15)>=0&&await page.evaluate(j=>__moonQA.tryHit(j),i)===0);
   check(label+' waited to actual clickable counter window '+i,await seek(i,31,true)>=0&&/反击窗口/.test((await read()).hint));
   await page.keyboard.press('z');await page.evaluate(()=>__moonQA.advance(1));
   const state=await read();check(label+' real storm suppresses only open actor '+i,state.moon.down[i]===true&&(i===side?!state.moon.down[i^1]:true));
  }
  const done=await read();check(label+' records two distinct true effects and no reward',done.report?.result==='won'&&done.report.moonBeat.events.filter(x=>x.type==='hit').length===2&&done.kills===2&&done.drops===0);
  await act('#exitTraining');const restored=await read();check(label+' exact account and zero writes',original.main===restored.main&&original.saved===restored.saved&&!errors.length&&!writes.length);
  rows.push({label,silent,proof:done.report.moonBeat});await page.close();
 }
 check('actual same settings-independent gameplay result and beat accounting',JSON.stringify(rows[0].proof)===JSON.stringify(rows[1].proof));
 const desktop=await browser.newPage({viewport:{width:1280,height:800},hasTouch:false,isMobile:false});
 await desktop.goto('http://127.0.0.1:'+server.address().port);await desktop.locator('#welcomeContinue').click();await desktop.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
 await desktop.evaluate(()=>__moonQA.startMain());const start=await desktop.evaluate(()=>__moonQA.read());
 await desktop.mouse.move(847,431);await desktop.evaluate(()=>__moonQA.advance(18));const moved=await desktop.evaluate(()=>__moonQA.read());
 check('real fine-pointer input in a desktop browser still moves the avatar',moved.pointerState.fine&&!moved.pointerState.coarse&&moved.pointerState.active&&moved.p.x>start.p.x+25);
 await desktop.close();

}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-moon-beat-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
