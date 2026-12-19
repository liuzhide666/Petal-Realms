import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__splitQA={
 start(win){game.user='split-fixture';game.guest=false;initGame(null);game.time=37;saveGame();showModal('pause');
  let seed=1;while((PetalRules.streams(seed).craft()<rarity[0].chance)!==win)seed++;
  const real=crypto.getRandomValues.bind(crypto);
  crypto.getRandomValues=x=>{if(x instanceof Uint32Array&&x.length===1){x[0]=seed;return x;}return real(x);};
 },
 state(){const t=game.trial;const rng=game.random.snapshot();return {run:t?.workshop,report:t?.report,time:game.time,craft:rng.counts.craft,tool:t?.workshop?.tool,
   main:t?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_split-fixture')};},
 move(x,y,max=620){joy.id=-1;const tx=cx+x,ty=cy+y;for(let i=0;i<max;i++){const p=game.p,dx=tx-p.x,dy=ty-p.y,d=Math.hypot(dx,dy);if(d<6||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60)}joy.id=null;joy.dx=joy.dy=0;syncHud(true);return {x:game.p.x-cx,y:game.p.y-cy,side:game.trial?.workshop?.side};},
 draw(){followCamera();render();},
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};





const rows=[];
try{
 for(const [label,width,height,choice] of [['desktop',1280,800,'repair'],['phone',390,844,'salvage']]){
  const mobile=width<600,doneRepair=choice==='repair';
  const page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__splitQA.start(true));const main=await page.evaluate(()=>__splitQA.state());
  const interact=id=>mobile?page.locator(id).tap():page.locator(id).click();const step=()=>interact('#tideWorkshopAct');
  const walk=(x,y,n)=>page.evaluate(([x,y,n])=>__splitQA.move(x,y,n),[x,y,n]);
  await interact('#trainingFromPause');await page.locator('#tideRecipe').selectOption('rope');await interact('#startTideRepair');await interact('#confirmAccept');
  await page.waitForFunction(()=>__splitQA.state().run?.repair);await step();
  await walk(-235,-130);await step();await walk(-110,130);await step();
  const east=await walk(117,130);check(label+' actual outbound crosses before wear',east.side===1);await step();await walk(315,130);await step();
  const worn=await page.evaluate(()=>__splitQA.state());
  check(label+' UI quotes both real choices and does not prematurely spend',worn.run.phase==='repair'&&worn.run.repair.kit===1&&worn.run.repair.integrity==='worn'&&(await page.locator('#tideWorkshopAct').textContent()).includes('42→58')&&(await page.locator('#tideRefineAct').textContent()).includes('1 纤维 + 1 芦苇'));
  if(doneRepair)await Promise.all([page.keyboard.press('y'),page.keyboard.press('y')]);else{await interact('#tideRefineAct');await page.keyboard.press('y');}
  const done=await page.evaluate(()=>__splitQA.state());
  check(label+' exact single action material proof',done.run.repair.choice===choice&&done.run.repair.kit===0&&done.run.steps.filter(x=>['repair','salvage'].includes(x.key)).length===1&&done.run.stock.reeds===2+(doneRepair?0:1)&&done.run.stock.fiber===(doneRepair?0:1)&&done.craft===worn.craft);
  await walk(117,180);const attempted=await walk(-100,180,120);
  check(label+' returning at a real edge is only possible if repaired',attempted.side===(doneRepair?-1:1));
  if(!doneRepair){await walk(117,130);await walk(-112,130);}
  await walk(-340,0);await step();await page.waitForFunction(()=>__splitQA.state().report?.result==='won');
  const result=(await page.evaluate(()=>__splitQA.state())).report.workshop;
  check(label+' receipt records real west return',result.repair.choice===choice&&result.side===-1&&result.steps.at(-1).key==='return');
  await interact('#exitTraining');const restore=await page.evaluate(()=>__splitQA.state());
  check(label+' no writes or runtime errors and no source wallet changes',restore.saved===main.saved&&restore.main===main.main&&!writes.length&&!errors.length);
  rows.push({label,engine,result});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-workshop-repair-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
