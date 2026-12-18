// Isolated browser acceptance for the existing main-world route and the new journal.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES
 ? process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const out=path.resolve(process.env.PETAL_FIELD_OUT??'artifacts/qa/v155-field');
fs.mkdirSync(out,{recursive:true});
const source=fs.readFileSync('site/index.html','utf8');
const fixture=
'window.fieldQA={'+
' init(zone="garden", calm=false){'+
'  if(modal)closeModal();game.guest=true;game.user="field-fixture";cfAccount=null;cloudSession=null;'+
'  const r=crypto.getRandomValues;crypto.getRandomValues=x=>{x[0]=1100;return x};'+
'  const save=baseSave();save.zone=zone;save.p={level:18,xp:0,kills:0,hp:10000};save.settings.movement="keyboard";'+
'  const deck=["shell","leaf","rose","basic","stinger","leaf","basic","rose"];'+
'  save.slots=deck.map(t=>({t,r:0}));for(const t of deck)save.bag[t+"@0"]=Math.max(save.bag[t+"@0"]||0,4);'+
'  try{initGame(save)}finally{crypto.getRandomValues=r}'+
'  if(calm){game.mapData[zone].living=[];game.nextSpawn=game.nextEventAt=Infinity}'+
'  followCamera(1);render();'+
' },'+
' show:showModal,'+
' at(x,y){game.p.x=x;game.p.y=y;followCamera(1);render()},'+
' atMark(){const p=game.fieldJournal.active.point;this.at(p.x,p.y)},'+
' raw(n){for(let i=0;i<n;i++)update(1/60);syncHud(true);render();return this.state()},'+
' blockedWithBody(){'+
'  const p=game.p,map=game.mapData[game.zone];map.rocks=[];map.classicFields=[];map.chunks=null;'+
'  game.nextSpawn=game.nextEventAt=Infinity;this.at(bodyRadius()+27,p.y);'+
'  const a=classicActor("garden",zones.garden.mob[0],p.x+6,p.y-15,()=>.5,{level:1,rank:0});'+
'  a.id=++mobUid;a.speed=0;map.living=[a];'+
'  return this.state()},'+

' atGate(to){const p=game.mapData[game.zone].portals.find(x=>x.to===to);this.at(p.x,p.y);game.portalCool=0;},'+
' loot(){const p=game.p;game.drops.push({x:p.x,y:p.y,t:"leaf",r:0,life:10,ang:0})},'+
' steps(n,guard=false,movement=null){keys.clear();joy.id=null;joy.dx=joy.dy=0;if(guard)keys.add("shift");if(movement)keys.add(movement);'+
'  for(let i=0;i<n;i++)update(1/60);keys.clear();syncHud(true);render();return this.state();},'+
' drive(){'+
'  const p=game.p,start=game.zone;let elapsed=0;'+
'  while(elapsed<85*60&&game.fieldJournal.active&&!game.dead){'+
'   const r=game.fieldJournal.active;if(r.phase==="landing"){this.steps(3,false,"d");break}'+
'   const mark=localWaypoint();if(!mark)break;'+
'   const d=Math.hypot(mark.x-p.x,mark.y-p.y);joy.id=1;'+
'   const hold=r.mode==="guard"&&r.phase==="outbound"&&Math.hypot(r.point.x-p.x,r.point.y-p.y)<75;'+
'   joy.dx=d<14||hold?0:(mark.x-p.x)/d;joy.dy=d<14||hold?0:(mark.y-p.y)/d;'+
'   keys.clear();keys.add(r.mode==="guard"?"shift":" ");'+
'   if(p.hp<maxHP()*.76&&skillRemaining("barrier")===0)activeSkill("barrier");'+
'   if(p.hp<maxHP()*.6&&skillRemaining("heal")===0)activeSkill("heal");'+
'   update(1/60);elapsed++;'+
'  }'+
'  resetInputs();syncHud(true);render();return {elapsed,start,...this.state()};'+
' },'+
' durable(){return JSON.stringify({s:currentSaveSnapshot(),rng:game.random.snapshot()})},'+
' state(){return {zone:game.zone,level:game.p.level,nav:game.navTarget,live:!!game.fieldJournal.active,phase:game.fieldJournal.active?.phase,'+
'  held:game.fieldJournal.active?.held,receipt:game.fieldJournal.latest,bag:game.bags,fx:game.fieldJournal.fx,'+
'  paused:game.paused,mode:actMode(),left:pointer.left,right:pointer.right,x:game.p.x,y:game.p.y,dash:game.p.dashTime,dead:game.dead,clocks:game.time,main:currentSaveSnapshot()};},'+
' die(){die()}'+
'};';
const html=source.replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',fixture+'\n})();</script>');
assert.notEqual(html,source);
const writes=[],errors=[];
const mime={'.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.mp3':'audio/mpeg'};
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(!['GET','HEAD'].includes(req.method)){writes.push({method:req.method,path:url.pathname});res.writeHead(405);return res.end()}
 if(url.pathname==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(html)}
 if(url.pathname==='/api/session'){res.setHeader('Content-Type','application/json');return res.end('{"account":null}')}
 const file=path.join('site',path.basename(url.pathname)),type=mime[path.extname(file)];
 if(!type||!fs.existsSync(file)){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',type);res.end(fs.readFileSync(file));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const results=[];
const get=p=>p.evaluate(()=>fieldQA.state());
const open=(p,modal='fieldJournal')=>p.evaluate(mode=>fieldQA.show(mode),modal);
async function fresh(browser,w=390,h=844,touch=true,motion='reduce'){
 const p=await browser.newPage({viewport:{width:w,height:h},hasTouch:touch,isMobile:touch,reducedMotion:motion});
 p.setDefaultTimeout(13000);
 p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin);await p.locator('#welcomeContinue').click();await p.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
 return p;
}
const checkSnapshot=state=>assert.equal(Object.hasOwn(state.main,'fieldJournal'),false);
try{
 for(const engine of (process.env.PETAL_FIELD_ENGINES||'chromium,webkit').split(',')){
  const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
  try{
   const p=await fresh(browser,390,844,true,'no-preference');
   await p.evaluate(()=>fieldQA.init());
   await open(p,'map');await p.locator('#fieldJournalFromMap').click();
   assert.match(await p.locator('#panelTitle').innerText(),/旅途手帖/);
   assert.equal(await p.locator('.field-branches article').count(),3);
   await p.locator('#fieldTrackOcean').click();
   assert.equal((await get(p)).nav,'ocean');assert.equal((await get(p)).zone,'garden');
   for(const mode of ['survey','guard']){
    await p.evaluate(()=>fieldQA.init('ocean',true));
    await open(p);
    const before=await p.evaluate(()=>fieldQA.durable());
    await p.locator('#fieldStart-'+mode).click();
    assert.equal(await p.evaluate(()=>fieldQA.durable()),before);
    assert.equal((await get(p)).nav,'garden');
    await p.evaluate(()=>{fieldQA.atMark();fieldQA.loot()});
    if(mode==='guard'){
     assert.equal((await p.evaluate(()=>fieldQA.steps(65,true))).held,65);
     await open(p);assert.equal((await p.evaluate(()=>fieldQA.steps(120,true))).held,0,'pause cuts off the old hold; it cannot fill the meter');
     await p.locator('#fieldContinue').click();
     assert.equal((await p.evaluate(()=>fieldQA.steps(1))).held,0,'releasing guard resets the meter');
     assert.equal((await p.evaluate(()=>fieldQA.steps(119,true))).held,119);
     assert.equal((await get(p)).phase,'outbound');
     assert.equal((await p.evaluate(()=>fieldQA.steps(1,true))).phase,'returning');
    }else assert.equal((await p.evaluate(()=>fieldQA.steps(1))).phase,'returning');
    const marked=await get(p);
    assert.equal(marked.bag['leaf@0'],5,'a normal picked-up leaf enters inventory once');
    assert.equal(marked.fx.complete,false);
    const s=await p.evaluate(()=>{fieldQA.atGate('garden');return fieldQA.steps(54)});
    assert.equal(s.zone,'garden');assert.equal(s.phase,'landing');assert.equal(s.receipt,null);
    assert.equal((await p.evaluate(()=>fieldQA.steps(3))).phase,'landing','actual movement is necessary');
    const end=await p.evaluate(()=>fieldQA.steps(3,false,'d'));
    assert.equal(end.live,false);assert.equal(end.receipt.outcome,'complete');
    assert.equal(end.receipt.genuinePicked,1);assert.equal(end.bag['leaf@0'],5);
    assert.ok(end.receipt.controlTick>end.receipt.arrivalTick);
    assert.equal(end.fx.complete,true);checkSnapshot(end);
    await open(p);assert.match(await p.locator('#fieldReceipt').innerText(),/实际拾取 1 片/);
    const visibleReceipt=await p.locator('#fieldReceipt').evaluate(el=>{
     const a=el.getBoundingClientRect(),b=document.querySelector('#panelBody').getBoundingClientRect();
     return a.top>=b.top&&a.bottom<=b.bottom&&document.querySelector('#panelBody').scrollTop===0;
    });
    assert.ok(visibleReceipt,'a closed-out route shows receipt without scrolling on the mobile preview');
    if(engine==='chromium'&&mode==='survey')await p.screenshot({path:path.join(out,'complete-390.jpg'),quality:84,animations:'disabled'});
    results.push({engine,kind:'main-portal',mode,passed:true,receipt:end.receipt});
    if(mode==='survey'&&process.env.PETAL_BOOKLET_QA==='1'){
     const immutable=await p.evaluate(()=>fieldQA.durable()),booklet=p.locator('#fieldBooklet'),boxes=booklet.locator('input[type=checkbox]'),exportButton=booklet.locator('button');
     assert.equal(await boxes.count(),2);assert.equal(await exportButton.isDisabled(),true);
     await boxes.nth(0).check();assert.equal(await exportButton.isDisabled(),true);
     await boxes.nth(1).check();assert.equal(await exportButton.isEnabled(),true);
     assert.match(await booklet.locator('#fieldBookletStatus').textContent(),/完整/);
     const downloading=p.waitForEvent('download');await exportButton.click();const d=await downloading,raw=JSON.parse(fs.readFileSync(await d.path(),'utf8'));
     assert.deepEqual(raw.evidence.map(e=>e.type),['arrival','observation']);
     assert.equal(raw.evidence[0].tick,end.receipt.arrivalTick);assert.equal(raw.evidence[1].tick,end.receipt.recordedTick);
     assert.equal(raw.complete,true);
     await booklet.locator('select').selectOption('craft');
     assert.equal(await exportButton.isDisabled(),true);
     assert.match(await booklet.locator('#fieldBookletStatus').textContent(),/已领取/);
     assert.equal(await p.evaluate(()=>fieldQA.durable()),immutable);
     results.push({engine,kind:'field-booklet-real-arrival-and-topography',passed:true,exported:raw});
    }

   }
   for(const scenario of ['cancelled','diverted','unrecorded','defeated']){
    await p.evaluate(()=>fieldQA.init('ocean',true));await open(p);await p.locator('#fieldStart-survey').click();
    if(scenario==='cancelled'){
     await open(p);await p.locator('#fieldCancel').click();
    }else if(scenario==='defeated')await p.evaluate(()=>fieldQA.die());
    else await p.evaluate(to=>{fieldQA.atGate(to);fieldQA.steps(54)},scenario==='diverted'?'jungle':'garden');
    const e=await get(p);assert.equal(e.receipt.outcome,scenario);assert.equal(e.live,false);checkSnapshot(e);
    if(scenario==='cancelled')assert.equal(await p.locator('#panelBody').evaluate(el=>el.scrollTop),0);
    assert.equal(e.bag['leaf@0'],4);
    results.push({engine,kind:'terminal',scenario,passed:true});
   }
   const startRoute=async mode=>{
    await p.evaluate(()=>fieldQA.init('ocean',true));await open(p);await p.locator('#fieldStart-'+mode).click();
    await p.evaluate(()=>fieldQA.atMark());
   };
   const arrive=async()=>{
    await startRoute('survey');
    const e=await p.evaluate(()=>{fieldQA.raw(1);fieldQA.atGate('garden');return fieldQA.raw(54)});
    assert.equal(e.phase,'landing');return e;
   };
   for(const action of ['keyboard','touch']){
    const old=await arrive();
    if(action==='keyboard')await p.keyboard.press('q');else await p.locator('#touchDash').tap();
    assert.ok((await get(p)).dash>0,action+' actually enters the normal dash action');
    const actual=await p.evaluate(()=>fieldQA.raw(1));
    const distance=Math.hypot(actual.x-old.x,actual.y-old.y);
    assert.ok(distance>0,'the dash really displaced the player');
    results.push({engine,kind:'dash-only-recovery',action,distance,outcome:actual.receipt?.outcome,phase:actual.phase,
      passed:actual.receipt?.outcome==='complete'&&actual.receipt.controlTick>actual.receipt.arrivalTick});
   }
   await arrive();
   const wall=await p.evaluate(()=>fieldQA.blockedWithBody());await p.keyboard.down('a');
   const pushed=await p.evaluate(()=>fieldQA.raw(1));await p.keyboard.up('a');
   const bodyPush=Math.hypot(pushed.x-wall.x,pushed.y-wall.y);
   assert.ok(bodyPush>.5,'a genuine classic creature, not a test teleport, displaced the player');
   results.push({engine,kind:'body-push-not-controls',distance:bodyPush,phase:pushed.phase,receipt:pushed.receipt,
    passed:pushed.phase==='landing'&&!pushed.receipt});
   await startRoute('guard');await p.keyboard.down('Shift');
   const held=await p.evaluate(()=>fieldQA.raw(65));assert.equal(held.held,65);
   await p.keyboard.press('Escape');await p.keyboard.up('Shift');
   const midpoint=await p.evaluate(()=>fieldQA.raw(20));assert.equal(midpoint.clocks,held.clocks);
   await p.keyboard.press('Escape');await p.keyboard.down('Shift');
   const heldAgain=await p.evaluate(()=>fieldQA.raw(1));await p.keyboard.up('Shift');
   results.push({engine,kind:'pause-release-guard',old:held.held,paused:midpoint.held,restarted:heldAgain.held,
    passed:midpoint.held===0&&heldAgain.held===1});
   await startRoute('guard');await p.keyboard.down('Shift');
   await p.evaluate(()=>fieldQA.raw(65));
   await p.evaluate(()=>window.dispatchEvent(new Event('blur')));await p.keyboard.up('Shift');await p.keyboard.down('Shift');
   const afterBlur=await p.evaluate(()=>fieldQA.raw(1));await p.keyboard.up('Shift');
   results.push({engine,kind:'blur-release-guard',restarted:afterBlur.held,passed:afterBlur.held===1});
   await startRoute('guard');await p.keyboard.down('Shift');
   await p.evaluate(()=>fieldQA.raw(65));await p.keyboard.up('Shift');await p.keyboard.down('Shift');
   const between=await p.evaluate(()=>fieldQA.raw(1));
   results.push({engine,kind:'same-tick-release-guard',restarted:between.held,passed:between.held===1});
   const other=p.locator('#touchDef'),contact={pointerType:'touch',pointerId:33,bubbles:true};
   await other.dispatchEvent('pointerdown',contact);await p.keyboard.up('Shift');
   const stillDefending=await p.evaluate(()=>fieldQA.raw(1));assert.equal(stillDefending.held,between.held+1,'one released source cannot clear the other held defense');
   await other.dispatchEvent('pointercancel',contact);await p.keyboard.down('Shift');
   const afterCancel=await p.evaluate(()=>fieldQA.raw(1));await p.keyboard.up('Shift');
   results.push({engine,kind:'last-defense-pointer-cancel',retainedWhileHeld:stillDefending.held,restarted:afterCancel.held,
    passed:afterCancel.held===1});

   if(engine==='chromium'){
    for(const mode of ['survey','guard']){
     await p.evaluate(()=>fieldQA.init('ocean',false));await open(p);await p.locator('#fieldStart-'+mode).click();
     const e=await p.evaluate(()=>fieldQA.drive());
     assert.equal(e.zone,'garden',JSON.stringify(e));assert.equal(e.receipt.outcome,'complete',JSON.stringify(e));
     results.push({engine,kind:'normal-ecology-path',mode,receipt:e.receipt,passed:true});
    }
   }
   await p.close();
   const desktop=await fresh(browser,1280,800,false);
   await desktop.evaluate(()=>fieldQA.init('ocean',true));await open(desktop);
   await desktop.locator('#fieldStart-guard').click();await desktop.evaluate(()=>fieldQA.atMark());
   const mouse=desktop.mouse,point={x:640,y:399};
   await mouse.move(point.x,point.y);await mouse.down({button:'right'});
   const right=await desktop.evaluate(()=>fieldQA.raw(65));assert.equal(right.held,65,'normal right mouse holds guard');
   await mouse.down({button:'left'});const both=await get(desktop);
   await mouse.up({button:'right'});const attack=await get(desktop);
   await mouse.up({button:'left'});const free=await get(desktop);
   await mouse.down({button:'left'});await mouse.down({button:'right'});const reversed=await get(desktop);
   await mouse.up({button:'left'});const defense=await get(desktop);
   await mouse.up({button:'right'});const done=await get(desktop);
   const modes=[right,both,attack,free,reversed,defense,done].map(x=>x.mode),expected=['defend','defend','attack','normal','defend','defend','normal'];
   results.push({engine,kind:'chorded-mouse-release',modes,expected,guardAfterRightRelease:attack.held,
    passed:modes.every((m,i)=>m===expected[i])&&both.left&&both.right&&attack.held===0&&!done.left&&!done.right});
   await desktop.close();
   for(const [w,h] of [[320,568],[390,510],[390,844],[568,320],[844,390],[1280,800]]){
    const p=await fresh(browser,w,h,w<1000);
    await p.evaluate(()=>fieldQA.init('ocean',true));await open(p,'pause');
    const min=await p.locator('#fieldJournalFromPause').evaluate(e=>e.getBoundingClientRect().height);
    assert.ok(min>=44);
    await p.locator('#fieldJournalFromPause').click();
    const bounds=await p.evaluate(()=>{
     const b=document.querySelector('#panelBody'),node=document.querySelector('#fieldStart-survey'),r=node.getBoundingClientRect();
     return {content:b.clientWidth,scroll:b.scrollWidth,button:[r.width,r.height],panelHeight:b.clientHeight};
    });
    assert.ok(bounds.content>=bounds.scroll-1,JSON.stringify(bounds));
    assert.ok(bounds.button.every(n=>n>=44));
    const imageRequested=await p.evaluate(()=>getComputedStyle(document.querySelector('.field-cover')).backgroundImage.includes('field-journal-cover.webp'));
    assert.equal(imageRequested,true);
    await p.locator('#fieldStart-survey').click();
    if((w<=590&&h<=650)||(w>h&&h<=480))
     assert.equal(await p.locator('#fieldBookBtn').isVisible(),false,'short layout uses map or pause entry without an additional side row');
    if(w===390&&h===510){
     await p.evaluate(()=>document.querySelector('#eventRibbon').classList.remove('hidden'));
     assert.equal(await p.locator('#fieldJourneyHUD').isVisible(),false,'encounter alert takes priority over guidance');
     await p.evaluate(()=>document.querySelector('#eventRibbon').classList.add('hidden'));
     assert.equal(await p.locator('#fieldJourneyHUD').isVisible(),true,'guidance returns when alert clears');
    }

    const hud=await p.locator('#fieldJourneyHUD').evaluate(e=>{
     const r=e.getBoundingClientRect();return {visible:!e.hidden,left:r.left,right:r.right,bottom:r.bottom,pointer:getComputedStyle(e).pointerEvents};
    });
    assert.ok(hud.visible&&hud.left>=0&&hud.right<=w+1&&hud.bottom<=h&&hud.pointer==='none',JSON.stringify(hud));
    await open(p);
    if(engine==='chromium')await p.screenshot({path:path.join(out,'journal-'+w+'.jpg'),quality:86,animations:'disabled'});
    results.push({engine,kind:'layout',w,h,bounds,hud,passed:true});
    await p.close();
   }
  }finally{await browser.close()}
 }
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
 assert.deepEqual(results.filter(x=>!x.passed),[],'landing and guard audit must follow actual accepted input');
}finally{
 await new Promise(r=>server.close(r));
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({scope:'Isolated loopback main-world browser tests; no production or real-device claim',results,writes,errors},null,2)+'\n');
}
console.log(JSON.stringify({checks:results.length,results:results.map(x=>[x.engine,x.kind,x.mode??x.scenario??x.w]),pageErrors:errors,productionWrites:writes}));
