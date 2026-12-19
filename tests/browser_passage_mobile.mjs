// Screen-coordinate map input and main-world passage navigation, against a private loopback fixture.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES
 ? process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const site=path.join(path.resolve(process.env.PETAL_MAP_CHECKOUT||'.'),'site');
const diagnostic=process.env.PETAL_MAP_RECORD_ONLY==='1';
const walk=process.env.PETAL_MAP_WALK==='1';
const repeat=Number(process.env.PETAL_MAP_REPEAT??3);
assert.ok(Number.isSafeInteger(repeat)&&repeat>=1&&repeat<=10);
const fixture=
'window.passageQA={'+
' init(zone,expeditions=false,seed=1100,level=18,guard=false){'+
'  if(modal)closeModal();game.user="passage-fixture";game.guest=true;cfAccount=null;cloudSession=null;'+
'  const rng=crypto.getRandomValues;crypto.getRandomValues=b=>{b[0]=seed;return b};'+
'  const save=baseSave(),types=guard?["shell","leaf","rose","leaf","basic","rose","basic","leaf","shell"]:"basic stinger rose basic leaf stinger basic rose basic".split(" ");'+
'  save.slots=types.slice(0,slotCapacity(level)).map(t=>({t,r:0}));'+
'  for(const t of types)save.bag[t+"@0"]=Math.max(save.bag[t+"@0"]||0,types.filter(x=>x===t).length);'+
'  try{initGame({...save,zone,p:{level,xp:0,kills:0,hp:99999},'+
'     settings:{...DEFAULT_SETTINGS,expeditions,movement:"keyboard"}})}finally{crypto.getRandomValues=rng}'+
' },'+
' at(x,y){game.p.x=x;game.p.y=y;followCamera(1);render()},'+
' calm(){const m=game.mapData[game.zone];m.living=[];m.classicFields=[];m.chunks=null;game.nextSpawn=game.nextEventAt=game.nextFrontierAt=Infinity;},'+
' routes(){return E.CLASSIC_PASSAGES[game.zone]},'+
' state(){const {navTarget,zone,portalTimer,p,localRoute,portalPassage}=game;const at=localWaypoint();'+
'   return {navTarget,zone,index:localRoute?.index??null,reattach:!!localRoute?.reattach,waypoint:at?{x:at.x,y:at.y,id:at.id,label:at.label}:null,'+
'     caption:routeCaption(),portalTimer,phase:portalPassage?.phase??null,x:p.x,y:p.y,active:game.active,paused:game.paused,'+
'     picture:typeof navigationMarker==="function"?navigationMarker()?.id??null:at?.id??null,'+
'     records:game.records?.combat(game.time).route??null};},'+
' steps(n){for(let i=0;i<n;i++)update(1/60);render()},'+
' beginHold(to,n){const m=game.mapData[game.zone],p=m.portals.find(x=>x.to===to);this.at(p.x,p.y);game.portalCool=0;this.steps(n)},'+
' confirmHold(to,n){for(let i=0;i<n&&game.zone!==to;i++)this.steps(1);return this.state()},'+
' walk(level,seed,guard,guided){'+
'  this.init("ocean",false,seed,level,guard);'+
'  const p=game.p,gate=game.mapData.ocean.portals.find(x=>x.to==="garden");'+
'  if(guided){this.open();document.querySelector("button[data-nav=garden]").click()}else trackPortalReturn("garden");'+
'  let ticks=0,stop=null,checkpoint={x:p.x,y:p.y},last=localWaypoint()?.id??null;'+
'  joy.id=1;keys.add(guard?"shift":" ");'+
'  for(;ticks<5100&&game.zone==="ocean"&&!game.dead;ticks++){'+
'   const marker=guided?localWaypoint():gate;'+
'   if(!marker){stop="no-clear-indicated";break}'+
'   last=marker.id??null;const d=Math.hypot(p.x-marker.x,p.y-marker.y);'+
'   const [vx,vy]=d>12?[(marker.x-p.x)/d,(marker.y-p.y)/d]:[0,0];'+
'   joy.dx=vx;joy.dy=vy;'+
'   if(p.hp<maxHP()*.76&&skillRemaining("barrier")===0)activeSkill("barrier");'+
'   if(p.hp<maxHP()*.60&&skillRemaining("heal")===0)activeSkill("heal");'+
'   update(1/60);'+
'   if(ticks%180===179){'+
'    if(d>60&&Math.hypot(p.x-checkpoint.x,p.y-checkpoint.y)<10){stop="blocked-or-stationary";break}'+
'    checkpoint={x:p.x,y:p.y};'+
'   }'+
'  }'+
'  resetInputs();'+
'  const reached=game.zone==="garden",spot={x:p.x,y:p.y};'+
'  if(reached){keys.add("d");update(1/60);resetInputs()}'+
'  return {level,seed,guard,guided,ticks,reached,recovered:reached&&Math.hypot(p.x-spot.x,p.y-spot.y)>0,'+
'          stop:stop??(game.dead?"dead":reached?"arrived":"timeout"),last,hp:p.hp,cause:damageCaption(),records:game.records?.combat(game.time).route};'+
' },'+
' protected(){return JSON.stringify({save:currentSaveSnapshot(),rng:game.random.snapshot()})},'+
' release(){closeModal()},'+
' open(){openPanel("map")},'+
' cover(){return document.getElementById("panelBody").scrollTop},'+
' setSkin(on){PetalTide.prefs.ui=on;document.body.dataset.tide=on?"on":"off";}'+
'};';
const src=fs.readFileSync(path.join(site,'index.html'),'utf8');
const html=src.replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',fixture+'\n})();</script>');
assert.notEqual(src,html);
const writes=[];
const mime={'.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.mp3':'audio/mpeg'};
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(req.method!=='GET'&&req.method!=='HEAD'){writes.push([req.method,pathname]);res.writeHead(405);return res.end()}
 if(pathname==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(html)}
 if(pathname==='/api/session'){res.setHeader('Content-Type','application/json');return res.end('{"account":null}')}
 const asset=path.join(site,path.basename(pathname));
 if(!mime[path.extname(asset)]||!fs.existsSync(asset)){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',mime[path.extname(asset)]);return res.end(fs.readFileSync(asset));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const report={scope:'Isolated main-world fixture; no server or user progress writes. Touch uses viewport coordinates.',engines:{},route:[],touch:[],hold:null,edge:[],walk:null};
const failures=[];
const test=(cond,reason)=>{if(!cond)failures.push(reason)};
const state=p=>p.evaluate(()=>passageQA.state());
async function ready(p){
 p.on('pageerror',e=>failures.push('pageerror '+e.message));
 p.setDefaultTimeout(6500);
 await p.goto(origin);
 await p.locator('#welcomeContinue').click();
 await p.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
}
async function panel(p){
 // Use the real HUD entrance. It may be a closed "more" item on phones; the mini-map is also an entrance.
 const map=p.locator('#mapBtn'),mini=p.locator('#minimap');
 if(await map.isVisible())await map.click();
 else if(await mini.isVisible())await mini.click();
 else {
  await p.locator('#toolsMenuBtn').click();
  await map.click();
 }
}
async function inspect(p,selector){
 return p.evaluate(selector=>{
  const e=document.querySelector(selector),body=document.querySelector('#panelBody');
  if(!e)return {available:false,scroll:body.scrollTop};
  const r=e.getBoundingClientRect(),clip=body.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
  const seen=r.width>0&&r.height>0&&x>=clip.x&&x<clip.right&&y>=clip.y&&y<clip.bottom&&y>=0&&y<innerHeight;
  const top=seen?document.elementFromPoint(x,y):null,group=e.closest('[data-map-region]');
  return {available:true,seen,x,y,w:r.width,h:r.height,scroll:body.scrollTop,hit:top?.tagName??null,
   own:!!top&&(e.contains(top)||!!group&&group.contains(top))};
 },selector);
}
const points={
  text:'.world-map text[data-map-label="ocean"],.world-map text:nth-of-type(2)',
  icon:'.world-map [data-map-region="ocean"] .map-node-disc,.world-map > circle:nth-of-type(2)',
  button:'button[data-nav="ocean"]',
};
try {
 for(const name of (process.env.PETAL_MAP_ENGINES||'chromium,webkit').split(',')){
  assert.ok(['chromium','webkit'].includes(name),name);
  const b=await engines[name].launch({headless:true,...(name==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--disable-dev-shm-usage','--no-sandbox']}:{})});
  report.engines[name]=b.version();
  try {
   if(name==='chromium'){
    const p=await b.newPage({viewport:{width:1366,height:850}});
    await ready(p);
    for(const zone of ['ocean','garden']){
     await p.evaluate(z=>passageQA.init(z),zone);
     const routes=await p.evaluate(()=>passageQA.routes());
     for(const {id,portalTo,waypoints} of routes){
      const samples=waypoints.map((pt,i)=>({kind:'anchor',pt,expected:Math.min(i+1,waypoints.length-1)}));
      for(let i=1;i<waypoints.length;i++) for(const f of [.25,.5,.75]){
       const a=waypoints[i-1],z=waypoints[i];
       samples.push({kind:'segment',pt:{x:a.x+(z.x-a.x)*f,y:a.y+(z.y-a.y)*f},expected:i});
      }
      for(const {kind,pt,expected} of samples)for(const entry of ['map','local']){
       await p.evaluate(([zone,x,y])=>{passageQA.init(zone);passageQA.at(x,y)},[zone,pt.x,pt.y]);
       const protected0=await p.evaluate(()=>passageQA.protected());
       await panel(p);
       await p.locator(entry==='map'?'[data-nav="'+portalTo+'"]':'[data-local-route="'+id+'"]').click();
       const actual=await state(p),unchanged=protected0===await p.evaluate(()=>passageQA.protected());
       const item={id,entry,kind,point:pt.id??[pt.x,pt.y],target:actual.navTarget,expected,
        expectedWaypoint:waypoints[expected].id,actual:actual.index,waypoint:actual.waypoint?.id??null,
        sameArrow:actual.picture===actual.waypoint?.id,caption:actual.caption,unchanged,
        safeFallback:actual.reattach&&actual.waypoint===null&&actual.picture===null&&actual.caption.includes('接回')};
       const accepted=item.actual===expected&&item.waypoint===item.expectedWaypoint&&item.sameArrow||
         kind==='segment'&&item.actual===null&&item.safeFallback; // Real terrain may block the forward segment; a clear fallback is explicit.
       item.ok=actual.navTarget===portalTo&&actual.zone===zone&&unchanged&&accepted;
       test(item.ok,'route '+JSON.stringify(item));report.route.push(item);
      }
     }
    }
    await p.evaluate(()=>{passageQA.init('ocean');passageQA.calm();passageQA.beginHold('garden',20)});
    let a=await state(p);await panel(p);await p.locator('button[data-nav="garden"]').click();let d=await state(p);
    const end=await p.evaluate(()=>passageQA.confirmHold('garden',60));await p.keyboard.down('d');
    await p.evaluate(()=>passageQA.steps(3));await p.keyboard.up('d');
    const recovered=await state(p);
    report.hold={before:a.portalTimer,after:d.portalTimer,selector:d.caption,arrived:end.zone,phase:end.phase,
      moved:Math.hypot(recovered.x-end.x,recovered.y-end.y),recovered:recovered.records?.steps?.recovered??null};
    test(a.portalTimer>0&&a.portalTimer===d.portalTimer&&end.zone==='garden'&&end.phase==='arrived'&&report.hold.moved>0,'hold '+JSON.stringify(report.hold));
    const west=await p.evaluate(()=>{passageQA.init('ocean');return passageQA.routes().find(r=>r.portalTo==='garden').waypoints});
    async function chooseGarden(at){
     await p.evaluate(p=>passageQA.at(p.x,p.y),at);await panel(p);await p.locator('button[data-nav="garden"]').click();return state(p);
    }
    const planned=await chooseGarden(west[3]),lost=await chooseGarden({x:3400,y:4500});
    const early=await chooseGarden(west[1]),resumed=await chooseGarden(west[3]);
    report.reattach={planned:planned.waypoint?.id??null,explicit:lost.reattach&&lost.caption.includes('从起点重走'),
     preservesProgress:early.reattach&&early.waypoint===null&&early.picture===null,resumed:resumed.waypoint?.id??null};
    test(report.reattach.explicit&&report.reattach.preservesProgress&&report.reattach.planned==='ocean.return.garden'&&
     report.reattach.resumed===report.reattach.planned,'preserve direction across detachment: '+JSON.stringify(report.reattach));
    if(walk){
     report.walk=[];
     for(const level of [15,18,25])for(const seed of [1100,2101,4180])for(const guard of [false,true])for(const guided of [false,true]){
      report.walk.push(await p.evaluate(args=>passageQA.walk(...args),[level,seed,guard,guided]));
     }
    }
    await p.close();
   }
   for(const [width,height] of [[320,568],[390,844],[568,320],[844,390]])for(const skin of [true,false]){
    for(const kind of skin?['text','icon','button']:['button'])for(let n=0;n<repeat;n++){
     const p=await b.newPage({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
     await ready(p);await p.locator('#guestBtn').click();await p.evaluate(on=>passageQA.setSkin(on),skin);
     await panel(p);
     const target=await inspect(p,points[kind]),firstButton=await inspect(p,points.button);
     const item={engine:name,width,height,skin,kind,n,target,firstButton,attempted:false,ok:false};
     if(target.seen){
      if(kind==='button')test(target.w>=44&&target.h>=44,'small button '+JSON.stringify(item));
      item.attempted=true;
      await p.touchscreen.tap(target.x,target.y);
      const after=await state(p);
      item.ok=after.zone==='garden'&&after.navTarget==='ocean'&&!after.paused;
      item.targetAfter=after.navTarget;
      test(item.ok,'first tap '+JSON.stringify(item));
     }
     test(firstButton.seen&&firstButton.own&&firstButton.scroll===0,'no cold first-screen button '+JSON.stringify(item));
     report.touch.push(item);
     await p.close();
    }
   }
   const edge=await b.newPage({viewport:{width:844,height:900},isMobile:true,hasTouch:true});
   await ready(edge);await edge.evaluate(()=>passageQA.init('garden',true));await panel(edge);
   await edge.locator('svg.world-map').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
   const ocean=await inspect(edge,points.icon),lock=await inspect(edge,'.world-map [data-map-region="blacktide"] .map-node-disc');
   const measurements=await edge.evaluate(()=>{
    const s=document.querySelector('svg.world-map').getBoundingClientRect();
    for(const button of document.querySelectorAll('button[data-nav]'))button.addEventListener('click',()=>window.mapActivationCount++);
    window.mapActivationCount=0;
    return {x:s.left+10,y:s.top+10,locked:document.querySelector('button[data-nav="blacktide"]').disabled};
   });
   await edge.touchscreen.tap(measurements.x,measurements.y);
   const quiet=await state(edge);
   if(lock.seen)await edge.touchscreen.tap(lock.x,lock.y);
   const blocked=await state(edge);
   // Click beyond the painted circle but inside its explicit enlarged hit area.
   if(ocean.seen)await edge.touchscreen.tap(ocean.x+ocean.w/2*1.21,ocean.y);
   const hit=await state(edge),clicks=await edge.evaluate(()=>window.mapActivationCount);
   const row={name,backgroundNoOp:quiet.navTarget===null&&quiet.paused,lockedButton:measurements.locked,
    lockedNoOp:lock.seen&&blocked.navTarget===null&&blocked.paused,outerHit:ocean.seen&&hit.navTarget==='ocean'&&!hit.paused,clicks};
   test(row.backgroundNoOp&&row.lockedButton&&row.lockedNoOp&&row.outerHit&&clicks===1,'pointer edge '+JSON.stringify(row));
   report.edge.push(row);await edge.close();
  }finally{await b.close()}
 }
}finally{await new Promise(resolve=>server.close(resolve))}
test(!writes.length,'server writes '+JSON.stringify(writes));
report.writes=writes;report.failures=failures;
const out=path.resolve(process.env.PETAL_MAP_OUTPUT||'artifacts/qa/passage-mobile.json');
fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({engines:report.engines,route:report.route.length,routePass:report.route.filter(x=>x.ok).length,
 routeFallback:report.route.filter(x=>x.safeFallback).length,touch:report.touch.length,visible:report.touch.filter(x=>x.attempted).length,
 touchPass:report.touch.filter(x=>x.ok).length,firstScreenButtons:report.touch.filter(x=>x.firstButton.seen&&x.firstButton.own).length,
 hold:report.hold,edge:report.edge,walk:report.walk&&Object.fromEntries([15,18,25].map(level=>[level,report.walk.filter(row=>row.level===level&&row.guided&&row.recovered).length])),writes,fail:failures.length,first:failures.slice(0,7)}));
if(!diagnostic)assert.deepEqual(failures,[]);
