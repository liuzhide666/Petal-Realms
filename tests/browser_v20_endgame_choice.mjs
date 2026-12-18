import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__endgameQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.endgameChoice,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},mode:actMode(),deck:game.deck,ready:game.equipped.filter(e=>e.t==='shell'&&e.cd<=0&&e.hp>0).length,r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['hold',1280,800],['swap',390,844],['escape',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__endgameQA.start());const read=()=>page.evaluate(()=>__endgameQA.read()),before=await read();
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),step=n=>page.evaluate(n=>__endgameQA.advance(n),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__endgameQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startEndgameChoice');await act('#confirmAccept');await page.waitForFunction(()=>__endgameQA.read().run?.phase==='open');
  const init=await read(),q=init.run,inter='#tideWorkshopAct',alt='#tideRefineAct';
  check(label+' fixed low HP and no artificial autochoice',init.p.hp<=init.hpMax*.29&&init.p.hp>0&&q.choice===null);
  if(label==='hold'){
   await go(q.hold);await act(inter);await page.keyboard.down('Shift');
   await step(44);
   const held=await read();
   check(label+' native control and real pressure, while defended timing qualifies',held.mode==='defend'&&held.run.secured&&held.run.qualifyingTicks===39&&held.run.pressure>0&&held.p.hp<init.p.hp);
   await page.keyboard.up('Shift');
  }else if(label==='swap'){
   await page.keyboard.press('q');check(label+' cannot native-swap at wrong coordinates',(await read()).deck===init.deck);
   await go(q.gear);await act(alt);
   const changed=await read();check(label+' truly changes deck and starts a real refill interval',changed.deck!==init.deck&&changed.run.swaps===1&&changed.ready===0);
   await step(240);
   check(label+' native reload makes protectors available',(await read()).ready>=2);
  }
  await go(q.exit);await act(inter);const end=await read();
  check(label+' actual safe endpoint and truthful route receipt',end.report?.endgameChoice?.completed===(label==='escape'?'evacuate':'shelter')&&end.report.result==='won');
  await act('#exitTraining');const after=await read();
  check(label+' unchanged actual main save and no network writes',before.main===after.main&&before.saved===after.saved&&!errors.length&&!writes.length);rows.push({label,receipt:end.report.endgameChoice});await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-endgame-choice-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
