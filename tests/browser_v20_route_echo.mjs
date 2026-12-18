import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__echoQA={
 nextDay(){const old=Date.now;Date.now=()=>old()+86400000},
 state(){const q=game.trial?.routeEcho;return {q,ghost:q?PetalRouteEcho.ghost(q,Math.round(game.time*60)):null,local:Object.keys(localStorage).filter(k=>k.startsWith('petal_trial_local_echo_player_v2:')).map(k=>localStorage.getItem(k))}},
 start(owner='pick-fixture'){game.user=owner;game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.routeEcho,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['desktop',1280,800],['portrait',390,844],['landscape',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile}),errors=[],writes=[];
  await page.addInitScript(prefix=>{const raw=Storage.prototype.getItem;window.oldPracticeLookup=[];window.rawPracticeLookup=(k)=>raw.call(localStorage,k);Storage.prototype.getItem=function(k){if(String(k).startsWith(prefix))window.oldPracticeLookup.push(k);return raw.call(this,k);};},'petal_trial_local_echo_v1:tactical-training:');
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>{__echoQA.start();for(let i=0;i<2;i++){const day=Math.floor(Date.now()/86400000)+i-1;localStorage.setItem('petal_trial_local_echo_v1:tactical-training:'+((day%2+2)%2),JSON.stringify({schema:1,day,duration:200,trace:[{tick:0,x:211,y:77}]}));}});const read=()=>page.evaluate(()=>__echoQA.read()),data=()=>page.evaluate(()=>__echoQA.state()),before=await read(),go=(p,n=650)=>page.evaluate(([x,y,n])=>__echoQA.move(x,y,n),[p.x,p.y,n]);
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click();
  const training=async()=>{await act('#trainingFromPause');await act('#startRouteEcho');await act('#confirmAccept');await page.waitForFunction(()=>__echoQA.state().q?.state==='ready');};
  const interact='#tideWorkshopAct';
  await training();
  let v=await data();check(label+' no fabricated yesterday ghost',v.q.prior===null&&v.ghost===null);
  await act(interact);for(const j of [0,1])await go(v.q.stops[j]);await go(v.q.finish);await act(interact);
  let end=await read();
  check(label+' full run taken by real player route and not saved automatically',end.report?.routeEcho?.result==='full'&&end.report.routeEcho.trace.length>10&&end.report.routeEcho.visits.filter(Boolean).length===2&&(await data()).local.length===0);
  await act('#archiveEchoRoute');
  const frozen=(await data()).local[0], rec=JSON.parse(frozen);
  check(label+' opt-in stores only day, duration and route coordinates',Object.keys(rec).sort().join(',')==='day,duration,schema,trace'&&rec.trace.every(x=>Object.keys(x).sort().join(',')==='tick,x,y'));
  await act('#exitTraining');
  await page.addInitScript(()=>{const now=Date.now;Date.now=()=>now()+86400000;});
  async function reopen(owner){await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);await page.evaluate(u=>__echoQA.start(u),owner);await training();}
  await reopen('other-profile');
  check(label+' an unrelated profile never sees this yesterday ghost',(await data()).q.prior===null);
  await reopen('pick-fixture');
  v=await data();await act(interact);const now=await data();check(label+' real yesterday receipt produces visible local ghost',now.q.day===rec.day+1&&now.q.prior.trace.length===rec.trace.length&&Math.hypot(now.ghost.x-v.q.start.x,now.ghost.y-v.q.start.y)<.2);
  await go(v.q.finish);await act(interact);end=await read();
  check(label+' independent shortcut has signed timing without claiming marked route',end.report?.routeEcho?.result==='shortcut'&&end.report.routeEcho.delta===end.report.routeEcho.duration-rec.duration&&end.report.routeEcho.delta<0);
  await act('#exitTraining');const after=await read();
  check(label+' opt-in practice file separate from primary save and network',before.main===after.main&&before.saved===after.saved&&(await data()).local.length===1&&!writes.length&&!errors.length&&await page.evaluate(()=>window.oldPracticeLookup.length===0&&Object.keys(localStorage).filter(k=>k.startsWith('petal_trial_local_echo_v1:tactical-training:')).length===2&&Object.keys(localStorage).filter(k=>k.startsWith('petal_trial_local_echo_v1:tactical-training:')).every(k=>JSON.parse(window.rawPracticeLookup(k)).trace[0].x===211)));await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-route-echo-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
