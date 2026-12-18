import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__vitalQA={
 start(){game.user='vitality-fixture';game.guest=true;const s=baseSave();s.p.level=30;s.zone='garden';initGame(s);},
 set(frac,guard){game.p.hp=maxHP()*frac;game.mode=guard?'defend':'neutral';syncHud(true);},
 steady(){const m=$('healthMeter'),n=$('vitalityNotice');const obs=new MutationObserver(()=>{});obs.observe(m,{attributes:true,subtree:true,childList:true});obs.observe(n,{characterData:true,childList:true,subtree:true});for(let i=0;i<60;i++)syncHud(true);const a=obs.takeRecords().length;obs.disconnect();return a},
 state(){return {scene:game.zone,gear:game.slots,main:localStorage.getItem('petal_realms_save_vitality-fixture')};}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['desk',1280,800],['portrait',390,844],['narrow',320,568],['short',568,320],['wide-phone',844,390]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__vitalQA.start());const initial=await page.evaluate(()=>__vitalQA.state());
  const meter=page.locator('#healthMeter'),cue=page.locator('#vitalityCue'),live=page.locator('#vitalityNotice');
  await page.evaluate(()=>__vitalQA.set(.42,true));
  check(label+' real watch state and defense',await meter.getAttribute('data-health-state')==='watch'&&await meter.getAttribute('data-guard')==='defend'&&+(await meter.getAttribute('aria-valuenow'))>=41);
  await page.evaluate(()=>__vitalQA.set(.23,true));
  check(label+' actual urgent threshold, readable and no repeat',await cue.isVisible()&&(await live.textContent()).includes('四分之一')&&await page.evaluate(()=>__vitalQA.steady())===0);
  check(label+' vital badge and input do not leave viewport',await cue.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth;}));
  await page.evaluate(()=>__vitalQA.set(.9,false));
  check(label+' clears warning on recovery, guard indicator removed',await cue.isHidden()&&await meter.getAttribute('data-health-state')==='normal'&&await meter.getAttribute('data-guard')==='off');
  check(label+' no underlying loadout mutations or writes',JSON.stringify(await page.evaluate(()=>__vitalQA.state()))===JSON.stringify(initial)&&!errors.length&&!writes.length);
  rows.push({label});await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-vitality-hud-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
