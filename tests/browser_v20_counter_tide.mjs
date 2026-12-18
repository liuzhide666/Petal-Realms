import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__counterQA={
 start(){game.user='counter-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.counterTide,map=game.mapData[game.zone];return {run:q,time:game.time,report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,walls:map.rocks.filter(r=>r.counterTideWeir).length,drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_counter-fixture')}},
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
 for(const [label,width,height] of [['rescue',1280,800],['seal',390,844],['neglect',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__counterQA.start());const initial=await page.evaluate(()=>__counterQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__counterQA.read()),wait=n=>page.evaluate(t=>__counterQA.advance(t),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__counterQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startCounterTide');await act('#confirmAccept');await page.waitForFunction(()=>__counterQA.read().run);
  const {shelter,seal,crossings,camp}= (await read()).run;
  check(label+' isolated field actually paints at low quality',await page.evaluate(()=>__counterQA.paint()));
  const first=label==='seal'?seal:shelter;
  check(label+' moved to first real location',await go(first)<8);
  await act('#tideWorkshopAct');
  check(label+' first action and no phantom return',(await read()).run.first===(label==='seal'?'seal':'rescue')&&!(await read()).report);
  if(label==='neglect'){
   const target={x:shelter.x,y:shelter.y+38};
   await go(target);await wait(680);
   const done=await read();
   check(label+' actual reverse wave causes six follower hits and no return',done.report?.outcome==='follower-lost'&&done.report.counterTide.tailDamage===108&&done.report.counterTide.followerHP===0&&done.report.counterTide.end===null);
  }else{
   if(label==='rescue'){
    await go({x:shelter.x,y:shelter.y+38});await wait(120);
    const pressure=await read();
    check(label+' carrying before gate actually suffers reversible flood pressure',pressure.run.tailDamage>=18&&pressure.pressure>0&&pressure.run.follower.hp<100);
   }
   const second=label==='seal'?shelter:seal;
   check(label+' moved to second real location',await go(second)<8);
   await wait(55);await act('#tideWorkshopAct');
   const both=await read(),right=crossings[label==='seal'?'dry':'lee'],wrong=crossings[label==='seal'?'lee':'dry'];
   check(label+' action order installs real stones, sealed tide ceases',both.run.sealed&&both.run.rescued&&both.walls>=14&&both.run.route===(label==='seal'?'dry':'lee'));
   const at={x:wrong.x,y:wrong.y-62};await go(at);await go({x:wrong.x,y:wrong.y+61},46);
   const blocked=await read();
   check(label+' rejected opposite crossing physically, not just UI',blocked.p.y<wrong.y&&blocked.run.crossed===null);
   const danger=await read();await wait(130);
   const after=await read();check(label+' no extra pulse once sealed',danger.pressure===after.pressure&&danger.run.tailDamage===after.run.tailDamage);
   await go({x:right.x,y:right.y-61});await wait(60);await go({x:right.x,y:right.y+58});await wait(60);await go(camp);await wait(55);
   const cross=await read();
   check(label+' player and follower both crossed the selected channel on actual simulation steps',cross.run.crossed!==null&&cross.run.followerCrossed!==null&&Math.hypot(cross.run.follower.x-camp.x,cross.run.follower.y-camp.y)<91);
   check(label+' crossing does not silently finish',cross.run.end===null&&!cross.report);
   await act('#tideWorkshopAct');
   const won=await read();check(label+' completion once and no drops',won.report?.result==='won'&&won.report.counterTide.end!==null&&won.drops===0);
  }
  const done=await read();await act('#exitTraining');const restored=await read();
  check(label+' exact original role and save, no HTTP writes',initial.main===restored.main&&initial.saved===restored.saved&&!writes.length&&!errors.length);
  rows.push({label,proof:done.report.counterTide,pressure:done.pressure});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-counter-tide-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
