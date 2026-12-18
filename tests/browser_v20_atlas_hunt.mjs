import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__atlasQA={
 start(){game.user='dusk-fixture';game.guest=false;const s=baseSave();s.version=5;s.zone='garden';s.p.level=35;s.settings.movement='keyboard';const random=crypto.getRandomValues;crypto.getRandomValues=a=>{a.fill(725);return a};try{initGame(s)}finally{crypto.getRandomValues=random};game.time=0;game.nextSpawn=Infinity;game.nextEventAt=Infinity;game.portalCool=0;saveGame();showModal('fieldJournal')},
 read(){const q=game.fieldJournal.atlasHunt;return {run:q,last:game.fieldJournal.duskTrackLast,zone:game.zone,tick:Math.round(game.time*60),time:game.time,trial:!!game.trial,p:{x:game.p.x,y:game.p.y},bag:game.bags,saved:localStorage.getItem('petal_realms_save_dusk-fixture')}},
 dock(){showModal('fieldJournal')},
 actor(kind,frozen){const p=game.p,map=game.mapData[game.zone];p.x=1200;p.y=1200;game.nextSpawn=Infinity;game.nextEventAt=Infinity;
   game.p.hp=maxHP();game.p.dashIFrames=90;map.rocks=[];indexRocks(map.rocks);
   const a=classicActor(game.zone,kind,p.x+218,p.y,()=>.2);a.id=++mobUid;a.level=3;if(frozen)a.stunUntil=game.time+600;
   map.living=[a];return a.id;},
 parkPortal(dest){const gate=game.mapData[game.zone].portals.find(e=>e.to===dest);game.p.x=gate.x;game.p.y=gate.y;game.portalCool=0;game.nextSpawn=Infinity;game.nextEventAt=Infinity;},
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
 for(const [label,width,height] of [['complete',1280,800],['touch',390,844]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__atlasQA.start());const read=()=>page.evaluate(()=>__atlasQA.read()),before=await read();
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),step=n=>page.evaluate(n=>__atlasQA.advance(n),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__atlasQA.move(x,y,n),[p.x,p.y,n]);
  await act('#atlasHuntStart');await page.waitForFunction(()=>__atlasQA.read().run!==null);
  await page.evaluate(()=>__atlasQA.actor('bee',true));await step(45);
  check(label+' stationary same-name actual enemy cannot certify',!(await read()).run.witnesses.length);
  const bee=await page.evaluate(()=>__atlasQA.actor('bee',false));await step(115);
  const first=await read();check(label+' real live Garden bee approaches in consecutive frames',first.run.witnesses[0]?.uid===bee&&first.run.witnesses[0]?.samples>=3);
  await page.evaluate(()=>__atlasQA.dock());check(label+' premature claim unavailable',!(await page.locator('#atlasHuntClaim').count()));await page.keyboard.press('Escape');
  await page.evaluate(()=>__atlasQA.parkPortal('ocean'));await step(65);
  const ocean=await read();check(label+' portal really changes zone; no auto-claim',ocean.zone==='ocean'&&ocean.run.warps[0]?.to==='ocean'&&ocean.run.index===1);
  const crab=await page.evaluate(()=>__atlasQA.actor('crab',false));await step(140);
  const second=await read();check(label+' genuine Ocean crab validated',second.run.witnesses[1]?.uid===crab&&second.run.witnesses[1]?.measuredApproach>32);
  const bag=JSON.stringify(second.bag);await page.evaluate(()=>__atlasQA.dock());await act('#atlasHuntClaim');
  const final=await read();check(label+' manual claim records once without touching inventory',!!final.run.done&&JSON.stringify(final.bag)===bag&&!(await page.locator('#atlasHuntClaim').count()));
  check(label+' no Javascript or backend writes',!errors.length&&!writes.length);rows.push({label,report:final.run});await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-atlas-hunt-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
