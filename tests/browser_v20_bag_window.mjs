import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__bagQA={
 start(){game.user='qa-bag';game.guest=false;const s=baseSave();s.p.level=41;s.settings.movement='keyboard';
  const ks=Object.keys(pets).slice(0,15);s.bag={};for(const [n,k] of ks.entries())for(let r=0;r<4;r++)s.bag[k+'@'+r]=1+n*3+r;
  initGame(s);saveGame();showModal('bag');
 },
 read(){return {keys:sortedBag().map(v=>v[0]),bag:{...game.bags},slots:game.slots.map(v=>v.t+'@'+v.r),saved:localStorage.getItem('petal_realms_save_qa-bag')}}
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
  await page.evaluate(()=>__bagQA.start());
  const read=()=>page.evaluate(()=>__bagQA.read()),before=await read(),keys=()=>page.locator('#bagWindowCards [data-equip]').evaluateAll(e=>e.map(v=>v.dataset.equip));
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click();
  const first=await keys();check(label+' max 24 rendered canvases with actual 60 inventory groups',first.length===24&&before.keys.length===60&&await page.locator('#bagWindowCards canvas').count()===24&&(await page.locator('#inventoryFilterCount').textContent()).includes('60 / 60'));
  await act('#bagNext');const next=await keys();await act('#bagNext');const last=await keys();
  check(label+' page traversal covers each real stack exactly once',last.length===12&&new Set([...first,...next,...last]).size===60);
  await page.locator('#itemSearch').fill('ZZZ-no-entry');
  check(label+' no-match path is real and preserves focus',!(await keys()).length&&await page.locator('#bagWindowEmpty').isVisible()&&await page.evaluate(()=>document.activeElement.id==='itemSearch'));
  await page.locator('#itemSearch').fill('rose');await page.locator('#itemRarity').selectOption('0');
  const filtered=await keys();check(label+' cross-page search and rarity include actual target',filtered.join()==='rose@0');
  check(label+' read-only browsing changes neither save nor network',before.saved===(await read()).saved&&!writes.length&&!errors.length);
  await act('[data-slot="0"]');await act('[data-equip="rose@0"]');await act('#equipPreview');
  const after=await read();check(label+' regular native equip commits exactly one selected copy',after.slots[0]==='rose@0'&&after.bag['rose@0']===before.bag['rose@0']-1&&!writes.length&&!errors.length);
  rows.push({label,rendered:[first.length,next.length,last.length],input:before.keys.length});await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-bag-window-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
