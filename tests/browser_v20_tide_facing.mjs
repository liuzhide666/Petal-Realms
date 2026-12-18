import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__facingQA={
 start(){game.user='facing-fixture';game.guest=false;const save=baseSave();save.p.level=18;save.settings.movement='keyboard';initGame(save);game.time=37;saveGame();showModal('pause')},
 state(){const t=game.trial;return {id:t?.runId,phase:t?.phase,face:t?.lab?.facing,wave:t?.wave,hp:game.p.hp,time:game.time,report:t?.report,main:t?null:JSON.stringify(currentSaveSnapshot()),local:localStorage.getItem('petal_realms_save_facing-fixture')}},
 frame(n){for(let i=0;i<n;i++)update(1/60);return this.state()},
 aim(x){joy.id=-1;joy.dx=x;joy.dy=0;this.frame(1);joy.id=null;joy.dx=0;},
 fire(side,guard,evade){
  const p=game.p;
  game.equipped=[];
  touch.def=guard;p.lastHit=-200;p.dashIFrames=evade?2:0;
  game.bullets.push({x:p.x+(p.r+5)*side,y:p.y,vx:-210*side,vy:0,r:8,life:1,color:'#fff',dmg:12,source:'夹具入射 · 实际弹道'});
  const previous=this.frame(1);touch.def=false;p.dashIFrames=0;return previous;
 },
 counter(active){
  const m=game.mapData[game.zone].living.find(m=>!m.dead);
  if(active){touch.atk=true;this.frame(1);}else game.mode='normal';
  damageMob(m,12,m.x,m.y,true);touch.atk=false;
  return this.frame(1);
 },
 retreat(){game.p.x=cx-360;game.p.y=cy;return this.frame(40)},
 draw(){game.camera={x:game.p.x-game.width/game.zoom/2,y:game.p.y-viewHeight()/2};syncHud(true);render()}
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};





const rows=[];
try{
 for(const [label,width,height] of [['desktop',1280,800],['phone',390,844]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__facingQA.start());const orig=await page.evaluate(()=>__facingQA.state());
  const interact=id=>mobile?page.locator(id).tap():page.locator(id).click();
  await interact('#trainingFromPause');await page.locator('#labSeed').fill('520');await page.locator('#labIntent').selectOption('face');await interact('#startLab');await interact('#confirmAccept');
  await page.waitForFunction(()=>__facingQA.state().face?.blocks===0);
  const init=await page.evaluate(()=>__facingQA.frame(172));
  check(label+' new option executes actual ordinary waves',init.phase==='combat'&&init.face.waveBlocks===0);
  await page.evaluate(()=>__facingQA.aim(-1));const side=await page.evaluate(()=>__facingQA.fire(1,true,false));
  check(label+' wrong facing actual hit and no block',side.hp<init.hp&&side.face.misses===1&&side.face.blocks===0&&side.face.dir.x===-1);
  await page.evaluate(()=>__facingQA.aim(1));const evade=await page.evaluate(()=>__facingQA.fire(1,true,true));
  check(label+' flash immunity not a credited guard',Math.abs(evade.hp-side.hp)<.06&&evade.face.blocks===0);
  const one=await page.evaluate(()=>__facingQA.fire(1,true,false));
  check(label+' correct real incoming projectile absorbed',one.face.blocks===1&&one.face.waveBlocks===1&&Math.abs(one.hp-evade.hp)<.06);
  const two=await page.evaluate(()=>__facingQA.fire(1,true,false));
  check(label+' second block opens choice but not a wave skip',two.face.decisionTick!==null&&two.wave===1&&two.face.counters===0&&two.face.events.at(-1).source==='夹具入射 · 实际弹道');
  await page.evaluate(()=>__facingQA.draw());await page.screenshot({path:out+'/v20-facing-'+engine+'-'+label+'.png',animations:'disabled'});
  const idle=await page.evaluate(()=>__facingQA.counter(false));
  check(label+' passive contact cannot count as player commitment',idle.face.counters===0&&idle.wave===1);
  if(mobile){
   await interact('#pauseBtn');await interact('#labRequestRetreat');await interact('#confirmAccept');
   await page.waitForFunction(()=>__facingQA.state().phase==='extraction');await page.evaluate(()=>__facingQA.retreat());
   const done=(await page.evaluate(()=>__facingQA.state())).report;
   check(label+' physical retreat preserved as alternative, not a victory',done.outcome==='withdrawn'&&done.lab.facing.events.some(e=>e.id==='retreat')&&done.lab.facing.counters===0);
  }else{
   const done=await page.evaluate(()=>__facingQA.counter(true));
   check(label+' actual manual counter advances next wave, counts stable',done.wave===2&&done.face.blocks===2&&done.face.counters===1&&done.face.waveBlocks===0);
   await interact('#pauseBtn');
  }
  await interact('#exitTraining');
  const restored=await page.evaluate(()=>__facingQA.state());
  check(label+' main data and save exact and no external writes',restored.main===orig.main&&restored.local===orig.local&&!errors.length&&!writes.length);
  rows.push({label,counter:!mobile,retreated:mobile,engine});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-tide-facing-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
