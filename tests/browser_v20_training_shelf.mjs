import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__shelfQA={
 start(){game.user='shelf-fixture';game.guest=false;const s=baseSave();s.p.level=34;initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){return {mode:game.trial?.type,opened:game.trial?.sandRotor?.openTick,scope:game.guest,t:game.time,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_shelf-fixture')}}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['desktop',1280,800],['phone',390,844],['short',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__shelfQA.start());const original=await page.evaluate(()=>__shelfQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click();
  await act('#trainingFromPause');
  const cards=page.locator('.training-shelf-card:visible'),query=page.locator('#trainingShelfQuery'),count=(await cards.count());
  check(label+' full shelf keeps all mapped route, boss, build and craft cards',count>=17&&await page.locator('.training-shelf-card').count()===count&&await page.locator('#startNestRelay').count()===1);
  const metrics=await page.locator('#trainingShelf').evaluate(e=>({width:e.clientWidth,sw:e.scrollWidth,over:[...e.querySelectorAll('*')].filter(n=>n.clientWidth>0&&n.scrollWidth>n.clientWidth+2).map(n=>[n.tagName,n.id,n.className,n.clientWidth,n.scrollWidth,n.getBoundingClientRect().right]).slice(0,24),min:Math.min(...[...e.querySelectorAll('.training-shelf-filter>button,#trainingShelfClear,#trainingShelfQuery')].map(n=>n.getBoundingClientRect().height))}));
  check(label+' no horizontal shelf overflow, targets real 44px',metrics.sw===metrics.width&&metrics.min>=44);
  if(process.env.PETAL_SHELF_CAPTURE&&engine==='chromium'&&label!=='short')await page.screenshot({path:out+'/v20-training-shelf-'+label+'.png'});
  await page.locator('#trialLevel').fill('52');await page.locator('#trialRank').selectOption('4');
  await act('[data-training-filter=craft]');
  check(label+' craft filter keeps both live workshops and sheds common setup height',await cards.count()===2&&await page.locator('#startTideSplit').isVisible()&&await page.locator('#startPublicCraft').isVisible()&&await page.locator('.training-shelf-settings').evaluate(e=>!e.open));
  await query.fill('样品 批合');
  check(label+' craft query isolates genuinely different disposable workshop',await cards.count()===1&&await page.locator('#startPublicCraft').isVisible()&&!(await page.locator('#startTideSplit').isVisible()));
  await query.fill('');
  await page.locator('#tideRecipe').selectOption('raft');await act('[data-training-filter=boss]');await query.fill('双相 安全点');
  check(label+' combined category and keyword identify exact scenario',await cards.count()===1&&await page.locator('#startBlacktideFork').isVisible()&&!await page.locator('#startNestRelay').isVisible());
  await query.fill('不可能有这个训练');
  check(label+' zero results are honestly exposed',await cards.count()===0&&await page.locator('#trainingShelfEmpty').isVisible()&&/显示 0/.test(await page.locator('#trainingShelfCount').textContent()));
  await act('#trainingShelfClear');check(label+' clear restores category, sends keyboard focus to search',await cards.count()>4&&await query.evaluate(e=>document.activeElement===e));
  await act('[data-training-filter=craft]');
  check(label+' filtering never replaces previously selected difficulty or equipment',await page.locator('#trialLevel').inputValue()==='52'&&await page.locator('#trialRank').inputValue()==='4'&&await page.locator('#tideRecipe').inputValue()==='raft');
  await act('[data-training-filter=route]');await query.fill('沙漠、光束');
  check(label+' aliases and punctuation find genuine connected beam training',await cards.count()===1&&await page.locator('#startSandRotor').isVisible());
  if(process.env.PETAL_SHELF_CAPTURE&&engine==='chromium'&&label==='phone')await page.screenshot({path:out+'/v20-training-shelf-filtered-phone.png'});
  await act('#startSandRotor');await act('#confirmAccept');await page.waitForFunction(()=>__shelfQA.read().mode==='sandRotor');
  const live=await page.evaluate(()=>__shelfQA.read());
  check(label+' launch still starts the real isolated mode at initial state',live.mode==='sandRotor'&&live.scope&&live.opened===null);
  await act('#pauseBtn');await act('#exitTraining');const restored=await page.evaluate(()=>__shelfQA.read());
  check(label+' exact main-flow restore and no writes or JavaScript errors',restored.main===original.main&&restored.saved===original.saved&&!errors.length&&!writes.length);
  rows.push({label,count,metrics,live});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-training-shelf-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
