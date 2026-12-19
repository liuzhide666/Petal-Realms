import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__feintQA={
 start(){game.user='feint-fixture';game.guest=false;const s=baseSave();s.p.level=34;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.feintReversal,map=game.mapData[game.zone];const boss=map.living.find(a=>a.feintBoss);return {run:q,tick:Math.round(game.time*60),damage:game.trial?.damageTaken,p:{x:game.p.x,y:game.p.y},boss:boss?boss.hp:null,report:game.trial?.report,drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_feint-fixture')}},
 move(x,y){const p=game.p;joy.id=-15;for(let i=0;i<650;i++){const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<8||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y)},
 seek(tick){for(let i=0;i<610&&Math.round(game.time*60)<tick&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true);return Math.round(game.time*60);},
 guarded(){const m=game.mapData[game.zone].living.find(a=>a.feintBoss);return damageMob(m,400,m.x,m.y);},
 paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['side',1280,800],['standing',390,844],['parallel',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__feintQA.start());const original=await page.evaluate(()=>__feintQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__feintQA.read()),go=({x,y})=>page.evaluate(([x,y])=>__feintQA.move(x,y),[x,y]),seek=n=>page.evaluate(t=>__feintQA.seek(t),n);
  await act('#trainingFromPause');await act('#startFeintReversal');await act('#confirmAccept');await page.waitForFunction(()=>__feintQA.read().run);
  const ready=await read(),{origin}=ready.run;
  check(label+' actual separate visual model and initial guard',ready.boss===414&&ready.run.phase==='feint'&&await page.evaluate(()=>__feintQA.paint())&&await page.evaluate(()=>__feintQA.guarded())===0);
  check(label+' actual walking enters the false windup band',await go({x:origin.x+225,y:origin.y})<8&&(await read()).run.fakeCrossed);
  await seek(60);const fake=await read();check(label+' reading a fake does not apply damage',fake.damage===0&&fake.run.read&&fake.run.trace.some(e=>e.type==='feint'&&e.damage===0));
  await seek(126);
  if(label!=='standing'){
   const key=label==='side'?'s':'d';
   await page.keyboard.down(key);await page.keyboard.press('q');await page.keyboard.up(key);
  }
  await seek(141);const sweep=await read();
  check(label+' actual locked hazard on the real sweep tick',sweep.run.trace.find(e=>e.type==='true-sweep').tick===139);
  if(label==='side'){
   check(label+' one legal dash actually cleared side before impact',sweep.run.evaded&&sweep.damage===0&&sweep.run.trace.filter(e=>e.type==='side-dash').length===1);
   check(label+' physically reaches good outer counter range',await go({x:origin.x+148,y:origin.y+98})<8&&(await read()).tick<183);
   await page.keyboard.press('z');await seek(183);await page.waitForFunction(()=>!!__feintQA.read().report);
   const done=await read();check(label+' real counter actually causes damage and wins only this drill',done.report.result==='won'&&done.report.feintReversal.result.amount>100&&done.drops===0);
   rows.push({label,proof:done.report.feintReversal});
  }else{
   check(label+' incorrect movement is not a successful read',!sweep.run.evaded&&sweep.run.dash===null&&!sweep.report);
   check(label+' waiting incurs actual harm while parallel evasion does not count',label==='standing'?sweep.damage>0&&sweep.run.realHits===1:sweep.damage===0&&sweep.run.realHits===0);
   await seek(207);const recovered=await read();check(label+' expiry makes a real second opportunity without fake win',recovered.run.failedReads===1&&recovered.run.phase==='feint'&&!recovered.report);
   await act('#pauseBtn');
   rows.push({label,proof:{failedReads:recovered.run.failedReads,realHits:recovered.run.realHits,trace:recovered.run.trace}});
  }
  await act('#exitTraining');const restored=await read();check(label+' restores actual main save and uses no network writes',original.main===restored.main&&original.saved===restored.saved&&!writes.length&&!errors.length);
  await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-feint-reversal-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
