import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__beaconQA={
 start(role){game.user='beacon-'+role;game.guest=false;const s=baseSave();s.version=5;s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(role){const q=game.trial?.localCoop,m=game.mapData[game.zone].living.find(e=>e.beaconGuard);return {run:q?{camp:q.camp,left:q.left,right:q.right,finish:q.finish,peer:q.peer,held:q.held,open:q.open,close:q.close,guardDamage:q.guardDamage,mode:q.mode,reason:q.soloReason}:null,report:game.trial?.report,m:m&&{id:m.id,x:m.x,y:m.y,hp:m.hp},time:game.time,dead:game.dead,saved:localStorage.getItem('petal_realms_save_beacon-'+role)}},
 hit(){const m=game.mapData[game.zone].living.find(e=>e.beaconGuard);return damageMob(m,24,m.x,m.y,false,'physical');},
 fixtureGuard(near){const m=game.mapData[game.zone].living.find(e=>e.beaconGuard),p=game.p;m.x=p.x+(near?68:0);m.y=p.y+(near?0:460);m.stunUntil=game.time+7;},
 move(x,y,n=650){const p=game.p;joy.id=-31;
   for(let i=0;i<n;i++){const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<6||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}
   joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 const context=await browser.newContext({viewport:{width:1280,height:800}}), errors=[],writes=[];
 const create=async(role,code)=>{
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(r=>__beaconQA.start(r),role);
  const read=()=>page.evaluate(r=>__beaconQA.read(r),role),before=(await read()).saved;
  await page.locator('#trainingFromPause').click();await page.locator('#localCoopCode').fill(code);await page.locator('#startLocalCoopPair').click();await page.locator('#confirmAccept').click();
  await page.waitForFunction(r=>__beaconQA.read(r).run!==null,role);
  return {page,role,read,before,hit:()=>page.evaluate(()=>__beaconQA.hit()),act:id=>page.locator(id).click(),go:(x)=>page.evaluate(([a,b])=>__beaconQA.move(a,b),[x.x,x.y]),step:n=>page.evaluate(n=>__beaconQA.advance(n),n)};
 };
 const a=await create('A','AA47'),b=await create('B','AA47');
 const aa=(await a.read()).run,bb=(await b.read()).run;
 await a.go(aa.left);await b.go(bb.left);
 await a.page.waitForFunction(()=>__beaconQA.read('A').run?.peer?.site==='left');
 await b.page.waitForFunction(()=>__beaconQA.read('B').run?.peer?.site==='left');
 await a.step(25);await b.step(25);
 check('two real tabs on same side cannot open nor damage guarded target',!(await a.read()).run.open&&!(await b.read()).run.open&&await a.hit()===0);
 await b.go(bb.right);await a.page.waitForFunction(()=>__beaconQA.read('A').run?.peer?.site==='right');
 await a.step(25);await b.step(25);
 const receipt=(await a.read()).run.open;check('two real tabs with opposite occupancy open valid window',receipt?.mode==='pair'&&(await b.read()).run.open?.mode==='pair'&&receipt.held===18);
 await a.page.evaluate(()=>__beaconQA.fixtureGuard(false));await a.go(aa.finish);await a.act('#tideWorkshopAct');check('cannot reach no-hit exit',!(await a.read()).report);
 await a.page.evaluate(()=>__beaconQA.fixtureGuard(true));await a.page.keyboard.press('z');await a.step(4);
 check('open window allows real storm HP loss',(await a.read()).run.guardDamage>0);
 await a.act('#tideWorkshopAct');check('winning report identifies actual pair mode',(await a.read()).report?.localCoop?.open?.mode==='pair');
 await a.act('#exitTraining');check('pair did not change underlying save',(await a.read()).saved===a.before);
 const c=await create('C','OTHER8'),d=await create('D','OTHER8');
 const cc=(await c.read()).run,dd=(await d.read()).run;
 await d.go(dd.left);await c.go(cc.camp);await c.page.waitForFunction(()=>__beaconQA.read('C').run.peer?.site==='left');
 await d.page.close();await c.page.waitForTimeout(1660);await c.step(1);await c.act('#tideRefineAct');
 check('real disconnect expires partner and falls back explicitly', (await c.read()).run.mode==='solo'&&(await c.read()).run.reason==='peer-lost');
 await c.go(cc.right);check('cannot do solo switch in wrong order',!(await c.page.locator('#tideWorkshopAct').isVisible()));
 await c.go(cc.left);await c.act('#tideWorkshopAct');await c.go(cc.right);await c.act('#tideWorkshopAct');
 check('solo fallback opens actual finite window',(await c.read()).run.open?.mode==='solo');
 const opened=(await c.read()).run.open;await c.page.evaluate(()=>__beaconQA.fixtureGuard(false));await c.go(cc.camp);await c.step(Math.max(1,opened.until-Math.round((await c.read()).time*60)+1));
 check('actual elapsed solo window closes accepted damage',!(await c.read()).run.open&&await c.hit()===0);
 await c.go(cc.left);await c.act('#tideWorkshopAct');await c.go(cc.right);await c.act('#tideWorkshopAct');await c.hit();await c.go(cc.finish);await c.act('#tideWorkshopAct');
 const end=(await c.read()).report.localCoop;check('solo completes without duplicate settlement',end.close.id==='finish'&&end.soloReason==='peer-lost'&&end.events.filter(x=>x.id==='finish').length===1);
 await c.act('#exitTraining');check('other profile unchanged, no network writes or errors',(await c.read()).saved===c.before&&!errors.length&&!writes.length);
 rows.push({pair:receipt,solo:end});await context.close();
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-local-beacons-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
