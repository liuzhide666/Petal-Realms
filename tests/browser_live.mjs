// Explicit release smoke test. Uses guest sessions; never creates a cloud account or uploads a save.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {X509Certificate,createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const origin=new URL(process.argv[2]||'');
assert.equal(origin.protocol,'https:');
const expected=JSON.parse(fs.readFileSync('package.json','utf8')).version;
const out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
fs.rmSync(out+'/live_browser.json',{force:true});
const checks=[];let completed=false;function check(name,ok){checks.push({name,passed:!!ok});assert.ok(ok,name)}
// Playwright does not automatically use the host's HTTPS proxy for remote URLs.
const proxyAddress=process.env.PETAL_BROWSER_PROXY||process.env.HTTPS_PROXY;
const proxy=proxyAddress?new URL(proxyAddress):null;
const args=['--no-sandbox','--disable-dev-shm-usage'];
// Trust only the configured host proxy CA key; never disable HTTPS validation globally.
if(proxy&&process.env.CODEX_PROXY_CERT){const ca=new X509Certificate(fs.readFileSync(process.env.CODEX_PROXY_CERT));const pin=createHash('sha256').update(ca.publicKey.export({type:'spki',format:'der'})).digest('base64');args.push('--ignore-certificate-errors-spki-list='+pin)}
const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args,...(proxy?{proxy:{server:proxy.origin,...(proxy.username?{username:decodeURIComponent(proxy.username),password:decodeURIComponent(proxy.password)}:{})}}:{})});
try{
 const api=await browser.newContext();
 const health=await api.request.get(new URL('/api/health',origin).href);
 const h=await health.json();check('health version matches source',health.ok()&&h.ok&&h.version===expected);
 const session=await api.request.get(new URL('/api/session',origin).href);check('anonymous session stays anonymous',session.ok()&&(await session.json()).account===null);
 const files=fs.readdirSync('site').filter(name=>name!=='_headers').sort();
 const responses=[];for(let i=0;i<files.length;i+=10){responses.push(...await Promise.all(files.slice(i,i+10).map(file=>api.request.get(new URL(file==="index.html"?"/":"/"+file,origin).href,{maxRetries:2,timeout:60000}))));}
 for(const [i,file] of files.entries()){
  const response=responses[i];
  check('deployed bytes '+file,response.ok()&&(await response.body()).equals(fs.readFileSync('site/'+file)));
 }
 await api.close();
 for(const [label,width,height,mobile] of [['desktop',1280,800,false],['phone',390,844,true],['landscape',568,320,true]]){
  const context=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
  const page=await context.newPage(),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',route=>{if(!['GET','HEAD'].includes(route.request().method())){writes.push(route.request().url());return route.abort()}return route.continue()});
  await page.goto(origin.href);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  check(label+' current tab title', (await page.title()).endsWith('V'+expected));
  check(label+' current runtime',await page.evaluate(version=>PetalRealmsInfo.version===version,expected));
  check(label+' no new local account option',await page.locator('#localModeBtn').isHidden());
  check(label+' no connection error',!(await page.locator('#authError').innerText()).trim());
  await page.locator('#guestBtn').click();
  check(label+' guest entered without save',await page.locator('#saveText').innerText()==='游客不存档');
  await page.locator('#pauseBtn').click();
  const before=await page.evaluate(()=>PetalRealmsInfo.snapshot());
  await page.locator('#trainingFromPause').click();await page.locator('[data-trial="surround"]').click();await page.locator('#confirmAccept').click();
  await page.waitForFunction(()=>document.querySelector('#eventRibbon').textContent.includes('向右突破'));
  check(label+' training context',/四面楚歌/.test(await page.locator('#zoneLabel').innerText()));
  await page.waitForFunction(()=>PetalRealmsInfo.snapshot().mobs>=4);
  await page.locator('#pauseBtn').click();check(label+' training controls reachable',await page.locator('#exitTraining').isVisible());
  await page.screenshot({path:out+'/live_'+label+'_training.png'});
  await page.locator('#exitTraining').click();
  const after=await page.evaluate(()=>PetalRealmsInfo.snapshot());
  check(label+' main waits for an explicit resume',after.paused&&await page.locator('#resumeBtn').isVisible());
  check(label+' main level/loadout restored',after.level===before.level&&after.slots===before.slots&&after.deck===before.deck&&after.zone===before.zone);
  check(label+' training status removed',!(await page.locator('#saveText').innerText()).includes('训练'));
  check(label+' no account or save created',await page.evaluate(()=>Object.keys(localStorage).every(k=>!/^petal_realms_(accounts_|save_|cf_outbox_)/.test(k))));
  await page.locator('#leaveBtn').click();await page.locator('#welcomeContinue').click();
  check(label+' guest exits to cloud entry',await page.locator('#authForm').isVisible()&&await page.evaluate(()=>PetalRealmsInfo.snapshot()===null));
  check(label+' no server writes attempted',writes.length===0);check(label+' no runtime errors',errors.length===0);
  await context.close();
 }
 completed=true;
}finally{
 await browser.close();fs.writeFileSync(out+'/live_browser.json',JSON.stringify({origin:origin.origin,version:expected,checkedAt:new Date().toISOString(),completed,success:completed&&checks.every(c=>c.passed),passed:checks.filter(c=>c.passed).length,total:checks.length,checks},null,2)+'\n');
}
console.log(JSON.stringify({origin:origin.origin,passed:checks.length}));
