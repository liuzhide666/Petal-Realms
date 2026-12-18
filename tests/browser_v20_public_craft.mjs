import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__craftQA={
 start(){game.user='craft-fixture';game.guest=false;const s=baseSave();s.p.level=35;initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){return {q:game.trial?.publicCraft,report:game.trial?.report,bags:game.bags,
 rolls:game.random.snapshot().counts.craft,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_craft-fixture')} }
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['desktop',1280,800],['touch',390,844]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__craftQA.start());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__craftQA.read());
  const initial=await read();
  const start=async()=>{await act('#trainingFromPause');await act('#startPublicCraft');await act('#confirmAccept');await page.waitForFunction(()=>__craftQA.read().q);await act('#pauseBtn');await act('#publicCraftOpen');};
  await start();
  const sample=await read();
  check(label+' uses real crafting with isolated stock',sample.bags['leaf@0']===18&&sample.bags['rose@0']===10&&(await page.locator('#publicCraftNotice').innerText()).includes('不可领取'));
  await act('[data-craft="leaf@0"]');await act('#batchCraft');await act('#confirmCancel');await page.waitForFunction(()=>!document.querySelector('#batchCraft').disabled);
  const cancelled=await read();
  check(label+' cancelled batch unchanged',JSON.stringify(sample.bags)===JSON.stringify(cancelled.bags)&&sample.rolls===cancelled.rolls&&cancelled.q.ledger.length===0);
  await act('#doCraft');await page.waitForFunction(()=>__craftQA.read().q.ledger.length===1&&!document.querySelector('#batchCraft').disabled);
  await act('#batchCraft');await act('#confirmAccept');await page.waitForFunction(()=>__craftQA.read().q.ledger.length===2);
  await act('[data-craft="rose@0"]');await act('#allCraft');await act('#confirmAccept');await page.waitForFunction(()=>__craftQA.read().q.ledger.length===3);
  const after=await read();
  check(label+' single, batch and all settled from native paid rolls',after.q.ledger.map(e=>e.mode).join()==='single,batch,all'&&after.q.ledger[0].attempts===1&&after.q.ledger[1].attempts<=5&&after.rolls>cancelled.rolls);
  check(label+' real successful and unsuccessful attempts reconcile with stack change',after.q.ledger.every(e=>e.spent===e.input-e.stock&&e.success===e.output-e.produced)&&after.q.ledger.some(e=>e.fail>0)&&after.q.ledger.some(e=>e.success>0));
  check(label+' no task, saving or claim shortcuts',!(await page.locator('#craftQuestReceipt').count())&&after.saved===initial.saved);
  await act('#panelClose');await act('#publicCraftLeave');
  const end=await read(),proof=end.report?.publicCraft;
  check(label+' frozen receipt explicitly discards samples',proof?.discarded&&proof.success+proof.failed===proof.attempts&&proof.ledger.length===3&&end.report.outcome==='sample-only');
  await act('#exitTraining');
  const restored=await read();
  check(label+' original save and live state exactly restored',initial.main===restored.main&&initial.saved===restored.saved&&!writes.length&&!errors.length);
  await start();await act('#panelClose');await act('#exitTraining');
  const restoredAgain=await read();
  check(label+' direct exit cannot carry samples either',restoredAgain.main===initial.main&&restoredAgain.saved===initial.saved&&!errors.length&&!writes.length);
  rows.push({label,proof});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-public-craft-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
