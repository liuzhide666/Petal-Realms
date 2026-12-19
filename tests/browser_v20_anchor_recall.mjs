import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__anchorQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.workshop,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [[-130,1280,800],[130,390,844],[-130,568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__anchorQA.start());const read=()=>page.evaluate(()=>__anchorQA.read()),before=await read();
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),step=n=>page.evaluate(n=>__anchorQA.advance(n),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__anchorQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startTideAnchorRecall');await act('#confirmAccept');await page.waitForFunction(()=>__anchorQA.read().run?.phase==='build');
  const {run:q}=await read(),inter='#tideWorkshopAct',alt='#tideRefineAct';
  const point=(x,y)=>({x:q.cx+x,y:q.cy+y});const to=(x,y,n=650)=>go(point(x,y),n);
  const correct=async (x,y)=>check(label+' walk reached point '+x+'/'+y,(await to(x,y))<8);
  const sid=async()=> (await read()).run;
  await act(inter);
  check(label+' no pin used for recipe and proper reserve', (await sid()).phase==='divert'&&(await sid()).pins.stock===2);
  async function route(lane){
   await correct(-235,-lane);await act(inter);await correct(-110,lane);await act(inter);
   check(label+' west alone uses one pin', (await sid()).pins.stock===1&&(await sid()).pins.pins.east===null);
  }
  async function goEast(lane){
   await step(80);await correct(116,lane);
   check(label+' physically reached east bank',(await sid()).side===1);await act(inter);
   check(label+' east physically locks second pin',(await sid()).pins.stock===0&&(await sid()).pins.pins.east!==null&&!(await page.locator(alt).isVisible()));
   await correct(315,lane);await act(inter);await correct(109,lane);await correct(-110,lane);
   check(label+' safe west bank actually reached',(await sid()).side===-1);
  }
  const lane=label;
  await route(lane);await goEast(lane);
  await act(alt);
  const close=await sid();check(label+' remove east alone closes bridge and returns first pin',close.pins.stock===1&&close.pins.pins.east===null&&close.lane===null&&close.sample===null);
  await to(115,lane,85);check(label+' same lane now physically blocked',(await read()).p.x<q.cx);
  await correct(-110,lane);await act(alt);const reset=await sid();
  check(label+' second removal returns unique west pin and both sluices reset',reset.pins.stock===2&&reset.pins.pins.west===null&&reset.divertedTo===null&&reset.availableLane===null);
  check(label+' repeated reclaim impossible',!(await page.locator(alt).isVisible()));
  await route(-lane);await goEast(-lane);
  await correct(-340,0);await act(inter);const end=(await read()).report;
  check(label+' reversible routes resolve real sample and returned two pins',end?.result==='won'&&end.workshop.lane===-lane&&end.workshop.pins.stock===2&&end.workshop.pins.events.filter(e=>e.id==='unpin').length===2&&end.workshop.pins.events.filter(e=>e.id==='return-pin').length===2);
  rows.push({label,receipt:end.workshop});
  await act('#exitTraining');const after=await read();check(label+' no account, inventory or campaign changes',before.main===after.main&&before.saved===after.saved&&!errors.length&&!writes.length);await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-anchor-recall-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
