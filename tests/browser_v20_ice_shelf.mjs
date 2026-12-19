import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__iceQA={
 start(){game.user='ice-fixture';game.guest=false;const s=baseSave();s.p.level=31;initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.iceShelf,map=game.mapData[game.zone];return {ice:q,iceRocks:map.rocks.filter(r=>r.icePlate).map(r=>r.icePlate),p:{x:game.p.x,y:game.p.y,r:game.p.r},t:game.time,hp:game.p.hp,boss:map.living.find(m=>m.iceShelf)?.hp,safe:q?iceRetreatClear(q,map.rocks):null,damage:game.p.lastDamage,taken:game.trial?.damageTaken,drops:game.drops.length,report:game.trial?.report,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_ice-fixture')}},
 move(x,y){const p=game.p,map=game.mapData[game.zone];const lane=E.traceRoute(map.rocks,{width:W,height:H},[{x:p.x,y:p.y},{x,y}],p.r)[0];if(!lane)return -1;
  for(const point of lane.slice(1)){joy.id=-15;for(let i=0;i<650;i++){const dx=point.x-p.x,dy=point.y-p.y,d=Math.hypot(dx,dy);if(d<8||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}if(game.dead||game.paused)break;}
  joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 advance(ticks){for(let i=0;i<ticks&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 touches(index){const q=game.trial.iceShelf,map=game.mapData[game.zone],p=q.plates[index];const a={x:p.x,y:p.y-137,r:game.p.r};const b={x:p.x,y:p.y};slideCircle(a,b.x-a.x,b.y-a.y,a.r,map.rocks);return Math.hypot(a.x-b.x,a.y-b.y);},
 paint(){render();game.settings.quality='low';render();syncHud(true);return ctx.canvas.width>0;},
 raw(){const a=game.mapData[game.zone].living.find(m=>m.iceShelf);return damageMob(a,200,a.x,a.y);}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height,evade] of [['desktop',1280,800,true],['phone',390,844,false]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__iceQA.start());const initial=await page.evaluate(()=>__iceQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__iceQA.read()),advance=n=>page.evaluate(t=>__iceQA.advance(t),n),go=({x,y})=>page.evaluate(([x,y])=>__iceQA.move(x,y),[x,y]);
  await act('#trainingFromPause');await act('#startIceShelf');await act('#confirmAccept');await page.waitForFunction(()=>__iceQA.read().ice);
  const ready=await read(),{lure,flanks,retreat}=ready.ice;
  check(label+' procedural scene and low graphics both render',await page.evaluate(()=>__iceQA.paint()));
  check(label+' intact ice has two real physics blockers and safe exit',ready.iceRocks.join()==='1,2'&&ready.safe&&await page.evaluate(()=>__iceQA.touches(0))>60);
  check(label+' armor prevents precondition bypass',await page.evaluate(()=>__iceQA.raw())===0&&(await read()).boss===ready.boss);
  const hits=[];
  for(let i=0;i<2;i++){
   const p=lure[i];const d=await go(p);check(label+' reaches real lure '+i,d>=0&&d<p.r);
   await act('#tideWorkshopAct');
   const before=await read();check(label+' hold then charge; no break at button '+i,before.ice.phase==='warn'&&before.ice.breaks.length===i);
   if(evade)await go({x:p.x,y:p.y+220});
   await advance(161);const after=await read();hits.push({before:before.hp,after:after.hp,applied:after.taken-before.taken,start:before.p,end:after.p,lastDamage:after.damage,aim:{launch:before.ice.charge.a,end:before.ice.charge.b},input:d});
   check(label+' true sweep opens only selected blocker '+i,after.ice.breaks.length===i+1&&after.iceRocks.length===1-i&&after.safe&&await page.evaluate(j=>__iceQA.touches(j),i)<.01);
  }
  check(label+' locked charge produces real damage only when held on path',evade?hits.every(x=>x.applied===0):hits.every(x=>x.applied>60&&x.lastDamage?.source.includes('锁向冲锋')));
  check(label+' actual side routes opened without ending trial',(await read()).ice.phase==='flank'&&!(await read()).report);
  const d=await go(flanks[0]);check(label+' enters actual side attack ring',d>=0&&d<flanks[0].r);
  await page.keyboard.press('z');await advance(1);
  check(label+' active storm inflicts real flank damage, not automatic completion',(await read()).ice.phase==='retreat'&&(await read()).ice.staggerDamage>0&&!(await read()).report);
  const rd=await go(retreat);check(label+' actually reaches permanent south exit',rd>=0&&rd<retreat.r);
  await act('#tideWorkshopAct');await page.waitForFunction(()=>!!__iceQA.read().report);
  const done=await read();check(label+' live win carries no loot, report includes return',done.report.result==='won'&&done.report.iceShelf.phase==='done'&&done.report.iceShelf.events.at(-1).type==='return'&&done.drops===0);
  await act('#exitTraining');const restored=await read();check(label+' untouched real save and exact main restoration',initial.main===restored.main&&initial.saved===restored.saved&&!writes.length&&!errors.length);
  rows.push({label,evade,hits,proof:done.report.iceShelf});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-ice-shelf-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
