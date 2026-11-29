import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const { chromium }=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES
 ? process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright' : 'playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const errors=[],writes=[];
 page.on('pageerror',error=>errors.push(error.message));
 let state='html',calls=0,releaseSession,heldSession;
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.hostname!=='petal-test.invalid')return route.abort();
  if(req.method()!=='GET')writes.push(req.method());
  if(url.pathname==='/api/session'){
   calls++;
   if(state==='html')return route.fulfill({contentType:'text/html',body:'<title>Old host</title>'});
   if(state==='network')return route.abort();
   if(state==='wrong-schema')return route.fulfill({json:{unrelated:true}});
   if(state==='timeout'){await heldSession;return route.abort().catch(()=>{})}
   if(state==='waiting'){
    await heldSession;
    return route.fulfill({json:{account:{id:'previous-cloud-role',username:'old@example.invalid'}}});
   }
   return route.fulfill({json:{account:null}});
  }
  if(url.pathname.startsWith('/api/'))return route.abort();
  const name=url.pathname==='/'?'index.html':url.pathname.slice(1);
  return route.fulfill({body:fs.readFileSync('site/'+name),contentType:
   ({html:'text/html',js:'text/javascript',css:'text/css',json:'application/json'})[name.split('.').at(-1)]});
 });
 const continueToGate=()=>page.locator('#welcomeContinue').click();
 await page.goto('https://petal-test.invalid/');
 await continueToGate();
 await page.waitForFunction(()=>document.querySelector('#authError').textContent.includes('非 JSON'));
 assert.equal(await page.locator('#localModeBtn').isVisible(),false);
 state='network';
 await page.locator('#cfModeBtn').click();
 await page.waitForFunction(()=>document.querySelector('#authError').textContent.includes('连接正式站云服务失败'));
 state='wrong-schema';
 await page.locator('#cfModeBtn').click();
 await page.waitForFunction(()=>document.querySelector('#authError').textContent.includes('会话响应格式'),{},{timeout:4000});
 state='ok';
 await page.locator('#cfModeBtn').click();
 await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled&&!document.querySelector('#authError').textContent);
 assert.equal(calls,4);
 await page.clock.install();
 state='timeout';
 heldSession=new Promise(resolve=>{releaseSession=resolve});
 await page.locator('#cfModeBtn').click();
 await page.waitForFunction(()=>document.querySelector('#authSubmit').disabled);
 await page.clock.fastForward(15001);
 await page.waitForFunction(()=>document.querySelector('#authError').textContent.includes('响应超时'),{},{timeout:4000});
 releaseSession();
 state='waiting';
 heldSession=new Promise(resolve=>{releaseSession=resolve});
 await page.locator('#cfModeBtn').click();
 await page.locator('#guestBtn').tap();
 await page.waitForFunction(()=>document.querySelector('#saveText').textContent==='游客不存档');
 releaseSession();
 await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
 assert.equal(await page.evaluate(()=>PetalAccountStatus.accountId()),null);
 assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).filter(k=>/petal_realms_(save_|accounts_|cf_outbox_)/.test(k))),[]);
 assert.deepEqual(writes,[]);
 assert.deepEqual(errors,[]);
 await page.evaluate(async()=>{
  const password='legacy-fixture-2026',salt=new Uint8Array(16);
  const toHex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
  const digest=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:120000,hash:'SHA-256'},key,256);
  localStorage.setItem('petal_realms_accounts_v1',JSON.stringify({oldfixture:{salt:toHex(salt),hash:toHex(new Uint8Array(digest))}}));
  localStorage.setItem('petal_realms_save_oldfixture',JSON.stringify({version:5,zone:'garden',p:{level:7,xp:5,kills:3,hp:98},slots:[{t:'basic',r:0}],bag:{'basic@0':4}}));
 });
 const stored=await page.evaluate(()=>localStorage.getItem('petal_realms_save_oldfixture'));
 state='ok';
 await page.reload();
 await continueToGate();
 await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
 await page.locator('#legacyAccounts summary').tap();
 await page.locator('#localModeBtn').tap();
 assert.equal(await page.locator('#tabRegister').isHidden(),true);
 await page.locator('#authName').fill('oldfixture');
 await page.locator('#authPass').fill('legacy-fixture-2026');
 await page.locator('#authSubmit').tap();
 await page.locator('#cfMigrateForm').waitFor({state:'visible',timeout:4000});
 assert.equal(await page.locator('#panelTitle').innerText(),'旧角色迁移');
 assert.equal(await page.locator('#resumeBtn').count(),0);
 assert.equal(await page.evaluate(()=>document.querySelector('#ui').inert),true);
 assert.equal(await page.evaluate(()=>localStorage.getItem('petal_realms_save_oldfixture')),stored);
 await page.locator('#panelClose').tap();
 await continueToGate();
 assert.equal(await page.locator('#tabRegister').isVisible(),true);
 assert.deepEqual(writes,[]);
 assert.deepEqual(errors,[]);
 console.log('Cloud entry PASS: response validation, retry, guest/session isolation, existing local role migration only');
} finally {await browser.close()}
