import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__settingsQA={
 start(){game.user='local-settings-fixture';game.guest=false;initGame(null);game.time=37;game.p.hp=maxHP();game.skills.storm=41;saveGame();showModal('skills')},
 open(name){showModal(name)},
 snapshot(){return {t:game.time,skills:{...game.skills},settings:{...game.settings},local:localStorage.getItem('petal_realms_save_local-settings-fixture'),device:localStorage.getItem('petal.tide.presentation.1'),frontier:game.frontier}},
 advancePaused(){for(let i=0;i<30;i++)loop(last+20);return this.snapshot()},
 storageFail(has){if(has){this.writer=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('test quota refusal')}}else Storage.prototype.setItem=this.writer;}
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};




const rows=[];
try{
 for(const [label,width,height] of [['desktop',1280,800],['phone',390,844],['short',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__settingsQA.start());
  const old=await page.evaluate(()=>__settingsQA.snapshot());
  check(label+' shows all five real skills',await page.locator('.atlas-skill-card').count()===5);
  check(label+' read model reports ready3 cooldown1 unused heal1',await page.locator('[data-skill-state="ready"]').count()===3&&await page.locator('[data-skill-state="cooldown"]').count()===1&&await page.locator('[data-skill-state="full"]').count()===1);
  const storm=page.locator('[data-skill-profile="storm"]');
  check(label+' current cooldown with real distinction and no activation',/基础冷却14 s.*当前构筑14.0 s.*剩余4.0 s/.test((await storm.locator('dl').textContent()).replace(/\s{2,}/g,' '))&&(await page.evaluate(()=>__settingsQA.advancePaused())).t===old.t);
  check(label+' skill panel no accidental setting save',(await page.evaluate(()=>__settingsQA.snapshot())).local===old.local);
  await page.screenshot({path:out+'/v20-skills-'+engine+'-'+label+'.png',animations:'disabled'});
  await page.evaluate(()=>__settingsQA.open('settings'));
  const interact=id=>mobile?page.locator(id).tap():page.locator(id).click();
  check(label+' controls and device categories use labeled groups',await page.locator('[data-preference-scope]').count()===3&&await page.locator('[data-preference-scope="quality"] label[for="qualitySelect"]').count()===1);
  check(label+' touch control heights kept',await page.locator('#qualitySelect').evaluate(e=>e.getBoundingClientRect().height>=44));
  await page.locator('#qualitySelect').selectOption('low');await page.locator('#motionSelect').selectOption('reduced');
  await interact('#telegraphToggle');await interact('.advanced-settings summary');await interact('#hitboxToggle');
  let now=await page.evaluate(()=>__settingsQA.snapshot()),saved=JSON.parse(now.local);
  check(label+' real committed role preference scopes',saved.settings.quality==='low'&&saved.settings.motion==='reduced'&&saved.settings.showTelegraph===false&&saved.settings.showHitboxes===true&&JSON.stringify(now.skills)===JSON.stringify(old.skills));
  await page.evaluate(()=>__settingsQA.storageFail(true));
  await page.locator('#qualitySelect').selectOption('high');
  const failed=await page.evaluate(()=>{__settingsQA.storageFail(false);return __settingsQA.snapshot()});
  check(label+' save failure truthfully reverts select and leaves bytes exact',await page.locator('#qualitySelect').inputValue()==='low'&&failed.local===now.local&&failed.settings.quality==='low');
  await interact('#tide-scene');const device=await page.evaluate(()=>__settingsQA.snapshot());
  check(label+' art switch writes independent device prefs only',JSON.parse(device.device).scene===false&&device.local===failed.local);
  check(label+' settings body responsive no horizontal overflow',await page.locator('#panelBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await page.screenshot({path:out+'/v20-settings-'+engine+'-'+label+'.png',animations:'disabled'});
  check(label+' no unwanted external writes or page errors',!errors.length&&!writes.length);
  rows.push({label,ready:3,projection:saved.settings.projection,validatedRoleAndDevice:true});
  await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-skill-settings'+(engine==='chromium'?'':'-'+engine)+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
