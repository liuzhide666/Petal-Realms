import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__gearlessQA={
 start(){game.user='gearless-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.gearlessScout,map=game.mapData[game.zone];return {run:q,time:game.time,report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.length,orbit:game.equipped.length,backup:game.backupSlots.length,skills:game.trial?.activeSkills,wall:map.rocks.some(r=>r.gearlessRock),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_gearless-fixture')}},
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
 for(const [label,width,height] of [['lens',1280,800],['flag',390,844],['advance-blind',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__gearlessQA.start());const initial=await page.evaluate(()=>__gearlessQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__gearlessQA.read()),wait=n=>page.evaluate(t=>__gearlessQA.advance(t),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__gearlessQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startGearlessScout');await act('#confirmAccept');await page.waitForFunction(()=>__gearlessQA.read().run);
  const opened=await read(),{camp,target}=opened.run;
  check(label+' actual zero slots, zero orbit, no spare deck or skills and real obstacle',opened.slots===0&&opened.orbit===0&&opened.backup===0&&opened.skills===0&&opened.wall&&await page.evaluate(()=>__gearlessQA.paint()));
  await page.keyboard.press('r');await page.keyboard.press('z');const refused=await read();
  check(label+' original keys cannot arm an empty route',refused.slots===0&&refused.backup===0&&refused.orbit===0&&refused.skills===0);
  await act(label==='lens'?'#tideRefineAct':'#tideWorkshopAct');const provision=await read();
  check(label+' actually borrows tool with mode-specific use',provision.run.kind===(label==='lens'?'lens':'flag')&&provision.run.charges===(label==='lens'?2:3));
  if(label==='lens'){
   await go({x:target.x-175,y:target.y+109});await wait(55);await act('#tideWorkshopAct');
   const no=await read();
   check(label+' looking across a solid obstacle spends one attempt without discovery',!no.run.found&&no.run.charges===1&&no.run.events.at(-1).seen===false);
  }
  if(label==='advance-blind'){
   await go({x:camp.x+81,y:camp.y+86});
   for(let i=0;i<3;i++)await act('#tideWorkshopAct');
   const exhausted=await read();
   check(label+' three actual distant misses consume budget and cannot fabricate discovery',exhausted.run.charges===0&&!exhausted.run.found&&exhausted.run.events.filter(e=>e.type==='scan').length===3&&!(await page.locator('#tideWorkshopAct').isVisible()));
  }else{
   const step={x:target.x-(label==='lens'?185:144),y:target.y-39};await go(step);await wait(40);await act('#tideWorkshopAct');
   const found=await read();check(label+' actual visible range discovery, not already a win',found.run.found&&!!found.run.sample&&found.run.phase==='return'&&!found.report&&found.run.sample.d<(label==='lens'?233:176));
  }
  await go(camp);await act('#tideWorkshopAct');const done=await read(),proof=done.report?.gearlessScout;
  check(label+' genuine return, unknown is withdrawal, no loot',!!proof&&done.drops===0&&(label==='advance-blind'?done.report.outcome==='withdrawn'&&proof.outcome==='no-target'&&proof.found===false:done.report.result==='won'&&proof.outcome==='verified'));
  await act('#exitTraining');const restored=await read();
  check(label+' exact original slots, role and save; no writes or errors',initial.main===restored.main&&initial.saved===restored.saved&&initial.slots===restored.slots&&!writes.length&&!errors.length);
  rows.push({label,proof});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-gearless-scout-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
