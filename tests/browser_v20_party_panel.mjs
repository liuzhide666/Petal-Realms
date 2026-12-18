import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__partyQA={
 start(){game.guest=true;initGame(null);showModal('party');},
 account(){game.user='fixture-cloud';cloudSession={uid:'local-fixture-user',access:'local-fixture-token',expires:Date.now()+120000};refreshPartyPanel();},
 transport(){window.WebSocket=class {constructor(url){window.__partySocket=this;this.url=url;this.readyState=1;this.sent=[];queueMicrotask(()=>this.onopen?.());}send(s){this.sent.push(JSON.parse(s));}close(){this.readyState=3;this.onclose?.();}};},
 joined(){return window.__partySocket?.sent.some(e=>e.event==='phx_join'&&e.topic.endsWith(':flower-7'));},
 signal(kind,detail){window.__partySocket.onmessage({data:JSON.stringify({topic:'realtime:petal-realms:flower-7',event:kind,payload:detail})});},
 drop(){window.__partySocket.onclose();}, modal(){return modal;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['desk',1280,800],['touch',390,844],['landscape',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>{__partyQA.start();__partyQA.transport();});
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click();
  check(label+' guest cannot join unavailable backend',await page.locator('#partyJoin').isDisabled()&&(await page.locator('#partyRoomReason').textContent()).includes('旧版位置同步'));
  check(label+' accessible offline alternative',await page.locator('#partyLocalPractice').isEnabled());
  await page.evaluate(()=>__partyQA.account());await page.locator('#partyRoomInput').fill('on');
  check(label+' invalid room fails before account/backend activity',await page.locator('#partyJoin').isDisabled());
  await page.locator('#partyRoomInput').fill('flower-7');await act('#partyJoin');await page.waitForFunction(()=>__partyQA.joined());
  check(label+' pending is not falsely connected',(await page.locator('#partyStateBadge').textContent()).includes('正在等待'));
  await page.evaluate(()=>__partyQA.signal('phx_reply',{status:'ok'}));
  check(label+' local protocol receipt updates UI state',(await page.locator('#partyStateBadge').textContent()).includes('连接确认'));
  await page.evaluate(()=>__partyQA.signal('presence_state',{ally:{metas:[{zone:'garden',x:700,y:700,name:'同伴一'}]}}));
  check(label+' real decoded peer view',(await page.locator('#partyPeerList').textContent()).includes('同伴一'));
  await page.evaluate(()=>__partyQA.drop());
  check(label+' disconnect clears stale peer statuses',(await page.locator('#partyStateBadge').textContent()).includes('连接中断')&&!(await page.locator('#partyPeerList').textContent()).includes('同伴一'));
  await act('#partyLeave');await act('#partyLocalPractice');
  check(label+' leave and isolated training actually work',await page.evaluate(()=>__partyQA.modal())==='trials'&&!errors.length&&!writes.length);
  await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-party-room-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
