import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__fragmentQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.petalFragment,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,live:game.equipped.map(e=>({t:e.t,r:e.r,hp:e.hp,cd:e.cd})),bag:game.bags,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
 naturalContact(){const a=game.mapData[game.zone].living.find(e=>e.fragmentActor),p=game.p,e=game.equipped[0];
   a.x=p.x+orbitRadius(e.t,0,game.mode,e.r);a.y=p.y;a.speed=0;a.stunUntil=game.time+.5;p.angle=0;
   for(let i=0;i<5&&!game.trial.petalFragment.fragment;i++)update(1/60);
   syncHud(true);
 },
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
 for(const [label,width,height] of [['recover',1280,800],['expired',390,844],['retreat',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__fragmentQA.start());const read=()=>page.evaluate(()=>__fragmentQA.read()),before=await read();
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),step=n=>page.evaluate(n=>__fragmentQA.advance(n),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__fragmentQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startPetalFragment');await act('#confirmAccept');await page.waitForFunction(()=>__fragmentQA.read().run?.phase==='risk');
  const {run:q}=await read(),inter='#tideWorkshopAct',alt='#tideRefineAct';
  const move=async p=>check(label+' moves to actual point',(await go(p))<8);
  if(label==='retreat'){
   await act(alt);const r=(await read()).report;
   check('withdrawal while still pristine does not invent a fragment or pickup',r?.result==='interrupted'&&r.petalFragment.result==='retreat'&&r.petalFragment.fragment===null);
  }else{
   const initial=await read();
   check(label+' fragile but initially intact with no created item',initial.live[0].hp>0&&initial.run.fragment===null);
   if(label==='recover'){
    for(let i=0;i<18&&!(await read()).run.fragment;i++){
     const a=(await read()).actors[0];await go({x:a.x-91,y:a.y},40);await step(16);
    }
   }else{
    await page.evaluate(()=>__fragmentQA.naturalContact());
   }
   const damaged=await read(),f=damaged.run.fragment;
   if(!f)console.error(JSON.stringify({phase:damaged.run.phase,live:damaged.live[0],at:damaged.p,actors:damaged.actors}));
   check(label+' actual combat wore first slot enough to break',f?.slot===0&&damaged.live[0].hp===0&&damaged.live[0].cd>0&&f.expires-f.t===324);
   if(label==='recover'){
    await move(f);await act(inter);
    const repaired=await read();check(label+' isolated live cooldown really reduced exactly once',repaired.run.recovery?.before>repaired.run.recovery?.after&&Math.abs(repaired.live[0].cd-repaired.run.recovery.after)<1e-8&&repaired.run.events.filter(e=>e.id==='pick').length===1&&!(await page.locator(inter).isVisible()));
    check(label+' no temporary fragment contaminated the bag',JSON.stringify(repaired.bag)===JSON.stringify(initial.bag));
    await move(q.camp);await act(inter);const r=(await read()).report;
    check(label+' result is real recovery and return',r?.result==='won'&&r.petalFragment.result==='finish'&&r.petalFragment.recovery.slot===0);
    rows.push({label,receipt:r.petalFragment});
   }else{
    await move(q.camp);await step(328);
    check(label+' timed fragment expiry on the real simulation clock',(await read()).run.phase==='expired'&&!(await read()).run.recovery);
    await act(alt);const r=(await read()).report;
    check(label+' retreat remains possible after actual expiry',r?.result==='interrupted'&&r.petalFragment.result==='retreat');
    rows.push({label,receipt:r.petalFragment});
   }
  }
  await act('#exitTraining');const after=await read();check(label+' no account, inventory or campaign changes',before.main===after.main&&before.saved===after.saved&&!errors.length&&!writes.length);await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-petalFragment-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
