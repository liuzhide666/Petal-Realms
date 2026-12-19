import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__tetherQA={
 start(){game.user='tether-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.tetherEscape,map=game.mapData[game.zone];return {run:q,time:game.time,report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,walls:map.rocks.filter(r=>r.tetherShelter).length,dashing:game.p.dashTime,max:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_tether-fixture')}},
 move(x,y,n=650){const p=game.p;joy.id=-31;
   for(let i=0;i<n;i++){const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<6||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}
   joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 lowHP(){game.p.hp=4;game.p.lastHit=0;},
 paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height,kind] of [['near',1280,800,'short'],['shelter',390,844,'cover'],['fatal',568,320,'short']]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__tetherQA.start());const initial=await page.evaluate(()=>__tetherQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__tetherQA.read()),wait=n=>page.evaluate(t=>__tetherQA.advance(t),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__tetherQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startTetherEscape');await act('#confirmAccept');await page.waitForFunction(()=>__tetherQA.read().run);
  const opening=await read(),goal=opening.run.routes[kind];
  check(label+' truly low-health start and two physical first-scene rocks',opening.p.hp/opening.max<.39&&opening.walls===2&&await page.evaluate(()=>__tetherQA.paint()));
  await page.keyboard.press('q');await go(goal,32);const locked=await read();
  check(label+' old move and dodge cannot circumvent restraint',locked.p.x===opening.p.x&&locked.p.y===opening.p.y&&locked.run.cut===null&&locked.dashing===0);
  check(label+' contextual unhook visibly available from exact rooted position',await page.locator('#tideWorkshopAct').isVisible());
  await act('#tideWorkshopAct');const cut=await read();
  check(label+' accepted unhook without any movement and no accidental finish',cut.run.cut!==null&&cut.run.phase==='free'&&!cut.report&&cut.run.travel===0);
  if(kind==='cover'){
   await go({x:cut.p.x+90,y:cut.p.y+181});await go(goal);
  }else{
   await go(goal);const stop=await read(),n=Math.round(stop.time*60),p=(67-n%98+98)%98||98;
   await wait(p-1);
   if(label==='fatal')await page.evaluate(()=>__tetherQA.lowHP());
   await wait(1);
  }
  const survived=await read();
  if(label==='fatal'){
   check(label+' same active escape area and exact lethal loss cannot award safe withdrawal '+JSON.stringify({report:survived.report?.tetherEscape,p:survived.p,result:survived.report?.result}),survived.report?.result==='failed'&&survived.report.tetherEscape.trace.at(-1)?.damage===4&&survived.report.tetherEscape.finish===null&&survived.p.hp===0);
  }else{
   check(label+' true displacement to actual chosen route before confirmation',survived.run.arrived===kind&&survived.run.travel>130&&!survived.report&&Math.hypot(survived.p.x-goal.x,survived.p.y-goal.y)<12);
   check(label+' separate actual incoming hazard costs',kind==='cover'?survived.run.hurt===0:survived.run.hurt>0&&survived.p.hp<opening.p.hp);
   await act('#tideWorkshopAct');const done=await read();
   check(label+' actual verified retreat, no reward',done.report?.outcome==='withdrawn'&&done.report.tetherEscape.route===kind&&done.drops===0);
  }
  const receipt=await read();rows.push({label,proof:receipt.report.tetherEscape});
  await act('#exitTraining');const restored=await read();
  check(label+' exact original role and save restored, no HTTP writes',initial.main===restored.main&&initial.saved===restored.saved&&!writes.length&&!errors.length);
  await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-tether-escape-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
