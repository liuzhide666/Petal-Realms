import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__soundQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';s.settings.combatSound=true;initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.soundMarkers,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['audio',1280,800],['grayscale',390,844],['globalMute',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__soundQA.start());const initial=await page.evaluate(()=>__soundQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__soundQA.read()),wait=n=>page.evaluate(t=>__soundQA.advance(t),n),go=p=>page.evaluate(([x,y])=>__soundQA.move(x,y),[p.x,p.y]);
  await act('#trainingFromPause');await act('#startSoundMarkers');await act('#confirmAccept');await page.waitForFunction(()=>__soundQA.read().run);
  const {run:{camp,guesses,answer}}=await read();
  if(label==='grayscale')await page.addStyleTag({content:'html {filter:grayscale(1)}'});
  if(label==='globalMute')await page.evaluate(()=>{PetalTide.prefs.silent=true;});
  if(label!=='grayscale')await act('#tideWorkshopAct');
  await act('#tideRefineAct');const signal=(await read()).run.beacons[0];
  check(label+' real position produces both text cues with or without audio',signal.pulses>=1&&signal.pulses<=9&&signal.direction&&await page.locator('#eventRibbon').textContent().then(s=>s.includes(signal.direction)&&s.includes(signal.range)));
  check(label+' audio only emits when chosen and permitted '+JSON.stringify(signal),signal.audio===(label==='audio'));
  check(label+' repeat cue is gated and has not auto-completed',!await page.locator('#tideRefineAct').isVisible()&&!(await read()).report);
  await go(guesses[0]);await act('#tideWorkshopAct');check(label+' wrong marker remains unresolved',(await read()).run.misses===1);
  await wait(55);await go(guesses[answer]);await act('#tideRefineAct');await act('#tideWorkshopAct');
  check(label+' physical correct marker still requires returning to camp',(await read()).run.phase==='return'&&!(await read()).report);
  await go(camp);await act('#tideWorkshopAct');
  const done=await read(),r=done.report?.soundMarkers;check(label+' actual chosen marker then camp, no simulated main reward',r?.done>r?.accepted&&r.beacons.length===2&&r.misses===1);
  if(label==='globalMute')await page.evaluate(()=>{PetalTide.prefs.silent=false;});
  await act('#exitTraining');const restored=await read();check(label+' main save unchanged',restored.main===initial.main&&restored.saved===initial.saved&&!errors.length&&!writes.length);
  rows.push({label,proof:r});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-sound-markers-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
