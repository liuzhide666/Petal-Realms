import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__choiceQA={
 start(){game.user='tide-choice-fixture';game.guest=false;initGame(null);game.time=37;saveGame();showModal('pause')},
 live(){return game.mapData.blacktide?.living?.find(x=>!x.dead)},
 look(){const m=this.live();return {type:game.trial?.type,time:game.time,hp:game.p.hp,e:m?.encounter,hit:m?.hp,max:m?.max,run:game.trial?.tideChoice,report:game.trial?.report,local:localStorage.getItem('petal_realms_save_tide-choice-fixture'),main:!game.trial?JSON.stringify(currentSaveSnapshot()):null}},
 step(n){for(let i=0;i<n;i++)update(1/60);syncHud(true);return this.look()},
 targetHit(){const m=this.live();damageMob(m,1e9,m.x,m.y,true);return this.look()},
 stepToPhase(){this.step(170);this.targetHit();this.step(395);const now=this.look();if(!now.e)throw Error('second wave missing');const first=this.targetHit();return first;},
 position(v){
  const m=this.live(),e=m.encounter,p=v==='guard'?game.trial.tideChoice.rows.at(-1).spot:v==='safe'?{x:cx-385,y:cy-245}:e.nodes[v];
  game.p.x=p.x;game.p.y=p.y;game.p.lastHit=-999;game.p.dashIFrames=0;m.arcCast=null;m.specialAt=Infinity;syncHud(true);
 },
 waitAnnounce(){const m=this.live();while(game.time<m.encounter.announceUntil){this.step(1)}m.specialAt=Infinity;return this.look();},
 tide(immune=false){
  const m=this.live(),p=game.p;const c=F.cast('tide',p,W,game.time-3);c.impact=game.time;const full=p.hp;
  m.arcCast=c;m.specialAt=Infinity;p.lastHit=-999;p.dashIFrames=immune?5:0;
  this.step(1);return {loss:p.lastHit===game.time?p.lastDamage.amount:0,netChange:full-p.hp,raw:m.frontier.stats.arcane,phase:m.encounter.phase};
 },
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};





const rows=[];
try{
 for(const [label,width,height,path] of [['desktop',1280,800,'guardFirst'],['phone',390,844,'nodesFirst']]){
  const touch=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__choiceQA.start());const original=await page.evaluate(()=>__choiceQA.look());
  const act=id=>touch?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__choiceQA.look());
  const pos=v=>page.evaluate(v=>__choiceQA.position(v),v);
  const hold=async(v,n)=>{await pos(v);await page.keyboard.down('Shift');const s=await page.evaluate(n=>__choiceQA.step(n),n);await page.keyboard.up('Shift');return s;};
  await act('#trainingFromPause');await page.locator('#blacktideFork').selectOption(path);await act('#startBlacktideFork');await act('#confirmAccept');
  await page.waitForFunction(()=>__choiceQA.look().run?.choice);
  const stop70=await page.evaluate(()=>__choiceQA.stepToPhase());
  check(label+' actual accepted huge hit never skips 70% and creates phase2 protection slot',Math.abs(stop70.hit/stop70.max-.7)<1e-8&&stop70.e.phase===2&&stop70.run.rows[0].spot.r===57);
  await pos('safe');await page.evaluate(()=>__choiceQA.waitAnnounce());
  if(path==='nodesFirst'){
   const denied=await hold('guard',38);
   check(label+' nodes-first cannot arm the guard before a true node',!denied.run.rows[0].first&&denied.run.rows[0].guardAt===null);
   const actual=await hold(0,2);
   check(label+' actual node completion registers before defense',actual.e.nodes[0].done&&actual.run.rows[0].first==='node');
  }
  const prepared=await hold('guard',38);
  check(label+' real held station is armed on the chosen route',prepared.run.rows[0].guardAt!==null&&prepared.run.rows[0].first===(path==='nodesFirst'?'node':'guard'));
  await page.keyboard.down('Shift');const protectedFake=await page.evaluate(()=>__choiceQA.tide(true));
  const ready=await read();check(label+' evade immunity consumes no prepared guard',protectedFake.loss===0&&!ready.run.rows[0].used);
  const hit2=await page.evaluate(()=>__choiceQA.tide());const paid2=await read();await page.keyboard.up('Shift');
  check(label+' actual tidal loss equals recorded one-shot reduction',hit2.loss>0&&paid2.run.rows[0].used.factor===.64&&Math.abs(paid2.run.rows[0].used.loss-hit2.loss)<1e-8&&hit2.loss<hit2.raw);
  if(path==='guardFirst')await hold(0,2);
  const two=await hold(1,2);check(label+' both legacy nodes required for the original open window',two.e.nodes.every(n=>n.done)&&two.e.openUntil>two.time);
  await pos('safe');const stop35=await page.evaluate(()=>__choiceQA.targetHit());
  check(label+' actual accepted huge hit never skips 35%, old ward cannot carry',Math.abs(stop35.hit/stop35.max-.35)<1e-8&&stop35.e.phase===3&&stop35.run.rows.length===2&&!stop35.run.rows[1].used&&stop35.run.rows[0].spot.x!==stop35.run.rows[1].spot.x);
  await page.evaluate(()=>__choiceQA.waitAnnounce());const ready3=await hold('guard',37);
  check(label+' final phase requires its own real hold at other location',ready3.run.rows[1].guardAt!==null&&ready3.run.rows[1].first==='guard');
  await page.keyboard.down('Shift');const hit3=await page.evaluate(()=>__choiceQA.tide());await page.keyboard.up('Shift');
  await pos('safe');await page.evaluate(()=>{__choiceQA.targetHit();__choiceQA.step(6);});const done=await read();
  check(label+' actual kill and both phase receipts with real damage frozen',done.report?.outcome==='won'&&done.report.tideChoice.rows.every(r=>r.used&&r.loss>=r.used.loss)&&Math.abs(done.report.tideChoice.rows[1].used.loss-hit3.loss)<1e-8);
  await act('#exitTraining');const restored=await read();
  check(label+' no permanent progress or external writes',restored.main===original.main&&restored.local===original.local&&!errors.length&&!writes.length);
  rows.push({label,engine,path,firstLoss:hit2,secondLoss:hit3,report:done.report.tideChoice});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-tide-phase-choice-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
