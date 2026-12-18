import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__echoQA={
 calm(){game.mapData[game.zone].living=[];game.nextSpawn=game.nextEventAt=Infinity;},
 start(){game.user='courier-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();this.calm();},
 read(){return {q:game.landmarkEcho,last:game.landmarkEcho.receipts,marks:echoAnchors(),tracking:game.echoTracking,p:{x:game.p.x,y:game.p.y},zone:game.zone,goal:game.navTarget,
 branch:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_courier-fixture'),portals:game.mapData[game.zone].portals.map(p=>({x:p.x,y:p.y,to:p.to,r:p.r}))};},
 move(o){
  const p=game.p,z=game.zone,rocks=game.mapData[z].rocks;
  const lane=E.traceRoute(rocks,{width:W,height:H},[{x:p.x,y:p.y},{x:o.x,y:o.y}],p.r)[0];
  if(!lane)return null;
  joy.id=-31;
  for(const pt of lane.slice(1))for(let i=0;i<2500;i++){const x=pt.x-p.x,y=pt.y-p.y,len=Math.hypot(x,y);if(len<8||game.paused||game.dead||z!==game.zone)break;joy.dx=x/len;joy.dy=y/len;update(1/60);}
  joy.id=null;joy.dx=joy.dy=0;syncHud(true);
  return Math.hypot(p.x-o.x,p.y-o.y);
 },
 where(id){return echoAnchors().find(a=>a.id===id);},
 idle(n){for(let i=0;i<n;i++)update(1/60);syncHud(true);},
 paint(){render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const durable=x=>{const p=JSON.parse(x);delete p.p.hp;if(p.chronicle)delete p.chronicle.lastTick;return JSON.stringify(p)};
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['desktop',1280,800],['touch',390,844]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__echoQA.start());const initial=await page.evaluate(()=>__echoQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__echoQA.read()),wait=n=>page.evaluate(t=>__echoQA.idle(t),n);
  const move=o=>page.evaluate(v=>__echoQA.move(v),o),desk=async()=>{await act('#pauseBtn');await act('[data-panel=fieldJournal]');};
  await desk();
  check(label+' cannot create a reference when physically away from markers',await page.locator('#echoCapture').isDisabled());
  await act('#echoTrack');const tracking=await read();
  check(label+' real map activates original terrain markers with three stable identities',tracking.tracking&&tracking.marks.length===3&&await page.evaluate(()=>__echoQA.paint()));
  const [mark,sibling]=tracking.marks;assert.ok(await move(mark)<55);
  await desk();await act('#echoCapture');
  const captured=await read(),old=captured.q.record;
  await page.waitForFunction(()=>document.querySelector('#landmarkEchoCard img')?.naturalWidth===250);
  check(label+' genuine holder creates an actual 250px game-only image at the physical site',old?.mark===mark.id&&await page.locator('#landmarkEchoCard img').evaluate(im=>im.naturalWidth===250&&im.naturalHeight===142)&&old.picture.length>1000);
  await act('#echoVerify');await act('#echoVerify');
  const verified=await read();check(label+' evidence can be signed once; repeat not a second result',verified.last.length===1&&verified.last[0].action==='verify'&&(await page.locator('#echoStatus').innerText()).includes('已经记录'));
  await act('#panelClose');assert.ok(await move(sibling)<55);await desk();await act('#echoVerify');
  check(label+' nearby alternate anchor may not be called original',(await read()).last.length===1&&(await page.locator('#echoStatus').innerText()).includes('另一个标记'));
  await act('#echoCorrect');const amended=await read();
  check(label+' correction preserves its original immutable subject and picture',amended.last.length===2&&amended.last[1].source.mark===mark.id&&amended.last[1].current.mark===sibling.id&&amended.q.record.picture===old.picture);
  await act('#echoCapture');await page.locator('#echoVersion').selectOption(String(old.id));
  const versions=await read();
  check(label+' new frames do not overwrite kept originals, player can switch back',versions.q.records.length===2&&versions.q.records[0].picture===old.picture&&versions.q.record.id===old.id);
  await act('#panelClose');const before=await read(),portal=before.portals.find(v=>v.to==='ocean');await move(portal);await wait(72);
  await page.waitForFunction(()=>__echoQA.read().zone==='ocean',null,{timeout:3000});await page.evaluate(()=>__echoQA.calm());
  assert.ok(await move(mark)<55);
  await desk();await act('#echoVerify');const rejected=await read();
  check(label+' same true world coordinates on a different live map cannot sign',rejected.zone==='ocean'&&rejected.last.length===2&&(await page.locator('#echoStatus').innerText()).includes('另一张地图'));
  check(label+' no game photo or observations leak into durable role or network',!Object.hasOwn(JSON.parse(rejected.saved),'landmarkEcho')&&!Object.hasOwn(JSON.parse(rejected.branch),'landmarkEcho')&&!writes.length&&!errors.length);
  rows.push({label,source:{id:old.id,label:old.label,zone:old.zone,bytes:old.picture.length},verified:rejected.last});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-landmark-echo-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
