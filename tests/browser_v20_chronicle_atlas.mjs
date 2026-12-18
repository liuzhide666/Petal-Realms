import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__chronicleQA={
 init(source,user='chronicle-fixture'){
  game.guest=false;game.user=user;const a=source||baseSave();
  a.settings.movement='keyboard';initGame(a);saveGame();this.quiet()
 },
 quiet(){game.nextSpawn=Infinity;game.nextEventAt=Infinity;game.mapData[game.zone].living=[]},
 get(){return {xp:game.p.xp,kills:game.p.kills,state:game.chronicle,zone:game.zone,at:chronicleWaypoint(),
  disk:JSON.parse(localStorage.getItem('petal_realms_save_'+game.user))}},
 site(zone,site){const pt=chronicleAnchor(zone,site);game.p.x=pt.x;game.p.y=pt.y;syncHud(true);render()},
 deny(on){if(on){this.write=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw new Error('fixture storage full')}}else Storage.prototype.setItem=this.write},
 step(n){for(let i=0;i<n;i++)update(1/60);syncHud(true)},
 other(){game.p.x+=140;syncHud(true)},
 travel(to){
  const map=game.mapData[game.zone],portal=map.portals.find(p=>p.to===to);
  game.p.x=portal.x;game.p.y=portal.y;game.portalCool=0;
  for(let i=0;i<160&&game.zone!==to;i++)updatePortals(1/60,map);this.quiet()
 },
 leavePortal(to){
  const map=game.mapData[game.zone],gate=map.portals.find(p=>p.to===to),p=game.p;
  const {x,y}=p;game.portalCool=0;p.x=gate.x;p.y=gate.y;
  for(let i=0;i<53;i++)updatePortals(1/60,map);
  p.x=x;p.y=y;updatePortals(1/60,map);return game.portalPassage.phase;
 },
 nearbyJelly(){
  const p=game.p,mob=classicActor('ocean','jelly',p.x+150,p.y,F.random(296));
  mob.id=++mobUid;game.mapData.ocean.living.push(mob);
  syncHud(true);
 },
 async craft(fail=false){
  const key=fail?'rose@0':'basic@7';
  game.bags[key]=5;
  if(fail)game.random.craft=()=>.99;
  showModal('craft');return await performCraft(key,1);
 },
 loot(){game.drops.push({x:game.p.x,y:game.p.y,t:'basic',r:0,life:10,ang:0});this.step(1)},
 trial(){showModal('trials');return startTraining('surround',15,1,0)},
 failTrial(){finishTraining('failed','任务隔离测试');exitTraining()},
 async initCloud(){await cfEnter({id:'audit-cloud',username:'audit@example.invalid'});this.quiet()},
 importCloud(payload){return cfImportProgress(new File([JSON.stringify({kind:'petal-realms-local-save',format:1,payload})],'progress.json'))},
 restoreCloud(){return cfRestoreProgress()},
 show(type){showModal(type)}
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};





const rows=[];
try{
 for(const [label,width,height] of [['desktop',1280,800],['portrait',320,568],['short',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>{__chronicleQA.init();__chronicleQA.show('chronicle')});
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click();
  const search=id=>page.locator('#chronicleSearch').fill(id),arrival='m.garden.arrival',card=page.locator('[data-quest="'+arrival+'"]');
  const control='[data-quest="'+arrival+'"] [data-action=';
  const first=await page.locator('.chronicle-board').evaluate(e=>({w:e.clientWidth,s:e.scrollWidth,button:Math.min(...Array.from(e.querySelectorAll('button'),b=>b.offsetHeight))}));
  check(label+' real entry panel has no overflow and all first clicks at least 44 px',first.w>=first.s-1&&first.button>=44&&(await page.locator('.chronicle-board-quota').textContent()).includes('08:00'));
  await act('#chronicleQuickReady');
  check(label+' empty authoritative actionable filter does not invent work',(await page.locator('#chroniclePage').textContent()).includes('0 项')&&await card.count()===0&&await page.locator('#chronicleStatus').inputValue()==='ready');
  await page.locator('#chronicleStatus').selectOption('all');await search(arrival);await act(control+'accept]');
  const live=await page.evaluate(()=>__chronicleQA.get());
  check(label+' actual accepted mission shown as pinned without losing state',live.state.pin===arrival&&await page.locator('#chroniclePinOpen').isVisible()&&(await page.locator('.chronicle-board-pin strong').textContent())===(await card.locator('h3').textContent()));
  await act('#chronicleQuickActive');check(label+' global quick active filter opens same accepted mission',await page.locator('#chronicleZone').inputValue()==='all'&&await card.getAttribute('data-quest-state')==='active');
  await act('#chroniclePinOpen');check(label+' quick pin restores correct mission and exact query',await page.locator('#chronicleSearch').inputValue()===arrival&&await card.isVisible());
  await page.locator('#panelBody').evaluate(el=>el.scrollTop=0);
  if(engine==='chromium')await page.screenshot({path:out+'/v20-chronicle-atlas-'+label+'.png'});
  await act('#panelClose');await page.evaluate(()=>__chronicleQA.site('garden','a'));
  if(mobile)await act('#chronicleAct');else await page.keyboard.press('y');
  await page.evaluate(()=>__chronicleQA.show('chronicle'));await act('#chronicleQuickReady');
  const ready=await page.evaluate(()=>__chronicleQA.get());check(label+' real in-world action updates only the ready filter',await card.getAttribute('data-quest-state')==='ready'&&await page.locator('#chronicleStatus').inputValue()==='ready'&&!(ready.state.done.includes(arrival)));
  await act(control+'claim]');const result=await page.evaluate(()=>__chronicleQA.get());
  check(label+' exact normal ledger rewards and not repeatable in ready view',result.xp>ready.xp&&result.state.done.includes(arrival)&&result.disk.chronicle.done.includes(arrival)&&await card.count()===0&&!errors.length&&!writes.length);
  rows.push({label,engine,first,award:result.xp-ready.xp});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-chronicle-atlas-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
