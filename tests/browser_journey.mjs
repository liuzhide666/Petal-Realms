import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES
  ? process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES + '/playwright' : 'playwright');
const out = 'artifacts/qa';
fs.mkdirSync(out, {recursive:true});
const probe = `window.__journeyQA = {
  init(level=1, xp=0, stock=0) {
    game.guest=false; game.user='journey-fixture';
    const save=baseSave(); save.p.level=level; save.p.xp=xp;
    save.bag['leaf@1']=stock; save.journal.garden={kills:12,claimed:false};
    save.backupSlots=save.slots.map(()=>({t:'cactus',r:0}));
    save.settings.movement='keyboard';initGame(save); saveGame(); showModal('quests');
  },
  state() {
    return { level:game.p.level, xp:game.p.xp, leaf:game.bags['leaf@1']||0,
      claimed:game.journal.garden.claimed, slots:game.slots.length,
      reserve:game.backupSlots.length, zone:game.zone, route:game.navTarget,
      disk:JSON.parse(localStorage.getItem('petal_realms_save_'+game.user)) };
  },
  denySave(on) {
    if(on){this.setItem=Storage.prototype.setItem; Storage.prototype.setItem=()=>{throw Error('quota')}}
    else Storage.prototype.setItem=this.setItem;
  },
  show:showModal,
  moveTo(to){
   closeModal();
   const map=game.mapData[game.zone],portal=map.portals.find(p=>p.to===to);
   game.p.x=portal.x;game.p.y=portal.y;game.portalCool=0;
   for(let i=0;i<60&&game.zone!==to;i++)updatePortals(1/60,map);
  },
  draw:render,
  craft(stock,product=0,rank=0){
   game.bags={['basic@'+rank]:stock,['basic@'+(rank+1)]:product};
   craftSelect='basic@'+rank;showModal('craft');
  },
  receipt(){return lastCraftReceipt},
  profile(){return JSON.stringify({p:game.p,slots:game.slots,backupSlots:game.backupSlots,bags:game.bags,talents:game.talents,rng:game.random.snapshot()})},
  openEquip(){showModal('bag');selectedDeck=0;selectedSlot=0;bagPreviewKey='leaf@0';renderModal()},
  talents:spendTalent,
  trial(){
   const t=game.trial;return {deck:game.deck,loadout:t?.loadout,max:maxHP(),hp:game.p.hp,
    seed:game.random.seed,random:game.random.snapshot(),plan:t?.plan,rank:t?.rank,base:t?.baseLevel,
    active:!!t,skills:t?.activeSkills,worlds:Object.keys(game.mapData),equipped:game.slots.map(s=>s.t)};
  },
  step(dt){for(let i=0;i<dt;i++)update(1/60);render()},
  finish(){finishTraining('failed','演练样本结束')},
  save:saveGame,
  charge(){
   closeModal();game.nextSpawn=Infinity;game.nextEventAt=Infinity;game.time=5;
   const p=game.p,map=game.mapData.garden;map.rocks=[];map.living=[];
   const m={id:++mobUid,t:'beetle',x:p.x-210,y:p.y,r:24,level:1,rank:0,hp:105,max:105,dmg:14,
     speed:85,vx:0,vy:0,a:0,facing:0,turn:2,shoot:1,hit:0,poison:0,poisonTime:0,specialAt:5};
   map.living.push(m);update(1/60);this.charger=m;this.startX=m.x;this.startY=m.y;render();
  },
  dodge(){game.p.y+=180},
  chargeState(){
   const m=this.charger;return {dx:m.x-this.startX,dy:m.y-this.startY,aim:m.chargeAim,phase:m.windup>0?'windup':m.chargeFor>0?'charge':m.chargeRecoverUntil>game.time?'recover':'normal'};
  },
  takeHit(fatal){
   closeModal();game.time=10;game.p.lastHit=0;game.p.dashIFrames=fatal?0:1;
   return damagePlayer(1e9,'甲虫 · 冲锋');
  },
  poison(){
   closeModal();game.p.hp=.02;game.p.venomSource='蝎子 · 毒弹';
   game.p.venomUntil=game.time+1;update(1/60);
  },
  capacityPickup(){
   closeModal();const key='basic@0',map=game.mapData[game.zone];
   game.nextSpawn=Infinity;game.nextEventAt=Infinity;map.living=[];map.rocks=[];
   game.bags[key]=99999;game.drops=[{x:game.p.x,y:game.p.y,t:'basic',r:0,life:10,ang:0}];
   update(1/60);const remained=game.drops.length;
   game.bags[key]--;update(1/60);
   return {remained,restored:game.bags[key],collected:game.drops.length===0};
  },
  pauseRenders(){
   showModal('map');let n=0;const real=render;render=()=>{n++;real()};
   try{
    let now=performance.now();for(let i=0;i<5;i++)loop(now+=16);
    const during=n;resize();for(let i=0;i<5;i++)loop(now+=16);
    closeModal();loop(now+16);return {during,after:n};
   }finally{render=real}
  }
};`;
const html = fs.readFileSync('site/index.html','utf8').replaceAll('requestAnimationFrame(loop);','')
  .replace('})();</script>', probe + '\n})();</script>');
const mime = {js:'text/javascript',css:'text/css',json:'application/json',pdf:'application/pdf'};
const server = http.createServer((req,res)=>{
  const path = new URL(req.url,'http://127.0.0.1').pathname;
  if(path === '/') {res.setHeader('Content-Type','text/html;charset=utf-8'); res.end(html); return;}
  if(path.startsWith('/api/')) {res.setHeader('Content-Type','application/json');res.end('{"account":null}');return;}
  if(!/^\/[\w.-]+$/.test(path)||!fs.existsSync('site'+path)){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',mime[path.split('.').pop()]||'application/octet-stream');
  res.end(fs.readFileSync('site'+path));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox']});
const checks=[];
function check(name,fn) {
  return Promise.resolve().then(fn).then(()=>{checks.push({name,ok:true})},error=>{
    checks.push({name,ok:false,error:error.message}); console.error(name,error.stack);
  });
}
try {
 const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.locator('#welcomeContinue').click();
 await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
 const state=()=>page.evaluate(()=>__journeyQA.state()), claim=page.locator('[data-claim="garden"]');
 await check('quest claim is atomic when browser refuses to save',async()=>{
   await page.evaluate(()=>__journeyQA.init(4,100,0));
   const before=await state();
   await page.evaluate(()=>__journeyQA.denySave(true));
   try {await claim.click(); assert.deepEqual(await state(),before)} finally {await page.evaluate(()=>__journeyQA.denySave(false))}
 });
 await check('capped character can claim cards without raising level beyond 999',async()=>{
   await page.evaluate(()=>__journeyQA.init(999,999999999,0));
   await claim.click();
   const s=await state(); assert.equal(s.level,999);assert.equal(s.leaf,2);assert.equal(s.disk.p.level,999);assert.equal(s.disk.journal.garden.claimed,true);
 });
 await check('quest reward fits in full before it is marked as claimed',async()=>{
   await page.evaluate(()=>__journeyQA.init(1,0,99998));
   assert.equal(await claim.isDisabled(),true);
   assert.equal((await state()).claimed,false);
 });
 await check('quest reward unlocks both decks and commits one snapshot',async()=>{
   await page.evaluate(()=>__journeyQA.init(4,100,0));await claim.click();
   const s=await state();assert.equal(s.level,5);assert.equal(s.xp,39);assert.equal(s.slots,7);assert.equal(s.reserve,7);
   assert.equal(s.disk.slots.length,7);assert.equal(s.disk.backupSlots.length,7);assert.equal(s.disk.bag['leaf@1'],2);assert.equal(s.disk.journal.garden.claimed,true);
   assert.equal(await claim.isDisabled(),true);
 });
 await check('route selects actual portal sequence and updates after each hop',async()=>{
   await page.locator('[data-nav="hel"]').click();
   await page.evaluate(()=>__journeyQA.show('map'));
   assert.match(await page.locator('#mapRoute').innerText(),/花园 → 沙漠 → 地狱/);
   await page.screenshot({path:out+'/journey_desktop_atlas.png',animations:'disabled'});
   await page.evaluate(()=>{__journeyQA.moveTo('desert');__journeyQA.show('map')});
   assert.match(await page.locator('#mapRoute').innerText(),/沙漠 → 地狱/);
   await page.evaluate(()=>{__journeyQA.moveTo('hel');__journeyQA.show('map')});
   assert.match(await page.locator('#mapRoute').innerText(),/已抵达 地狱/);
   await page.locator('#clearRoute').click();
   assert.match(await page.locator('#mapRoute').innerText(),/未追踪/);
 });
 await check('craft limits follow stock and destination room; cancellation spends nothing',async()=>{
   await page.evaluate(()=>__journeyQA.craft(5));
   assert.match(await page.locator('#allCraft').innerText(),/最多 1 次 · 5 张/);
   await page.locator('#allCraft').click();
   assert.match(await page.locator('#confirmMessage').innerText(),/最多尝试 1 次、消耗 5 张、产出 1 张/);
   await page.locator('#confirmCancel').click();
   await page.evaluate(()=>__journeyQA.craft(14,99998,7));
   assert.match(await page.locator('#allCraft').innerText(),/最多 1 次 · 5 张/);
   await page.screenshot({path:out+'/journey_desktop_craft.png',animations:'disabled'});
   await page.evaluate(()=>__journeyQA.craft(14,99999,7));
   assert.equal(await page.locator('#allCraft').isDisabled(),true);
 });
 await check('talent and equipment edits preserve inventory and stats when save fails',async()=>{
   await page.evaluate(()=>{__journeyQA.init(5);__journeyQA.openEquip()});
   const before=await page.evaluate(()=>__journeyQA.profile());
   await page.evaluate(()=>__journeyQA.denySave(true));
   try{
    await page.locator('#equipPreview').click();
    assert.equal(await page.evaluate(()=>__journeyQA.profile()),before);
    assert.equal(await page.evaluate(()=>__journeyQA.talents('vitality')),false);
    assert.equal(await page.evaluate(()=>__journeyQA.profile()),before);
   }finally{await page.evaluate(()=>__journeyQA.denySave(false))}
   await page.locator('#equipPreview').click();
   const disk=(await state()).disk;
   assert.equal(disk.slots[0].t,'leaf');assert.equal(disk.bag['leaf@0'],2);assert.equal(disk.bag['basic@0'],9);
 });
 await check('charge keeps visible aim and pauses during recovery',async()=>{
   await page.evaluate(()=>{__journeyQA.init();__journeyQA.charge()});
   const current=()=>page.evaluate(()=>__journeyQA.chargeState());
   assert.equal((await current()).phase,'windup');
   await page.screenshot({path:out+'/journey_desktop_charge.png'});
   await page.evaluate(()=>{__journeyQA.dodge();__journeyQA.step(50)});
   assert.deepEqual(await current(),{dx:0,dy:0,aim:{x:1,y:0},phase:'windup'});
   await page.evaluate(()=>__journeyQA.step(43));
   const end=await current();assert.equal(end.phase,'recover');assert.ok(end.dx>125);
   assert.equal(end.dy,0);
   await page.evaluate(()=>__journeyQA.step(12));
   assert.deepEqual(await current(),end);
 });
 await check('death receipt records only accepted and effective HP loss',async()=>{
   await page.evaluate(()=>__journeyQA.init());
   assert.equal(await page.evaluate(()=>__journeyQA.takeHit(false)),false);
   assert.equal(await page.locator('#death').isHidden(),true);
   assert.equal(await page.evaluate(()=>__journeyQA.takeHit(true)),true);
   assert.match(await page.locator('#deathCause').innerText(),/甲虫 · 冲锋 · 100 HP/);
   await page.evaluate(()=>{__journeyQA.init();__journeyQA.poison()});
   assert.match(await page.locator('#deathCause').innerText(),/蝎子 · 毒弹 · 持续伤害/);
 });
 await check('full stack leaves the collectible until there is room',async()=>{
   await page.evaluate(()=>__journeyQA.init());
   assert.deepEqual(await page.evaluate(()=>__journeyQA.capacityPickup()),{remained:1,restored:99999,collected:true});
 });
 await check('paused world redraws on invalidation and resume only',async()=>{
   await page.evaluate(()=>__journeyQA.init());
   assert.deepEqual(await page.evaluate(()=>__journeyQA.pauseRenders()),{during:1,after:3});
 });
 await check('A/B trials share layout and seed and restore the original world after both rounds',async()=>{
   await page.evaluate(()=>{__journeyQA.init();__journeyQA.show('trials')});
   const before=await page.evaluate(()=>__journeyQA.profile()),saved=(await state()).disk;
   await page.locator('#trialBuild').selectOption('1');
   await page.locator('#trialLevel').fill('10');await page.locator('#trialRank').selectOption('2');
   await page.locator('[data-trial="laststand"]').click();await page.locator('#confirmAccept').click();
   await page.waitForFunction(()=>__journeyQA.trial().active);
   const trial=()=>page.evaluate(()=>__journeyQA.trial()),b=await trial();
   assert.equal(b.deck,1);assert.equal(b.equipped[0],'cactus');
   assert.equal(b.hp,Math.round(b.max*.35));assert.deepEqual(b.worlds,['garden']);
   await page.keyboard.press('r');assert.equal((await trial()).deck,1);
   await page.keyboard.press('x');assert.match(await page.locator('#panelTitle').innerText(),/已暂停/);
   await page.locator('#resumeTraining').click();
   assert.equal(await page.evaluate(()=>__journeyQA.save()),false);
   await page.evaluate(()=>{__journeyQA.step(99);__journeyQA.finish()});
   await page.locator('#compareTraining').click();
   const a=await trial();assert.equal(a.deck,0);assert.notEqual(a.equipped[0],b.equipped[0]);
   assert.equal(a.hp,Math.round(a.max*.35));assert.equal(a.seed,b.seed);
   assert.deepEqual(a.random,b.random);assert.deepEqual(a.plan,b.plan);assert.equal(a.rank,2);assert.equal(a.base,10);
   await page.evaluate(()=>{__journeyQA.step(99);__journeyQA.finish()});
   assert.match(await page.locator('#trialComparison').innerText(),/构筑 A[\s\S]*构筑 B/);
   await page.screenshot({path:out+'/journey_desktop_comparison.png',animations:'disabled'});
   await page.locator('#exitTraining').click();
   assert.equal(await page.evaluate(()=>__journeyQA.profile()),before);assert.deepEqual((await state()).disk,saved);
 });
 await check('no browser runtime errors',()=>assert.deepEqual(errors,[]));
 await page.close();
 for(const [label,width,height] of [['phone',390,844],['small',320,568],['short',568,320]]){
  await check(label+' can read action bounds and zoom the menu',async()=>{
   const mobile=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
   try{
    await mobile.goto('http://127.0.0.1:'+server.address().port);
    await mobile.locator('#welcomeContinue').click();
    await mobile.evaluate(()=>{__journeyQA.init();__journeyQA.craft(37)});
    assert.match(await mobile.locator('#allCraft').innerText(),/最多 33 次 · 37 张/);
    const panel=mobile.locator('#panelBody');
    assert.equal(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
    assert.match(await panel.evaluate(e=>getComputedStyle(e).touchAction),/pinch-zoom/);
    const viewport=await mobile.locator('meta[name="viewport"]').getAttribute('content');
    assert.doesNotMatch(viewport,/maximum-scale|user-scalable=no/);
    await mobile.screenshot({path:out+'/journey_'+label+'_craft.png',animations:'disabled'});
    await mobile.evaluate(()=>__journeyQA.show('quests'));
    assert.equal(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
    await mobile.screenshot({path:out+'/journey_'+label+'_journal.png',animations:'disabled'});
   }finally{await mobile.close()}
  });
 }
} finally {
 fs.writeFileSync(out+'/journey_browser.json',JSON.stringify({checks},null,2)+'\n');
 await browser.close();server.close();
}
console.log(JSON.stringify({passed:checks.filter(x=>x.ok).length,total:checks.length}));
assert.ok(checks.every(x=>x.ok));
