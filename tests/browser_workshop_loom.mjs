import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.qaWorkshop=(view)=>{
 if(!game.active){game.user='loom';game.guest=true;initGame(baseSave());game.guest=true;
 game.bags={'basic@0':10,'rose@0':10,'basic@1':5,'leaf@0':5};game.protectedPetals={'leaf@0':true};game.random.craft=()=>0;}
 showModal(view);
};window.startDeckTest=()=>{
 closeModal();initGame(baseSave());game.guest=true;game.v3={pityMode:true,pity:{'basic@0':3}};
 showModal('bag');
};window.deckState=()=>({state:currentSaveSnapshot(),cd:game.equipped.map(x=>x.cd),paused:game.paused});
window.showBuildForTest=()=>showModal("workshop");window.resetWait=()=>{game.deckCooldown=0};
window.checkReload=()=>{const old=JSON.parse(JSON.stringify(currentSaveSnapshot()));validateLocalProgress(old);initGame(old);game.guest=true};
window.stock=()=>({...game.bags});window.oracleStock=()=>{
 game.bags={'basic@0':16};game.v3={pity:{'basic@0':1},journey:{page:12}};craftSelect='basic@0';renderModal();
};window.snapshotLedger=()=>currentSaveSnapshot().v3;
window.restock=()=>{
 game.bags={'basic@0':32,'basic@2':1,'leaf@0':100};
 game.slots[0].t='basic';game.slots[0].r=0;renderModal();
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
try{
 for(const [width,height] of [[1280,800],[390,844],[360,800],[844,390]]){
 const page=await browser.newPage({viewport:{width,height},hasTouch:width<900,isMobile:width<500});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.locator('#welcomeContinue').click();
 for(const view of ['pause','settings','craft']){
  await page.evaluate(v=>qaWorkshop(v),view);
  const el=page.locator('#panelBody');
  await el.evaluate(n=>n.scrollTop=0);
  await page.screenshot({path:out+'/'+view+width+'.png'});
  const spill=await el.evaluate(n=>n.scrollWidth-n.clientWidth);
  console.log(view,width,spill);assert(spill<=2);
 }
 await page.click('#sweepCraft');await page.click('#confirmCancel');assert.equal((await page.evaluate(()=>stock()))['basic@0'],10);
 await page.click('#sweepCraft');await page.click('#confirmAccept');
 await page.waitForSelector('#craftReceipt[data-phase=settled]');
 const bag=await page.evaluate(()=>stock());
 assert.equal(bag['basic@1'],7);assert.equal(bag['rose@1'],2);assert.equal(bag['leaf@0'],5);
 await page.evaluate(()=>restock());
 await page.selectOption('#sweepLimit','1');
 await page.fill('#sweepKeep','-1');assert.ok(await page.isDisabled('#sweepCraft'));
 await page.fill('#sweepKeep','3');await page.check('#sweepCascade');await page.check('#sweepSkip');
 assert.ok(await page.isDisabled('#sweepCraft'));await page.uncheck('#sweepSkip');
 await page.click('#sweepCraft');await page.click('#confirmAccept');
 await page.waitForFunction(()=>stock()['basic@2']===2);
 const final=await page.evaluate(()=>stock());
 assert.equal(final['basic@0'],2);assert.equal(final['basic@1'],1);assert.equal(final['leaf@0'],100);
 assert.match(await page.innerText('#craftReceipt'),/预留 2/);
 await page.evaluate(()=>oracleStock());
 await page.check('#pityMode');assert.ok(await page.isChecked('#pityMode'));
 assert.match(await page.locator('.oracle-offer small').innerText(),/69.12%/);
 await page.click('#oracleExchange');await page.click('#confirmCancel');assert.equal((await page.evaluate(()=>stock()))['basic@0'],16);
 await page.click('#oracleExchange');await page.click('#confirmAccept');
 await page.waitForFunction(()=>stock()['basic@1']===1);
 assert.equal((await page.evaluate(()=>stock()))['basic@0'],9);
 assert.deepEqual(await page.evaluate(()=>snapshotLedger()),{pityMode:true,pity:{},journey:{page:12}});
 await page.evaluate(()=>startDeckTest());
 const state=()=>page.evaluate(()=>deckState());
 const before=(await state()).state;
 assert.equal(before.deck,0);assert.equal(before.v3.thirdSlots,undefined);
 await page.click('.third-setup summary');await page.click('#thirdBasic');await page.click('#confirmCancel');
 assert.deepEqual((await state()).state,before);
 await page.click('#thirdBasic');await page.click('#confirmAccept');
 await page.waitForSelector('[data-deck="2"]');
 assert.equal((await state()).state.bag['basic@0'],2);
 assert.equal((await state()).state.v3.thirdSlots.length,6);
 await page.click('[data-equip="rose@0"]');await page.click('#equipPreview');
 assert.equal((await state()).state.v3.thirdSlots[0].t,'rose');
 await page.keyboard.press('Escape');
 for(const [key,index] of [['Shift+r',2],['r',0],['Alt+Digit2',1],['r',2]]){
  await page.evaluate(()=>resetWait());await page.keyboard.press(key);
  const snap=await state();assert.equal(snap.state.deck,index,key);assert.ok(snap.cd.every(t=>t>=2.5));
  await page.keyboard.press('r');assert.equal((await state()).state.deck,index,'no cooldown bypass');
 }
 const saved=(await state()).state;
 await page.evaluate(()=>checkReload());
 const after=(await state()).state;
 assert.equal(after.deck,2);assert.equal(after.slots[0].t,'rose');assert.equal(after.bag['rose@0'],1);
 assert.deepEqual(after.v3,saved.v3);assert.deepEqual(after.backupSlots,before.slots);
 assert.deepEqual(after.v3.thirdSlots,before.backupSlots);
 await page.evaluate(()=>showBuildForTest());
 const from=page.locator('[data-cross="2-0"]'),to=page.locator('[data-cross="0-0"]');
 assert.equal(await page.locator('[data-cross]').count(),18);
 assert.ok(await page.locator('#panelBody').evaluate(x=>x.scrollWidth<=x.clientWidth+2));
 await from.click();await to.click();await page.click('#confirmCancel');
 assert.deepEqual((await state()).state,after);
 if(width===1280)await from.dragTo(to);
 else {await from.tap();await to.tap()}
 await page.click('#confirmAccept');
 await page.waitForFunction(()=>deckState().state.slots[0].t==="basic",null,{timeout:3500});
 const finalDecks=(await state()).state;
 assert.deepEqual(finalDecks.bag,after.bag);
 assert.equal(finalDecks.slots[0].t,'basic');
 assert.equal(finalDecks.backupSlots[0].t,'rose');
 assert.deepEqual(finalDecks.v3,after.v3);
 assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close();server.close()}
