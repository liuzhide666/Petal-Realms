import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__ticketQA={
 start(owner='ticket-fixture'){game.user=owner;game.guest=false;initGame(null);game.settings.quality='low';game.time=37;saveGame();showModal('pause')},
 state(){const t=game.trial;return {id:t?.runId,lab:t?.lab,report:t?.report,time:game.time,local:localStorage.getItem('petal_realms_save_ticket-fixture'),main:!t?JSON.stringify(currentSaveSnapshot()):null}},
 toMark(){joy.id=-1;for(let i=0;i<210&&game.p.x>cx-176;i++){joy.dx=-1;joy.dy=0;update(1/60)}joy.id=null;joy.dx=0;syncHud(true);return this.state()},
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
  await interact('#trainingFromPause');await page.locator('#labSeed').fill('520');await interact('#startLab');await interact('#confirmAccept');
  await page.waitForFunction(()=>__ticketQA.state().lab?.ticket===1);
  const start=await page.evaluate(()=>__ticketQA.state());
  await interact('#pauseBtn');
  check(label+' once only and rejects use far from landing',await page.locator('#labRetreatTicket').isDisabled()&&start.lab.ticket===1);
  await interact('#resumeTraining');await page.evaluate(()=>__ticketQA.toMark());await page.evaluate(()=>__ticketQA.closeHazard(true));await interact('#pauseBtn');
  check(label+' refuses an incoming projectile even in the ring',await page.locator('#labRetreatTicket').isDisabled()&&(await page.locator('#labRetreatTicket').textContent()).includes('弹道'));
  await page.evaluate(()=>__ticketQA.closeHazard(false));
  await interact('#resumeTraining');await interact('#pauseBtn');
  check(label+' at the cleared physical location eligible',await page.locator('#labRetreatTicket').isEnabled());
  await interact('#labRetreatTicket');await interact('#confirmCancel');
  const cancel=await page.evaluate(()=>{__ticketQA.flushNet();return __ticketQA.state()});
  check(label+' cancel, reopen and network reconnect preserve existing token and run',cancel.id===start.id&&cancel.lab.ticket===1&&cancel.lab.ticketUsedAt===null);
  await page.evaluate(()=>__ticketQA.denyStorage(true));await interact('#labRetreatTicket');await interact('#confirmAccept');
  await page.waitForFunction(()=>document.body.innerText.includes('未扣票'));
  check(label+' storage quota leaves actual ticket unspent',(await page.evaluate(()=>__ticketQA.state())).lab.ticket===1);
  await page.evaluate(()=>__ticketQA.denyStorage(false));
  if(await page.locator('#resumeTraining').count()){await interact('#resumeTraining');await interact('#pauseBtn');}
  await interact('#labRetreatTicket');await interact('#confirmAccept');
  await page.waitForFunction(()=>__ticketQA.state().report?.outcome==='withdrawn');
  const result=(await page.evaluate(()=>__ticketQA.state())).report;
  check(label+' true instantaneous exit marks not finished and consumes once',result.lab.ticket===0&&result.lab.ticketUsedAt===result.elapsedTicks&&result.result==='interrupted'&&result.cleared===0);
  check(label+' readback ticket is absent from terminal actions',(await page.locator('#labRetreatTicket').count())===0&&(await page.locator('#panelBody').textContent()).includes('撤离票 已使用'));
  await interact('#exitTraining');
  const after=await page.evaluate(()=>__ticketQA.state());
  check(label+' before/after main and storage exact',after.main===main.main&&after.local===main.local);
  check(label+' no page or cloud side effects',!errors.length&&!writes.length);
  const receipt=await page.evaluate(()=>__ticketQA.receiptFor('ticket-fixture'));
  check(label+' receipt belongs to real pre-training role',receipt?.seed===520&&receipt.at===result.lab.ticketUsedAt&&!(await page.evaluate(()=>__ticketQA.receiptFor('tactical-training'))));
  await page.reload();await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__ticketQA.start('other-fixture'));await interact('#trainingFromPause');
  check(label+' after reload another signed role cannot see prior receipt',await page.locator('#lastRetreatReceipt').count()===0);
  await page.evaluate(()=>__ticketQA.start('ticket-fixture'));await interact('#trainingFromPause');
  check(label+' original role can read real receipt after reload without reissuing',(await page.locator('#lastRetreatReceipt').textContent()).includes('已用 1 票')&&!(await page.evaluate(()=>__ticketQA.state().lab)));
  check(label+' no new profile can see or overwrite receipt',JSON.stringify(receipt)===JSON.stringify(await page.evaluate(()=>__ticketQA.receiptFor('ticket-fixture'))));
  rows.push({label,signal:result.outcome,remaining:result.lab.ticket,spentAt:result.lab.ticketUsedAt});
  await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-retreat-ticket-scoped-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
