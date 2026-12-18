import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__rangeQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.customRange,map=game.mapData[game.zone];return {run:q,time:game.time,report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},actors:map.living.map(v=>({id:v.id,hp:v.hp,dead:v.dead})),storm:skillRemaining('storm'),r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['designer',1280,800],['touch',393,852]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:mobile?'reduce':'no-preference'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__rangeQA.start());const initial=await page.evaluate(()=>__rangeQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__rangeQA.read()),wait=n=>page.evaluate(t=>__rangeQA.advance(t),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__rangeQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await page.locator('#trainingShelfQuery').fill('自订 靶场');await act('#startCustomRange');await act('#confirmAccept');await page.waitForFunction(()=>__rangeQA.read().run);
  const start=await read(),a=start.run.anchor;const xy=(x,y)=>({x:a.x+x,y:a.y+y});
  check(label+' empty playable range and no spawned targets before a lock',start.run.phase==='setup'&&start.run.slots.length===0&&start.actors.length===0&&await page.evaluate(()=>__rangeQA.paint()));
  await go(xy(-370,100));await act('#tideWorkshopAct');
  const invalid=await read();
  check(label+' true illegal world coordinate refused without occupying a slot',invalid.run.slots.length===0&&(await page.locator('#toast').innerText()).includes('超出'));
  await go(xy(-202,118));await act('#tideWorkshopAct');await act('#tideWorkshopAct');
  check(label+' repeated identical position does not count twice',(await read()).run.slots.length===1&&(await page.locator('#toast').innerText()).includes('94'));
  await go(xy(193,115));await act('#tideWorkshopAct');
  await act('#pauseBtn');await page.locator('#rangeOrder').selectOption('reverse');await page.locator('#rangePace').selectOption('strict');
  check(label+' editor prevents incomplete commit',await page.locator('#rangeLock').isDisabled());
  await act('#rangeUndo');await act('#panelClose');
  const undone=await read();check(label+' undo actually removes second position',undone.run.slots.length===1&&undone.run.events.at(-1).type==='undo');
  await go(xy(198,110));await act('#tideWorkshopAct');await go(xy(-8,-259));await act('#tideWorkshopAct');
  await go(xy(0,244));await act('#pauseBtn');
  check(label+' editor preserves both user choices after resume and reopens accurately',await page.locator('#rangeOrder').inputValue()==='reverse'&&await page.locator('#rangePace').inputValue()==='strict');
  await act('#rangeLock');
  const locked=await read();
  check(label+' lock generates three true targets and cannot add new ones',locked.run.phase==='live'&&locked.run.order.join()==='2,1,0'&&locked.run.pace==='strict'&&locked.actors.length===3&&!(await page.locator('#tideWorkshopAct').isVisible()));
  const spell=async()=>{
   if(!mobile)await page.keyboard.press('z');
   else {if(!(await page.locator('[data-active="storm"]').isVisible()))await act('#skillMenuBtn');await act('[data-active="storm"]');}
   await wait(2);
  };
  await go(xy(-204,244));await spell();
  const wrong=await read();
  check(label+' wrong target from a genuine storm is rejected without losing target HP',wrong.run.next===0&&wrong.run.rejected>0&&wrong.run.events.some(e=>e.type==='rejected'&&e.id===0&&e.reason==='order')&&wrong.actors.every(m=>m.hp===10000));
  const points=[xy(0,-385),xy(286,126),xy(-290,126)];
  for(const [i,point] of points.entries()){
   let r=await read();if(r.run.next>i)continue;
   if(r.storm)await wait(Math.ceil(r.storm*60)+5);
   await go(point);r=await read();
   if(r.run.next===i)await spell();
   if(i<2)await page.waitForFunction(n=>__rangeQA.read().run.next>=n,i+1,{timeout:2000});
  }
  const finished=await read(),proof=finished.report?.customRange;
  const accepted=proof?.events.filter(e=>e.type==='accepted')??[];
  check(label+' real damage advances reversed full sequence and cadence',proof?.next===3&&accepted.map(v=>v.id).join()==='2,1,0'&&accepted.every((v,i)=>v.amount>0&&(i===0||v.tick-accepted[i-1].tick>=150))&&finished.report.result==='won');
  await act('#exitTraining');const restored=await read();
  check(label+' exact original main, no writes or script errors',restored.main===initial.main&&restored.saved===initial.saved&&!writes.length&&!errors.length);
  rows.push({label,proof});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-custom-range-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
