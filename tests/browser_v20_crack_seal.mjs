import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__sealQA={
 start(){game.user='pick-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.crackSeal,map=game.mapData[game.zone];return {run:q,time:game.time,actors:map.living.map(m=>({id:m.id,trait:m.specialType,x:m.x,y:m.y,mvx:m.chargeVX,mvy:m.chargeVY})),bullets:game.bullets.map(a=>a.source),report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,live:game.equipped.map(e=>({type:e.t,hp:e.hp,cd:e.cd})),deck:game.deck,slots:game.slots.map(x=>x.t),lotus:game.equipped.find(x=>x.t==='lotusMirror')?.cd??null,hpMax:maxHP(),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_pick-fixture')}},
 move(x,y,n=650){const p=game.p;joy.id=-31;
   for(let i=0;i<n;i++){const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<6||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}
   joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['seal',1280,800],['detour',390,844],['retreat',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__sealQA.start());const read=()=>page.evaluate(()=>__sealQA.read()),before=await read();
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),step=n=>page.evaluate(n=>__sealQA.advance(n),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__sealQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startCrackSeal');await act('#confirmAccept');await page.waitForFunction(()=>__sealQA.read().run?.stage==='out');
  const {run:q}=await read(),inter='#tideWorkshopAct',alt='#tideRefineAct';
  const move=async p=>check(label+' actual movement',(await go(p))<8);
  const left={x:q.camp.x,y:q.detour.y+20},right={x:q.exit.x,y:q.detour.y+20};
  if(label==='retreat'){
   await act(alt);const r=(await read()).report;
   check('retreat no slot or route credit',r?.result==='interrupted'&&!r.crackSeal.paid&&r.crackSeal.route===null);
  }else{
   if(label==='seal'){
    await move(q.anchor);const opening=await read();
    await act(alt);await page.evaluate(()=>{window.__sealClosed=false;document.querySelector('#confirmDialog').addEventListener('close',()=>window.__sealClosed=true,{once:true})});await act('#confirmCancel');await page.waitForFunction(()=>window.__sealClosed);
    const no=await read();check('cancellation really preserves the third temporary slot',!no.run.paid&&no.live[2].hp===opening.live[2].hp&&no.live[2].cd===opening.live[2].cd);
    await act(alt);await act('#confirmAccept');await page.waitForFunction(()=>__sealQA.read().run.paid!==null);
    const yes=await read();check('accept locks real third petal and opens precisely 228 frames',yes.run.paid.index===2&&yes.run.paid.type===yes.live[2].type&&yes.live[2].hp===0&&yes.live[2].cd>0&&yes.run.until-yes.run.sealedAt===228);
    await page.keyboard.press('KeyR');
    check('loadout swap cannot recreate consumed slot',(await read()).deck===yes.deck&&(await read()).live[2].hp===0);
    await move(q.exit);await act(inter);check('actual continuous crossing credited in window',(await read()).run.side==='seal'&&(await read()).run.clear<=(await read()).run.until);
   }else{
    await move(q.crack);await step(35);check('unsealed crossing really damages the player',(await read()).pressure>0);
    await move(q.exit);await act(inter);check('walking inside invalid crack cannot fake progress',!(await read()).run.checked);
    await move(right);await move(q.detour);await act(inter);await move(right);await move(q.exit);await act(inter);check('southern route needs actual post with no slot cost',(await read()).run.side==='detour'&&!(await read()).run.paid);
   }
   await move(right);await move(q.detour);await move(left);await move(q.camp);await act(inter);
   const end=(await read()).report;
   check(label+' truthful local report and safe return',end?.result==='won'&&end.crackSeal.result==='finish'&&end.crackSeal.route===label);
   rows.push({label,receipt:end.crackSeal});
  }
  await act('#exitTraining');const after=await read();check(label+' no account, inventory or campaign changes',before.main===after.main&&before.saved===after.saved&&!errors.length&&!writes.length);await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-crackSeal-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
