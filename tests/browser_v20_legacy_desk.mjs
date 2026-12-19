import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__legacyQA={
 start(){game.user='case-legacy';game.guest=false;const s=baseSave();s.p.level=19;s.version=5;localStorage.setItem('petal_realms_save_case-legacy',JSON.stringify(s));openLegacyProgress(s);},
 replacement(){const s=baseSave();s.p.level=27;s.version=5;return {kind:'petal-realms-local-save',format:1,payload:s}},
 read(){return {level:game.p.level,cloud:Boolean(cfAccount),state:modal,disk:localStorage.getItem('petal_realms_save_case-legacy'),undo:localStorage.getItem('petal_realms_before_import_case-legacy')}}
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
  await page.evaluate(()=>__legacyQA.start());const read=()=>page.evaluate(()=>__legacyQA.read()),before=await read(),act=id=>mobile?page.locator(id).tap():page.locator(id).click();
  check(label+' honest retired migration and no fake undo',await page.locator('#restoreLocalSave').isDisabled()&&(await page.locator('.legacy-desk').textContent()).includes('直接迁移接口已停用')&&await page.locator('.legacy-desk').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  const downloading=page.waitForEvent('download');await act('#exportLocalSave');const d=await downloading,x=JSON.parse(fs.readFileSync(await d.path(),'utf8'));
  check(label+' actual exported payload and no credential',x.kind==='petal-realms-local-save'&&x.payload.p.level===19&&!Object.hasOwn(x,'password')&&(await read()).disk===before.disk);
  const input=page.locator('#importLocalSave');
  await input.setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"invalid":true}')});
  await page.waitForTimeout(120);
  check(label+' malformed local file is not installed',await page.locator('#confirmDialog').isHidden()&&(await read()).disk===before.disk);
  const data=JSON.stringify(await page.evaluate(()=>__legacyQA.replacement()));
  await input.setInputFiles({name:'replacement.json',mimeType:'application/json',buffer:Buffer.from(data)});
  await page.evaluate(()=>{window.__didClose=false;document.querySelector('#confirmDialog').addEventListener('close',()=>window.__didClose=true,{once:true})});
  await act('#confirmCancel');await page.waitForFunction(()=>window.__didClose);check(label+' cancelling valid import keeps the same snapshot',(await read()).disk===before.disk);
  await page.locator('#confirmDialog').waitFor({state:'hidden'});await input.setInputFiles({name:'replacement.json',mimeType:'application/json',buffer:Buffer.from(data)});
  await act('#confirmAccept');await page.waitForFunction(()=>__legacyQA.read().level===27);
  const installed=await read();check(label+' real local restore retains valid undo and does not go online',installed.undo===before.disk&&installed.cloud===false&&await page.locator('#restoreLocalSave').isEnabled());
  await act('#restoreLocalSave');await act('#confirmAccept');await page.waitForFunction(()=>__legacyQA.read().level===19);
  const end=await read();check(label+' confirmed undo restores original progress and sends no cloud/API writes',JSON.parse(end.disk).p.level===19&&end.cloud===false&&!writes.length&&!errors.length);
  rows.push({label,exported:x.payload.p.level,installed:installed.level,restored:end.level});await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-legacy-desk-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
