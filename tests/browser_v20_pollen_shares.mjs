import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__pollenQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.pollenShares,map=game.mapData[game.zone];return {run:q,time:game.time,bag:game.bags,report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['split',1280,800],['concentrated',390,844]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__pollenQA.start());const initial=await page.evaluate(()=>__pollenQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__pollenQA.read()),wait=n=>page.evaluate(t=>__pollenQA.advance(t),n),go=(o,n=650)=>page.evaluate(([x,y,n])=>__pollenQA.move(x,y,n),[o.x,o.y,n]);
  const batch=async(n)=>{for(let i=0;i<n;i++)await act('#tideWorkshopAct');};
  await act('#trainingFromPause');await act('#startPollenShares');await act('#confirmAccept');await page.waitForFunction(()=>__pollenQA.read().run);
  const started=await read(),[sun,moon]=started.run.plot;
  check(label+' exactly eight unassigned units and a real drawn scene',started.run.free===8&&started.run.plot.every(p=>p.put===0)&&await page.evaluate(()=>__pollenQA.paint()));
  await go(sun);await batch(label==='split'?4:8);
  if(label==='split'){
   await act('#tideRefineAct');await go(moon);await batch(2);
  }else {
   await page.keyboard.press('y');check('a ninth allocation cannot happen either through keyboard or hidden touch button',(await read()).run.free===0&&!(await page.locator('#tideWorkshopAct').isVisible()));
  }
  const before=await read();
  check(label+' total preserved including the unit returned to the common reserve',before.run.free+before.run.plot.reduce((a,p)=>a+p.put,0)===8&&before.run.plot.map(p=>p.put).join()===(label==='split'?'3,2':'8,0'));
  await go(started.run.camp);await act('#tideWorkshopAct');
  const sow=await read(),[sn,mn]=sow.run.plot;
  check(label+' locked allocation creates exact, independent maturity ticks',sn.ready===sow.run.locked+95&&mn.ready===(label==='split'?sow.run.locked+147:null));
  await go(sun);
  const ticks=async target=>{const n=Math.round((await read()).time*60);assert.ok(target>=n,[target,n]);await wait(target-n);};
  await ticks(sn.ready-1);await page.keyboard.press('y');let dry=await read();
  check(label+' requested too early is rejected and collection cannot spend allocation twice',!dry.bag['leaf@0']&&dry.run.plot[0].picked===null&&!(await page.locator('#tideRefineAct').isVisible()));
  await ticks(sn.ready);await act('#tideWorkshopAct');const first=await read();
  check(label+' ripe crop transfers an exactly known number of samples',first.bag['leaf@0']===(label==='split'?1:3)&&first.run.plot[0].picked===sn.ready&&!(await page.locator('#tideWorkshopAct').isVisible()));
  await go(moon);
  if(label==='split'){
   const n=Math.round((await read()).time*60);if(n<mn.ready)await ticks(mn.ready);
   await act('#tideWorkshopAct');check('other crop needs its own true maturity and deposits distinct item',(await read()).bag['nectar@0']===1);
  }else{
   await page.keyboard.press('y');check('no pollen means isolated second plot never produces item',!(await read()).bag['nectar@0']&&!(await page.locator('#tideWorkshopAct').isVisible()));
  }
  await go(started.run.camp);await act('#tideWorkshopAct');const end=await read(),r=end.report?.pollenShares;
  check(label+' returns after actual collection and receipt records conserved inputs, independent output',end.report?.result==='won'&&r.free+r.plots.reduce((a,p)=>a+p.put,0)===r.total&&r.events.filter(p=>p.type==='harvest').length===(label==='split'?2:1));
  await act('#exitTraining');const restored=await read();
  check(label+' no permanent materials added and no errors or writes',restored.main===initial.main&&restored.saved===initial.saved&&!errors.length&&!writes.length);
  rows.push({label,r});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-pollen-shares-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
