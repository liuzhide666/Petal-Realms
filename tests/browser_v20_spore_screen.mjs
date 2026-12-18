import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__sporeQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.sporeScreen,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['screen',1280,800],['bypass',390,844],['retreat',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__sporeQA.start());const read=()=>page.evaluate(()=>__sporeQA.read()),before=await read();
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),step=n=>page.evaluate(n=>__sporeQA.advance(n),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__sporeQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startSporeScreen');await act('#confirmAccept');await page.waitForFunction(()=>__sporeQA.read().run?.stage==='out');
  const {run:q}=await read(),inter='#tideWorkshopAct',alt='#tideRefineAct';
  const move=async p=>check(label+' actual walk',(await go(p))<8);
  const southL={x:q.camp.x+14,y:q.bypass.y+22},southR={x:q.end.x-7,y:q.bypass.y+22};
  const walkAround=async()=>{await move(southL);await move(q.bypass);await move(southR);await move(q.end);};
  if(label==='retreat'){
   await act(alt);const r=(await read()).report;
   check('retreat has no sample, filter or exposure consumption',r?.sporeScreen?.result==='retreat'&&r.sporeScreen.screens===1&&!r.sporeScreen.sample&&r.sporeScreen.dose===0);
  }else{
   if(label==='screen'){
    await move(q.pole);await act(alt);
    check(label+' unique real screen use',(await read()).run.screens===0&&!(await page.locator(alt).isVisible()));
    let state=await read();const effect={x:state.run.mist.x,y:q.pole.y};
    await move(effect);await step(4);state=await read();
    check(label+' actual center degree reduced to at most one under screen',state.run.level<=1&&state.run.dose>0);
    const shown=await page.locator('#eventRibbon').textContent();
    check(label+' accessible numeric concentration and screen time',shown.includes('当前浓度 '+state.run.level+'/3')&&shown.includes('秒'));
    await step(480);state=await read();const target={x:state.run.mist.x,y:state.run.mist.y};await move(target);state=await read();
    check(label+' actual concentration rises once screen expires',state.run.level===3);
    await move(q.end);
   }else{
    await walkAround();await act(inter);check(label+' premature endpoint cannot fake sample',!(await read()).run.sample);
    await move(southR);await move(q.bypass);await act(inter);await move(southR);await move(q.end);
    check(label+' real bypass keeps filter and zero exposure',(await read()).run.screens===1&&(await read()).run.dose===0);
   }
   await act(inter);
   await move(southR);await move(q.bypass);await move(southL);await move(q.camp);await act(inter);
   const end=(await read()).report;
   check(label+' receipt has chosen actual route, sample and budget',end?.result==='won'&&end.sporeScreen.route===label&&end.sporeScreen.sample&&end.sporeScreen.screens===(label==='screen'?0:1));
   rows.push({label,receipt:end.sporeScreen});
  }
  await act('#exitTraining');const after=await read();check(label+' no account, inventory or campaign changes',before.main===after.main&&before.saved===after.saved&&!errors.length&&!writes.length);await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-sporeScreen-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
