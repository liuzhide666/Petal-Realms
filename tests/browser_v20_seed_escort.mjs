import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__escortQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.seedEscort,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['escort',1280,800],['scout',390,844],['retreat',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__escortQA.start());const read=()=>page.evaluate(()=>__escortQA.read()),before=await read();
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),step=n=>page.evaluate(n=>__escortQA.advance(n),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__escortQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startSeedEscort');await act('#confirmAccept');await page.waitForFunction(()=>__escortQA.read().run?.phase==='choose');
  const {run:q}=await read(),inter='#tideWorkshopAct',alt='#tideRefineAct';
  const move=async p=>check(label+' actual movement',(await go(p))<8);
  const trail=async(until)=>{
   for(let i=0;i<22;i++){
    const state=await read();if(until(state.run))return true;
    await go(state.run.actor);await step(38);
   }
   return until((await read()).run);
  };
  if(label==='retreat'){
   await act(inter);await act(alt);const r=(await read()).report;
   check('retreat gives no completed route',r?.seedEscort?.result==='retreat'&&r?.result==='interrupted');
  }else{
   await act(label==='escort'?inter:alt);
   check(label+' the action chooses true control mode',(await read()).run.mode===label);
   await move(q.finish);check(label+' finish refuses while actor is separated',!(await page.locator(inter).isVisible())&&(await read()).run.separated);
   await go((await read()).run.actor);await step(10);
   check(label+' recovers actual lost companion',(await read()).run.events.some(x=>x.id==='lost')&&(await read()).run.events.some(x=>x.id==='found'));
   if(label==='scout'){
    await move(q.checks[0]);await act(inter);await move(q.checks[1]);await act(inter);
    check(label+' scouting in advance stores the two actual inspections',(await read()).run.checks.every(x=>x.seen));
   }else{
    for(let i=0;i<2;i++){
     check(label+' waits physically for danger '+i,await trail(q=>q.reason==='unscouted-'+i));await move(q.checks[i]);await act(inter);
    }
   }
   check(label+' NPC actually travels four nodes',await trail(q=>q.index===4&&q.phase==='confirm'));
   await move(q.finish);await act(inter);
   const end=(await read()).report;
   check(label+' complete with visited nodes, both inspected and lawful rendezvous',end?.result==='won'&&end.seedEscort.mode===label&&end.seedEscort.arrived===4&&end.seedEscort.inspected===2);
   rows.push({label,receipt:end.seedEscort});
  }
  await act('#exitTraining');const after=await read();check(label+' no account, inventory or campaign changes',before.main===after.main&&before.saved===after.saved&&!errors.length&&!writes.length);await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-seedEscort-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
