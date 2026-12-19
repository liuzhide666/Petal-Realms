import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__markQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.delayMark,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,targetHP:map.living.map(e=>[e.id,e.hp]),pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
 invalid(){const m=game.mapData[game.zone].living[0];return damageMob(m,0,m.x,m.y,false,'physical');},
 still(cluster){const q=game.trial.delayMark,a=game.mapData[game.zone].living,source=a.find(e=>e.id===q.mark.target);
 for(const [i,m] of a.filter(e=>e!==source).entries()){m.x=source.x+(cluster?47:230)+i*4;m.y=source.y+(i?54:-50);m.vx=0;m.vy=0;m.speed=0;m.delayFixture=true;}
 },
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
 for(const [label,width,height] of [['manual',1280,800],['delay',390,844],['retreat',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__markQA.start());const read=()=>page.evaluate(()=>__markQA.read()),before=await read();
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),step=n=>page.evaluate(n=>__markQA.advance(n),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__markQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startDelayMark');await act('#confirmAccept');await page.waitForFunction(()=>__markQA.read().run?.phase==='paint');
  const {run:q}=await read(),inter='#tideWorkshopAct',alt='#tideRefineAct';
  const move=async p=>check(label+' real movement',(await go(p))<8);
  if(label==='retreat'){
   await act(inter);const r=(await read()).report;
   check('safe retreat does not manufacture a mark',r?.result==='interrupted'&&r.delayMark.mark===null&&!r.delayMark.burst);
  }else{
   check(label+' zero accepted damage does not mark',await page.evaluate(()=>__markQA.invalid())===0&&!(await read()).run.mark);
   const target=(await read()).actors[0];
   await move({x:target.x-111,y:target.y});
   if(mobile&&!(await page.locator('[data-active=storm]').isVisible()))await act('#skillMenuBtn');
   const already=(await read()).run.mark;
   if(!already)await act('[data-active=storm]');
   await page.waitForFunction(()=>__markQA.read().run?.mark!==null);
   const first=(await read()).run.mark;
   check(label+' actual skilled or orbital hit created one mark',first.damage>0&&first.expires-first.hit===192);
   await page.evaluate(cluster=>__markQA.still(cluster),label==='delay');
   let nearBefore=Object.fromEntries((await read()).targetHP);
   if(label==='manual'){await act(alt);}
   else{
    const n=192-Math.round((await read()).time*60)+first.hit;await step(n-1);
    check('automatic detonation respects actual last pre-boundary simulation step',!(await read()).run.burst);await page.evaluate(()=>__markQA.still(true));nearBefore=Object.fromEntries((await read()).targetHP);await step(1);
   }
   const fired=await read();
   if(!(fired.run.burst?.cause===label&&fired.run.burst.hits.length===(label==='manual'?1:3)))console.error(JSON.stringify({m:fired.run.mark,b:fired.run.burst,actors:fired.actors,time:fired.time}));
   check(label+' valid burst count and exactly one causal source',fired.run.burst?.cause===label&&fired.run.burst.hits.length===(label==='manual'?1:3)&&fired.run.burst.target===first.target&&fired.run.events.filter(e=>e.id==='detonate').length===1);
   check(label+' actual recipients lost measurable HP',fired.run.burst.hits.every(a=>a.applied>0&&Object.fromEntries(fired.targetHP)[a.id]<nearBefore[a.id])&&!(await page.locator(alt).isVisible()));
   await move(q.camp);await act(inter);
   const end=(await read()).report;
   check(label+' settled with one real combat chain',end?.result==='won'&&end.delayMark.burst?.cause===label&&end.delayMark.events.filter(e=>e.id==='mark'||e.id==='detonate').length===2);
   rows.push({label,receipt:end.delayMark});
  }
  await act('#exitTraining');const after=await read();check(label+' no account, inventory or campaign changes',before.main===after.main&&before.saved===after.saved&&!errors.length&&!writes.length);await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-delayMark-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
