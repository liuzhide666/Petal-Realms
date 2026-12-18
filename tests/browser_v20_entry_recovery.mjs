import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');const html=fs.readFileSync(root+'/index.html','utf8');
let responseMode='success';const writes=[];
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(req.method==='POST'&&u.pathname==='/api/auth/recover'){writes.push('POST /api/auth/recover');res.setHeader('Content-Type','application/json');setTimeout(()=>{res.statusCode=403;res.end('{"error":"恢复码不匹配"}');},330);return;}
 if(!['GET','HEAD'].includes(req.method)){writes.push(req.method+' '+u.pathname);res.writeHead(405);res.end();return}
 if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}
 const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}
 const type={'.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.svg':'image/svg+xml'};
 res.setHeader('Content-Type',f?type[path.extname(f)]||'application/octet-stream':'text/html;charset=utf-8');
 if(u.pathname==='/release.json'){const mode=responseMode;setTimeout(()=>{if(mode==='offline'){res.writeHead(503);res.end();return}res.end(fs.readFileSync(f));},550);return}
 res.end(f?fs.readFileSync(f):html);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
const checks=[],rows=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['desktop',1280,800],['portrait',390,844],['landscape',568,320]]){
  responseMode=label==='desktop'?'success':'offline';
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:mobile?'reduce':'no-preference'}),errors=[];
  const prior=writes.length;page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port);
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click();
  await page.waitForFunction(()=>document.querySelector('#welcomeDialog').open&&document.querySelector('#releaseHighlights').getAttribute('aria-busy')==='true');
  const title=await page.title();
  check(label+' visible truthful fetch progress without changing loaded identity',/正在核对/.test(await page.locator('#releaseState').innerText())&&title.includes('2.0.0')&&await page.locator('#gateBootStatus').getAttribute('data-state')==='loading');
  await page.waitForFunction(()=>document.querySelector('#releaseHighlights').getAttribute('aria-busy')==='false');
  const state=await page.locator('#releaseState').innerText();
  check(label+' normal or offline status names actual source',label==='desktop'?state.includes('已获取'):state.includes('显示随版本')&&!state.includes('已获取'));
  check(label+' native modal fits bounds and resident buttons at least44px',await page.locator('#welcomeDialog').evaluate(el=>{const r=el.getBoundingClientRect();return r.x>=0&&r.y>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&[...el.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=44)}));
  await act('#welcomeContinue');await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  const gate=await page.locator('#gate-inner').evaluate(el=>({horizontal:el.scrollWidth-el.clientWidth,targets:[...el.querySelectorAll('#guestBtn,#authName,#authPass,#authSubmit')].map(b=>b.getBoundingClientRect().height),asset:el.querySelector('svg.entrance-terraces')?.getBoundingClientRect().width}));
  check(label+' entry layout usable without horizontal overflow and shows original story art',gate.horizontal<=1&&gate.targets.every(v=>v>=44)&&gate.asset>150);
  if(engine==='chromium'&&process.env.PETAL_ENTRY_MEDIA){fs.mkdirSync(process.env.PETAL_ENTRY_MEDIA,{recursive:true});await page.screenshot({path:process.env.PETAL_ENTRY_MEDIA+'/entry-'+label+'.png'});}
  check(label+' authenticated states stable before input',await page.locator('#gateBootStatus').getAttribute('data-state')==='ready');
  await page.context().setOffline(true);
  await page.waitForFunction(()=>document.querySelector('#gateBootStatus')?.dataset.state==='offline');
  check(label+' offline distinguishes guest from cloud',await page.locator('#gateBootStatus').textContent().then(x=>x.includes('游客')&&x.includes('需联网')));
  await page.context().setOffline(false);
  await page.waitForFunction(()=>document.querySelector('#gateBootStatus')?.dataset.state==='ready');
  await act('#cfRecoverBtn');check(label+' recovery focuses email and identifies steps',await page.locator('#cfRecoverName').evaluate(e=>document.activeElement===e)&&await page.locator('#cfRecoverTitle').isVisible());
  await page.locator('#cfRecoverName').fill('fixture@example.invalid');await page.locator('#cfRecoverCode').fill('a'.repeat(64));
  await page.locator('#cfRecoverPassword').fill('fixture-only-1');await page.locator('#cfRecoverConfirm').fill('fixture-only-2');
  await act('#cfRecoverSubmit');check(label+' mismatch rejected before requesting local API',(await page.locator('#cfRecoverError').textContent()).includes('不一致')&&writes.length===prior);
  await page.locator('#cfRecoverConfirm').fill('fixture-only-1');await act('#cfRecoverSubmit');
  check(label+' in-flight recovery disables repeat and cancel',await page.locator('#cfRecoverSubmit').isDisabled()&&await page.locator('#cfRecoverCancel').isDisabled());
  await page.waitForFunction(()=>document.querySelector('#cfRecoverError')?.textContent.includes('不匹配'));
  check(label+' refused recovery is still editable and local goes once',await page.locator('#cfRecoverSubmit').isEnabled()&&writes.length===prior+1&&writes.at(-1)==='POST /api/auth/recover');
  await act('#cfRecoverCancel');check(label+' cancel returns usable auth and restores focus',await page.locator('#cfRecoverBtn').evaluate(e=>document.activeElement===e)&&await page.locator('#authForm').isVisible());
  await act('#tabRegister');check(label+' register toggles original editable form',await page.locator('#authConfirm').isVisible()&&await page.locator('#authPass').getAttribute('autocomplete')==='new-password');
  await act('#tabLogin');check(label+' switching back unmounts registration-only confirmation',!(await page.locator('#authConfirm').isVisible()));
  await page.locator('#gateNews').focus();
  await page.evaluate(()=>{window.__confirmed=null;window.PetalUI.ask('把这段已核对的示例放入独立试次？不会保存到用户角色。').then(v=>{window.__confirmed=v});});
  await page.locator('#confirmCancel').waitFor();
  check(label+' destructive-default cancel only; native focus isolated',await page.locator('#confirmCancel').evaluate(el=>document.activeElement===el)&&!(await page.locator('#confirmDialog').getAttribute('aria-describedby')===null));
  if(mobile)await act('#confirmCancel');else await page.keyboard.press('Escape');
  await page.waitForFunction(()=>window.__confirmed===false);
  check(label+' cancel restores source focus, authentication untouched',await page.locator('#gateNews').evaluate(el=>document.activeElement===el)&&writes.length===prior+1&&!errors.length);
  await act('#guestBtn');await page.waitForFunction(()=>document.querySelector('#gate').classList.contains('hidden'));
  check(label+' original guest pathway remains playable with no registration or write',writes.length===prior+1&&!errors.length&&await page.locator('#game').isVisible());
  rows.push({label,state,gate,title});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.mkdirSync(out,{recursive:true});fs.writeFileSync(out+'/v20-entry-recovery-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
