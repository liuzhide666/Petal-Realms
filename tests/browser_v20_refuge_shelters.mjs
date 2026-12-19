import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__refugeQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.refugeShelters,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['match',1280,800],['mixed',390,844],['retreat',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__refugeQA.start());const read=()=>page.evaluate(()=>__refugeQA.read()),before=await read();
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),step=n=>page.evaluate(n=>__refugeQA.advance(n),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__refugeQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startRefugeShelters');await act('#confirmAccept');await page.waitForFunction(()=>__refugeQA.read().run?.phase==='place');
  const {run:q}=await read(),inter='#tideWorkshopAct',alt='#tideRefineAct';
  const move=async p=>check(label+' real movement',(await go(p))<8);
  const [wet,tired,family]=q.arrivals,[warm,rest]=q.shelterSites;
  const near=async (loc)=>{await move(loc);await act(inter);};
  if(label==='retreat'){
   await near(tired);await move(q.camp);await act(alt);check('cancel carries no occupant and no cost',!(await read()).run.carry&&(await read()).run.stock===2);
   await act(alt);const r=(await read()).report;check('safe retreat keeps no placement or unearned supplies',r?.result==='interrupted'&&r.refugeShelters.placed.length===0&&r.refugeShelters.retrieved===0);
  }else{
   if(label==='match'){
    await near(wet);await near(warm);await near(tired);await move(warm);await act(inter);
    const full=await read();check('one-seat camp cannot accept second and names valid alternative',full.run.carry.id==='tired'&&full.run.shelterSites[0].beds.length===1&&(await page.locator(inter).textContent()).includes('南休息营'));
    await near(rest);await near(family);await near(rest);
   }else{
    await near(tired);await near(warm);await near(wet);await near(rest);await near(family);await near(rest);
   }
   let now=(await read()).run;
   check(label+' all actual occupancy, no duplicate or invented extra seats',now.placed.length===3&&new Set(now.placed.map(e=>e.arrival)).size===3&&now.shelterSites.map(e=>e.beds.length).join('/')==='1/2');
   check(label+' real resource and route tradeoff',now.stock===(label==='match'?2:0)&&now.openedLane===(label==='match'?'rest':'warm'));
   await move(now.openedLane==='warm'?rest:warm);
   check(label+' wrong supply location cannot generate collected item',!(await page.locator(inter).isVisible())&&(await read()).run.retrieved===0);
   await near(now.openedLane==='warm'?warm:rest);
   check(label+' correct place gives exactly one real supply',!(await page.locator(inter).isVisible())&&(await read()).run.retrieved===1);
   await near(q.camp);const end=(await read()).report;
   check(label+' real occupancy and route recap returned',end?.result==='won'&&end.refugeShelters.result==='finish'&&end.refugeShelters.retrieved===1&&end.refugeShelters.openedLane===now.openedLane);
   rows.push({label,receipt:end.refugeShelters});
  }
  await act('#exitTraining');const after=await read();check(label+' no account, inventory or campaign changes',before.main===after.main&&before.saved===after.saved&&!errors.length&&!writes.length);await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-refugeShelters-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
