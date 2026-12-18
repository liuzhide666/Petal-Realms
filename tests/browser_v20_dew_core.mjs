import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__dewQA={
 start(){game.user='dew-fixture';game.guest=false;const s=baseSave();s.p.level=31;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.dewCore,map=game.mapData[game.zone];return {dew:q,time:game.time,target:map.living.filter(a=>a.dewRole!=null).map(a=>[a.dewRole,a.hp,!!a.dead]),p:{x:game.p.x,y:game.p.y},pointer: {active:pointer.active,x:pointer.x,y:pointer.y},report:game.trial?.report,kills:game.p.kills,drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_dew-fixture')}},
 move(x,y){const p=game.p;joy.id=-15;for(let i=0;i<650;i++){const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<8||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y)},
 waitCast(){for(let i=0;i<950;i++){if(skillRemaining('storm')<=0){syncHud(true);return true;}if(game.dead||game.paused)break;update(1/60);}return false;},
 simultaneous(invert){const v=game.mapData[game.zone].living.filter(a=>a.dewRole!=null);if(!invert)v.reverse();return v.map(m=>[m.dewRole,damageMob(m,500,m.x,m.y,false,'arcane')]);},
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['preserve',1280,800],['true-area-hit',390,844],['arms-first',568,320],['core-first',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__dewQA.start());const original=await page.evaluate(()=>__dewQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__dewQA.read()),go=({x,y})=>page.evaluate(([x,y])=>__dewQA.move(x,y),[x,y]);
  await act('#trainingFromPause');await act('#startDewCore');await act('#confirmAccept');await page.waitForFunction(()=>__dewQA.read().dew);
  const ready=await read(),{center,arms}=ready.dew;
  check(label+' actual core and three outer entities, standard/low draw',ready.target.length===4&&await page.evaluate(()=>__dewQA.paint()));
  if(label==='preserve'){
   const stay=async pts=>{for(const point of pts){const d=await go(point);assert.ok(d>=0&&d<8,'actual path '+JSON.stringify(point));}};
   for(const [i,arm] of arms.entries()){
    if(i<2)await stay([{x:arm.x,y:center.y+251},{x:arm.x,y:arm.y+153}]);
    else await stay([{x:center.x+331,y:center.y+251},{x:center.x+331,y:center.y-454},{x:arm.x,y:arm.y-153}]);
    check(label+' safe outer lane '+i,await page.evaluate(()=>__dewQA.waitCast())&&!(await read()).dew.hitCore);
    const precision=await read();const d=Math.hypot(precision.p.x-arm.x,precision.p.y-arm.y);check(label+' remains at the real non-contact cast distance '+i,d>=142&&d<=166);
    await page.keyboard.press('z');await page.evaluate(()=>__dewQA.advance(1));const state=await read();
    check(label+' genuine storm removes chosen outer creature without touching core '+i,state.dew.down[i]&&state.target.find(x=>x[0]==='core')[1]===660);
    if(i<2)await stay([{x:arm.x,y:center.y+251}]);
   }
  }else if(label==='true-area-hit'){
   check(label+' approaches safe cast distance before actual area impact',await go({x:center.x,y:center.y+181})<8&&!(await read()).dew.hitCore);
   await page.keyboard.press('z');await page.evaluate(()=>__dewQA.advance(1));
   const x=await read();
   check(label+' actual accepted spell wounds the protected entity only after cast',x.dew.hitCore&&x.dew.events[0].channel==='arcane'&&x.report?.activeSkills===1&&x.dew.coreDamage>0);
  }else{
   const numbers=await page.evaluate(variant=>__dewQA.simultaneous(variant),label==='core-first');const x=await read();
   check(label+' in one real damage-engine tick all four actual results recorded',numbers.every(([id,amount])=>amount>0)&&x.dew.down.every(Boolean)&&x.dew.hitCore&&new Set(x.dew.events.map(y=>y.tick)).size===1);
   check(label+' the true dispatch order is visible, not silently sorted',x.dew.events[0].type===(label==='core-first'?'core-damage':'arm-damage'));
   await page.evaluate(()=>__dewQA.advance(1));
  }
  await page.waitForFunction(()=>!!__dewQA.read().report);
  const done=await read();check(label+' unique preserved/failed outcome and no drops',done.report.result===(label==='preserve'?'won':'failed')&&done.report.dewCore.result.verdict===(label==='preserve'?'preserved':'failed')&&done.drops===0);
  await act('#exitTraining');const restored=await read();check(label+' starting role and local save exact, no writes or errors',original.main===restored.main&&original.saved===restored.saved&&!writes.length&&!errors.length);
  rows.push({label,kills:done.kills,proof:done.report.dewCore});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-dew-core-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
