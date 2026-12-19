import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__neutralQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.neutralSurvey,map=game.mapData[game.zone];return {run:q,skill:game.trial?.activeSkills,time:game.time,report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,actors:map.living.map(m=>({id:m.id,hp:m.hp,x:m.x,y:m.y,kind:m.t})),slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['empty-swing',1280,800],['real-hit',390,844],['short-retreat',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__neutralQA.start());const initial=await page.evaluate(()=>__neutralQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__neutralQA.read()),wait=n=>page.evaluate(t=>__neutralQA.advance(t),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__neutralQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startNeutralSurvey');await act('#confirmAccept');
  await page.waitForFunction(()=>__neutralQA.read().run);
  const entry=await read(),q=entry.run;
  check(label+' live survey starts with two distinct surviving actors',entry.actors.length===2&&entry.actors[0].kind!==entry.actors[1].kind&&entry.actors.every(m=>m.hp>0)&&await page.evaluate(()=>__neutralQA.paint()));
  if(label==='empty-swing'){
   await go({x:q.start.x-150,y:q.start.y});await page.keyboard.press('z');await wait(5);const blank=await read();
   check('accepted empty storm changed no actor health or eligibility '+JSON.stringify({skill:blank.skill,damage:blank.run.totalDamage}),blank.run.totalDamage===0&&blank.run.firstDamage===null&&blank.skill===1&&blank.actors.every((m,i)=>m.hp===entry.actors[i].hp));
  }
  if(label==='real-hit'){
   await page.keyboard.press('z');await wait(5);
   const hit=await read(),delta=entry.actors.reduce((n,m,i)=>n+m.hp-hit.actors[i].hp,0);
   check('native spell reduced actual health and disqualified passage '+JSON.stringify({damage:hit.run.firstDamage,delta,count:hit.skill}),hit.run.firstDamage?.target===q.subjects[0]&&hit.run.firstDamage?.channel==='arcane'&&delta>0&&Math.abs(delta-hit.run.totalDamage)<1e-6);
  }
  if(label!=='short-retreat'){
   await go(q.pads[0]);await wait(52);
   const first=await read();
   check(label+' holds independent line of sight on first pad',first.run.samples.length===1&&first.run.samples[0].duration>=45&&first.run.samples[0].id===q.subjects[0]);
   await go({x:q.pads[0].x-13,y:q.pads[1].y});await go(q.pads[1]);await wait(52);
   const second=await read();
   check(label+' second record comes from the other live actor',second.run.samples.length===2&&second.run.samples[1].id===q.subjects[1]&&second.run.phase==='exit');
  }
  await go({x:q.exit.x,y:q.exit.y+(label==='short-retreat'?0:13)});await act('#tideWorkshopAct');
  const result=await read(),r=result.report?.neutralSurvey;
  const expected={'real-hit':'combat-invalid','empty-swing':'neutral-passage','short-retreat':'incomplete-survey'}[label];
  check(label+' physical exit after appropriate true settlement',r?.outcome===expected&&result.report.result===(label==='empty-swing'?'won':'interrupted')&&r.samples.length===(label==='short-retreat'?0:2));
  await act('#exitTraining');const restored=await read();
  check(label+' exact original role and save with no write or error',initial.main===restored.main&&initial.saved===restored.saved&&!writes.length&&!errors.length);
  rows.push({label,r});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-neutral-survey-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
