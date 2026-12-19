import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__duskQA={
 start(){game.user='dusk-fixture';game.guest=false;const s=baseSave();s.version=5;s.zone='garden';s.p.level=35;s.settings.movement='keyboard';const random=crypto.getRandomValues;crypto.getRandomValues=a=>{a.fill(725);return a};try{initGame(s)}finally{crypto.getRandomValues=random};game.time=0;game.nextSpawn=Infinity;game.nextEventAt=Infinity;game.portalCool=0;saveGame();showModal('fieldJournal')},
 read(){const q=game.fieldJournal.duskTrack;return {run:q,last:game.fieldJournal.duskTrackLast,zone:game.zone,tick:Math.round(game.time*60),time:game.time,trial:!!game.trial,p:{x:game.p.x,y:game.p.y},bag:game.bags,saved:localStorage.getItem('petal_realms_save_dusk-fixture')}},
 dock(){showModal('fieldJournal')},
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
 for(const [label,width,height] of [['complete',1280,800],['detour',390,844],['cancel',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__duskQA.start());const read=()=>page.evaluate(()=>__duskQA.read()),before=await read();
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),step=n=>page.evaluate(n=>__duskQA.advance(n),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__duskQA.move(x,y,n),[p.x,p.y,n]);
  await act('#duskTrackStart');await page.waitForFunction(()=>__duskQA.read().run!==null);
  const move=async p=>check(label+' actual marker reached',(await go(p))<8);
  const contact=()=>label==='complete'?page.keyboard.press('y'):act('#tideWorkshopAct');
  const state=await read();await move(state.run.origin);await contact();
  const day=await read();
  check(label+' first mark recorded legitimately in daytime',day.run.shape?.phase==='day'&&day.run.shape.t>=day.run.start&&day.run.trail===null);
  if(label==='cancel'){
   await page.evaluate(()=>__duskQA.dock());await act('#duskTrackStop');const last=await read();
   check('cancel keeps authentic partial evidence but no completion',last.run===null&&last.last.shape.phase==='day'&&!last.last.completed&&last.saved===before.saved);
  }else{
   await page.evaluate(()=>__duskQA.parkPortal('ocean'));await step(61);
   const ocean=await read();check(label+' real successful portal carries the same actual day timer',ocean.zone==='ocean'&&ocean.tick>day.tick&&ocean.run.left[0]?.phase==='day'&&ocean.run.shape.t===day.run.shape.t);
   if(label==='detour'){
    await page.evaluate(()=>__duskQA.parkPortal('garden'));await step(61);await page.evaluate(()=>__duskQA.parkPortal('ocean'));await step(61);
    const extra=await read();check(label+' extra hops not reset history or time',extra.run.left.length===3&&extra.tick>ocean.tick&&extra.run.shape.t===day.run.shape.t);
   }
   const gate=(await read()).run.gateway;await move(gate);await contact();
   check(label+' wrong phase and correct place cannot reveal the clue',!(await read()).run.trail);
   const left=511-(await read()).tick;
   if(left>0)await step(left);
   await contact();
   const dusk=await read();
   check(label+' dusk site unlocks only from actual current clock',dusk.run.trail?.phase==='dusk'&&dusk.run.trail.t>=510&&dusk.run.trail.t<840&&dusk.run.nest);
   await move(dusk.run.nest);await contact();
   const end=await read();
   check(label+' real endpoint yields scoped receipt with two observations and normal travel',end.run===null&&end.last.completed?.id==='complete'&&end.last.events.map(x=>x.id).join('>')==='shape>dusk>nest'&&JSON.stringify(end.bag)===JSON.stringify(before.bag)&&!end.trial&&!errors.length&&!writes.length);
   rows.push({label,receipt:end.last});
  }
  await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-dusk-track-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
