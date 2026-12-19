import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__orderQA={
 start(){game.user='order-fixture';game.guest=false;initGame(null);game.time=37;saveGame();showModal('pause')},
 live(){return game.mapData.blacktide?.living?.find(x=>!x.dead)},
 look(){const m=this.live(),e=m?.encounter,seq=e?.sequence;return {type:game.trial?.type,time:game.time,zone:game.zone,hp:game.p.hp,setup:trainingState?.blacktideOrder,e,order:seq?PetalOrderShield.order(seq):null,trial:game.trial?.report,local:localStorage.getItem('petal_realms_save_order-fixture'),main:!game.trial?JSON.stringify(currentSaveSnapshot()):null}},
 step(n){for(let i=0;i<n;i++)update(1/60);return this.look()},
 targetHit(){const m=this.live();damageMob(m,1e9,m.x,m.y,true);return this.look()},
 stepToPhase(){this.step(170);this.targetHit();this.step(395);const current=this.look();if(!current.e)throw Error('second wave missing');this.targetHit();this.step(185);return this.look()},
 position(v){const m=this.live(),e=m.encounter,p=v==='anchor'?e.sequence:v==='safe'?{x:cx-380,y:cy-235}:e.nodes[v];game.p.x=p.x;game.p.y=p.y;game.p.lastHit=-999;game.p.dashIFrames=0;syncHud(true);return this.look()},
 advanceNode(n){this.position(n);touch.def=true;const l=this.step(2);touch.def=false;return l},
 draw(){game.camera={x:game.p.x-game.width/game.zoom/2,y:game.p.y-viewHeight()/2};render()}
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};




const rows=[];
try{
 for(const [label,width,height] of [['desktop-cut',1280,800],['phone-rush',390,844]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__orderQA.start());
  const before=await page.evaluate(()=>__orderQA.look());
  const interact=id=>mobile?page.locator(id).tap():page.locator(id).click();
  await interact('#trainingFromPause');await interact('#blacktideOrder');await interact('#confirmAccept');
  await page.waitForFunction(()=>__orderQA.look().setup===true&&__orderQA.look().type==='blacktide');
  const init=await page.evaluate(()=>__orderQA.stepToPhase());
  check(label+' actual legacy warden phase2 has isolated sequence',init.e.phase===2&&init.order.join()==='1,0');
  const wrong=await page.evaluate(()=>__orderQA.advanceNode(0));
  check(label+' wrong node does not increment the actual shield and explains it',wrong.e.nodes.every(n=>!n.done)&&wrong.e.sequence.attempts===1);
  await page.evaluate(()=>__orderQA.position('anchor'));
  if(!mobile){
   await page.keyboard.press('y');
   const cut=await page.evaluate(()=>__orderQA.step(150));
   check(label+' actual anchor action suppresses pulse and damage events',cut.e.sequence.quiet&&cut.e.sequence.cuts===1&&!cut.e.sequence.events.some(v=>v.id==='pulse-damage'));
  }else{
   const beforeHP=(await page.evaluate(()=>__orderQA.look())).hp;
   const hit=await page.evaluate(()=>__orderQA.step(197));
   check(label+' untouched pulse warns and causes real hit',hit.hp<beforeHP&&hit.e.sequence.events.some(v=>v.id==='pulse-warning')&&hit.e.sequence.events.some(v=>v.id==='pulse-damage'));
  }
  await page.evaluate(()=>__orderQA.advanceNode(1));await page.evaluate(()=>__orderQA.draw());
  await page.screenshot({path:out+'/v20-order-'+label+'.png',animations:'disabled'});
  const open=await page.evaluate(()=>__orderQA.advanceNode(0));
  check(label+' only the read order opens true four-second damage window',open.e.openUntil>open.time+3.95&&open.e.nodes.every(n=>n.done));
  await page.evaluate(()=>__orderQA.position('safe'));const newSlot=await page.evaluate(()=>__orderQA.step(245));
  check(label+' next window reverses order after real reset',newSlot.order.join()==='0,1'&&newSlot.e.nodes.every(n=>!n.done));
  await page.evaluate(()=>__orderQA.advanceNode(0));await page.evaluate(()=>__orderQA.advanceNode(1));
  await page.evaluate(()=>{__orderQA.targetHit();__orderQA.position('safe');__orderQA.step(220);__orderQA.targetHit();__orderQA.step(6)});
  const done=(await page.evaluate(()=>__orderQA.look())).trial;
  check(label+' actual Warden defeat freezes clear and correct choices',done.outcome==='won'&&done.orderDrill.holds.map(r=>r.index).join()==='2,1,1,2'&&done.orderDrill.blocked===1&&done.orderDrill.cuts===(mobile?0:1));
  await interact('#exitTraining');
  const restored=await page.evaluate(()=>__orderQA.look());
  check(label+' no permanent progress and no network writes',restored.main===before.main&&restored.local===before.local&&!writes.length&&!errors.length);
  rows.push({label,order:done.orderDrill});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-order-shield.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
