import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__keyQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.doubleKey,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['high',1280,800],['low',390,844],['early',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__keyQA.start());const read=()=>page.evaluate(()=>__keyQA.read()),before=await read(),go=(p,n=650)=>page.evaluate(([x,y,n])=>__keyQA.move(x,y,n),[p.x,p.y,n]);
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click();
  await act('#trainingFromPause');await act('#startDoubleKey');await act('#confirmAccept');await page.waitForFunction(()=>__keyQA.read().run?.phase==='collect');
  const {run:q}=await read(),inter='#tideWorkshopAct';
  if(label==='early'){await act(inter);const end=await read();check(label+' voluntary exit earns no gate receipt',end.report?.doubleKey?.result==='withdraw'&&end.report.result==='interrupted');}
  else{
   await go(q.sample,150);
   const closed=await read();check(label+' wall prohibits accessing an unearned seal',closed.p.x<=q.wallX&&closed.run.entered===null);
   const order=label==='high'?['high','low']:['low','high'];
   await go(q[order[0]]);await act(inter);await go(q.door);await act(inter);
   const denied=await read();check(label+' one mechanism alone cannot open the real gate',denied.run.wrong===1&&denied.run.latched===null);
   await go(q[order[1]]);await act(inter);await go(q.door);await act(inter);
   const unlocked=await read();check(label+' unlock exact action order and no teleport',unlocked.run.steps.slice(0,2).map(s=>s.id).join(',')===(label==='high'?'mark,key':'key,mark')&&unlocked.run.latched!==null&&unlocked.run.entered===null&&unlocked.p.x<=q.wallX);
   await go(q.sample);await act(inter);
   const inspected=await read();check(label+' physical crossing is after unlock and returns are tracked',inspected.run.entered?.t>inspected.run.latched&&inspected.run.phase==='return'&&inspected.report==null);
   await go(q.camp);await act(inter);
   const end=await read();check(label+' actual camp return freezes successful chain',end.report?.doubleKey?.result==='home'&&end.report.doubleKey.steps.at(-1).id==='home'&&end.report.result==='won');rows.push({label,proof:end.report.doubleKey});
  }
  await act('#exitTraining');const after=await read();check(label+' protects main state and disk',before.main===after.main&&before.saved===after.saved&&!errors.length&&!writes.length);await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-double-key-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
