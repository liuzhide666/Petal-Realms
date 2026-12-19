import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
// Synthetic identity. No network access beyond this process's loopback server.
const probe=`window.boundary={
 init(queued){
 game.user='beacon-A';game.guest=false;
 const s=baseSave();s.version=5;s.p.level=35;initGame(s);game.time=37;
 const events=this.events=[];
 const queue=cfQueue;cfQueue=p=>{events.push({kind:'queue',training:!!game.trial});return queue(p)};
 cfAccount={id:'fixture',username:'beacon-A'};cfLockId=cfAccount.id;cfRevision=1;
 if(queued)saveGame();
 else PetalSaveStore.write(localStorage,'petal_realms_save_beacon-A',JSON.parse(JSON.stringify(currentSaveSnapshot())),validateLocalProgress);
 if(!queued)cfCloudBaseline=JSON.stringify(currentSaveSnapshot());showModal('pause');
 },
 check(){return {events:this.events,training:!!game.trial,pending:!!cfPending,revision:cfRevision,saved:localStorage.getItem('petal_realms_save_beacon-A')}},
 exit(){return exitTraining()},attempt(){return saveGame()}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const rows=[];
const origin='http://127.0.0.1:'+server.address().port;
try{
 for(const queued of [false,true])for(const train of [true,false]){
 const page=await browser.newPage({serviceWorkers:'block'}),writes=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
 const r=route.request(),u=new URL(r.url());
 if(u.origin!==origin)return route.abort();
 if(['GET','HEAD'].includes(r.method()))return route.continue();
 writes.push({path:u.pathname,method:r.method(),same:JSON.stringify(r.postDataJSON()?.payload)===initial.saved});
 return route.fulfill({json:{ok:true,revision:2}});
 });
 let initial;
 await page.goto(origin);await page.locator('#welcomeContinue').click();
 await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
 await page.evaluate(q=>boundary.init(q),queued);
 const read=()=>page.evaluate(()=>boundary.check());
 initial=await read();assert.ok(initial.saved);
 if(train){
 await page.locator('#trainingFromPause').click();await page.locator('#localCoopCode').fill('AA47');for(const id of ['startLocalCoopPair','confirmAccept'])await page.locator('#'+id).click({timeout:4000});
 await page.waitForFunction(()=>boundary.check().training,null,{timeout:6000}).catch(async e=>{console.log(errors,await page.evaluate(()=>document.body.innerText.slice(-350)));throw e});
 assert.equal(await page.evaluate(()=>boundary.attempt()),false);
 }
 await page.waitForTimeout(2200);
 const during=await read();
 if(train)await page.evaluate(()=>boundary.exit());
 await page.waitForTimeout(1800);
 const end=await read();
 const row={queued,train,writes,events:end.events,errors,unchanged:initial.saved===end.saved,revision:end.revision,pending:end.pending};
 console.log(row);rows.push(row);
 assert.deepEqual(errors,[]);assert.ok(row.unchanged&&!end.training&&!end.pending);
 assert.equal(during.training,train);
 assert.equal(end.revision,queued?2:1);
 assert.equal(end.events.length,Number(queued)+Number(train));assert.ok(end.events.every(e=>!e.training));
 assert.deepEqual(writes,queued?[{path:'/api/save',method:'PUT',same:true}]:[]);
 await page.close();
 }
 fs.writeFileSync(path.join(out,'beacon-boundary.json'),JSON.stringify(rows,null,2));
}finally{await browser.close();server.close()}
