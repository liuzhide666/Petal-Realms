import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__expeditionQA={
 start(enabled,unlocked,uid='case'){game.user='desk-'+uid;game.guest=false;const s=baseSave();s.p.level=64;s.p.xp=1200;s.zone='ocean';s.settings.expeditions=enabled;if(unlocked)s.guardians={ocean:1};initGame(s);saveGame();showModal('expedition')},
 open(){showModal('expedition')},
 state(){return {x:game.p.x,y:game.p.y,zone:game.zone,target:game.navTarget,line:nextHop(game.zone,game.navTarget),frontier:game.frontier,disk:localStorage.getItem('petal_realms_save_'+game.user),modal}}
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
  const state=()=>page.evaluate(()=>__expeditionQA.state());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click();
  const visible=()=>page.locator('.expedition-card:visible').evaluateAll(v=>v.map(e=>e.dataset.expeditionState));
  await page.evaluate(()=>__expeditionQA.start(false,false));
  const off=await visible();
  check(label+' real off state before enabling',off.length>0&&off.every(v=>v==='off'));
  await act('[data-expedition-filter=reachable]');
  check(label+' empty reachable group is announced, toggle remains operable',!(await visible()).length&&(await page.locator('[data-expedition-count]').textContent()).includes('暂无')&&await page.locator('#frontierToggle').isVisible());
  await act('#frontierToggle');
  await act('[data-expedition-filter=blocked]');
  const blocked=await visible();
  check(label+' blocked uses actual prerequisite and disabled actions',blocked.length>0&&blocked.every(v=>v==='locked')&&await page.locator('[data-expedition-id=blacktide] button').isDisabled()&&(await page.locator('[data-expedition-id=blacktide]').textContent()).includes('先击败'));
  await page.evaluate(()=>__expeditionQA.open());
  check(label+' selected filter survives same session opening',await page.locator('[data-expedition-filter=blocked]').getAttribute('aria-pressed')==='true');
  await page.evaluate(()=>__expeditionQA.start(true,true,'unlocked'));
  await act('[data-expedition-filter=reachable]');
  const possible=await visible();
  check(label+' actual unlocked and current route scopes',possible.includes('here')&&possible.includes('open')&&possible.every(v=>v==='here'||v==='open'));
  const selector='[data-expedition-id=blacktide] button';
  check(label+' unlocked action touch target min 44 and no horizontal overflow', (await page.locator(selector).boundingBox()).height>=44 && await page.evaluate(()=>{const p=document.querySelector('#panelBody');return p.scrollWidth<=p.clientWidth+1;}));
  const before=await state();await act(selector);const tracked=await state();
  check(label+' real first hop tracking alone does not teleport or write',tracked.target==='blacktide'&&tracked.line==='blacktide'&&[tracked.zone,tracked.x,tracked.y,tracked.disk].join('|')===[before.zone,before.x,before.y,before.disk].join('|'));
  await page.evaluate(()=>__expeditionQA.open());
  await act('#frontierOdds');
  check(label+' simulations and UI do not write and disabled reasons are genuine',(await page.locator('#frontierOddsResult').textContent()).includes('Eternal 0.20%')&&(await state()).disk===tracked.disk&&!writes.length&&!errors.length);
  rows.push({label,blocked,possible,tracked:{zone:tracked.zone,target:tracked.target,line:tracked.line}});
  await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-expedition-desk-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
