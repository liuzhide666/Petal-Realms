import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__sampleQA={
 start(){game.user='sample-fixture';game.guest=false;const s=baseSave();s.p.level=61;s.settings.movement='keyboard';s.slots=Array.from({length:10},()=>({t:'stinger',r:3}));s.backupSlots=s.slots.map(v=>({...v}));initGame(s);game.time=37;saveGame();showModal('pause');},
 read(){const t=game.trial,p=game.p;return{run:t?.lab?.sample,wave:t?.wave,phase:t?.phase,report:t?.report,kills:p.kills,p:{x:p.x,y:p.y},bag:game.bags,
 live:t?game.mapData[game.zone].living.filter(m=>!m.dead).length:0,main:t?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_sample-fixture')};},
 move(o){
  const p=game.p,rocks=game.mapData[game.zone].rocks,lane=E.traceRoute(rocks,{width:W,height:H},[{x:p.x,y:p.y},{x:o.x,y:o.y}],p.r)[0];
  if(!lane)return null;joy.id=-31;
  for(const pt of lane.slice(1))for(let i=0;i<1500;i++){const x=pt.x-p.x,y=pt.y-p.y,d=Math.hypot(x,y);if(d<7||game.paused||game.dead)break;joy.dx=x/d;joy.dy=y/d;update(1/60);}
  joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-o.x,p.y-o.y);
 },
 wait(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true);},
 strikeAll(){let n=0;for(const m of [...game.mapData[game.zone].living])if(!m.dead&&damageMob(m,1e6,m.x,m.y,true,'physical')>0)n++;syncHud(true);return n;},
 front(){const p=game.p;return {x:cx-180,y:cy};},
 fatal(){damagePlayer(1e7,'隔离致死反例','physical');syncHud(true);},
 paint(){render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['clear',1280,800],['guard',390,844],['fatal',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__sampleQA.start());const initial=await page.evaluate(()=>__sampleQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__sampleQA.read()),wait=n=>page.evaluate(t=>__sampleQA.wait(t),n),go=o=>page.evaluate(p=>__sampleQA.move(p),o);
  await act('#trainingFromPause');
  await page.locator('#trialLevel').fill('1');await page.locator('#trialRank').selectOption('0');await page.locator('#labSeed').fill('7965066');
  await page.locator('#labTier').selectOption(label==='clear'?'surge':'calm');
  await page.locator('#labIntent').selectOption('face');
  check(label+' dedicated facing menu cannot promise a sample',await page.locator('#labSampleMode').isDisabled()&&await page.locator('#labSampleHelp').isVisible());
  await page.locator('#labIntent').selectOption(label==='clear'?'clear':'guard');
  await page.locator('#labSampleMode').check();await act('#startLab');await act('#confirmAccept');await page.waitForFunction(()=>__sampleQA.read().run);
  const start=await read();
  check(label+' opt-in real field marker gated until an eligible complete branch',start.run.phase==='waves'&&start.run.waves.length===0&&!(await page.locator('#tideWorkshopAct').isVisible()));
  const safe=await page.evaluate(()=>__sampleQA.front());await go(safe);
  for(let wave=1;wave<=3;wave++){
   await wait(190);
   const opened=await read();assert.equal(opened.phase,'combat');assert.equal(opened.wave,wave);assert.ok(opened.live>0);
   if(label==='clear'||label==='guard'&&wave===1){
    const killed=await page.evaluate(()=>__sampleQA.strikeAll());assert.equal(killed,opened.live);await wait(1);
    if(label==='guard')check('real kills at guard do not replace the required continuously held input',(await read()).run.waves.length===0&&(await read()).phase==='combat');
   }
   if(label!=='clear'){
    await page.keyboard.down('Shift');await wait(119);
    check(label+' is not granted early after 119 guard steps '+wave,(await read()).run.waves.length===wave-1);
    await wait(1);await page.keyboard.up('Shift');
   }
  }
  const ready=await read();
  check(label+' actual clearing or uninterrupted guard completed all three waves',ready.run.phase==='collect'&&ready.run.waves.length===3&&ready.run.waves.map(w=>w.total).join()===(label==='clear'?'8,12,16':'4,6,8')&&ready.phase==='sample-handoff'&&ready.run.waves.every(w=>label==='clear'?w.defeated===w.total&&w.remaining===0:w.hold===120)&&await page.evaluate(()=>__sampleQA.paint()));
  check(label+' inventory empty before real pickup and handoff',(ready.bag[ready.run.item+'@1']||0)===0&&!(await page.locator('#tideWorkshopAct').isVisible()));
  const moved=await go(ready.run.field);assert.ok(moved!==null&&moved<ready.run.field.r);await act('#tideWorkshopAct');
  const carried=await read();
  check(label+' carrying is not settlement',carried.run.phase==='return'&&carried.run.carried!==null&&!carried.run.deposited&&(carried.bag[ready.run.item+'@1']||0)===0&&!carried.report);
  if(label==='fatal'){
   await page.evaluate(()=>__sampleQA.fatal());
   const dead=await read();check('native fatal damage does not award deposit',dead.report?.result==='failed'&&dead.report.lab.sample.deposited===null&&!dead.bag[ready.run.item+'@1']);
  }else{
   const m=await go(ready.run.bank);assert.ok(m!==null&&m<ready.run.bank.r);await act('#tideWorkshopAct');
   const bank=await read();check(label+' actual return gives exactly one independent item with readback',bank.report?.outcome==='sample-banked'&&bank.report.lab.sample.deposited.before===0&&bank.report.lab.sample.deposited.after===1&&bank.bag[ready.run.item+'@1']===1);
  }
  const end=await read();await act('#exitTraining');const restored=await read();
  check(label+' main save, phase and bag unchanged by local sample',initial.main===restored.main&&initial.saved===restored.saved&&!errors.length&&!writes.length);
  rows.push({label,proof:end.report.lab.sample});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-tide-samples-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
