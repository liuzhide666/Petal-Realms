import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__budgetQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.actionBudget,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
 move(x,y,n=650){const p=game.p;joy.id=-31;
   for(let i=0;i<n;i++){const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<6||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}
   joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 point(x,y){joy.id=-31;joy.dx=x;joy.dy=y;},
 unpoint(){joy.id=null;joy.dx=joy.dy=0;},
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['two',1280,800],['three',390,844],['zero',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__budgetQA.start());const initial=await page.evaluate(()=>__budgetQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__budgetQA.read()),wait=n=>page.evaluate(t=>__budgetQA.advance(t),n),go=p=>page.evaluate(([x,y])=>__budgetQA.move(x,y),[p.x,p.y]);
  const dash=async(x,y)=>{await page.evaluate(([x,y])=>__budgetQA.point(x,y),[x,y]);if(mobile)await act('#touchDash');else await page.keyboard.press('q');await page.evaluate(()=>__budgetQA.unpoint());};
  await act('#trainingFromPause');await act('#startActionBudget');await act('#confirmAccept');await page.waitForFunction(()=>__budgetQA.read().run);
  const {run:{camp,starts,targets,bridge,gate}}=await read();
  await dash(0,-1);check(label+' outside-pad native input is rejected without charge',((await read()).run.left.dash)===2);
  if(label==='zero')await act('#tideRefineAct');
  else {
   await go(targets[0]);await go(bridge);check(label+' walking across a target creates no receipt and cannot activate lever',!(await read()).run.seen[0]&&!await page.locator('#tideWorkshopAct').isVisible());
   await go(starts[0]);await dash(label==='three'?1:0,label==='three'?0:-1);await wait(14);
   const after=await read();check(label+' a single actual dash spends one and only a true lane landing counts',after.run.charges.length===1&&after.run.left.dash===1&&after.run.seen[0]===(label==='two'));
   await dash(0,-1);check(label+' rejected follow-up does not charge a second action',(await read()).run.left.dash===1);
   if(label==='three'){await wait(313);await go(starts[1]);await dash(0,-1);await wait(14);check('second physical lane after cooldown crosses original trigger',(await read()).run.seen[1]);}
   await go(bridge);await act('#tideWorkshopAct');const open=await read();check(label+' real lever opens route and spends exactly one',open.run.phase==='gate'&&open.run.left.pull===1&&!await page.locator('#tideWorkshopAct').isVisible());
   await go(gate);await act('#tideWorkshopAct');
  }
  const done=await read(),rec=done.report?.actionBudget;check(label+' truthful native settlement',rec?.outcome==={two:'optimal',three:'completed',zero:'withdrawn'}[label]&&rec.steps==={two:2,three:3,zero:0}[label]);
  await act('#exitTraining');const restored=await read();check(label+' permanent unchanged',restored.main===initial.main&&restored.saved===initial.saved&&!errors.length&&!writes.length);
  rows.push({label,proof:rec});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-action-budget-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
