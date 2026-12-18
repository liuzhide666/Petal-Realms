import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__provisionsQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.commonProvisions,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['lamp',1280,800],['supply',390,844],['retreat',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__provisionsQA.start());const read=()=>page.evaluate(()=>__provisionsQA.read()),before=await read();
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),go=(p,n=650)=>page.evaluate(([x,y,n])=>__provisionsQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startCommonProvisions');await act('#confirmAccept');await page.waitForFunction(()=>__provisionsQA.read().run?.phase==='plan');
  const {run:q}=await read(),inter='#tideWorkshopAct';
  if(label==='retreat'){await act(inter);const end=await read();check(label+' original departure can be safely abandoned without spending',end.report?.commonProvisions?.budget===3&&end.report.result==='interrupted');}
  else{
   await go(q[label]);await act(inter);const spent=await read();
   check(label+' physical choice spends same finite budget',spent.run.chosen===label&&spent.run.cash===0);
   const other=label==='lamp'?'supply':'lamp';
   await go(q[other]);check(label+' cannot buy other benefit with same stock',!(await page.locator(inter).isVisible())&&(await read()).run.chosen===label);
   await go(q.dark,190);const lane=await read();
   if(label==='lamp')check(label+' illuminated shortcut genuinely walkable',lane.run.lit&&Math.hypot(lane.p.x-q.dark.x,lane.p.y-q.dark.y)<8&&lane.run.healed===0);
   else{
    check(label+' undisclosed shortcut remains physically blocked',!lane.run.lit&&Math.hypot(lane.p.x-q.dark.x,lane.p.y-q.dark.y)>=q.dark.r);
    await go(q.healthPad);const pre=await read();await act(inter);const post=await read();
    check(label+' healing is native, effective and unique',post.p.hp>pre.p.hp&&post.run.healed===post.p.hp-pre.p.hp&&!(await page.locator(inter).isVisible()));
   }
   await go(label==='lamp'?q.finish:{x:q.finish.x,y:q.healthPad.y});
   if(label==='supply')await go(q.finish);
   await act(inter);const end=await read();check(label+' actual destination freezes the alternative and its measured effects',end.report?.commonProvisions?.selected===label&&end.report.commonProvisions.trace.at(-1).id==='finish'&&end.report.result==='won');rows.push({label,receipt:end.report.commonProvisions});
  }
  await act('#exitTraining');const after=await read();check(label+' budget remains isolated from formal progress',before.main===after.main&&before.saved===after.saved&&!errors.length&&!writes.length);await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-common-provisions-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
