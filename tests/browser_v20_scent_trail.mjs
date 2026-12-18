import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__scentQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.scentTrail,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['north',1280,800],['south',390,844],['exit-early',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();
  await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__scentQA.start());
  const read=()=>page.evaluate(()=>__scentQA.read()),before=await read(),go=(p,n=650)=>page.evaluate(([x,y,n])=>__scentQA.move(x,y,n),[p.x,p.y,n]);
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click();
  await act('#trainingFromPause');await act('#startScentTrail');await act('#confirmAccept');await page.waitForFunction(()=>__scentQA.read().run?.phase==='mark');
  const {run:q}=await read(), alt='#tideRefineAct',inter='#tideWorkshopAct';
  if(label==='exit-early'){
   await act(inter);const early=await read();
   check(label+' genuinely returns without a false discovery',early.report?.scentTrail?.result==='abandon'&&early.report.scentTrail.crumbTick===null&&early.report.result==='interrupted');
  }else{
   const lane=q.lanes.find(v=>v.kind===label),other=q.lanes.find(v=>v.kind!==label);
   await go(q.sample);await act(inter);
   check(label+' cannot activate darkness or take evidence before marking all three',(await read()).run.crumbTick===null&&(await read()).run.blocked===1);
   await go(lane.nodes[0]);await act(alt);const stamped=await read();
   check(label+' stores actual player coordinates, not a nominal waypoint',stamped.run.marks[0].x===stamped.p.x&&stamped.run.marks[0].y===stamped.p.y&&stamped.run.lane===label);
   await go(other.nodes[1]);
   check(label+' other lane cannot counterfeit your second marker',!(await page.locator(alt).isVisible())&&(await read()).run.marks.length===1);
   for(let j=1;j<3;j++){await go(lane.nodes[j]);await act(alt);}
   await go(q.sample);await act(inter);
   const faded=await read();check(label+' real in-world discovery starts reverse checks',faded.run.crumbTick!==null&&faded.run.phase==='return'&&faded.run.reads.length===0&&await page.evaluate(()=>__scentQA.paint()));
   await go(faded.run.marks[0]);
   check(label+' cannot read own first marker before third',!(await page.locator(alt).isVisible()));
   await go(q.camp);await act(inter);
   const blocked=await read();check(label+' arrival alone cannot claim used trail',blocked.run.blocked===2&&blocked.report==null);
   for(const j of [2,1,0]){await go(faded.run.marks[j]);await act(alt);}
   await go(q.camp);await act(inter);
   const end=await read(),r=end.report?.scentTrail;
   check(label+' ordered physical coordinate receipts confirm full return',r?.result==='exit'&&r.reads.map(x=>x.k).join() === '2,1,0'&&r.endTick>r.crumbTick&&end.report.result==='won');
   rows.push({label,evidence:r});
  }
  await act('#exitTraining');await page.waitForFunction(()=>__scentQA.read().main!==null);
  const after=await read();
  check(label+' main state and save remain byte-for-byte untouched',before.main===after.main&&before.saved===after.saved&&!writes.length&&!errors.length);
  await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-scent-trail-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
