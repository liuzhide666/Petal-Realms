import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__pickQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.counterpick,map=game.mapData[game.zone];return {run:q,time:game.time,report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['swap',1280,800],['retain',390,844]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__pickQA.start());const initial=await page.evaluate(()=>__pickQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__pickQA.read()),wait=n=>page.evaluate(t=>__pickQA.advance(t),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__pickQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startCounterpick');await act('#confirmAccept');await page.waitForFunction(()=>__pickQA.read().run);
  const beginning=await read(),{center,bench}=beginning.run;
  check(label+' first real round, no decision before first sample, authored low quality',await page.evaluate(()=>__pickQA.paint())&&!(await page.locator('#tideRefineAct').isVisible())&&beginning.run.phase==='first');
  const ticks=async target=>{const n=Math.round((await read()).time*60);assert.ok(target>=n,[target,n]);await wait(target-n);};
  async function take(order,start){for(const [i,kind] of order.entries()){const x=center.x+(kind==='left'?-112:kind==='right'?112:0);await go({x,y:center.y});await ticks(start+i*104+72);}}
  await take(beginning.run.plans[0],0);await ticks(312);
  const prep=await read();
  check(label+' first real hit log contains three original damage sources',prep.run.phase==='draft'&&prep.run.samples[0].length===3&&prep.run.samples[0].every(e=>e.inRange&&e.actualLoss>0)&&prep.run.samples[1].length===0);
  await go(bench);await act(label==='swap'?'#tideRefineAct':'#tideWorkshopAct');
  const started=await read(),changed=started.slots.flatMap((x,i)=>x!==beginning.slots[i]?[i]:[]);
  check(label+' actual pre-round choice only changes specified slot and resets starting state',started.run.round===1&&started.run.choice===label&&started.p.hp===started.hpMax&&(label==='swap'?String(changed)==='0'&&started.slots[0]==='lotusMirror':!changed.length));
  await page.keyboard.press('r');const refused=await read();
  check(label+' no in-round rewrite after the legitimate one-slot choice',JSON.stringify(refused.slots)===JSON.stringify(started.slots)&&refused.run.presses===1&&!(await page.locator('#tideRefineAct').isVisible()));
  await take(started.run.plans[1],started.run.opened);await ticks(started.run.opened+312);
  const end=await read(),proof=end.report?.counterpick;
  check(label+' same three real hit types exactly once, second round shuffled',!!proof&&proof.rounds[0].length===3&&proof.rounds[1].length===3&&proof.rounds[0].map(e=>e.type).join()!==proof.rounds[1].map(e=>e.type).join()&&proof.rounds[0].map(e=>e.type).sort().join()===proof.rounds[1].map(e=>e.type).sort().join());
  const cost=proof.rounds.map(r=>r.find(e=>e.type==='right').actualLoss);
  check(label+' lotus mirror only changes actual corresponding incoming damage '+cost,(label==='swap'?cost[1]<cost[0]:Math.abs(cost[1]-cost[0])<1e-6)&&cost.every(x=>x>0)&&end.drops===0);
  await act('#exitTraining');const restored=await read();
  check(label+' exact original loadout and save, no production writes',initial.main===restored.main&&initial.saved===restored.saved&&!writes.length&&!errors.length);
  rows.push({label,proof});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-counterpick-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
