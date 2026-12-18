import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__relayQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.shieldRelay,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},wear:game.equipped.slice(0,2).map(e=>({hp:e.hp,cd:e.cd})),guard:actMode(),r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['keyboard',1280,800],['touch-guard',390,844],['same-slot',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__relayQA.start());const read=()=>page.evaluate(()=>__relayQA.read()),before=await read();
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),step=n=>page.evaluate(n=>__relayQA.advance(n),n);
  await act('#trainingFromPause');await act('#startShieldRelay');await act('#confirmAccept');await page.waitForFunction(()=>__relayQA.read().run?.phase==='ready');
  const orig=await read();check(label+' begins with two physical wear states',orig.slots.slice(0,2).join(',')==='shell,shell'&&orig.wear.every(x=>x.hp>22&&x.cd===0));
  await act('#tideWorkshopAct');
  if(mobile)await page.locator('#touchDef').dispatchEvent('pointerdown',{pointerId:327,pointerType:'touch',bubbles:true});
  else await page.keyboard.down('Shift');
  check(label+' real guard control held',(await read()).guard==='defend');
  await step(90);
  if(label==='same-slot')await step(250);
  else{for(const j of [83,83,83]){await act('#tideRefineAct');await step(j);}}
  if(mobile)await page.locator('#touchDef').dispatchEvent('pointerup',{pointerId:327,pointerType:'touch',bubbles:true});else await page.keyboard.up('Shift');
  const end=await read(),r=end.report?.shieldRelay;
  if(label==='same-slot'){
   check(label+' same physical slot does not get false repeat credit',r?.blocks.length===1&&r.misses.length===3&&r.misses.every(x=>x.reason==='repeat-slot')&&end.report.result==='failed');
   check(label+' rejected repeat does not consume other petal',end.wear[1].hp===orig.wear[1].hp);
  }else{
   check(label+' alternating four impacts accepted with recorded actual per-slot wearer',r?.blocks.map(x=>x.slot).join(',')==='0,1,0,1'&&r.misses.length===0&&end.report.result==='won');
   check(label+' gameplay wear matches the ledger rather than a display counter',end.report.durabilityLost===44&&r.blocks.every(b=>Math.abs(b.before-b.after-11)<1e-7)&&Math.abs(end.wear[1].hp-r.blocks.at(-1).after)<1e-7&&end.wear[0].hp>=orig.wear[0].hp-22);
  }
  await act('#exitTraining');const after=await read();check(label+' actual main save left unchanged',before.main===after.main&&before.saved===after.saved&&!errors.length&&!writes.length);rows.push({label,receipt:r});await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-shield-relay-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
