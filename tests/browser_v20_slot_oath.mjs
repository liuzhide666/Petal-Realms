import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__oathQA={
 start(ok){game.user='oath-fixture';game.guest=false;const save=baseSave();save.p.level=10;
 save.slots=Array.from({length:10},()=>({t:'basic',r:0}));save.backupSlots=save.slots.map((o,i)=>i===0&&!ok?{t:'leaf',r:1}:i===1?{t:'cactus',r:0}:{...o});
 initGame(save);game.time=37;saveGame();showModal('pause')},
 state(){return {run:game.trial?.lab?.pledge,deck:game.deck,last:recentTrialReports[0],slot:game.slots[0],
 saved:localStorage.getItem('petal_realms_save_oath-fixture'),main:game.trial?null:JSON.stringify(currentSaveSnapshot())}},
 wave(){for(let i=0;i<400&&game.trial.phase==='warning';i++)update(1/60);return game.trial.phase},
 hitTargets(){
  const t=game.trial,p=game.p,map=game.mapData[game.zone];game.p.dashIFrames=50;
  const active=game.equipped[0];
  for(let i=0;i<152&&t.lab.pledge.hits.length<3;i++){
   if(i%16===0){const tx=active.x||p.x+88,ty=active.y||p.y;map.living.push({id:++mobUid,t:'bee',x:tx,y:ty,r:18,level:1,hp:400,max:400,dmg:.1,speed:0,vx:0,vy:0,a:0,facing:0,turn:1,shoot:10,specialAt:Infinity,hit:0,windup:0,poison:0,poisonTime:0,calmed:0,stunUntil:0});}
   update(1/60);
  }
  render();syncHud(true);return {progress:t.lab.pledge.hits.length,damage:t.damageDealt};
 },
 pause(){showModal('pause')},
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};





const rows=[];
try{
 for(const [label,width,height,allowed] of [['desktop',1280,800,false],['phone',390,844,true]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(ok=>__oathQA.start(ok),allowed);const main=await page.evaluate(()=>__oathQA.state());
  const interact=id=>mobile?page.locator(id).tap():page.locator(id).click();
  await interact('#trainingFromPause');await page.locator('#labOath').selectOption('1');await page.locator('#labSeed').fill('520');await interact('#startLab');await interact('#confirmAccept');await page.waitForFunction(()=>__oathQA.state().run);
  const start=await page.evaluate(()=>__oathQA.state());
  check(label+' real locked petal marked including accessibility',start.run.at===0&&start.run.t===start.slot.t&&(await page.locator('#slot0').getAttribute('aria-label')).includes('誓约锁定'));
  if(mobile){await interact('#toolsMenuBtn');await interact('#deckBtn');}else await page.keyboard.press('r');
  const swapped=await page.evaluate(()=>__oathQA.state());
  check(label+' actual swap accepts same identity and rejects differing rank/type',swapped.deck===(allowed?1:0)&&swapped.slot.t===start.slot.t&&swapped.slot.r===start.slot.r&&swapped.run.allowed===(allowed?1:0)&&swapped.run.blocked===(allowed?0:1));
  check(label+' true first wave underway',await page.evaluate(()=>__oathQA.wave())==='combat');
  const paid=await page.evaluate(()=>__oathQA.hitTargets());
  check(label+' hits achieved by regular simulation and HUD confirms no fabricated grant',paid.progress===3&&paid.damage>0&&(await page.locator('#eventRibbon').textContent()).includes('誓约 3/3'));
  await page.evaluate(()=>__oathQA.pause());
  check(label+' paused actual obligation visible',(await page.locator('#trialOathNotice').textContent()).includes('3/3'));
  await interact('#exitTraining');
  const after=await page.evaluate(()=>__oathQA.state());
  check(label+' original data unchanged and truthful return history',after.saved===main.saved&&after.main===main.main&&after.last.lab.pledge.fulfilled&&after.last.lab.pledge.hits.length===3&&!errors.length&&!writes.length);
  rows.push({label,engine,oath:after.last.lab.pledge});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-slot-oath-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
