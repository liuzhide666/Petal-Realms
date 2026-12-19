import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__ticketQA={
 start(owner='ticket-fixture'){game.user=owner;game.guest=false;initGame(null);game.settings.quality='low';game.time=37;saveGame();showModal('pause')},
 state(){const t=game.trial;return {id:t?.runId,lab:t?.lab,report:t?.report,time:game.time,wave:t?.wave,cleared:t?.cleared,damage:t?.damageDealt,hp:game.p.hp,stage:latestEvacStage(),local:localStorage.getItem('petal_realms_save_ticket-fixture'),main:!t?JSON.stringify(currentSaveSnapshot()):null}},
 toMark(){joy.id=-1;for(let i=0;i<210&&game.p.x>cx-176;i++){joy.dx=-1;joy.dy=0;update(1/60)}joy.id=null;joy.dx=0;syncHud(true);return this.state()},
 swap(){return swapLoadout();},
 allowDeckCooldown(){for(let i=0;i<159;i++)update(1/60);},
 waveOne(){for(let i=0;i<300&&game.trial.phase!=='combat';i++)update(1/60);const actors=game.mapData.ocean.living;const count=actors.length;for(const m of [...actors])damageMob(m,1e9,m.x,m.y,true,'physical');update(1/60);return count;},
 closeHazard(on){if(on){game.bullets.push({x:game.p.x+42,y:game.p.y});}else game.bullets=[];},
 receiptFor(owner){return PetalTicketReceipt.current(localStorage,owner);},
 denyStorage(on){const proto=Storage.prototype;window.__sv=window.__sv||proto.setItem;proto.setItem=on?function(k,v){if(k.startsWith('petal_realms_v20_retreat_ticket_v1:'))throw new Error('fixture quota');return window.__sv.call(this,k,v)}:window.__sv;},
 flushNet(){window.dispatchEvent(new Event('offline'));window.dispatchEvent(new Event('online'));},
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium',browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};




const rows=[];
try{
 for(const [label,width,height] of [['desktop',1280,800],['phone',390,844]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();
  await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);await page.evaluate(()=>__ticketQA.start());
  const main=await page.evaluate(()=>__ticketQA.state());
  const interact=id=>mobile?page.locator(id).tap():page.locator(id).click();
  await interact('#trainingFromPause');await page.locator('#labSeed').fill('520');await page.locator('#labTier').selectOption('calm');await page.locator('#labIntent').selectOption('clear');
  await interact('#startLab');await interact('#confirmAccept');await page.waitForFunction(()=>__ticketQA.state().lab?.ticket===1);
  await interact('#pauseBtn');check(label+' cannot save stage at the beginning',await page.locator('#saveEvacStage').count()===0);await interact('#resumeTraining');
  await page.evaluate(()=>__ticketQA.toMark());const count=await page.evaluate(()=>__ticketQA.waveOne());
  const live=await page.evaluate(()=>__ticketQA.state());check(label+' actual completed first wave qualifies',count===4&&live.wave===2&&live.cleared===1&&live.damage>0);
  await page.evaluate(()=>__ticketQA.swap());await interact('#pauseBtn');
  check(label+' alternate deck cannot create an unreproducible checkpoint',await page.locator('#saveEvacStage').count()===0);
  await interact('#resumeTraining');await page.evaluate(()=>{__ticketQA.allowDeckCooldown();__ticketQA.swap();});
  await interact('#pauseBtn');await interact('#saveEvacStage');await interact('#confirmCancel');
  check(label+' cancelling produces no checkpoint',!(await page.evaluate(()=>__ticketQA.state().stage)));
  await interact('#saveEvacStage');await interact('#confirmAccept');await page.waitForFunction(()=>__ticketQA.state().report?.outcome==='evac-stage-saved');
  const parked=await page.evaluate(()=>__ticketQA.state());check(label+' actual checkpoint captured same history and no spend',parked.stage?.wave===2&&parked.stage?.status==='saved'&&parked.stage?.ticket===1&&parked.stage?.damage===live.damage);
  await interact('#exitTraining');
  await page.reload();await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__ticketQA.start('other-fixture'));await interact('#trainingFromPause');check('different role cannot see checkpoint',await page.locator('#resumeEvacStage').count()===0);
  await page.evaluate(()=>__ticketQA.start('ticket-fixture'));await interact('#trainingFromPause');
  await interact('#resumeEvacStage');await interact('#confirmAccept');await page.waitForFunction(()=>__ticketQA.state().lab?.safeResume);
  const after=await page.evaluate(()=>__ticketQA.state());check(label+' original wave, durability stats, elapsed and ticket recovered exactly once',after.wave===2&&after.cleared===1&&after.time===parked.stage.tick/60&&after.hp===parked.stage.hp&&after.damage===parked.stage.damage&&after.lab.ticket===1&&after.stage.status==='claimed'&&after.lab.ticketToken===parked.stage.token);
  await interact('#pauseBtn');await interact('#labRetreatTicket');await interact('#confirmAccept');
  await page.waitForFunction(()=>__ticketQA.state().report?.outcome==='withdrawn');
  const spent=await page.evaluate(()=>__ticketQA.state());check(label+' recovered same ticket spends once and retires checkpoint',spent.report.lab.ticket===0&&spent.stage.status==='spent'&&spent.stage.token===parked.stage.token);
  await interact('#exitTraining');await interact('#trainingFromPause');
  check(label+' expired point cannot grant again',await page.locator('#resumeEvacStage').count()===0&&!errors.length&&!writes.length);
  rows.push({label,from:parked.stage.cleared,to:after.wave,spent:spent.stage.status});
  await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-evac-stage-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
