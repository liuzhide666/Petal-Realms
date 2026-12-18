import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');
const files=['public-craft.js','neutral-survey.js','timed-salvage.js','custom-range.js','tide-samples.js','supply-stops.js','weather-link.js','counterpick.js','hot-slot.js','tether-escape.js','gearless-scout.js'];
const probe=`window.__lazyQA={
 start(){game.user='lazy-fixture';game.guest=false;const s=baseSave();s.p.level=35;initGame(s);game.time=37;saveGame();showModal('pause');},
 lookup(){return {q:game.trial?.type??null,mode:modal,stock:game.bags,role:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_lazy-fixture')};}
};`;
const source=fs.readFileSync(root+'/index.html','utf8'),html=source.replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
let failNext=false;const hits=new Map(),writes=[];
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');if(!['GET','HEAD'].includes(req.method)){writes.push(req.method+':'+url.pathname);res.writeHead(405);res.end();return}
 const key=path.basename(url.pathname),f=path.join(root,key);
 if(files.includes(key))hits.set(key,(hits.get(key)||0)+1);
 if(key==='public-craft.js'&&failNext){failNext=false;res.writeHead(503);res.end('Temporarily unavailable');return}
 if(url.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}
 if(url.pathname==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);return}
 if(!fs.existsSync(f)){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp'})[path.extname(f)]||'application/octet-stream');
 res.end(fs.readFileSync(f));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['desktop',1280,800],['touch',390,844]]){
  hits.clear();failNext=false;
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port);
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__lazyQA.lookup());
  await act('#welcomeContinue');await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  check(label+' cold load includes no deferred studios',hits.size===0&&await page.evaluate(()=>typeof PetalPublicCraft==='undefined'));
  await page.evaluate(()=>__lazyQA.start());const initial=await read();
  await act('#trainingFromPause');await act('#startPublicCraft');await act('#confirmCancel');await page.waitForFunction(()=>!document.querySelector('#confirmDialog').open);
  check(label+' cancelling does not fetch or change the save',hits.size===0&&(await read()).mode==='trials'&&(await read()).saved===initial.saved);
  failNext=true;await act('#startPublicCraft');await act('#confirmAccept');await page.waitForFunction(()=>document.querySelector('#toast').innerText.includes('可以重新选择后重试'));
  const failed=await read();check(label+' real HTTP failure has a clear retry with no partial run',hits.get('public-craft.js')===1&&failed.q===null&&failed.mode==='trials'&&failed.saved===initial.saved&&failed.role===initial.role);
  await act('#startPublicCraft');await act('#confirmAccept');await page.waitForFunction(()=>__lazyQA.lookup().q==='publicCraft');
  const entered=await read();
  check(label+' second request actually starts the isolated mode without extra asset fetches',entered.stock['leaf@0']===18&&hits.size===1&&hits.get('public-craft.js')===2);
  await act('#pauseBtn');await act('#exitTraining');
  await act('#trainingFromPause');await act('#startPublicCraft');await act('#confirmAccept');await page.waitForFunction(()=>__lazyQA.lookup().q==='publicCraft');
  check(label+' same tab reuses the verified executable with no further fetch',hits.get('public-craft.js')===2);
  await act('#pauseBtn');await act('#exitTraining');
  const restored=await read();check(label+' role, save, network writes and script errors untouched',restored.saved===initial.saved&&restored.role===initial.role&&!errors.length&&!writes.length);
  rows.push({label,deferredRawBytes:files.reduce((n,key)=>n+fs.statSync(path.join(root,key)).size,0),module:files[0],requests:Object.fromEntries(hits)});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.mkdirSync(out,{recursive:true});fs.writeFileSync(out+'/v20-training-loader-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
