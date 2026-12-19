import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__commissionQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.commissionSwap,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
cacheBoth(){const q=game.trial.commissionSwap;this.tickets=['route','raft'].map(name=>PetalMutualCommission.quote(q,name,game.p));return this.tickets.map(x=>x.rev);},
 stale(key){const q=game.trial.commissionSwap;return PetalMutualCommission.accept(q,this.tickets.find(x=>x.key===key),game.p,Math.round(game.time*60));},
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
 for(const [label,width,height] of [['route',1280,800],['raft',390,844],['retreat',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__commissionQA.start());const read=()=>page.evaluate(()=>__commissionQA.read()),before=await read();
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),step=n=>page.evaluate(n=>__commissionQA.advance(n),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__commissionQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startCommissionSwap');await act('#confirmAccept');await page.waitForFunction(()=>__commissionQA.read().run?.rev===0);
  const {run:q}=await read(),inter='#tideWorkshopAct',alt='#tideRefineAct';
  const move=async p=>check(label+' physical approach',(await go(p))<8);
  const checkRun=async()=> (await read()).run;
  if(label==='retreat'){
   await act(alt);const r=(await read()).report;check('safe quit does not debit or grant any offer',r?.result==='interrupted'&&r.commissionSwap.grant===null&&r.commissionSwap.stock.reed===3&&r.commissionSwap.stock.cord===2);
  }else{
   await move(q.desk);const ids=await page.evaluate(()=>__commissionQA.cacheBoth());check(label+' two competing offers refer to identical revision',ids[0]===0&&ids[1]===0);
   await act(label==='route'?inter:alt);
   await page.evaluate(()=>{window.__cc=false;document.querySelector('#confirmDialog').addEventListener('close',()=>window.__cc=true,{once:true})});await act('#confirmCancel');await page.waitForFunction(()=>window.__cc);
   check(label+' cancelled quote does not spend',!(await checkRun()).granted&&(await checkRun()).stock.reed===3&&(await checkRun()).stock.cord===2);
   await act(label==='route'?inter:alt);
   await act('#confirmAccept');await page.waitForFunction(()=>__commissionQA.read().run.granted!==null);
   const issued=await checkRun();const other=label==='route'?'raft':'route';
   check(label+' exact real debit and unique receipt',issued.rev===1&&issued.granted.key===label&&issued.granted.delta===(label==='route'?-2:-1));
   check(label+' losing stale counterparty cannot double debit',await page.evaluate(k=>__commissionQA.stale(k),other)===false&&(await checkRun()).events.filter(x=>x.id==='grant').length===1);
   const wrong=q.views[other],correct=q.views[label];
   await move(wrong);await go({x:q.axis+75,y:wrong.y},55);
   check(label+' opposite physical route still blocked',(await read()).p.x<q.axis&&!(await checkRun()).passed);
   await move(correct);await act(inter);await move({x:q.axis+75,y:correct.y});
   check(label+' lawful side truly opens only after visiting its marker',(await checkRun()).passed?.key===label);
   await move(q.end);await act(inter);const end=(await read()).report;
   check(label+' final real receipt balances without shared economy',end?.result==='won'&&end.commissionSwap.ended==='finish'&&end.commissionSwap.grant.key===label&&end.commissionSwap.revision===1);
   rows.push({label,receipt:end.commissionSwap});
  }
  await act('#exitTraining');const after=await read();check(label+' no account, inventory or campaign changes',before.main===after.main&&before.saved===after.saved&&!errors.length&&!writes.length);await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-commissionSwap-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
