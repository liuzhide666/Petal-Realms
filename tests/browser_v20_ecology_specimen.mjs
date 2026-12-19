import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__foamQA={
 start(){game.user='foam-fixture';game.guest=false;const save=baseSave();save.zone='ocean';save.p.level=25;save.p.hp=325;save.settings.movement='keyboard';initGame(save);game.nextSpawn=game.nextEventAt=Infinity;const m=game.mapData.ocean;m.living=[];m.classicFields=[];saveGame();showModal('fieldJournal')},
 state(){const b=game.fieldJournal;return {zone:game.zone,site:game.zone==='ocean'?foamSurveySite():null,track:b.foamTrack,run:b.foam,note:b.foamLast,position:{x:game.p.x,y:game.p.y},now:game.time,snapshot:JSON.stringify(currentSaveSnapshot()),specimen:PetalEcologySpecimen.snapshot(b.specimens),shoal:localShoalSite(),shoalRun:b.shoal,shoalNote:b.shoalLast,scout:b.scout,claw:game.bags['claw@0']||0,saved:localStorage.getItem('petal_realms_save_foam-fixture')}},
 move(x,y){joy.id=-1;for(let i=0;i<980;i++){const p=game.p,dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<7||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60)}joy.id=null;joy.dx=joy.dy=0;syncHud(true);return this.state()},
 fromCamp(target){const guide=E.traceRoute(game.mapData.ocean.rocks,{width:W,height:H},[{x:game.p.x,y:game.p.y},target],game.p.r)[0];if(!guide)throw Error('no safe walk');for(const p of guide.slice(1))this.move(p.x,p.y);return this.state()},
 phase(id){const b=game.fieldJournal.foam,v=b.site.placed.find(v=>v.id===id);return PetalFoamSurvey.sampleClock(b,v,game.time)},
 waitTicks(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true);return this.state()},
 falseBubble(){const b=game.fieldJournal.foam,v=b.site.placed[0],t=PetalFoamSurvey.sampleClock(b,v,game.time);if(t.fresh)this.waitTicks(94-t.age);const d=PetalFoamSurvey.drift(v,PetalFoamSurvey.sampleClock(b,v,game.time));this.move(d.x,d.y);return PetalFoamSurvey.action(b,game.p,game.time)},
 crab(){const p=game.p,m=classicActor('ocean','crab',p.x+12,p.y,F.random(22),{level:13,rank:0});m.id=++mobUid;const map=game.mapData.ocean;map.living.push(m);let fixtureSeed=1;for(;fixtureSeed<100;fixtureSeed++){const rng=PetalRules.streams(fixtureSeed).loot;if(PetalRules.rollCombatLoot(combatDropSource(m),rng).some(x=>x.type==='claw'))break;}if(fixtureSeed===100)throw Error('no qualified real drop fixture');game.random.loot=PetalRules.streams(fixtureSeed).loot;damageMob(m,1e8,m.x,m.y);return game.drops.find(d=>d.specimenOrigin==='creature:'+m.id&&d.t==='claw')||null;},
 full(drop,enabled){const k=inventoryKey(drop.t,drop.r);if(enabled)game.bags[k]=99999;else delete game.bags[k];},
 prepareProbe(){const q=scoutQuote(),p=game.p,dx=q.aim.x-p.x,dy=q.aim.y-p.y,l=Math.hypot(dx,dy);game.mapData.ocean.living=[{id:87,t:'bee',level:30,r:22,x:p.x+dx/l*472,y:p.y+dy/l*472,dead:false}];},
 camp(){return this.fromCamp({x:cx,y:cy});},
 show(){showModal('fieldJournal')},draw(){followCamera();render();}
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};






const rows=[];
try{
 for(const [label,width,height] of [['desktop',1280,800],['phone',390,844]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__foamQA.start());const start=await page.evaluate(()=>__foamQA.state());
  const interact=id=>mobile?page.locator(id).tap():page.locator(id).click(),walk=(x,y)=>page.evaluate(([a,b])=>__foamQA.move(a,b),[x,y]);
  const pause=()=>page.evaluate(()=>__foamQA.show()),action=()=>mobile?interact('#tideWorkshopAct'):page.keyboard.press('y');
  const wait=n=>page.evaluate(n=>__foamQA.waitTicks(n),n);
  const waitUntil=t=>page.evaluate(t=>__foamQA.waitTicks(Math.max(0,Math.ceil((t-__foamQA.state().now)*60))),t);
  check(label+' no instrument before independent evidence',!Object.keys(start.specimen).length&&await page.locator('#scout-kit-danger').count()===0);
  const {cx,cy,start:west}=start.shoal;
  await interact('#fieldShoalStart');await walk(west.x,west.y);await pause();await interact('#fieldShoalStart');
  await page.waitForFunction(()=>!!__foamQA.state().shoalRun);
  const t0=await page.evaluate(()=>__foamQA.state().shoalRun.start);
  await walk(cx-235,cy);await action();await waitUntil(t0+4.55);await action();
  await walk(cx-100,cy+112);await waitUntil(t0+6.05);await walk(cx+110,cy+112);
  await walk(cx+285,cy);await action();await walk(cx+110,cy-112);await waitUntil(t0+12.05);
  await walk(cx-115,cy-112);await walk(cx-330,cy);await action();
  await page.waitForFunction(()=>__foamQA.state().shoalNote?.outcome==='done');
  const first=await page.evaluate(()=>__foamQA.state());
  check(label+' actual genuine tide return produces only one distinct specimen',Object.keys(first.specimen).join()==='tide'&&first.snapshot===start.snapshot);
  await pause();await interact('#fieldFoamStart');const {site}=first;
  await page.evaluate(p=>__foamQA.fromCamp(p),site.start);await pause();await interact('#fieldFoamStart');
  await page.waitForFunction(()=>!!__foamQA.state().run);
  for(const spot of site.placed){
   await walk(spot.x,spot.y);const phase=await page.evaluate(id=>__foamQA.phase(id),spot.id);if(!phase.fresh)await wait(phase.next+2);
   await action();await walk(site.start.x,site.start.y);
  }
  await action();await page.waitForFunction(()=>__foamQA.state().note?.outcome==='done');
  const two=await page.evaluate(()=>__foamQA.state());
  check(label+' actual foam return credited independently and no economics change',Object.keys(two.specimen).join()==='tide,foam'&&two.snapshot===start.snapshot);
  await page.evaluate(()=>__foamQA.camp());
  const actual=await page.evaluate(()=>__foamQA.crab());
  check(label+' a real crab defeat produces live marked shell but not evidence by itself',!!actual?.specimenOrigin&&!((await page.evaluate(()=>__foamQA.state())).specimen.shell));
  await page.evaluate(d=>__foamQA.full(d,true),actual);await wait(1);
  check(label+' blocked full-container pickup cannot qualify',!(await page.evaluate(()=>__foamQA.state())).specimen.shell);
  await page.evaluate(d=>__foamQA.full(d,false),actual);await wait(1);
  const complete=await page.evaluate(()=>__foamQA.state());
  check(label+' true pickup now qualifies, distinct source identity preserved',complete.specimen.shell.source===actual.specimenOrigin&&Object.keys(complete.specimen).length===3);
  await page.evaluate(()=>__foamQA.prepareProbe());await pause();
  check(label+' assembled kit and all sources offered through actual journal',await page.locator('#scout-kit-danger').isEnabled()&&await page.locator('[data-specimen]').count()===3);
  await interact('#scout-kit-danger');const used=await page.evaluate(()=>__foamQA.state());
  check(label+' enhanced scan captures previously out-of-range live evidence without changing save or wallet',used.scout.enhanced&&used.scout.points.length===1&&used.scout.points[0].d>420&&used.snapshot===complete.snapshot&&!errors.length&&!writes.length);
  rows.push({label,engine,specimen:complete.specimen,scout:used.scout});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-ecology-specimen-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
