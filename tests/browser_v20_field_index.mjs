import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__fieldIndexQA={
 start(){game.user='journal-fixture';game.guest=false;const s=baseSave();s.p.level=30;s.zone='garden';initGame(s);saveGame();showModal('fieldJournal');},
 state(){return {zone:game.zone,main:JSON.stringify(currentSaveSnapshot()),focus:document.activeElement?.id,modal};},
 fixtureReceipt(){game.fieldJournal.latest={id:9,outcome:'completed',mode:'survey',elapsedTicks:120,genuinePicked:0,damage:0,cause:'孤立回执布局夹具'};renderFieldJournal();}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['desktop',1280,800],['portrait',390,844],['landscape',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  const act=x=>mobile?page.locator(x).tap():page.locator(x).click();
  await page.evaluate(()=>__fieldIndexQA.start());const before=await page.evaluate(()=>__fieldIndexQA.state());
  check(label+' no invented receipts for empty journal',await page.locator('#fieldReceiptJump').count()===0);
  await act('#fieldStudiesJump');check(label+' investigation target gets real focus',await page.evaluate(()=>__fieldIndexQA.state().focus)==='fieldStudiesTitle'&&await page.locator('#atlasHuntStart').count()===1);
  await act('#fieldLinksJump');check(label+' action links get real focus',await page.evaluate(()=>__fieldIndexQA.state().focus)==='fieldLinksTitle');
  await page.evaluate(()=>__fieldIndexQA.fixtureReceipt());await act('#fieldReceiptJump');
  check(label+' bound receipt is distinguishable from gameplay completion',await page.evaluate(()=>__fieldIndexQA.state().focus)==='fieldReceipt'&&(await page.locator('#fieldReceipt').textContent()).includes('布局夹具'));
  const after=await page.evaluate(()=>__fieldIndexQA.state());check(label+' navigation only, never changes character/zone or writes',after.zone===before.zone&&after.main===before.main&&!errors.length&&!writes.length);
  const bound=await page.locator('#panelBody').evaluate(e=>({width:e.scrollWidth-e.clientWidth}));check(label+' no horizontal overflow',bound.width<=1);
  rows.push({label,bound});await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-field-index-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
