import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__shoreQA={
 start(){game.user='open-shoal-fixture';game.guest=false;const save=baseSave();save.zone='ocean';save.p.level=25;save.p.hp=325;save.settings.movement='keyboard';initGame(save);game.nextSpawn=game.nextEventAt=Infinity;const m=game.mapData.ocean;m.living=[];m.classicFields=[];saveGame();showModal('fieldJournal')},
 state(){const b=game.fieldJournal;return {zone:game.zone,site:game.zone==='ocean'?localShoalSite():null,tracked:b.shoalTrack,run:b.shoal,note:b.shoalLast,position:{x:game.p.x,y:game.p.y},now:game.time,snapshot:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_open-shoal-fixture'),oldGate:game.mapData.ocean?.portals.find(p=>p.to==='garden')}},
 move(x,y){joy.id=-1;for(let i=0;i<900;i++){const p=game.p,dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<7||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60)}joy.id=null;joy.dx=joy.dy=0;syncHud(true);return this.state()},
 wait(time){while(game.time<time&&!game.paused&&!game.dead)update(1/60);syncHud(true);return this.state()},
 show(){showModal('fieldJournal')},goGate(){const g=game.mapData.ocean.portals.find(p=>p.to==='garden');game.p.x=g.x;game.p.y=g.y;game.portalCool=0;for(let i=0;i<70;i++)update(1/60);return this.state()},
 draw(){followCamera();render();}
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
  await page.evaluate(()=>__shoreQA.start());const main=await page.evaluate(()=>__shoreQA.state());
  const interact=id=>mobile?page.locator(id).tap():page.locator(id).click();
  const walk=(x,y)=>page.evaluate(([x,y])=>__shoreQA.move(x,y),[x,y]);
  const pause=()=>page.evaluate(()=>__shoreQA.show());
  const action=()=>mobile?interact('#tideWorkshopAct'):page.keyboard.press('y');
  const wait=t=>page.evaluate(t=>__shoreQA.wait(t),t);
  check(label+' authentic Ocean had a real safe optional site',main.zone==='ocean'&&!!main.site&&!!main.oldGate);
  await interact('#fieldShoalStart');
  const pointed=await page.evaluate(()=>__shoreQA.state());
  check(label+' distant action only tracks, no teleport or transaction',pointed.tracked&&!pointed.run&&JSON.stringify(main.position)===JSON.stringify(pointed.position)&&main.saved===pointed.saved);
  const {cx,cy,start}=main.site;
  const near=await walk(start.x,start.y);
  check(label+' actual walk along existing map ground reaches start',Math.hypot(near.position.x-start.x,near.position.y-start.y)<9);
  await pause();await interact('#fieldShoalStart');await page.waitForFunction(()=>!!__shoreQA.state().run);
  const opened=await page.evaluate(()=>__shoreQA.state()),t0=opened.run.start;
  await walk(cx-235,cy);await action();await wait(t0+4.55);await action();
  const branch=mobile?'north':'south',offset=branch==='north'?-112:112;
  const heard=await page.evaluate(()=>__shoreQA.state());
  check(label+' both real contours read in the main Ocean',heard.run.active.heard.join()==='north,south'&&heard.zone==='ocean');
  await walk(cx-100,cy+offset);await wait(t0+(mobile?12.05:6.05));
  const east=await walk(cx+110,cy+offset);
  check(label+' true movement uses early/late open bands with no teleport',east.position.x>cx+95&&east.run.active.side===1&&east.run.active.crossings[0].lane===branch);
  await page.evaluate(()=>__shoreQA.draw());await page.screenshot({path:out+'/v20-open-shoal-'+engine+'-'+label+'.png',animations:'disabled'});
  await walk(cx+285,cy);await action();
  const ret=mobile?'south':'north',ry=mobile?112:-112;
  await walk(cx+110,cy+ry);await wait(t0+(mobile?18.05:12.05));await walk(cx-115,cy+ry);await walk(cx-330,cy);await action();
  await page.waitForFunction(()=>__shoreQA.state().note?.outcome==='done');
  const completed=await page.evaluate(()=>__shoreQA.state());
  check(label+' real round trip yields local note only',completed.zone==='ocean'&&!completed.run&&completed.note.sample.crossings[1].lane===ret&&completed.snapshot===main.snapshot);
  await pause();
  check(label+' live journal identifies actual outcome',await page.locator('#fieldShoalReceipt').getAttribute('data-outcome')==='done');
  await interact('#fieldShoalStart');await page.waitForFunction(()=>!!__shoreQA.state().run);
  await walk(cx-500,cy);
  const cancelled=await page.evaluate(()=>__shoreQA.state());
  check(label+' exiting side route causes no wall outside',!cancelled.run&&cancelled.note.outcome==='left'&&cancelled.position.x<cx-475);
  const gate=await page.evaluate(()=>__shoreQA.goGate());
  check(label+' old west portal still performs actual transfer',gate.zone==='garden'&&!gate.run&&(!writes.length&&!errors.length));
  rows.push({label,branch,ret,proof:completed.note,referenceGate:main.oldGate});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-open-shoal-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
