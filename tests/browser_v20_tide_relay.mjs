import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__relayQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.tideRelay,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['direct',1280,800],['drop',390,844],['retreat',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__relayQA.start());const read=()=>page.evaluate(()=>__relayQA.read()),before=await read();
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),step=n=>page.evaluate(n=>__relayQA.advance(n),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__relayQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startTideRelay');await act('#confirmAccept');await page.waitForFunction(()=>__relayQA.read().run?.item.stage==='stage');
  const {run:q}=await read(),inter='#tideWorkshopAct',alt='#tideRefineAct';
  const move=async p=>check(label+' actual physical approach',(await go(p))<8);
  const qread=async()=> (await read()).run;
  if(label==='retreat'){
   await act(alt);const r=(await read()).report;check('leave without dropping or delivering any good',r?.result==='interrupted'&&r.tideRelay.ended==='retreat'&&r.tideRelay.item.stage==='returned');
  }else{
   await move(q.docks[1]);check(label+' cannot start at the wrong dock',!(await page.locator(inter).isVisible()));
   for(let i=0;i<3;i++){
    await move(q.docks[i]);await act(inter);
    const carried=await qread(),first=carried.carryHistory.at(-1);
    check(label+' actual custody of one object leg '+i,carried.item.stage==='carry'&&carried.item.id==='relay-1'&&first.deadline-first.t===[116,175,136][i]);
    if(label==='drop'&&i===1){
     const mid={x:(q.docks[1].x+q.docks[2].x)/2,y:(q.docks[1].y+q.docks[2].y)/2};await move(mid);await step(180);
     let dropped=await qread();check('expiry actually drops the unique object without any second handoff',dropped.item.stage==='dropped'&&dropped.item.leg===1&&dropped.events.filter(e=>e.id==='hand').length===1);
     await move(q.docks[2]);check('next dock cannot complete while object remains on floor',!(await page.locator(inter).isVisible()));
     await move(dropped.item);await act(inter);check('same world object can be recovered once',(await qread()).item.stage==='carry'&&(await qread()).item.id===dropped.item.id);
    }
    await move(q.docks[i+1]);await act(inter);const handed=await qread();
    check(label+' physically handed exactly one leg '+i,handed.item.leg===i+1&&handed.events.filter(e=>e.id==='hand').length===i+1);
   }
   await move(q.camp);await act(inter);const end=(await read()).report;
   check(label+' locally completed with three real sequential contributions and no duplicate goods',end?.result==='won'&&end.tideRelay.item.id==='relay-1'&&end.tideRelay.ended==='settle'&&end.tideRelay.item.stage==='delivered');
   rows.push({label,receipt:end.tideRelay});
  }
  await act('#exitTraining');const after=await read();check(label+' no account, inventory or campaign changes',before.main===after.main&&before.saved===after.saved&&!errors.length&&!writes.length);await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-tideRelay-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
