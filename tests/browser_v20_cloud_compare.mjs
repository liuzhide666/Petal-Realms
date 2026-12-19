import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {setTimeout as delay} from 'node:timers/promises';

const require=createRequire(import.meta.url);
const playwright=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES
 ? process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright' : 'playwright');
const engine=process.env.PETAL_QA_ENGINE||'chromium';
const browser=await playwright[engine].launch(engine==='chromium'
 ? {headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox']} : {headless:true});
const origin='https://petal-test.invalid/';
const account={id:'conflict-fixture',username:'fixture@example.invalid',displayName:'Fixture'};
const outbox='petal_realms_cf_outbox_'+account.id,archive='petal_realms_cf_before_cloud_'+account.id;
const primary='petal_realms_save_cf-'+account.id;
const slots=Array.from({length:7},()=>({t:'basic',r:0}));
const payload=(level,kills,zone,stock)=>({version:5,zone,p:{level,xp:4,kills,hp:90},bag:{'basic@0':stock},slots,backupSlots:slots});
const local={...payload(8,22,'garden',30),chronicle:{format:1,done:['m.garden.arrival'],active:{},branches:{},pin:null,budget:{day:0,xp:0}}};
const raw=JSON.stringify({format:1,owner:account.id,baseRevision:59,payload:local,time:'2026-10-25T09:50:21+08:00'});
const originalCloud=payload(9,26,'sewer',35);
const mime={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json'};
const html=fs.readFileSync('site/index.html','utf8').replaceAll('requestAnimationFrame(loop);','');
const assertions=[];

async function withPage(run,{pending=true,initialMode='ready',nextAnnouncement=false}={}){
 const context=await browser.newContext({viewport:{width:390,height:760},isMobile:true,hasTouch:true,acceptDownloads:true});
 const page=await context.newPage();page.setDefaultTimeout(7000);
 const state={mode:initialMode,revision:106,cloud:structuredClone(originalCloud),resolving:false,reads:[],writes:[],downloads:[],errors:[],logins:0};
 page.on('pageerror',error=>state.errors.push(error.message));
 page.on('download',download=>state.downloads.push(download.suggestedFilename()));
 await page.addInitScript(({outbox,archive,primary,raw,local})=>{
  if(location.hostname!=='petal-test.invalid'||localStorage.getItem('petal-qa-seeded'))return;
  localStorage.setItem('petal-qa-seeded','1');
  if(!raw)return;
  localStorage.setItem(outbox,raw);localStorage.setItem(primary,JSON.stringify(local));
  localStorage.setItem(archive,JSON.stringify({...JSON.parse(raw),baseRevision:40}));
 },{outbox,archive,primary,raw:pending?raw:null,local});
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),method=req.method();
  if(url.origin!==new URL(origin).origin)return route.abort();
  if(url.pathname==='/api/session')return route.fulfill({json:{account:state.mode==='no-session'?null:state.mode==='foreign'?{...account,id:'other-role'}:account}});
  if(url.pathname==='/api/auth/login'){
   state.logins++;
   return route.abort();
  }
  if(url.pathname==='/api/save'&&method==='GET'){
   if(state.resolving)state.reads.push(await page.evaluate(k=>localStorage.getItem(k),outbox));
   if(state.mode==='once'){
    state.mode='ready';return route.abort();
   }
   if(state.mode==='offline')return route.abort();
   if(state.mode==='busy')return route.fulfill({status:503,contentType:'text/html',body:'Service unavailable'});
   return route.fulfill({json:{accountId:account.id,revision:state.revision,payload:state.cloud,updatedAt:1793260308,serverTime:Date.now()}});
  }
  if(url.pathname==='/api/save'&&method==='PUT'){
   const data=req.postDataJSON();state.writes.push(data);
   if(state.writeGate)await state.writeGate;
   if(state.mode==='reject-put')return route.fulfill({status:409,json:{error:'stale'}});
   if(data.expectedRevision!==state.revision)return route.fulfill({status:409,json:{error:'stale'}});
   state.cloud=data.payload;return route.fulfill({json:{revision:++state.revision,serverTime:Date.now()}});
  }
  if(url.pathname.startsWith('/api/'))return route.abort();
  if(nextAnnouncement&&url.pathname==='/release.json'){
   const release=JSON.parse(fs.readFileSync('site/release.json','utf8'));
   return route.fulfill({json:{...release,version:'1.9.9',buildId:'petal-realms-1.9.9'}});
  }
  const name=url.pathname==='/'?'index.html':url.pathname.slice(1);
  if(!mime[name.split('.').at(-1)]||!fs.existsSync('site/'+name))return route.fulfill({status:404});
  return route.fulfill({body:name==='index.html'?html:fs.readFileSync('site/'+name),contentType:mime[name.split('.').at(-1)]});
 });
 const read=key=>page.evaluate(k=>localStorage.getItem(k),key);
 const atGate=async()=>{
  await page.goto(origin);
  await page.locator('#welcomeContinue').click();
  await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
 };
 const chooseCloud=async()=>{
  await page.locator('#cfUseCloud').tap();
  // Exercise the old workflow as well, so the regression sees its first network boundary.
  const confirmed=await page.locator('#confirmDialog').isVisible();
  if(confirmed)await page.locator('#confirmAccept').tap();
  return confirmed;
 };
 try{
  await atGate();
  await run({page,state,read,chooseCloud});
  assert.deepEqual(state.errors,[]);
 }finally{await context.close();}
}

async function test(label,run,options){
 try{await withPage(run,options);assertions.push({label,passed:true});}
 catch(error){assertions.push({label,passed:false,error:String(error)});}
}

const level=page=>page.evaluate(()=>PetalRealmsInfo.snapshot()?.level??null);
const waitEntered=page=>page.waitForFunction(()=>PetalRealmsInfo.snapshot()?.level===9);
const waitOutcome=page=>page.waitForFunction(()=>PetalRealmsInfo.snapshot()?.level===9||
 ['cfCloudChoiceStatus','authError'].some(id=>document.getElementById(id)?.textContent.includes('连接正式站云服务失败')));

try{
 await test('older tab title follows the loaded build while announcement can advance',async({page})=>{
  const release=JSON.parse(fs.readFileSync('site/release.json','utf8'));
  await page.locator('#gateNews').click();
  await page.waitForFunction(()=>document.querySelector('#releaseVersion').textContent==='V1.9.9');
  assert.match(await page.title(),new RegExp('V'+release.version.replaceAll('.','\\.')+'$'));
  assert.match(await page.locator('#releaseState').innerText(),new RegExp('V'+release.version.replaceAll('.','\\.')));
 },{pending:true,nextAnnouncement:true});

 await test('revision 59/106: preserve pending through a dropped read and resume cloud without a download',async({page,state,read,chooseCloud})=>{
  const summary=page.locator('#cfConflictSummary');
  assert.match(await summary.innerText(),/LV 8.*版本 59[\s\S]*LV 9.*版本 106/s);
  const beforeDefer=await read();
  await page.locator('#cfCompareLater').tap();
  assert.equal(await page.locator('#cfCompareLater').getAttribute('aria-expanded'),'false');
  assert.equal(await page.locator('#cfConflictSummary').isVisible(),false);
  assert.deepEqual(await read(),beforeDefer,'deferring leaves the stored payload exact');
  assert.equal(state.revision,106);assert.deepEqual(state.writes,[]);
  await page.locator('#cfCompareLater').tap();
  assert.equal(await page.locator('#cfCompareLater').getAttribute('aria-expanded'),'true');
  assert.equal(await page.locator('#cfConflictSummary').isVisible(),true);
  const actionAboveCards=await page.evaluate(()=>document.querySelector('#cfUseCloud').getBoundingClientRect().bottom<=
   document.querySelector('#cfConflictSummary').getBoundingClientRect().top);
  state.resolving=true;state.mode='once';
  const confirmed=await chooseCloud();await waitOutcome(page);
  assert.deepEqual(state.reads,[raw,raw],`pending at each read: ${state.reads.map(x=>x===raw?'original':x).join(',')}`);
  assert.equal(await level(page),9);assert.equal(confirmed,false);
  assert.equal(actionAboveCards,true);assert.deepEqual(state.downloads,[]);
  assert.equal(await read(outbox),null);assert.equal(await read(archive),raw);
  const older=await page.evaluate(({archive})=>Object.entries(localStorage).filter(([key])=>key.startsWith(archive+'.'))
   .some(([,value])=>JSON.parse(value).baseRevision===40),{archive});
  assert.equal(older,true);
  await page.locator('#pauseBtn').tap();
  await page.locator('#cfSaveNow').tap();
  await page.locator('[data-panel="settings"]').tap();
  await page.locator('#qualitySelect').focus();
  await page.locator('#qualitySelect').selectOption('low');
  await page.waitForFunction(()=>document.querySelector('#saveText').textContent==='云端已同步');
  assert.equal(state.writes.length,1);assert.equal(state.writes[0].expectedRevision,106);
  assert.equal(state.revision,107);assert.equal(state.cloud.p.level,9);assert.equal(state.cloud.settings.quality,'low');
  assert.match(await page.locator('#cfAccountStatus').innerText(),/云端版本 107/, 'the open settings show the acknowledged revision');
  assert.equal(await page.locator('#qualitySelect').evaluate(el=>el===document.activeElement),true);
  const downloadPromise=page.waitForEvent('download');
  await page.locator('#cfArchivePending').tap();
  const downloaded=JSON.parse(fs.readFileSync(await (await downloadPromise).path(),'utf8'));
  assert.equal(downloaded.kind,'petal-realms-local-save');
  assert.deepEqual(downloaded.payload,local);
 });

 await test('persistent connection loss preserves both copies and permits retry in the same session',async({page,state,read,chooseCloud})=>{
  state.resolving=true;state.mode='offline';
  await chooseCloud();await waitOutcome(page);
  assert.equal(await level(page),null);assert.equal(await read(outbox),raw);
  assert.equal(JSON.parse(await read(archive)).baseRevision,40);
  assert.deepEqual(state.reads,[raw,raw]);assert.deepEqual(state.writes,[]);
  assert.match(await page.locator('#cfCloudChoiceStatus').innerText(),/连接/);
  assert.equal(await page.locator('#cfUseCloud').isEnabled(),true);
  state.mode='ready';await chooseCloud();await waitEntered(page);
  assert.equal(state.logins,0);assert.deepEqual(state.downloads,[]);
 });

 await test('a foreign session cannot archive or upload the original account',async({page,state,read,chooseCloud})=>{
  state.mode='foreign';await chooseCloud();
  await page.waitForFunction(()=>['cfCloudChoiceStatus','authError'].some(id=>document.getElementById(id)?.textContent.includes('请先')));
  assert.equal(await level(page),null);assert.equal(await read(outbox),raw);
  assert.equal(JSON.parse(await read(archive)).baseRevision,40);assert.deepEqual(state.writes,[]);
 });

 await test('HTTP 503 is read twice and reported without touching local copies',async({page,state,read,chooseCloud})=>{
  state.mode='busy';state.resolving=true;await chooseCloud();
  await page.waitForFunction(()=>document.querySelector('#cfCloudChoiceStatus')?.textContent.includes('HTTP 503'));
  assert.deepEqual(state.reads,[raw,raw]);assert.equal(await read(outbox),raw);
  assert.equal(JSON.parse(await read(archive)).baseRevision,40);assert.deepEqual(state.writes,[]);
 });

 await test('a local storage write failure prevents retiring the pending copy',async({page,state,read,chooseCloud})=>{
  await page.evaluate(key=>{
   const original=Storage.prototype.setItem;
   Storage.prototype.setItem=function(name,value){
    if(name.startsWith(key))throw new DOMException('Full','QuotaExceededError');
    return original.call(this,name,value);
   };
  },archive);
  await chooseCloud();
  await page.waitForFunction(()=>document.querySelector('#cfCloudChoiceStatus')?.textContent.includes('未能完成本机备份'));
  assert.equal(await level(page),null);assert.equal(await read(outbox),raw);
  assert.equal(JSON.parse(await read(archive)).baseRevision,40);assert.deepEqual(state.writes,[]);
 });

 await test('existing cloud entry and unchanged manual save do not increment the revision',async({page,state})=>{
  await waitEntered(page);await page.locator('#pauseBtn').tap();await page.locator('#cfSaveNow').tap();
  await delay(1750);
  assert.equal(state.revision,106);assert.deepEqual(state.writes,[]);
 },{pending:false});

 await test('unchanged manual saves keep the same pending bytes while awaiting a cloud acknowledgment',async({page,state,read})=>{
  await waitEntered(page);await page.locator('#pauseBtn').tap();
  await page.locator('[data-panel="settings"]').tap();
  let release;
  state.writeGate=new Promise(resolve=>{release=resolve});
  try{
   await page.locator('#qualitySelect').selectOption('low');
   const attempted=page.waitForRequest(r=>r.method()==='PUT'&&r.url().endsWith('/api/save'));
   await page.locator('#cfSaveNow').tap();await attempted;
   const firstRaw=await read(outbox);assert.ok(firstRaw);
   await page.locator('#cfSaveNow').tap();assert.equal(await read(outbox),firstRaw);
  }finally{state.writeGate=null;release();}
  await page.waitForFunction(()=>document.querySelector('#saveText').textContent==='云端已同步');
  assert.equal(state.revision,107);assert.equal(state.writes.length,1);
 },{pending:false});

 await test('failed login is sent once and retains the typed inputs',async({page,state})=>{
  const mail=page.locator('#authName'),password=page.locator('#authPass');
  await mail.fill(account.username);await password.fill('isolated-password-fixture');
  await page.locator('#authSubmit').tap();
  await page.waitForFunction(()=>document.querySelector('#authError').textContent.includes('连接正式站云服务失败'));
  await delay(500);
  assert.equal(state.logins,1);assert.equal(await mail.inputValue(),account.username);
  assert.equal(await password.inputValue(),'isolated-password-fixture');assert.deepEqual(state.writes,[]);
 },{pending:false,initialMode:'no-session'});
}finally{await browser.close();}
const report={engine,passed:assertions.filter(x=>x.passed).length,total:assertions.length,assertions};
fs.mkdirSync('artifacts/qa',{recursive:true});
fs.writeFileSync('artifacts/qa/v20_cloud_compare_'+engine+'_results.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
if(report.passed!==report.total)process.exitCode=1;
