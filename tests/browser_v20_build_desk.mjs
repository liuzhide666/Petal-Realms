import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__buildQA={
 start(){game.user='build-fixture';game.guest=false;const s=baseSave();s.p.level=30;s.version=5;initGame(s);game.bags={'stinger@4':5,'rose@4':5,'leaf@3':6};},
 open(){saveGame();showModal('workshop')},
 retag(delta){game.bags['basic@0']=(game.bags['basic@0']||0)+delta;if(!game.bags['basic@0'])delete game.bags['basic@0'];},
 read(){return {slots:game.slots.map(x=>inventoryKey(x.t,x.r)),back:game.backupSlots.map(x=>inventoryKey(x.t,x.r)),bag:game.bags,scope:modal,plan:buildWorkshopPlan(),disk:localStorage.getItem('petal_realms_save_build-fixture')}}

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
  await page.evaluate(()=>{__buildQA.start();__buildQA.open()});const read=()=>page.evaluate(()=>__buildQA.read()),act=id=>mobile?page.locator(id).tap():page.locator(id).click(),before=await read();
  check(label+' responsive header renders explicitly as preview',await page.locator('.build-desk-head').isVisible()&&await page.locator('.build-desk').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await act('[data-policy=attack]');
  const selected=await read(), snapshot=async()=>page.locator('.workshop-slot').evaluateAll(rows=>rows.map(e=>[e.dataset.original,e.dataset.proposed]));
  check(label+' per-slot current/proposed matches real model',JSON.stringify(await snapshot())===JSON.stringify(before.slots.map((x,i)=>[x,selected.plan.slots[i]])));
  const needed=k=>(before.bag[k]||0)!==(selected.plan.bag[k]||0);
  const diff=[...new Set([...Object.keys(before.bag),...Object.keys(selected.plan.bag)])].filter(needed).sort();
  await act('#buildInventoryPreview summary');
  check(label+' inventory preview exact and read-only',JSON.stringify(await page.locator('[data-inventory-diff]').evaluateAll(e=>e.map(o=>o.dataset.inventoryDiff)))===JSON.stringify(diff)&&selected.disk===before.disk);
  await act('#applyWorkshop');await page.evaluate(()=>{window.__workshopClosed=false;document.querySelector('#confirmDialog').addEventListener('close',()=>window.__workshopClosed=true,{once:true})});
  await act('#confirmCancel');await page.waitForFunction(()=>window.__workshopClosed);
  check(label+' cancel preserves original persisted state',(await read()).disk===before.disk);
  await act('#applyWorkshop');await page.evaluate(()=>__buildQA.retag(1));await act('#confirmAccept');
  await page.waitForFunction(()=>document.querySelector('#toast')?.textContent.includes('已变化'));
  check(label+' stale plan cannot overwrite intervening editing',(await read()).disk===before.disk&&(await read()).bag['basic@0']===(before.bag['basic@0']||0)+1);
  await page.evaluate(()=>{__buildQA.retag(-1);__buildQA.open()});
  await act('#applyWorkshop');await act('#confirmAccept');await page.waitForFunction(expected=>JSON.stringify(__buildQA.read().slots)===JSON.stringify(expected),selected.plan.slots);
  const end=await read();
  check(label+' accepted exact plan and backup preserved',JSON.stringify(end.slots)===JSON.stringify(selected.plan.slots)&&JSON.stringify(end.back)===JSON.stringify(before.back)&&JSON.stringify(end.bag)===JSON.stringify(selected.plan.bag));
  check(label+' saved actual state, disabled no-change and no external write',end.disk!==before.disk&&await page.locator('#applyWorkshop').isDisabled()&&!errors.length&&!writes.length);
  await act('#workshopSkills');check(label+' skills link routes to actual panel',(await read()).scope==='skills');
  rows.push({label,slots:end.slots,diff});await page.close();

 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-build-desk-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
