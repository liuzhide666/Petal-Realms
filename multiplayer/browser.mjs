import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.join(process.env.PETAL_SOURCE,'site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__beaconQA={
 training(){return !!game.trial;},
start(role){if(!cfAccount||game.p.level!==35)throw Error('expected signed-in fixture');showModal('pause')},
 read(role){const q=game.trial?.localCoop,m=game.mapData[game.zone].living.find(e=>e.beaconGuard);return {run:q?{camp:q.camp,left:q.left,right:q.right,finish:q.finish,peer:q.peer,held:q.held,open:q.open,close:q.close,guardDamage:q.guardDamage,mode:q.mode,link:q.link,reason:q.soloReason}:null,report:game.trial?.report,m:m&&{id:m.id,x:m.x,y:m.y,hp:m.hp},time:game.time,dead:game.dead,saved:JSON.stringify(currentSaveSnapshot())}},
 hit(){const m=game.mapData[game.zone].living.find(e=>e.beaconGuard);return damageMob(m,24,m.x,m.y,false,'physical');},
 fixtureGuard(near){const m=game.mapData[game.zone].living.find(e=>e.beaconGuard),p=game.p;m.x=p.x+(near?68:0);m.y=p.y+(near?0:460);m.stunUntil=game.time+7;},
 move(x,y,n=650){const p=game.p;joy.id=-31;
   for(let i=0;i<n;i++){const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<6||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}
   joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const relayURL=process.env.PETAL_RELAY_TEST_ORIGIN;assert.match(relayURL,/^http:\/\/127\.0\.0\.1:\d+\/$/);const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 const errors=[],writes=[],contexts=[],audit=[];
 const create=async(role)=>{
  const context=await browser.newContext({viewport:{width:1280,height:800}});contexts.push(context);const page=await context.newPage();
 await context.route('**/*',route=>new URL(route.request().url()).origin===new URL(relayURL).origin?route.continue():route.abort());
 await page.exposeFunction('__recordSaveBoundary', row=>audit.push({role,...row}));
 await page.addInitScript(()=>{
   const NativeSocket=window.WebSocket;
   window.WebSocket=class extends NativeSocket{
    constructor(url,...rest){
     const u=new URL(url);
     if(u.host!==location.host||u.pathname!=='/api/beacon')throw Error('unexpected endpoint');
     super(url,...rest);window.testSocket=this;
    }
   };
   const original=fetch.bind(window);
   window.fetch=function(input,options){
    const address=new URL(typeof input==='string'?input:input.url,location.href);
    const method=options?.method||input?.method||'GET';
    if(address.pathname==='/api/save'&&method!=='GET'){
      const when=performance.now(),training=window.__beaconQA?.training()??false;
      const frames=(new Error().stack||'').split('\n').slice(2,8).map(x=>x.match(/at ([^ (]+)/)?.[1]||'anonymous');
      const body=typeof options?.body==='string'?options.body:'';
      const headers=new Headers(options?.headers);
      void crypto.subtle.digest('SHA-256',new TextEncoder().encode(body)).then(bytes=>{
       const digest=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
       return window.__recordSaveBoundary({when,training,frames,digest,accountScoped:headers.has('X-Petal-Account')});
      });
    }
    return original(input,options);
   };
 });page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(new URL(r.url()).pathname)});
  await context.addCookies([{name:'__Host-petal_session',value:JSON.parse(process.env.PETAL_FIXTURE_COOKIES)[({A:0,B:1,C:2,D:3})[role]],url:relayURL.replace('http:','https:'),secure:true,httpOnly:true,sameSite:'Strict'}]);await page.route(relayURL,route=>route.fulfill({body:html,contentType:'text/html; charset=utf-8'}));await page.goto(relayURL);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.waitForFunction(()=>window.PetalRealmsInfo.snapshot()?.level===35,null,{timeout:9000});await page.evaluate(r=>__beaconQA.start(r),role);
  const read=()=>page.evaluate(r=>__beaconQA.read(r),role),before=(await read()).saved;
  if(!process.env.PETAL_NO_TRAIN)await page.locator('#trainingFromPause').click();
  return {page,role,read,before,hit:()=>page.evaluate(()=>__beaconQA.hit()),act:id=>page.locator(id).click(),go:(x)=>page.evaluate(([a,b])=>__beaconQA.move(a,b),[x.x,x.y]),step:n=>page.evaluate(n=>__beaconQA.advance(n),n)};
 };
 const pair=async(a,b)=>{
  await a.page.locator('#onlineBeacon').waitFor();await b.page.locator('#onlineBeacon').waitFor();
  await a.act('#newBeacon');const code=await a.page.locator('#onlineBeacon input').inputValue();check('generated private capability has 26 characters',code.length===26);
  await b.page.locator('#onlineBeacon input').fill(code);
  for(const v of [a,b]){await v.act('#joinBeacon');await v.act('#confirmAccept');await v.page.waitForFunction(r=>__beaconQA.read(r).run?.link==='online',v.role);}
 };
 const sync=async(a,b,predicate)=>{for(let i=0;i<90;i++){await a.step(1);if(b)await b.step(1);if(await predicate())return;await new Promise(r=>setTimeout(r,50));}throw Error('Actual local peer positions did not synchronize');};
 if(process.env.PETAL_NO_TRAIN){
  for(const role of ['A','B','C','D'])await create(role);
  await new Promise(r=>setTimeout(r,15000));
  check('control has no writes',!writes.length&&!errors.length&&!audit.length);console.log(JSON.stringify({control:true,writes,errors,audit}));
 }else{
 const a=await create('A'),b=await create('B');await pair(a,b);
 const aa=(await a.read()).run,bb=(await b.read()).run;
 await a.go(aa.left);await b.go(bb.left);
 await sync(a,b,async()=> (await a.read()).run.peer?.site==='left'&&(await b.read()).run.peer?.site==='left');
 const oldSeat=(await a.read()).run.peer.id;
 await b.page.evaluate(()=>window.testSocket.close(1000));
 await sync(a,b,async()=>!(await a.read()).run.peer);
 check('disconnect clears hold immediately',(await a.read()).run.held===0);
 await sync(a,b,async()=>{const peer=(await a.read()).run.peer;return peer&&peer.id!==oldSeat&&peer.site==='left'});
 check('automatic rejoin gets fresh seat without premature opening',!(await a.read()).run.open);
 await a.step(25);await b.step(25);
 check('two independent browser contexts on same side cannot open nor damage guarded target',!(await a.read()).run.open&&!(await b.read()).run.open&&await a.hit()===0);
 await a.page.evaluate(()=>__beaconQA.fixtureGuard(false));await b.go(bb.right);await sync(a,b,async()=> (await a.read()).run.peer?.site==='right');
 await a.step(25);await b.step(25);
 const receipt=(await a.read()).run.open;check('two independent browser contexts with opposite occupancy open valid window',receipt?.mode==='pair'&&(await b.read()).run.open?.mode==='pair'&&receipt.held===18);
 await a.page.evaluate(()=>__beaconQA.fixtureGuard(false));await a.go(aa.finish);await a.act('#tideWorkshopAct');check('cannot reach no-hit exit',!(await a.read()).report);
 await a.page.evaluate(()=>__beaconQA.fixtureGuard(true));await a.page.keyboard.press('z');await a.step(4);
 check('open window allows real storm HP loss',(await a.read()).run.guardDamage>0);
 await a.act('#tideWorkshopAct');check('winning report identifies actual pair mode',(await a.read()).report?.localCoop?.open?.mode==='pair');
 await a.act('#exitTraining');check('pair did not change underlying save',(await a.read()).saved===a.before);
 await b.page.close();const c=await create('C'),d=await create('D');await pair(c,d);
 const cc=(await c.read()).run,dd=(await d.read()).run;
 await d.go(dd.left);await c.go(cc.camp);await sync(c,d,async()=> (await c.read()).run.peer?.site==='left');
 await d.page.close();await c.page.waitForTimeout(2750);await c.step(1);await c.act('#tideRefineAct');
 check('real disconnect expires partner and falls back explicitly', (await c.read()).run.mode==='solo'&&(await c.read()).run.reason==='peer-lost');
 await c.go(cc.right);check('cannot do solo switch in wrong order',!(await c.page.locator('#tideWorkshopAct').isVisible()));
 await c.go(cc.left);await c.act('#tideWorkshopAct');await c.go(cc.right);await c.act('#tideWorkshopAct');
 check('solo fallback opens actual finite window',(await c.read()).run.open?.mode==='solo');
 const opened=(await c.read()).run.open;await c.page.evaluate(()=>__beaconQA.fixtureGuard(false));await c.go(cc.camp);await c.step(Math.max(1,opened.until-Math.round((await c.read()).time*60)+1));
 check('actual elapsed solo window closes accepted damage',!(await c.read()).run.open&&await c.hit()===0);
 await c.go(cc.left);await c.act('#tideWorkshopAct');await c.go(cc.right);await c.act('#tideWorkshopAct');await c.hit();await c.go(cc.finish);await c.act('#tideWorkshopAct');
 const end=(await c.read()).report.localCoop;check('solo completes without duplicate settlement',end.close.id==='finish'&&end.soloReason==='peer-lost'&&end.events.filter(x=>x.id==='finish').length===1);
 await c.act('#exitTraining');console.log(JSON.stringify({localSaveUnchanged:(await c.read()).saved===c.before,errors,writes,audit}));check('other profile unchanged, no unexpected endpoints or page errors',(await c.read()).saved===c.before&&!errors.length&&!writes.length&&!audit.length);
 rows.push({pair:receipt,solo:end});}
 await Promise.all(contexts.map(c=>c.close()));
}finally{await browser.close();}
fs.writeFileSync(path.join(out,'v20-relay-beacons-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
