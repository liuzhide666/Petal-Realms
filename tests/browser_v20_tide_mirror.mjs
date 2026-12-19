import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__mirrorQA={
 start(){game.user='mirror-fixture';game.guest=false;const s=baseSave();s.p.level=31;initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){return {mirror:game.trial?.mirror,time:game.time,zone:game.zone,targets:game.mapData[game.zone].living.filter(m=>m.mirrorRole).map(m=>({id:m.id,role:m.mirrorRole,hp:m.hp,x:m.x,y:m.y,dead:!!m.dead})),kills:game.p.kills,drops:game.drops.length,report:game.trial?.report,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_mirror-fixture')}},
 move(x,y){const p=game.p,map=game.mapData[game.zone];const lane=E.traceRoute(map.rocks,{width:W,height:H},[{x:p.x,y:p.y},{x,y}],p.r)[0];if(!lane)throw Error('unwalkable mirror route');
  for(const point of lane.slice(1)){joy.id=-15;for(let i=0;i<650;i++){const dx=point.x-p.x,dy=point.y-p.y,d=Math.hypot(dx,dy);if(d<8||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}if(game.dead||game.paused)break;}
  joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 simultaneous(reverse){const foes=game.mapData[game.zone].living.filter(m=>m.mirrorRole);if(reverse)foes.reverse();return foes.map(m=>[m.id,damageMob(m,140,m.x,m.y,false,'arcane')]);},
 poison(){const m=game.mapData[game.zone].living.find(m=>m.mirrorRole===1);m.poison=12;m.poisonTime=1/60;update(1/60);syncHud(true)},
 coreOutside(){const m=game.mapData[game.zone].living.find(m=>m.mirrorRole===1);return damageMob(m,1e5,m.x,m.y,false,'physical');},
 finish(){update(1/60);syncHud(true);}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height,reverse] of [['desktop',1280,800,false],['phone',390,844,true]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__mirrorQA.start());const initial=await page.evaluate(()=>__mirrorQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__mirrorQA.read());
  await act('#trainingFromPause');await act('#startTideMirror');await act('#confirmAccept');await page.waitForFunction(()=>__mirrorQA.read().mirror);
  const ready=await read(),{core,echo,lens}=ready.mirror;
  check(label+' actor identities are distinct from the start',ready.zone==='ocean'&&ready.targets.length===2&&core!==echo);
  const results=await page.evaluate(x=>__mirrorQA.simultaneous(x),reverse),split=await read();
  const es=split.mirror.events;
  check(label+' simultaneous actual engine results are separated by actor id',es.length===2&&es[0].tick===es[1].tick&&es.map(e=>e.target).join()===results.map(r=>r[0]).join()&&es.every(e=>e.amount===results.find(r=>r[0]===e.target)[1])&&split.mirror.echoDamage===88&&split.mirror.coreDamage>100);
  check(label+' decoy break is neither a real kill nor ground loot',split.targets.find(x=>x.id===echo).dead&&split.kills===0&&split.drops===0);
  await page.evaluate(()=>__mirrorQA.poison());
  const dot=await read();
  check(label+' status damage enters the same accounting, not a new direct hit',dot.mirror.events.at(-1).channel==='periodic'&&Math.abs(dot.targets.find(t=>t.id===core).hp-split.targets.find(t=>t.id===core).hp+.2)<1e-8&&dot.mirror.confirmTick===null);
  check(label+' adjacent-tick outside position is not a victory and cannot remove the actual body',await page.evaluate(()=>{__mirrorQA.finish();return __mirrorQA.coreOutside()})>0&&(await read()).targets.find(x=>x.id===core).hp===1&&!(await read()).report);
  const arrived=await page.evaluate(([x,y])=>__mirrorQA.move(x,y),[lens.x,lens.y]);
  check(label+' real movement reaches observation position',arrived<9);
  await page.keyboard.press('z');await page.evaluate(()=>__mirrorQA.finish());
  await page.waitForFunction(()=>!!__mirrorQA.read().report);
  const done=await read();check(label+' actual storm from the position records confirmation',done.report.result==='won'&&done.report.mirror.confirmTick>done.report.mirror.echoTick&&done.report.mirror.events.at(-1).role==='core');
  check(label+' conventional damage excludes the echo and rewards remain zero',done.report.damageDealt===done.report.mirror.coreDamage&&done.report.combatDamage>0&&done.report.combatTicks>0&&done.drops===0&&done.report.kills===1);
  await act('#exitTraining');const restored=await read();check(label+' exact account and storage restore; no network writes',initial.main===restored.main&&initial.saved===restored.saved&&!writes.length&&!errors.length);
  rows.push({label,reverse,proof:done.report.mirror});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-tide-mirror-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
