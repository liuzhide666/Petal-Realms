import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__shoalQA={
 start(audio){
  game.user='shoal-fixture-main';game.guest=false;
  const save=baseSave();save.settings.combatSound=audio;save.settings.movement='keyboard';
  initGame(save,620,'return');game.time=37;saveGame();showModal('pause');
 },
 snapshot(){return JSON.stringify({p:game.p,slots:game.slots,bags:game.bags,rng:game.random.snapshot(),time:game.time,world:game.mapData,save:localStorage.getItem('petal_realms_save_shoal-fixture-main')})},
 state(){return {run:game.trial?.shoal,report:game.trial?.report,time:game.time,x:game.p.x-cx,y:game.p.y-cy,seed:trainingState?.seed}},
 to(x,y,max=660){const tx=cx+x,ty=cy+y;
  joy.id=-12;for(let i=0;i<max;i++){const dx=tx-game.p.x,dy=ty-game.p.y,d=Math.hypot(dx,dy);if(d<6||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60)}
  joy.dx=joy.dy=0;joy.id=null;syncHud(true);return this.state()
 },
 wait(time){while(game.time<time&&!game.paused&&!game.dead)update(1/60);syncHud(true);return this.state()},
 sound(){return {started:window.__shoalAudio??[],muted:!!globalThis.PetalTide.prefs.silent,state:combatAudio?.state}},
 draw(){game.camera={x:game.p.x-game.width/game.zoom/2,y:game.p.y-viewHeight()/2};render();}
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};



const rows=[];
try{
 for(const [label,width,height,audio,outLane] of [['desktop',1280,800,true,'south'],['phone',390,844,false,'north']]){
  const touch=!audio,page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:touch?'reduce':'no-preference'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.addInitScript(()=>{
   const original=AudioContext.prototype.createOscillator;
   window.__shoalAudio=[];
   AudioContext.prototype.createOscillator=function(){
    const oscillator=original.call(this),record=oscillator.frequency.setValueAtTime.bind(oscillator.frequency);
    oscillator.frequency.setValueAtTime=(n,t)=>{window.__shoalAudio.push(n);return record(n,t)};
    return oscillator;
   };
  });
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();
  await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(value=>__shoalQA.start(value),audio);
  const snapshot=await page.evaluate(()=>__shoalQA.snapshot());
  const interact=id=>touch?page.locator(id).tap():page.locator(id).click();
  const walk=(x,y,frames)=>page.evaluate(([x,y,n])=>__shoalQA.to(x,y,n),[x,y,frames]);
  const wait=t=>page.evaluate(t=>__shoalQA.wait(t),t);
  const use=()=>touch?interact('#tideWorkshopAct'):page.keyboard.press('y');
  await interact('#trainingFromPause');await interact('#startShoal');await interact('#confirmAccept');
  await page.waitForFunction(()=>__shoalQA.state()?.run?.phase==='listen');
  await walk(-235,0);await use();
  check(label+' first north contour read',(await page.evaluate(()=>__shoalQA.state())).run.heard.join()==='north');
  check(label+' once per contour',!await page.locator('#tideWorkshopAct').isVisible());
  if(audio)await page.waitForTimeout(150);
  await wait(4.55);await use();
  const sampled=await page.evaluate(()=>__shoalQA.state());
  check(label+' real alternating samples',sampled.run.phase==='out'&&sampled.run.heard.join()==='north,south'&&sampled.seed===620);
  const sound=await page.evaluate(()=>__shoalQA.sound());
  check(label+' actual audio graph respects settings',audio?sound.started.includes(520)&&sound.started.includes(270):!sound.started.includes(520)&&!sound.started.includes(270));
  const y=outLane==='north'?-112:112;
  await walk(-95,y);await wait(outLane==='south'?6.05:12.05);
  const onEast=await walk(120,y);
  check(label+' real input crosses chosen open lane',onEast.run.side===1&&onEast.x>105&&onEast.run.crossings[0].lane===outLane);
  check(label+' no win until west return',!onEast.report);
  await page.evaluate(()=>__shoalQA.draw());await page.screenshot({path:out+'/v20-shoal-'+label+'.png',animations:'disabled'});
  await walk(285,0);await use();
  check(label+' east confirmation not completion',(await page.evaluate(()=>__shoalQA.state())).run.phase==='back');
  const retLane=outLane==='north'?'south':'north',retY=retLane==='north'?-112:112;
  await walk(110,retY);
  if(retLane==='north')await wait(12.05);else await wait(18.05);
  const onWest=await walk(-120,retY);
  check(label+' actual return via other window',onWest.run.side===-1&&onWest.run.crossings[1].lane===retLane);
  await walk(-330,0);await use();
  await page.waitForFunction(()=>__shoalQA.state().report?.outcome==='won');
  const report=(await page.evaluate(()=>__shoalQA.state())).report;
  check(label+' frozen receipt derives from real events',report.shoal.events.map(x=>x.id).join()==='listen,listen,arrive,home'&&report.shoal.crossings[1].to==='west');
  await interact('#exitTraining');
  check(label+' exact no-write restoration',snapshot===await page.evaluate(()=>__shoalQA.snapshot()));
  check(label+' no browser errors or external writes',!writes.length&&!errors.length);
  rows.push({label,outLane,retLane,report:report.shoal,playedFrequencies:sound.started});
  await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-shoal.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
