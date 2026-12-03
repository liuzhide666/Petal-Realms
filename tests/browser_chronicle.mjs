import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES
 ?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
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
const html=fs.readFileSync('site/index.html','utf8').replaceAll('requestAnimationFrame(loop);','')
 .replace('})();</script>',probe+'\n})();</script>');
assert.ok(html.includes(probe));
const mime={js:'text/javascript',css:'text/css',json:'application/json'};
const wallTime=Date.now(),serverDay=Math.floor(wallTime/86400000);
const server=http.createServer((req,res)=>{
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 if(path==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(html)}
 if(path==='/api/save'&&req.headers['x-petal-account']==='audit-cloud'){
  res.setHeader('Content-Type','application/json');
  if(req.method==='GET')return res.end(JSON.stringify({accountId:'audit-cloud',revision:null,payload:null,serverTime:wallTime}));
  let body='';req.on('data',chunk=>body+=chunk);req.on('end',()=>{
   const chronicle=JSON.parse(body).payload.chronicle;
   if(chronicle?.budget.day>serverDay+1){res.writeHead(400);res.end('{"error":"任务簿存档日期超出云端范围"}');return}
   res.end(JSON.stringify({revision:1,serverTime:wallTime}));
  });return;
 }
 if(path.startsWith('/api/')){res.setHeader('Content-Type','application/json');return res.end('{"account":null}')}
 if(!/^\/[\w.-]+$/.test(path)||!fs.existsSync('site'+path)){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',mime[path.split('.').pop()]||'application/octet-stream');res.end(fs.readFileSync('site'+path));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox']}),
 url='http://127.0.0.1:'+server.address().port;
const artifacts='artifacts/qa';fs.mkdirSync(artifacts,{recursive:true});
const checks=[],errors=[];
try {
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));
 const call=(name,...args)=>page.evaluate(([n,a])=>window.__chronicleQA[n](...a),[name,args]);
 const state=()=>call('get'), panel=type=>page.locator('[data-panel="'+type+'"]').click();
 const task=(id,act)=>page.locator('button[data-task="'+id+'"][data-action="'+act+'"]').click();
 const search=id=>page.locator('#chronicleSearch').fill(id);
 const close=()=>page.locator('#panelClose').click();
 const track=()=>page.locator('#chronicleTrack').click();
 const field=async(zone,site='a')=>{await call('site',zone,site);await page.keyboard.press('y')};
 await page.goto(url);await page.locator('#welcomeContinue').click();await call('init');
 await page.locator('#questBtn').click();
 assert.equal(await page.locator('[data-claim="garden"]').count(),1,'the original quest still exists');
 await page.locator('#chronicleOpen').click();
 await page.locator('#chronicleZone').selectOption('all');
 assert.match(await page.locator('#chroniclePage').innerText(),/1034 项/);
 assert.equal(await page.locator('[data-quest]').count(),9);await page.locator('#chronicleNext').click();
 assert.match(await page.locator('#chroniclePage').innerText(),/第 2/);
 const arrival='m.garden.arrival',clue='m.garden.clue',decision='m.garden.decision',reply='m.garden.reply';
 await search(arrival);await task(arrival,'accept');await close();await call('other');
 assert.equal(await page.locator('#chronicleAct').isVisible(),false);
 await field('garden');
 assert.match(await page.locator('#chronicleAct').innerText(),/去领取/, 'a completed field task has a direct claim action');
 await page.locator('#chronicleAct').click();
 assert.match(await page.locator('[data-quest="'+arrival+'"] .chronicle-step').first().innerText(),/等级上限/);
 const before=await state();await call('deny',true);await task(arrival,'claim');
 assert.deepEqual(await state(),before,'quota failure changed live or saved task/reward');
 await call('deny',false);await task(arrival,'claim');
 const got=await state();assert.ok(got.xp>before.xp&&got.disk.chronicle.done.includes(arrival));
 assert.equal(await page.locator('button[data-action="claim"]').count(),0);
 checks.push('desktop count, pagination, search, proximity and atomic XP/idempotency');
 // A completed Garden trail can advance the story without a second visit.
 await search('s.garden.b.survey.1');await task('s.garden.b.survey.1','accept');await close();
 await field('garden','b');await track();await task('s.garden.b.survey.1','claim');
 await search('s.garden.b.survey.2');await task('s.garden.b.survey.2','accept');await close();
 await field('garden','b');await track();await task('s.garden.b.survey.2','claim');
 await search(clue);await task(clue,'accept');await task(clue,'claim');
 await search(decision);await task(decision,'accept');
 assert.equal(await page.locator('button[data-action="shelter"]').isEnabled(),false);
 await close();await field('garden');await task(decision,'stand');await task(decision,'claim');
 await search(reply);await task(reply,'accept');await close();await call('site','garden','d');await call('step',330);
 assert.equal((await state()).state.active[reply].step,0);
 await page.keyboard.down('Shift');await call('step',330);await page.keyboard.up('Shift');
 assert.equal((await state()).state.active[reply].step,1);
 await field('garden');await track();await task(reply,'claim');
 assert.match(await page.locator('.chronicle-ending').textContent(),/借风声/);
 checks.push('side evidence, explicit story choice, elapsed defensive play and distinct ending');
 const relay='s.garden.a.relay.1',transfer='s.garden.a.relay.2';
 await search(relay);await task(relay,'accept');await close();await field('garden');await call('site','garden','b');await call('step',20);
 await track();await task(relay,'claim');await search(transfer);await task(transfer,'accept');await close();
 await call('travel','ocean');assert.equal((await state()).zone,'ocean');
 await field('ocean');await track();await task(transfer,'claim');
 const progress=(await state()).disk;
 await call('init',progress);assert.deepEqual((await state()).state.done,progress.chronicle.done);
 checks.push('actual portal travel plus reload preserves ledger and choices');
 const gather='s.ocean.a.atelier.1',craft='s.ocean.a.atelier.2';
 await call('show','chronicle');await search(gather);await task(gather,'accept');await close();await field('ocean');await call('step',30);
 for(let i=0;i<3;i++)await call('loot');
 await track();await task(gather,'claim');await search(craft);await task(craft,'accept');await close();
 await call('deny',true);assert.equal(await call('craft'),null);await call('deny',false);
 assert.equal((await state()).state.active[craft].step,0);
 const receipt=await call('craft',true);assert.equal(receipt.failed,1);
 assert.equal((await state()).disk.chronicle.active[craft].step,1);
 const beforeTrial=(await state()).state;
 const credited=page.locator('#craftQuestReceipt [data-ready-task="'+craft+'"]');
 assert.match(await credited.innerText(),/已记录/);
 await credited.click();
 assert.equal(await page.locator('[data-quest="'+craft+'"] [data-action="claim"]').isVisible(),true);
 await close();
 const training=call('trial');await page.locator('#confirmAccept').click();assert.equal(await training,true);assert.equal((await state()).state,null);await call('failTrial');
 assert.deepEqual((await state()).state,beforeTrial);
 checks.push('real drop pickup, real crafting including rollback, and training isolation');

 const sea='m.ocean.',mailStart='s.ocean.a.relay.1',mail='s.ocean.a.relay.2';
 const chapter=async suffix=>{
  const id=sea+suffix;
  await call('show','chronicle');await search(id);await task(id,'accept');
  assert.ok((await state()).state?.active[id],JSON.stringify(await state()));
  if((await state()).state.pin!==id)await task(id,'pin');
  await close();
 };
 for(const choice of ['shelter','stand']){
  const seaStart={...progress,zone:'ocean',p:{...progress.p,level:25,xp:0}};
  await call('init',seaStart,'chronicle-ocean-'+choice);
  await chapter('arrival');await field('ocean');await track();await task(sea+'arrival','claim');
  await close();
  await chapter('clue');
  if(choice==='shelter'){
   assert.equal(await page.locator('#chronicleAct').isVisible(),false);
   await call('nearbyJelly');
   assert.match(await page.locator('#chronicleAct').innerText(),/观察附近.*水母/);
   await page.keyboard.press('y');
  }else await field('ocean','c');
  await track();await task(sea+'clue','claim');await close();
  await chapter('decision');await field('ocean');
  await task(sea+'decision',choice);await task(sea+'decision','claim');await close();
  await chapter('reply');await track();
  assert.match(await page.locator('[data-ocean-branch]').innerText(),choice==='stand'?/固守.*蓝盐滩/:/疏散.*漂灯埠/);
  await close();
  if(choice==='stand'){
   await call('site','ocean','d');await call('step',315);
   assert.equal((await state()).state.active[sea+'reply'].step,0);
   await page.keyboard.down('Shift');await call('step',330);await page.keyboard.up('Shift');
  }else await field('ocean');
  assert.equal((await state()).state.active[sea+'reply'].step,1);
  await field('ocean');await track();await task(sea+'reply','claim');
  assert.match(await page.locator('.chronicle-ending').innerText(),choice==='stand'?/浮标/:/散船/);
  assert.equal((await state()).state.done.includes(mail),false);
  if(choice==='stand')await page.screenshot({path:artifacts+'/ocean_chronicle_reply.png',animations:'disabled'});
 }
 checks.push('Ocean observed jelly and shell sluice evidence, shelter and defense branches, and separate local receipts');
 await task(mailStart,'inspect');await task(mailStart,'accept');await close();
 await field('ocean');await call('site','ocean','b');await call('step',20);await track();await task(mailStart,'claim');
 await search(mail);await task(mail,'accept');await close();
 assert.equal(await call('leavePortal','jungle'),'left');
 assert.equal((await state()).state.active[mail].step,0);
 await track();await task(mail,'cancel');await task(mail,'accept');await close();
 await call('travel','jungle');
 assert.equal((await state()).state.active[mail].step,1);
 await field('jungle','b');assert.equal((await state()).state.active[mail].step,1);
 await track();
 assert.match(await page.locator('[data-ocean-relay-step="1"]').innerText(),/树皮台/);
 await close();await field('jungle');await track();await task(mail,'claim');
 const delivered=(await state()).disk;
 await call('init',delivered,'chronicle-ocean-stand');
 assert.ok((await state()).state.done.includes(mail));
 assert.ok((await state()).state.done.includes(sea+'reply'));
 checks.push('Ocean letters advance only through a real portal and the Jungle receiver, including cancel, retry and readback');
 await call('show','chronicle');await search(mail);
 await page.screenshot({path:artifacts+'/v524_chronicle_desktop.png',animations:'disabled'});
 const mobile=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 mobile.on('pageerror',e=>errors.push(e.message));await mobile.goto(url);
 await mobile.locator('#welcomeContinue').tap();await mobile.evaluate(()=>__chronicleQA.init());
 await mobile.locator('#questBtn').tap();await mobile.locator('#chronicleOpen').tap();
 await mobile.locator('#chronicleSearch').fill(arrival);
 await mobile.locator('button[data-action="accept"]').tap();await mobile.locator('#panelClose').tap();
 assert.equal(await mobile.locator('#chronicleAct').isVisible(),true);
 for(const height of [844,600,510]){
 await mobile.setViewportSize({width:390,height});
 const warningBoxes=await mobile.evaluate(()=>{
  const boss=document.getElementById('bossHud'),event=document.getElementById('eventRibbon'),quest=document.getElementById('chronicleHud');
  document.getElementById('bossTitle').textContent='黑潮戍卫 · 阶段 2：压制双节点';
  document.getElementById('bossStat').textContent='LV 760 · 100000 / 126947 HP';
  event.textContent='黑潮来临 · 两段脉冲即将抵达。退出蓝色潮区，再观察守卫护罩和停驻节点。';
  boss.classList.remove('hidden');event.classList.remove('hidden');
  const overlap=(a,b)=>{const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();
   return x.right>y.left&&x.left<y.right&&x.bottom>y.top&&x.top<y.bottom;};
  const result=[boss,event,document.getElementById('joystick'),document.getElementById('touchAtk')].map(x=>overlap(quest,x));
  boss.classList.add('hidden');event.classList.add('hidden');return result;
 });
 assert.deepEqual(warningBoxes,[false,false,false,false],height+'px: tracked objective obscures an encounter alert or touch input');
 }
 await mobile.setViewportSize({width:390,height:844});
 await mobile.locator('#chronicleAct').tap();await mobile.locator('#chronicleTrack').tap();
 assert.equal(await mobile.locator('button[data-action="claim"]').isVisible(),true);
 const sizes=await mobile.locator('.chronicle-book').evaluate(e=>[e.clientWidth,e.scrollWidth]);
 assert.equal(sizes[0],sizes[1],'filters/card overflow mobile width');
 await mobile.screenshot({path:artifacts+'/v524_chronicle_touch.png',animations:'disabled'});
 checks.push('390px touch: tap interaction, no horizontal overflow or encounter-alert overlap');
 const cloud=await browser.newPage({viewport:{width:1280,height:800}});
 cloud.setDefaultTimeout(8000);cloud.on('pageerror',e=>errors.push(e.message));
 const cloudCall=(name,...args)=>cloud.evaluate(([n,a])=>window.__chronicleQA[n](...a),[name,args]);
 await cloud.addInitScript(()=>{const original=Date.now;Date.now=()=>original()+14*86400000});
 await cloud.goto(url);await cloud.locator('#welcomeContinue').click();await cloudCall('initCloud');
 const oldBackup=(await cloudCall('get')).disk;
 await cloudCall('show','chronicle');await cloud.locator('#chronicleSearch').fill(arrival);
 await cloud.locator('[data-action="accept"]').click();await cloud.locator('#panelClose').click();
 await cloudCall('site','garden','a');await cloud.keyboard.press('y');await cloud.locator('#chronicleTrack').click();
 await cloud.locator('[data-action="claim"]').click();
 const awarded=await cloudCall('get'), regressions=[];
 if(awarded.state.budget.day!==serverDay)regressions.push('device clock +14 days stamped a future ledger and made cloud saving reject it');
 const importing=cloudCall('importCloud',oldBackup);await cloud.locator('#confirmAccept').click();await importing;
 const after=await cloudCall('get');
 if(JSON.stringify(after)!==JSON.stringify(awarded))regressions.push('refused import replaced the live role while the disk kept new progress');
 assert.deepEqual(regressions,[]);
 const dated=structuredClone(awarded.disk);
 dated.chronicle.budget.day=serverDay+14;
 const refused=cloudCall('importCloud',dated);await cloud.locator('#confirmAccept').click();await refused;
 assert.deepEqual(await cloudCall('get'),awarded,'a future-dated backup must not replace the current role');
 const compatible=structuredClone(awarded.disk);
 compatible.bag['basic@0']=(compatible.bag['basic@0']||0)+3;
 const valid=cloudCall('importCloud',compatible);await cloud.locator('#confirmAccept').click();await valid;
 assert.equal((await cloudCall('get')).disk.bag['basic@0'],compatible.bag['basic@0']);
 const restoring=cloudCall('restoreCloud');await cloud.locator('#confirmAccept').click();await restoring;
 assert.deepEqual((await cloudCall('get')).disk,awarded.disk);
 checks.push('cloud time beats a wrong device date; invalid import preserves live and disk progress; compatible import/restore commits');
 assert.deepEqual(errors,[]);
 console.log(checks.map(x=>'PASS '+x).join('\n'));
}finally{
 fs.writeFileSync(artifacts+'/v524_browser_chronicle.json',JSON.stringify({checks,errors},null,2));
 await browser.close();server.close();
}
