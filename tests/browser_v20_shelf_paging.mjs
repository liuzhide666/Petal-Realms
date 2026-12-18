import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__shelfScope={
 start(level){if(trainingState)exitTraining();game.user='shelf-fixture';game.guest=true;const s=baseSave();s.p.level=level;initGame(s);showModal('trials');},
 reopen(){showModal('pause');showModal('trials');},
 snapshot(){return {level:game.p.level,trial:game.trial?.type,scope:game.random.seed}}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['desktop',1280,800],['portrait',390,844],['short',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__shelfScope.start(30));
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),cards=page.locator('#trainingShelfGrid .training-shelf-card:visible');
  const current=()=>cards.evaluateAll(els=>els.map(el=>el.querySelector('button[id]')?.id||el.querySelector('strong')?.textContent));
  const total=await cards.count();check(label+' initial full list has all native executable cards',total>32&&!await page.locator('#trainingShelfNext').isVisible());
  await page.locator('#trialLevel').fill('57');await page.locator('#trialLevel').blur();
  await act('#trainingShelfCompact');const first=await current();check(label+' native eight-card compact pager is accessible',first.length===8&&await page.locator('#trainingShelfPrev').isDisabled()&&(await page.locator('#trainingShelfNext').boundingBox()).height>=44);
  await act('#trainingShelfNext');const second=await current();check(label+' second page does not overlap first',second.length===8&&second.every(x=>!first.includes(x)));
  await page.evaluate(()=>__shelfScope.reopen());check(label+' compact state, exact page and edited parameters survive same role',JSON.stringify(await current())===JSON.stringify(second)&&await page.locator('#trialLevel').inputValue()==='57'&&/第 2 /.test(await page.locator('#trainingShelfPage').textContent()));
  const query=page.locator('#trainingShelfQuery');await query.fill('反相 镜瓣');check(label+' search finds actual distinct later card and resets page',await cards.count()===1&&await page.locator('#startReflectMirrors').isVisible()&&/第 1 /.test(await page.locator('#trainingShelfPage').textContent()));
  await act('#startReflectMirrors');await act('#confirmAccept');await page.waitForFunction(()=>__shelfScope.snapshot().trial==='reflectMirrors');
  check(label+' launching keeps native on-demand entry (not synthetic clone)',await page.evaluate(()=>!!globalThis.PetalReflectMirrors&&document.querySelector('script[data-training-on-demand=reflectMirrors]')));
  await page.evaluate(()=>__shelfScope.start(33));
  check(label+' fresh role resets library state and does not inherit other role',await cards.count()===total&&await query.inputValue()===''&&!await page.locator('#trainingShelfNext').isVisible()&&await page.locator('#trialLevel').inputValue()!=='57');
  check(label+' no page errors or write requests',!errors.length&&!writes.length);
  rows.push({label,total});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-shelf-paging-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
