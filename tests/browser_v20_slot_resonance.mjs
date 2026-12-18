import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__resonanceQA={
 start(){game.user='neighbor-fixture';game.guest=false;const save=baseSave();save.p.level=30;initGame(save,620,'return');game.time=37;saveGame();showModal('pause')},
 state(){return {run:game.trial?.lab?.resonance,slots:game.equipped.map(({t,r,cd,hp})=>({t,r,cd,hp})),source:game.trial?.buildSource,deck:game.deck,last:recentTrialReports[0],saved:localStorage.getItem('petal_realms_save_neighbor-fixture'),main:game.trial?null:JSON.stringify(currentSaveSnapshot())}},
 damageTarget(){for(let i=0;i<36;i++)update(1/60);const map=game.mapData[game.zone],rocks=map.rocks,n=game.trial.lab.resonance.target,e=game.equipped[n];e.hp=.1;map.rocks=[{x:e.x,y:e.y,r:25}];update(1/60);map.rocks=rocks;syncHud(true);return e.hp===0&&e.cd>0;},
 waitForNextLayout(){const {source,target}=game.trial.lab.resonance;game.equipped[source].cd=game.equipped[target].cd=.013;game.equipped[source].hp=game.equipped[target].hp=0;update(1/60);wearPetal(game.equipped[target],game.equipped[target].hp);syncHud(true);},
 pause(){showModal('pause')},
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};





const rows=[];
try{
 for(const [label,width,height,layout] of [['desktop',1280,800,'adjacent'],['phone',390,844,'adjacent'],['short',568,320,'separated']]){
  const mobile=width<600,joined=layout==='adjacent';
  const page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__resonanceQA.start());const main=await page.evaluate(()=>__resonanceQA.state());
  const interact=id=>mobile?page.locator(id).tap():page.locator(id).click();
  await interact('#trainingFromPause');await page.locator('#labCharge').selectOption(layout);
  await page.locator('#labSeed').fill('520');await interact('#startLab');await interact('#confirmAccept');
  await page.waitForFunction(()=>__resonanceQA.state().run);
  const before=await page.evaluate(()=>__resonanceQA.state()),run=before.run;
  check(label+' actual selected slots',run.source===1&&run.target===(joined?2:4)&&before.slots[run.source].t==='lightning'&&before.slots[run.target].t==='stinger'&&before.source==='tide-slot-'+layout);
  check(label+' not enabled before target break',await page.locator('#slotChargeAct').isDisabled());
  check(label+' actual moving petal breaks on rock',await page.evaluate(()=>__resonanceQA.damageTarget()));const broken=await page.evaluate(()=>__resonanceQA.state());
  const box=await page.locator('#slotChargeAct').boundingBox();
  check(label+' HUD reflects actual physical contact requirement and fits',box.height>=44&&box.y>=0&&box.y+box.height<=height&&await page.locator('#slotChargeAct').isEnabled()===joined);
  if(joined){if(mobile)await interact('#slotChargeAct');else await page.keyboard.press('u');}
  else{await page.keyboard.press('u');check(label+' separated slot explains why', (await page.locator('#slotChargeState').textContent()).includes('相邻槽'));}
  const hit=await page.evaluate(()=>__resonanceQA.state());
  check(label+' actual target-only adjustment and actual emission cost',joined?Math.abs(broken.slots[run.target].cd-hit.slots[run.target].cd-1.5)<1e-9&&hit.slots[run.source].hp===0&&hit.slots[run.source].cd>0&&hit.slots[3].cd===broken.slots[3].cd:JSON.stringify(hit.slots)===JSON.stringify(broken.slots)&&!hit.run.event);
  await page.keyboard.press('r');await page.evaluate(()=>__resonanceQA.waitForNextLayout());
  await page.keyboard.press('u');const again=await page.evaluate(()=>__resonanceQA.state());
  check(label+' actual deck swap cannot duplicate charge',again.deck!==before.deck&&JSON.stringify(again.run.event)===JSON.stringify(hit.run.event));
  await page.evaluate(()=>__resonanceQA.pause());await interact('#exitTraining');
  const end=await page.evaluate(()=>__resonanceQA.state());
  check(label+' exact restored persistent role and history provenance',end.main===main.main&&end.saved===main.saved&&!writes.length&&!errors.length&&end.last.lab.resonance.layout===layout&&JSON.stringify(end.last.lab.resonance.event)===JSON.stringify(hit.run.event));
  rows.push({label,engine,layout,event:end.last.lab.resonance.event});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-slot-resonance-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
