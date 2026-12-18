import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__probQA={
 start(cooldown,full){
  game.user='prob-fixture';game.guest=true;const s=baseSave();s.p.level=620;s.zone='blacktide';s.settings.expeditions=true;initGame(s,7441,'arena');
  game.frontier??={};game.frontier.cooldowns={blacktide:cooldown?realmNow()+90000:0};game.goal={t:'tideNeedle',r:7};game.bags['tideNeedle@7']=full?99999:0;
  game.mapData[game.zone].living=[
   FW.actor('blacktide','trenchRay',620,'champion',.65,cx+140,cy,0,17),
   FW.actor('blacktide','tideWarden',760,'guardian',.7,cx+230,cy,0,18)
  ];showModal('probability');
 },
 check(){return {inventory:JSON.stringify(game.bags),raw:game.random.snapshot(),active:game.active,zone:game.zone};}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height,cd,full] of [['open',1280,800,false,false],['cooldown',390,844,true,false],['full',568,320,false,true]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(([a,b])=>__probQA.start(a,b),[cd,full]);
  const read=()=>page.evaluate(()=>__probQA.check()),before=await read();
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click();
  const ground=page.locator('.encounter-card[data-delivery=ground]'),direct=page.locator('.encounter-card[data-delivery=inventory]'),target=direct.locator('[data-goal-chance]');
  check(label+' exact actual drop chance remains unchanged', before.zone==='blacktide'&&Math.abs(Number(await target.getAttribute('data-goal-chance'))-(cd||full?0:.007870574668398885))<1e-11);
  await act('[data-probability-filter=ground]');check(label+' ground filter leaves only actual ground delivery',await ground.isVisible()&&!await direct.isVisible());
  await act('[data-probability-filter=inventory]');check(label+' direct filter shows legendary line only',!await ground.isVisible()&&await direct.isVisible());
  await act('#probabilityFirstDamage');check(label+' shortcut opens original native damage rows',await direct.locator('.contact-details').getAttribute('open')!==null&&await direct.locator('[data-forecast-skill]').count()>0);
  await act('[data-probability-filter=blocked]');const size=await page.locator('[data-probability-filter=blocked]').boundingBox();
  check(label+' cooldown and full states distinguish real blocked from empty',size.height>=44&&(await direct.isVisible())===(cd||full)&&(await page.locator('.probability-empty').isVisible())===!(cd||full));
  if(full)check('capacity reason is explicit',/所追踪品质库存已满/.test(await direct.textContent()));
  if(cd)check('real cooldown is reported',/剩余/.test(await direct.locator('.drop-families').textContent()));
  const after=await read();check(label+' display-only after readback, no traffic mutation',JSON.stringify(before)===JSON.stringify(after)&&!errors.length&&!writes.length);
  rows.push({label,direct:Number(await target.getAttribute('data-goal-chance')),cd,full});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-probability-desk-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
