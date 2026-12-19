import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__vaneQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.windVane,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},force:game.trial?.windVane?PetalWindVane.force(game.trial.windVane,game.p):0,r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['turn',1280,800],['calm',390,844],['withdraw',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__vaneQA.start());const read=()=>page.evaluate(()=>__vaneQA.read()),before=await read();
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),step=n=>page.evaluate(n=>__vaneQA.advance(n),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__vaneQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startWindVane');await act('#confirmAccept');await page.waitForFunction(()=>__vaneQA.read().run?.phase==='ready');
  const {run:q}=await read(),inter='#tideWorkshopAct';await act(inter);
  if(label==='withdraw'){await act(inter);const end=await read();check(label+' real exit grants no collection',end.report?.windVane?.result==='withdraw'&&end.report.windVane.sample===null);}
  else{
   if(label==='turn'){await go(q.switch);await act('#tideRefineAct');check(label+' actual orientation flipped at switch',(await read()).run.facing===1);}
   await go(q.specimen);
   let state=await read();
   if(label==='calm'){
    if(state.run.wind!==1){
     const elapsed=(state.run.last-state.run.begin)%204;
     await step((80-elapsed+204)%204);
    }
    state=await read();
    const d0=state.p.x;await step(9);const d1=await read();
    check(label+' real west wind pushes the stationary player and cannot qualify sample',d1.p.x<d0-4&&d1.force<0&&d1.run.calm===0);
    await act(inter);check(label+' actively refused unstable specimen',(await read()).run.refusals===1);
   }
   for(let i=0;i<40&&(await read()).run.calm<23;i++){
    state=await read();if(Math.hypot(state.p.x-q.specimen.x,state.p.y-q.specimen.y)>q.specimen.r-7)await go(q.specimen);
    await step(8);
   }
   state=await read();check(label+' continuous real stability',state.run.calm>=23);
   await act(inter);const held=await read();
   check(label+' sample stored measured wind and true near-position with no early finish',held.run.sample?.calm>=23&&held.report==null&&held.run.sample.x===held.p.x&&(held.run.sample.facing===held.run.sample.wind||held.run.sample.wind===2));
   await go(q.origin);await act(inter);const end=await read();
   check(label+' genuinely returned to original shed',end.report?.windVane?.result==='done'&&end.report.windVane.done>end.report.windVane.sample.t&&end.report.result==='won');rows.push({label,receipt:end.report.windVane});
  }
  await act('#exitTraining');const after=await read();check(label+' unchanged exact main save and network',before.main===after.main&&before.saved===after.saved&&!errors.length&&!writes.length);await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-wind-vane-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
