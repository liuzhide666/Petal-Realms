import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__webQA={
 start(){game.user='web-fixture';game.guest=false;const s=baseSave();s.p.level=33;initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.spiderLines,map=game.mapData[game.zone];return {web:q,traps:map.rocks.filter(r=>r.webTrap).map(r=>[r.x,r.y,r.r]),p:{x:game.p.x,y:game.p.y,r:game.p.r},targets:map.living.filter(a=>a.webRole).map(a=>({role:a.webRole,hp:a.hp,x:a.x,y:a.y,dead:a.dead})),kills:game.p.kills,drops:game.drops.length,report:game.trial?.report,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_web-fixture')}},
 move(x,y){const p=game.p,map=game.mapData[game.zone];const lane=E.traceRoute(map.rocks,{width:W,height:H},[{x:p.x,y:p.y},{x,y}],p.r)[0];if(!lane)return -1;
  for(const point of lane.slice(1)){joy.id=-15;for(let i=0;i<650;i++){const dx=point.x-p.x,dy=point.y-p.y,d=Math.hypot(dx,dy);if(d<8||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}if(game.dead||game.paused)break;}
  joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 advance(ticks){for(let i=0;i<ticks&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 testEdge(){joy.id=-22;joy.dy=-1;joy.dx=0;this.advance(70);joy.id=null;joy.dy=0;return game.p.y},
 incoming(){const p=game.p;const hp=p.hp;return damagePlayer(50,'地面蛛击')===false&&p.hp===hp;},
 inspectHigher(){const q=game.trial.spiderLines;const m=game.mapData[game.zone].living.find(x=>x.webRole==='guardian'&&!x.dead);return m?damageMob(m,100,m.x,m.y):null;},
 paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height,scenario] of [['desktop',1280,800,'floor'],['phone',390,844,'upper'],['early',568,320,'early']]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__webQA.start());const initial=await page.evaluate(()=>__webQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__webQA.read()),advance=n=>page.evaluate(t=>__webQA.advance(t),n),go=({x,y})=>page.evaluate(([x,y])=>__webQA.move(x,y),[x,y]),cta=()=>act('#tideWorkshopAct');
  await act('#trainingFromPause');await act('#startSpiderLines');await act('#confirmAccept');await page.waitForFunction(()=>__webQA.read().web);
  const ready=await read(),{bait,lower,retreat,ramps,span}=ready.web;const rope=ready.targets.find(x=>x.role==='rope');
  check(label+' original two actual targets and bridge render',ready.targets.length===2&&ready.traps.length===0&&await page.evaluate(()=>__webQA.paint()));
  if(scenario==='floor'){const d=await go(bait);check(label+' real bait reached',d>=0&&d<bait.r);await cta();check(label+' bait credited before any cut',(await read()).web.baited);}
  if(scenario!=='upper'){
   const d=await go({x:rope.x-100,y:rope.y+20});check(label+' arrives within legitimate storm cast range',d>=0&&d<12);
   await page.keyboard.press('z');
   const clipped=await read();check(label+' actual storm cuts rope but does not fake a kill or landing',clipped.web.cutTick!==null&&!clipped.web.landing&&clipped.kills===0);
   await advance(34);
   const dropped=await read(),actualSpider=dropped.targets.find(x=>x.role==='guardian'),dist=Math.hypot(actualSpider.x-dropped.web.landing.x,actualSpider.y-dropped.web.landing.y);
   check(label+' real actor falls at telegraphed site',dist<43&&dropped.web.landing.y>ready.web.cy);
   check(label+' early and prepared cut differ in actual obstruction',dropped.traps.length===(scenario==='early'?1:0));
   if(scenario==='early'){
    const deep=await go(lower);check(label+' early-cut lower marker cannot finish',deep>=0&&!await page.locator('#tideWorkshopAct').isVisible()&&!((await read()).web.harvested));
   }
  }
  if(scenario==='floor'){
   const d=await go(lower);check(label+' physically reaches opened lower marker',d>=0&&d<lower.r);await cta();
  }else{
   const d=await go(ramps[0]);check(label+' upper route remains accessible even after early cut',d>=0&&d<ramps[0].r);await cta();
   check(label+' ascends before any reward and clamps to top lane',(await read()).web.height==='upper'&&await page.evaluate(()=>__webQA.testEdge())===span.y0&&!(await read()).web.harvested);
   const high=await page.evaluate(()=>__webQA.inspectHigher());
   check(label+' higher route cannot hit a live spider at another altitude',(high===0)||(scenario==='early'&&high===null&&(await read()).kills===1));
   check(label+' higher route rejects actual incoming ground hit without loss',await page.evaluate(()=>__webQA.incoming()));
   const east=await go(ramps[1]);check(label+' physically crosses the entire upper roadway',east>=0&&east<ramps[1].r);await cta();
  }
  const cargo=await read();check(label+' chosen route retrieves real mark but still needs retreat',cargo.web.phase==='return'&&cargo.web.height==='floor'&&cargo.web.surface===(scenario==='floor'?'floor':'upper')&&!cargo.report);
  const r=await go(retreat);check(label+' corresponding retreat is walkable',r>=0&&r<retreat.r);await cta();
  await page.waitForFunction(()=>!!__webQA.read().report);
  const done=await read();check(label+' no fake clear; report captures route and genuine return',done.report.result==='won'&&done.report.spiderLines.events.at(-1).type==='return'&&done.drops===0);
  await act('#exitTraining');const restored=await read();check(label+' exact restore of starting role and no writes',initial.main===restored.main&&initial.saved===restored.saved&&!writes.length&&!errors.length);
  rows.push({label,scenario,receivedFrom:done.p,kills:done.kills,proof:done.report.spiderLines});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-spider-lines-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
