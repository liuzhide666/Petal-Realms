import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__lampQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.lampScreen,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,lamp:m.lampMoth,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['light',1280,800],['shade',390,844],['retreat',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__lampQA.start());
  const read=()=>page.evaluate(()=>__lampQA.read()),before=await read(),go=(p,n=650)=>page.evaluate(([x,y,n])=>__lampQA.move(x,y,n),[p.x,p.y,n]);
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(), step=n=>page.evaluate(n=>__lampQA.advance(n),n);
  await act('#trainingFromPause');await act('#startLampScreen');await act('#confirmAccept');await page.waitForFunction(()=>__lampQA.read().run?.phase==='choose');
  const start=await read(),q=start.run,alt='#tideRefineAct',main='#tideWorkshopAct';
  check(label+' two native tagged bodies, not counters',start.actors.filter(v=>v.lamp).length===2);
  if(label==='retreat'){
    await act(main);check(label+' real retreat does not award gate finish',(await read()).report?.lampScreen?.result==='retreat');
  }else{
   await go(q.gate,290);const blocked=await read();check(label+' closed gate genuinely arrests eastward motion',blocked.p.x<=q.gate.x-43&&blocked.report==null);
   await go(q.switch);await act(label==='shade'?alt:main);
   const chosen=await read();check(label+' commits only one switch route',chosen.run.choice===label&&!(await page.locator(alt).isVisible()));
   await step(170);
   const pushed=await read(),wanted=label==='shade'?q.beacon:q.edge;
   check(label+' actual two actors traveled near the appropriate target',pushed.actors.filter(z=>z.lamp&&Math.hypot(z.x-wanted.x,z.y-wanted.y)<=wanted.r).length===2);
   await go(q.gate);await act(main);
   const end=await read(),proof=end.report?.lampScreen;
   check(label+' physical gate confirmation and distinct evidence',proof?.result==='gate'&&proof.doorEntered&&Math.hypot(proof.doorEntered.x-q.gate.x,proof.doorEntered.y-q.gate.y)<=q.gate.r&&(label==='shade'?proof.arrivals.length===2&&!proof.firstSight:proof.firstSight&&proof.arrivals.length===0));
   rows.push({label,proof});
  }
  await act('#exitTraining');const end=await read();
  check(label+' no main save changes or real account writes',before.main===end.main&&before.saved===end.saved&&!errors.length&&!writes.length);
  await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-lamp-screen-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
