import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__trialQA={
 start(level){
  game.user='loan-fixture-main';game.guest=false;
  const save=baseSave();save.p.level=level;save.p.xp=17;
  save.talents={power:2,stride:1};
  initGame(save,620,'return');game.time=37;saveGame();showModal('pause');
 },
 snapshot(){return JSON.stringify({user:game.user,guest:game.guest,p:game.p,bags:game.bags,slots:game.slots,backup:game.backupSlots,codex:game.codex,journal:game.journal,rng:game.random.snapshot(),time:game.time,world:game.mapData,camera:game.camera})},
 loanState(){return {player:game.p.level,talents:game.talents,bag:game.bags,slots:game.slots,backup:game.backupSlots,seed:trainingState?.seed,source:game.trial?.buildSource}},
 saved(){return localStorage.getItem('petal_realms_save_loan-fixture-main')},
 trial(){return game.trial?.type},
 spawn(){game.p.x=cx;game.p.y=cy;game.paused=false;for(let i=0;i<180&&!game.dead;i++)update(1/60);game.paused=true;return game.mapData[game.zone].living.map(({t,x,y,level,hp,dmg,speed,tideLabElite,shoot})=>({t,x,y,level,hp,dmg,speed,elite:tideLabElite,shoot}))},
 readHistory(){return recentTrialReports[0]},
 pause(){showModal('pause')},
 guardedSave(){const guest=game.guest;game.guest=false;const ok=saveGame();game.guest=guest;return ok}
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};


const rows=[];
try{
 for(const [label,width,height,lvl,touch] of [['compact',390,844,1,true],['wide',1280,800,30,false]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(level=>__trialQA.start(level),lvl);
  const main=await page.evaluate(()=>({save:__trialQA.saved(),state:__trialQA.loanState(),snapshot:__trialQA.snapshot()}));
  let mobs0=null,burst=null;
  const interact=id=>touch?page.locator(id).tap():page.locator(id).click();
  for(const option of ['original','burst','sustain']){
   await interact('#trainingFromPause');
   await page.locator('#labBorrow').selectOption(option);
   if(option==='original'){
    await page.locator('#labSeed').fill('4294967296');await interact('#startLab');
    check(label+' refuses seed outside stated range',!await page.locator('#confirmAccept').isVisible()&&await page.locator('#labSeed').evaluate(e=>!e.validity.valid));
   }
   await page.locator('#labSeed').fill('520');
   await page.locator('#trialLevel').fill('15');await page.locator('#labTier').selectOption('surge');
   await interact('#startLab');await interact('#confirmAccept');await page.waitForFunction(()=>__trialQA.trial()==='tideLab');
   const state=await page.evaluate(()=>__trialQA.loanState());
   check(label+option+' real level and talents',state.player===main.state.player&&JSON.stringify(state.talents)===JSON.stringify(main.state.talents));
   check(label+option+' matched seed and provenance',state.seed===520&&state.source===(option==='original'?'main-copy':'tide-loan-'+option));
   check(label+option+' actual slot capacity',state.slots.length===(lvl===1?6:10));
   if(option==='original')check(label+option+' main configuration copied',JSON.stringify(state.slots)===JSON.stringify(main.state.slots));
   if(option==='burst')burst=state.slots;
   if(option!=='original')check(label+option+' borrowed equal quality/no permanent bag',state.slots.every(s=>s.r===1)&&JSON.stringify(state.slots)===JSON.stringify(state.backup)&&Object.keys(state.bag).length===0);
   if(option==='sustain')check(label+' actual different slot composition',JSON.stringify(state.slots)!==JSON.stringify(burst));
   const actual=await page.evaluate(()=>__trialQA.spawn());
   check(label+option+' real same wave',actual.length===8&&(mobs0===null||JSON.stringify(actual)===JSON.stringify(mobs0)));
   if(mobs0===null)mobs0=actual;
   check(label+option+' save in exercise refused',!await page.evaluate(()=>__trialQA.guardedSave()));
   await page.evaluate(()=>__trialQA.pause());
   check(label+option+' pause shows real seed',(await page.locator('#panelBody').innerText()).includes('种子 520'));
   await interact('#exitTraining');
   const restored=await page.evaluate(()=>({save:__trialQA.saved(),state:__trialQA.loanState(),snapshot:__trialQA.snapshot(),report:__trialQA.readHistory()}));
   check(label+option+' exact restoration',restored.snapshot===main.snapshot&&restored.save===main.save);
   check(label+option+' frozen slot IDs/report provenance',restored.report.seed===520&&restored.report.buildSource===state.source&&JSON.stringify(restored.report.lab.startSlots)===JSON.stringify(state.slots));
   rows.push({label,option,slots:state.slots,report:restored.report.buildSource,wave:actual.length});
  }
  check(label+' no unintended requests or page errors',!writes.length&&!errors.length);
  await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-tide-loans.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
