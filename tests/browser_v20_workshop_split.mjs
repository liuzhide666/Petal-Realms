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
 for(const [label,width,height,choice,win] of [['desktop',1280,800,'rope',true],['phone',390,844,'raft',false],['short',568,320,'rope',true]]){
  const mobile=width<600,direct=label==='short';
  const page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(w=>__splitQA.start(w),win);const main=await page.evaluate(()=>__splitQA.state());
  const interact=id=>mobile?page.locator(id).tap():page.locator(id).click();
  const step=()=>interact('#tideWorkshopAct');
  const walk=(x,y,n)=>page.evaluate(([x,y,n])=>__splitQA.move(x,y,n),[x,y,n]);
  await interact('#trainingFromPause');await page.locator('#tideRecipe').selectOption(choice);await interact('#startTideSplit');await interact('#confirmAccept');
  await page.waitForFunction(()=>__splitQA.state().run?.split);
  const before=await page.evaluate(()=>__splitQA.state());
  check(label+' same actual stock offered two genuinely different paths',before.run.stock.fiber===7&&await page.locator('#tideRefineAct').isVisible()&&(await page.locator('#tideWorkshopAct').textContent()).includes('组装'));
  await page.evaluate(()=>__splitQA.draw());
  check(label+' rendering quote consumes no RNG',(await page.evaluate(()=>__splitQA.state())).craft===before.craft);
  if(!direct){
   if(mobile)await interact('#tideRefineAct');else await page.keyboard.press('k');
   const sampled=await page.evaluate(()=>__splitQA.state());
   check(label+' actual deterministic RNG processed once',sampled.craft!==before.craft&&sampled.run.split.attempt.success===win&&sampled.run.stock.fiber===7-sampled.run.split.attempt.spent);
   await page.keyboard.press('k');
   const noMore=await page.evaluate(()=>__splitQA.state());
   check(label+' repeated attempts are refused without using RNG',sampled.craft===noMore.craft&&!(await page.locator('#tideRefineAct').isVisible()));
  }
  await step();
  const built=await page.evaluate(()=>__splitQA.state());
  check(label+' actual recipe consumes ordinary resource or successful braid',built.run.split.usedBraided===(win&&!direct)&&built.run.phase==='divert'&&(!direct||built.craft===before.craft));
  await walk(-235,-130);await step();await walk(-110,130);await step();
  if(choice==='rope'){
   await walk(-95,194);
   const crossed=await walk(117,194,120);
   check(label+' wider route only for successful braided rope',crossed.side===(direct?-1:1));
   if(direct){await walk(-95,130);await walk(117,130);}else await walk(117,130);
  }else{
   await walk(-110,130,120);
   const raft=await page.evaluate(()=>__splitQA.state());
   check(label+' failed braid keeps the old real settle countdown',Math.abs(raft.run.readyAt-raft.time-1.25)<.001&&raft.run.phase==='settle');
   await walk(117,130);
  }
  await step();await walk(315,130);await step();
  await walk(-165,130);await walk(-340,0);await step();
  await page.waitForFunction(()=>__splitQA.state().report?.result==='won');
  const done=(await page.evaluate(()=>__splitQA.state())).report;
  check(label+' actual roundtrip proof distinguishes direct, successful and failed',done.workshop.split.usedBraided===(win&&!direct)&&done.workshop.split.attempt?.success===(direct?undefined:win)&&done.workshop.steps.length===6);
  await interact('#exitTraining');
  const end=await page.evaluate(()=>__splitQA.state());
  check(label+' both inventories and saves remain isolated',end.main===main.main&&end.saved===main.saved&&!writes.length&&!errors.length);
  rows.push({label,engine,proof:done.workshop.split});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-workshop-split-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
