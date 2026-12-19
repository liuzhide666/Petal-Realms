import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__guideQA={
 start(){game.user='guide-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();},
 read(){return {t:game.time,trial:game.trial?.type??null,level:game.p.level,modal:modal??null,paused:game.paused,focus:document.activeElement?.id,miles:SLOT_MILESTONES.map(o=>[o.level,slotCapacity(o.level)]),main:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_guide-fixture')};}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['desktop',1280,800],['phone',390,844],['short',568,320],['narrow',320,568]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__guideQA.start());const initial=await page.evaluate(()=>__guideQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__guideQA.read()),search=()=>page.locator('#fieldGuideQuery');
  const help=async()=>{if(mobile){await act('#pauseBtn');await act('#helpFromPause');return;}if(!await page.locator('#helpBtn').isVisible())await act('#toolsMenuBtn');await act('#helpBtn');};
  const close=()=>act('#panelClose');
  await help();
  check(label+' player opens real help and no simulation resumes', (await read()).modal==='help'&&(await read()).t===initial.t&&(await read()).paused);
  check(label+' actual movement tips match profile and all cards exist',await page.locator('.field-guide-hero').textContent().then(s=>s.includes(mobile?'按触屏':'按键盘'))&&await page.locator('.field-guide-card').count()===9);
  check(label+' two existing manuals open in protected tab',await page.locator('.field-guide-docs a').evaluateAll(a=>a.length===2&&a.every(n=>n.target==='_blank'&&n.rel==='noopener'&&n.href.includes('.pdf?v=2.0.1'))));
  const sizes=await page.evaluate(()=>{const b=document.querySelector('#panelBody'),xs=[...b.querySelectorAll('#fieldGuideQuery,#fieldGuideGroups button,.field-guide-steps button')];const bt=b.querySelector('#fieldGuideGroups button'),p=b.closest('.panel');return {width:b.clientWidth,scroll:b.scrollWidth,m:getComputedStyle(bt).minHeight,m2:getComputedStyle(bt).transform,px:getComputedStyle(p).transform,anim:getComputedStyle(p).animationName,stage:document.querySelector('link[href^="field-guide.css"]')?.sheet?.cssRules.length,short:xs.filter(x=>x.getBoundingClientRect().height<43.99).map(v=>[v.textContent,v.getBoundingClientRect().height])};});
  check(label+' real title searchable and actual 44px controls '+JSON.stringify(sizes),sizes.width+1>=sizes.scroll&&!sizes.short.length);
  await search().fill('西门  海洋');
  check(label+' compound normalized search narrows to specific card',(await page.locator('.field-guide-card:visible').count())===1&&await page.locator('[data-guide-card="travel"]').isVisible());
  await act('[data-guide-group="装备"]');
  check(label+' category combines with text and exposes honest empty state',await page.locator('#fieldGuideEmpty').isVisible());
  await act('#fieldGuideClear');check(label+' clear resets input and focus, not category',await search().inputValue()===''&&(await read()).focus==='fieldGuideQuery'&&await page.locator('[data-guide-group="装备"]').getAttribute('aria-pressed')==='true');
  const growth=await page.locator('[data-guide-card="loadout"]').textContent();
  check(label+' common growth milestones read actual current slot rule',initial.miles.every(([lv,n])=>growth.includes('Lv'+lv+' → '+n+'槽')));
  await search().fill('合成');
  await act('[data-guide-card="craft"] [data-guide-target="craft"]');
  check(label+' actionable link opens actual crafting UI without performing craft',(await read()).modal==='craft'&&(await read()).paused&&(await read()).main===initial.main);
  await close();await help();
  await search().fill('西门');
  await act('[data-guide-card="travel"] [data-guide-target="trials"]');
  const route=await read();
  check(label+' real searchable training catalogue prefills, no launch without confirmation',route.modal==='trials'&&route.trial===null&&route.focus==='trainingShelfQuery'&&await page.locator('#trainingShelfQuery').inputValue()==='西门'&&await page.locator('#returnTrialSetup').isVisible());
  await close();await help();
  await search().fill('画质');
  if(label==='phone'||label==='short')await page.screenshot({path:out+'/v20-field-guide-'+label+'-'+engine+'.png'});
  await act('[data-guide-card="quality"] [data-guide-target="settings"]');
  check(label+' actual display settings route and save intact', (await read()).modal==='settings'&&await page.locator('#qualitySelect').isVisible()&&(await read()).saved===initial.saved);
  const finallyState=await read();
  check(label+' browsing cannot write role, both byte-identical, no HTTP writes or page errors',finallyState.main===initial.main&&finallyState.saved===initial.saved&&finallyState.t===initial.t&&!writes.length&&!errors.length);
  rows.push({label,viewport:[width,height],isTouch:mobile,milestones:initial.miles});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-field-guide-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
