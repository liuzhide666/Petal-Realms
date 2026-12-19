import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__restQA={
 local(){return JSON.parse(localStorage.getItem(routeRestKey())||'null')},
 start(user='pick-fixture'){game.user=user;game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.routeRest,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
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
 for(const [label,width,height] of [['shelter',1280,800],['lookout',390,844],['no-checkpoint',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile}),errors=[],writes=[];
  await page.addInitScript(prefix=>{const raw=Storage.prototype.getItem;window.oldPracticeLookup=[];window.rawPracticeLookup=(k)=>raw.call(localStorage,k);Storage.prototype.getItem=function(k){if(String(k).startsWith(prefix))window.oldPracticeLookup.push(k);return raw.call(this,k);};},'petal_trial_route_rest_v1:tactical-training');
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  async function enter(owner='pick-fixture'){await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);await page.evaluate(u=>__restQA.start(u),owner);}
  await enter();await page.evaluate(()=>localStorage.setItem('petal_trial_route_rest_v1:tactical-training','{"v":1,"site":"lookout","carried":true,"t":999}'));const read=()=>page.evaluate(()=>__restQA.read()),local=()=>page.evaluate(()=>__restQA.local()),before=await read();
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),go=(p,n=650)=>page.evaluate(([x,y,n])=>__restQA.move(x,y,n),[p.x,p.y,n]);
  const main='#tideWorkshopAct',alt='#tideRefineAct';
  await act('#trainingFromPause');check(label+' no invented continuation button',await page.locator('#resumeRouteRest').isDisabled());
  await act('#startRouteRest');await act('#confirmAccept');await page.waitForFunction(()=>__restQA.read().run?.phase==='out');
  const {run:q}=await read();
  if(label==='no-checkpoint'){
   await act(main);const end=await read();check(label+' immediate genuine exit stores no checkpoint',end.report?.routeRest?.landed===null&&await local()===null);
   await act('#exitTraining');
  }else{
   if(label==='shelter'){await go(q.load);await act(main);}
   const dock=q.dock.find(x=>x.id===label);await go(dock);await act(alt);
   const saved=await local();
   check(label+' actual source checkpoint, preserves only earned sample and no auto extra',saved?.site===label&&saved.carried===(label==='shelter')&&!saved.used);
   await enter('another-character');await act('#trainingFromPause');check(label+' different original profile cannot read this continuation',await page.locator('#resumeRouteRest').isDisabled()&&await local()===null);
   await enter();
   await act('#trainingFromPause');check(label+' actual page reload finds the independent local record',await page.locator('#resumeRouteRest').isEnabled());
   await act('#resumeRouteRest');await act('#confirmAccept');await page.waitForFunction(a=>__restQA.read().run?.start===a,label);
   const restore=await read();
   check(label+' started at declared physical checkpoint and cannot duplicate it',restore.p.x===dock.x&&restore.p.y===dock.y&&restore.run.carried===(label==='shelter')&&(await local()).used===true);
   if(!restore.run.carried){await go(q.load);await act(main);}
   await go(q.endpoint);await act(main);await go(q.origin);await act(main);const end=await read();
   check(label+' actual inspection and camp arrival after recovery',end.report?.routeRest?.start===label&&end.report.routeRest.landed!==null&&end.report.routeRest.completed>end.report.routeRest.landed&&end.report.result==='won');
   await act('#exitTraining');await act('#trainingFromPause');
   check(label+' consumed continuation cannot restore twice',await page.locator('#resumeRouteRest').isDisabled());
   rows.push({label,receipt:end.report.routeRest});
  }
  const a=await read();
  check(label+' local record distinct from main save and no remote writes',before.saved===a.saved&&!errors.length&&!writes.length&&await page.evaluate(()=>window.oldPracticeLookup.length===0&&window.rawPracticeLookup('petal_trial_route_rest_v1:tactical-training')==='{"v":1,"site":"lookout","carried":true,"t":999}'));await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-route-rest-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
