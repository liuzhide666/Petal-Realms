import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__foamQA={
 start(){game.user='foam-fixture';game.guest=false;const save=baseSave();save.zone='ocean';save.p.level=25;save.p.hp=325;save.settings.movement='keyboard';initGame(save);game.nextSpawn=game.nextEventAt=Infinity;const m=game.mapData.ocean;m.living=[];m.classicFields=[];saveGame();showModal('fieldJournal')},
 state(){const b=game.fieldJournal;return {zone:game.zone,site:game.zone==='ocean'?foamSurveySite():null,track:b.foamTrack,run:b.foam,note:b.foamLast,position:{x:game.p.x,y:game.p.y},now:game.time,snapshot:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_foam-fixture')}},
 move(x,y){joy.id=-1;for(let i=0;i<980;i++){const p=game.p,dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<7||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60)}joy.id=null;joy.dx=joy.dy=0;syncHud(true);return this.state()},
 fromCamp(target){const guide=E.traceRoute(game.mapData.ocean.rocks,{width:W,height:H},[{x:game.p.x,y:game.p.y},target],game.p.r)[0];if(!guide)throw Error('no safe walk');for(const p of guide.slice(1))this.move(p.x,p.y);return this.state()},
 phase(id){const b=game.fieldJournal.foam,v=b.site.placed.find(v=>v.id===id);return PetalFoamSurvey.sampleClock(b,v,game.time)},
 waitTicks(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true);return this.state()},
 falseBubble(){const b=game.fieldJournal.foam,v=b.site.placed[0],t=PetalFoamSurvey.sampleClock(b,v,game.time);if(t.fresh)this.waitTicks(94-t.age);const d=PetalFoamSurvey.drift(v,PetalFoamSurvey.sampleClock(b,v,game.time));this.move(d.x,d.y);return PetalFoamSurvey.action(b,game.p,game.time)},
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
  await page.evaluate(()=>__foamQA.start());const main=await page.evaluate(()=>__foamQA.state());
  const interact=id=>mobile?page.locator(id).tap():page.locator(id).click();
  const walk=({x,y})=>page.evaluate(([x,y])=>__foamQA.move(x,y),[x,y]);
  const action=()=>mobile?interact('#tideWorkshopAct'):page.keyboard.press('y');
  const wait=n=>page.evaluate(n=>__foamQA.waitTicks(n),n);
  check(label+' current Ocean allocates three actual separate sources',main.zone==='ocean'&&main.site?.placed.length===3&&new Set(main.site.placed.map(v=>v.pace)).size===3);
  const {site}=main;
  await interact('#fieldFoamStart');const tracked=await page.evaluate(()=>__foamQA.state());
  check(label+' from afar only track, not grant completion',tracked.track&&!tracked.run&&JSON.stringify(tracked.position)===JSON.stringify(main.position));
  const at=await page.evaluate(t=>__foamQA.fromCamp(t),site.start);
  check(label+' actual world movement reaches staging point',Math.hypot(at.position.x-site.start.x,at.position.y-site.start.y)<10);
  await page.evaluate(()=>__foamQA.show());await interact('#fieldFoamStart');await page.waitForFunction(()=>!!__foamQA.state().run);
  const distant=await page.evaluate(()=>__foamQA.falseBubble());
  check(label+' drifting bubble is not its source',!distant);
  await walk(site.start);
  const choices=mobile?[site.placed[2],site.placed[0],site.placed[1]]:site.placed;
  for(let i=0;i<choices.length;i++){
   const spot=choices[i];
   await walk(spot);let phase=await page.evaluate(id=>__foamQA.phase(id),spot.id);
   if(i===0){
    if(phase.fresh){await wait(94-phase.age);phase=await page.evaluate(id=>__foamQA.phase(id),spot.id);}
    check(label+' genuine stale state offers distinct timely cue',(await page.locator('#tideWorkshopAct').textContent()).includes('等待'));
    await action();const blocked=await page.evaluate(()=>__foamQA.state());
    check(label+' waiting outside live emission causes zero credit',blocked.run.observed.length===0&&blocked.run.ignored===1);
   }
   if(!phase.fresh)await wait(phase.next+2);
   await action();
   const now=await page.evaluate(()=>__foamQA.state());
   check(label+' true source '+spot.id+' captured once',now.run.observed[i]===spot.id&&now.run.events[i].age<93);
   check(label+' no repeat sample for '+spot.id,!(await page.locator('#tideWorkshopAct').isVisible()));
   if(i===1){await page.evaluate(()=>__foamQA.draw());await page.screenshot({path:out+'/v20-foam-'+engine+'-'+label+'.png',animations:'disabled'});}
   await walk(site.start);
  }
  await action();await page.waitForFunction(()=>__foamQA.state().note?.outcome==='done');
  const completed=await page.evaluate(()=>__foamQA.state());
  check(label+' all three observations and return are required without economics delta',completed.note.events.at(-1).id==='close'&&completed.note.observed.length===3&&completed.snapshot===main.snapshot);
  await page.evaluate(()=>__foamQA.show());
  check(label+' real journal receipt is scoped and readable',(await page.locator('#fieldFoamReceipt').textContent()).includes('真实源头 3/3'));
  check(label+' no page or API writes',!writes.length&&!errors.length);
  rows.push({label,engine,result:completed.note});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-foam-survey-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
