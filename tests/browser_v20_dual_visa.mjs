// Isolated browser acceptance for the existing main-world route and the new journal.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES
 ? process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const out=path.resolve(process.env.PETAL_FIELD_OUT??'artifacts/qa');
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
' visa(){return {pass:PetalDualVisa.snapshot(game.fieldJournal.visa),phase:game.fieldJournal.active?.phase,stage:game.fieldJournal.latest,hasPersistent:Object.hasOwn(currentSaveSnapshot(),"visa")||Object.hasOwn(currentSaveSnapshot(),"fieldJournal"),bag:JSON.stringify(game.bags),xp:game.p.xp}},'+
' settleSpace(){const m=game.mapData[game.zone];m.living=[];m.classicFields=[];game.nextSpawn=game.nextEventAt=Infinity;},'+
' startSpot(){this.at(3400,2500);this.settleSpace()},'+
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
 const engine=process.env.PETAL_PANEL_ENGINE??'chromium',browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
 try{
  for(const [label,order,width,height,touch] of [['desk',['survey','survey','guard'],1280,800,false],['touch',['guard','guard','survey'],390,844,true]]){
   const p=await fresh(browser,width,height,touch),query=()=>p.evaluate(()=>fieldQA.visa());
   const act=id=>touch?p.locator(id).tap():p.locator(id).click();
   await p.evaluate(()=>{fieldQA.init('ocean',true);fieldQA.settleSpace()});const baseline=await query();
   const check=(name,value)=>{assert.ok(value,label+' '+name);results.push({label,name,passed:true});};
   const ocean=async()=>{
    const s=await p.evaluate(()=>{fieldQA.atGate('ocean');return fieldQA.steps(60)});
    check('reenters real Ocean portal without resetting session',s.zone==='ocean');
    await p.evaluate(()=>fieldQA.startSpot());
   };
   const start=async mode=>{await open(p);await act('#fieldStart-'+mode);};
   await start(order[0]);await open(p);await act('#fieldCancel');
   check('cancelled receipt never gives either stamp',(await query()).pass.full===null&&await p.locator('#dualVisa').getAttribute('data-dual')==='empty');
   await start(order[0]);await p.evaluate(()=>{fieldQA.atGate('garden');return fieldQA.steps(60)});
   check('untouched mark crossing does not stamp',(await query()).stage.outcome==='unrecorded'&&!(await query()).pass[order[0]]);
   await ocean();
   const outcomes=[];
   for(let i=0;i<order.length;i++){
    const mode=order[i];await start(mode);await p.evaluate(()=>fieldQA.atMark());
    if(mode==='guard'){
     const incomplete=await p.evaluate(()=>fieldQA.steps(119,true));
     check('guard at 119 cannot substitute full mark',incomplete.held===119&&incomplete.phase==='outbound');
     await p.evaluate(()=>fieldQA.steps(1,true));
    }else await p.evaluate(()=>fieldQA.steps(1));
    const atGate=await p.evaluate(()=>{fieldQA.atGate('garden');return fieldQA.steps(60);});
    const before=await query();check('loading the real target zone alone does not stamp',atGate.zone==='garden'&&before.phase==='landing'&&!before.pass.full);
    await p.evaluate(()=>fieldQA.steps(3,false,'d'));const done=await query();
    check('stamp gives zero extra XP or inventory over ordinary arrival',done.xp===before.xp&&done.bag===before.bag&&!done.hasPersistent);
    check('actual new control produces a settled native route',done.stage.mode===mode&&done.stage.controlTick>done.stage.arrivalTick&&done.stage.outcome==='complete');
    if(i===0)check('first real branch only awards its own stamp',done.pass[mode]?.id===done.stage.id&&!done.pass[order[2]]&&!done.pass.full);
    if(i===1)check('repeat branch does not replace first or count as other',done.pass[mode]?.id===outcomes[0].id&&done.pass.duplicates===1&&!done.pass.full);
    if(i===2)check('both independently finish the single session passport',done.pass.full?.[mode]===done.stage.id&&done.pass.full?.[order[0]]===outcomes[0].id&&done.pass.duplicates===1);
    outcomes.push(done.stage);
    if(i<2)await ocean();
   }
   await open(p);const final=await query();
   check('dual visual and native permanent state unaffected',await p.locator('#dualVisa').getAttribute('data-dual')==='complete'&&!final.hasPersistent&&final.bag===baseline.bag);
   results.push({label,proof:final.pass});await p.close();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
 }finally{await browser.close();fs.writeFileSync(path.join(out,'v20-dual-visa-'+engine+'.json'),JSON.stringify(results,null,2));}
 console.log(results.filter(r=>r.passed).length+' passed (portal and control live; fixture places role at route anchors)');
}finally{await new Promise(r=>server.close(r));}
