import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__sampleQA={
 start(name){game.user='role-link-'+name;game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.roleShifts,map=game.mapData[game.zone];return {run:q?{camp:q.camp,shifts:q.shifts,scouts:q.scouts,supplies:q.supplies,finish:q.finish,link:!!q.link,meet:!!(q.link&&PetalRoleLink.atMeet(q)),peer:q.link&&PetalRoleLink.fresh(q),playerRole:q.playerRole,stage:q.stage,work:q.work,proofs:q.proofs,handoffs:q.handoffs,fallback:q.fallback}:null,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
 stale(key){const q=game.trial.commissionSwap;return PetalMutualCommission.accept(q,this.tickets.find(x=>x.key===key),game.p,Math.round(game.time*60));},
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
 const c=await browser.newContext({viewport:{width:1280,height:800}}),errors=[],writes=[];
 const create=async name=>{const page=await c.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(n=>__sampleQA.start(n),name);
  const act=id=>page.locator(id).click(),read=async()=>(await page.evaluate(()=>__sampleQA.read())).run,step=n=>page.evaluate(n=>__sampleQA.advance(n),n);await act('#trainingFromPause');
  await page.locator('#roleShiftCode').fill('WORK8');await act('#startRoleShiftPair');await act('#confirmAccept');await page.waitForFunction(()=>__sampleQA.read().run?.link);
  return {page,act,read,step,move:v=>page.evaluate(([x,y])=>__sampleQA.move(x,y),[v.x,v.y])};
 };
 const A=await create('A'),B=await create('B'),inter='#tideWorkshopAct',alt='#tideRefineAct';
 const tick=async()=>{for(let i=0;i<5;i++){await A.step(1);await B.step(1);await new Promise(r=>setTimeout(r,44));}};
 await A.act(inter);await B.act(inter);await tick();check('matching initial role is truly distinguishable',(await A.read()).playerRole==='scout'&&(await B.read()).playerRole==='scout');
 await B.act(alt);await tick();check('duplicate role fixed only by actual camp action',(await B.read()).playerRole==='supply');
 for(let stage=0;stage<2;stage++){
  for(const X of [A,B]){const q=await X.read(),pos=q.playerRole==='scout'?q.scouts[stage]:q.supplies[stage];await X.move(pos);await X.act(inter);await X.move(q.shifts[stage]);}
  await tick();check('both roles have peer-recorded real duties stage '+stage,(await A.read()).proofs.some(p=>p.stage===stage&&p.who==='local-peer')&&(await B.read()).proofs.some(p=>p.stage===stage&&p.who==='local-peer'));
  const ready=async(X,label)=>{for(let i=0;i<8;i++){if((await X.read()).meet&&await X.page.locator(inter).isVisible())return;await tick();}throw Error(label+JSON.stringify(await X.read()));};
  await ready(A,'first awaits exact partner at stage '+stage);await A.act(inter);await tick();await ready(B,'second awaits historical same-stage partner '+stage);await B.act(inter);await tick();
  check('independently confirmed after the other side moves forward '+stage,(await A.read()).stage===stage+1&&(await B.read()).stage===stage+1);
 }
 for(const X of [A,B]){await X.move((await X.read()).finish);await X.act(inter);const e=await X.page.evaluate(()=>__sampleQA.read());check('two real local peer handoffs frozen',e.report?.roleShifts?.handoffs.every(x=>x.mode==='local-peer')&&e.report.roleShifts.handoffs.length===2);}
 check('no server writes or runtime errors',!errors.length&&!writes.length);
 await c.close();
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-roleShifts-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
