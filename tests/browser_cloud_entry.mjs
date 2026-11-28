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
 state='ok';
 await page.locator('#cfModeBtn').click();
 await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled&&!document.querySelector('#authError').textContent);
 assert.equal(calls,3);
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
 console.log('Cloud entry PASS: HTML response, network failure, retry, guest while session is pending, no cloud writes or local saves');
} finally {await browser.close()}
