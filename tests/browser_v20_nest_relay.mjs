import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__nestQA={
 start(){game.user='nest-fixture';game.guest=false;const s=baseSave();s.p.level=30;initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){return {nest:game.trial?.nest,time:game.time,p:[game.p.x,game.p.y],zone:game.zone,foes:game.mapData[game.zone].living.filter(m=>m.nestRole&&!m.dead).map(m=>[m.id,m.nestRole]),hp:game.p.hp,last:recentTrialReports[0],report:game.trial?.report,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_nest-fixture')}},
 move(x,y){const p=game.p,map=game.mapData[game.zone];const lane=E.traceRoute(map.rocks,{width:W,height:H},[{x:p.x,y:p.y},{x,y}],p.r)[0];if(!lane)throw Error('unwalkable nest route');
  for(const point of lane.slice(1)){joy.id=-15;for(let i=0;i<650;i++){const dx=point.x-p.x,dy=point.y-p.y,d=Math.hypot(dx,dy);if(d<8||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}if(game.dead||game.paused)break;}
  joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 fight(){const p=game.p,m=game.mapData[game.zone].living.find(m=>m.nestRole==='sentry'&&!m.dead),hp=m.hp;
  joy.id=-16;
  for(let i=0;i<1800&&!m.dead&&!game.dead&&!game.paused;i++){
   const dx=m.x-p.x,dy=m.y-p.y,d=Math.hypot(dx,dy),range=p.r+m.r+30,sgn=d>range+10?1:d<range-10?-1:0;
   joy.dx=d?dx/d*sgn:0;joy.dy=d?dy/d*sgn:0;
   if(i%90===0){activeSkill('storm');activeSkill('barrier');activeSkill('overdrive');activeSkill('volley');}
   if(i%120===0)activeSkill('heal');
   update(1/60);
  }
  joy.id=null;joy.dx=joy.dy=0;syncHud(true);return {killed:!!m.dead,actual:hp-m.hp,playerHP:p.hp,alive:!game.dead,time:game.time};
 },
 injury(guard){game.mode=guard?'defend':'normal';game.p.lastHit=-80;game.p.dashIFrames=0;const value=damagePlayer(19,'对照蚁爪');syncHud(true);return value},
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};





const rows=[];
try{
 for(const [label,width,height,plan,violation] of [['desktop',1280,800,'protect',false],['phone',390,844,'clear',false],['damaged',1280,800,'protect',true]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__nestQA.start());const original=await page.evaluate(()=>__nestQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),step=()=>act('#tideWorkshopAct'),read=()=>page.evaluate(()=>__nestQA.read()),move=(x,y)=>page.evaluate(([a,b])=>__nestQA.move(a,b),[x,y]);
  await act('#trainingFromPause');await page.locator('#nestPlan').selectOption(plan);await act('#startNestRelay');await act('#confirmAccept');
  await page.waitForFunction(()=>__nestQA.read().nest);
  const early=await read(),{egg,home}=early.nest;
  check(label+' five real hostile entities, not a fake egg reward at start',early.zone==='ant'&&early.foes.length===5&&!early.nest.held);
  await page.keyboard.down('Shift');
  await move(egg.x-490,egg.y-380);await move(egg.x+135,egg.y-380);await move(egg.x+135,egg.y);
  const at=await move(egg.x,egg.y);check(label+' physically reaches egg marker in arena',at<64);
  let fight=null;
  if(plan==='clear'){
   check(label+' cannot pick egg before true marked guard goes down',!await page.locator('#tideWorkshopAct').isVisible()&&!(await read()).nest.sentryDown);
   await page.keyboard.up('Shift');await page.keyboard.down('Space');fight=await page.evaluate(()=>__nestQA.fight());await page.keyboard.up('Space');await page.keyboard.down('Shift');
   check(label+' real combat advances sentry but does not earn delivery',fight.actual>0&&fight.killed&&fight.alive&&(await read()).nest.sentryDown&&!(await read()).nest.received);
   check(label+' after fighting, physically returns to collect egg',await move(egg.x,egg.y)<64);
  }
  await step();const held=await read();
  check(label+' actual pickup still not a completed quest',held.nest.held&&held.nest.received===null&&!held.report);
  const damage=await page.evaluate(held=>__nestQA.injury(held),!violation);
  const observed=await read();
  check(label+' actual damage outcome either guarded or breaks one shell layer',damage&&observed.nest.intact===(violation?2:3)&&(violation?observed.nest.injuries.length===1:observed.nest.protected>0));
  await move(egg.x+135,egg.y);await move(egg.x+135,egg.y-380);await move(egg.x-490,egg.y-380);
  const arrived=await move(home.x,home.y);const summary=await read();check(label+' live return reaches original mark',arrived<64);await step();
  await page.keyboard.up('Shift');
  await page.waitForFunction(()=>!!__nestQA.read().report);const done=await read();
  check(label+' physical delivery required; damaged protect is distinct failure',done.report.result===(violation?'failed':'won')&&done.report.nest.received!==null&&(plan!=='clear'||done.report.nest.sentryDown));
  await act('#exitTraining');const restored=await read();
  check(label+' rehearsal has exact role restore and no remote writes',restored.main===original.main&&restored.saved===original.saved&&!errors.length&&!writes.length);
  rows.push({label,engine,plan,result:done.report.result,sentryFight:fight,finalHP:summary.hp,elapsed:summary.time,proof:done.report.nest});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-nest-relay-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
