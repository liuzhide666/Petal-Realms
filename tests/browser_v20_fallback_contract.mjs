import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__contractQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.fallbackContract,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['full',1280,800],['partial',390,844],['stop',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__contractQA.start());const initial=await page.evaluate(()=>__contractQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__contractQA.read()),wait=n=>page.evaluate(t=>__contractQA.advance(t),n),go=p=>page.evaluate(([x,y])=>__contractQA.move(x,y),[p.x,p.y]);
  await act('#trainingFromPause');await act('#startFallbackContract');await act('#confirmAccept');await page.waitForFunction(()=>__contractQA.read().run);
  const {run:{camp,counter,signal,scrap,ledger}}=await read();
  check(label+' occupied camp and canvas draws',await page.evaluate(()=>__contractQA.paint()));
  await act('#tideWorkshopAct');const started=await read();
  check(label+' deadline starts only at actual confirmation',started.run.deadline-started.run.begin===102&&!started.report);
  if(label==='full'){
   await go(counter);const arrival=await read();
   check('walk reaches real counter before deadline '+arrival.time+' / '+arrival.run.deadline,arrival.time*60<=arrival.run.deadline&&Math.hypot(arrival.p.x-counter.x,arrival.p.y-counter.y)<=counter.r);
   await act('#tideWorkshopAct');
  }else{
   await wait(103);const late=await read();
   check(label+' real simulation missed by one tick',late.run.state==='choice'&&late.run.missed===late.run.deadline+1&&!late.report);
   if(label==='stop')await act('#tideRefineAct');
   else {
    await act('#tideWorkshopAct');await go(ledger);
    check('cannot skip light and pickup',!await page.locator('#tideWorkshopAct').isVisible()&&!(await read()).report);
    await go(scrap);check('cannot collect before signalling',!await page.locator('#tideWorkshopAct').isVisible());
    await go(signal);await act('#tideWorkshopAct');check('post cannot be triggered again',!await page.locator('#tideWorkshopAct').isVisible());
    await go(scrap);await act('#tideWorkshopAct');await go(ledger);await act('#tideWorkshopAct');
   }
  }
  const done=await read(),receipt=done.report?.fallbackContract;
  check(label+' unique and correct final score',receipt?.final===label&&receipt.score==={full:5,partial:2,stop:0}[label]&&receipt.events.filter(e=>['full','partial','stop'].includes(e.type)).length===1&&done.report.result===(label==='stop'?'interrupted':'won'));
  await act('#exitTraining');const restored=await read();check(label+' intact main snapshot and zero writes',restored.main===initial.main&&restored.saved===initial.saved&&!errors.length&&!writes.length);
  rows.push({label,proof:receipt});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-fallback-contract-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
