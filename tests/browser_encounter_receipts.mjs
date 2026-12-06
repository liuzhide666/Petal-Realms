import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES
  ? process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES + '/playwright' : 'playwright');
const probe = `window.encounterQA = {
 start(level = 1, kills = 0) {
  cfAccount = null; cloudSession = null; game.guest = true; game.user = 'receipt-test';
  initGame({...baseSave(), p: {level, kills, xp: 0, hp: 100}});
  game.nextSpawn = game.nextEventAt = Infinity;
  const map = game.mapData.garden;
  map.living = []; map.rocks = []; map.shrines = [];
  game.time = 3;
 },
 kill() {
  const m = classicActor('garden', 'bee', game.p.x + 360, game.p.y, () => .5);
  m.id = ++mobUid;
  damageMob(m, 1e9, m.x, m.y, true);
 },
 defeat() { game.p.lastHit = 0; damagePlayer(1e6, '测试甲虫 · 身体接触'); },
 shrineHeal() {
  game.p.hp=maxHP()-10;
  activateShrine({type:'bloom',readyAt:0,x:game.p.x,y:game.p.y});
 },
 unlockFromKill() {
  game.equipped[0].hp = 0; game.equipped[0].cd = 1.6;
  game.p.xp = modernXP(game.p.level) - 1;
  this.kill();
  openPanel('bag');
  return {level: game.p.level, slot: game.equipped[0].hp, cap: game.slots.length, backup: game.backupSlots.length};
 },
 state() { return {save: currentSaveSnapshot(), record: game.records?.summary(game.time), runtime: game.equipped.map(e => [e.hp, e.cd])}; },
 ground(full, seconds = 5) {
  game.bags['leaf@0'] = full ? 99999 : 3;
  game.drops.push({t:'leaf', r:0, life:seconds, ang:0, x:game.p.x, y:game.p.y});
 },
 step() { update(1/60); },
 freeSpace() { game.bags['leaf@0'] -= 1; },
 bag() { openPanel('bag'); },
 prepareQuest() { game.journal.garden.kills = QUESTS.garden.goal; showModal('quests'); },
 combat() { return game.records.combat(game.time); },
 stimulate() {
  game.p.hp=maxHP();
  const rejected=activeSkill('heal');
  const spent=skillRemaining('heal');
  game.p.hp-=3;
  const healed=activeSkill('heal');
  const target=classicActor('garden','bee',game.p.x+108,game.p.y,()=>.5);
  target.id=++mobUid;
  target.hp=3;
  game.mapData.garden.living=[target];
  activeSkill('storm');
  activeSkill('barrier');
  game.p.dashIFrames=1;
  const immune=damagePlayer(4,'闪避拒绝');
  game.p.dashIFrames=0;game.p.lastHit=0;
  damagePlayer(4,'甲虫');
  return {rejected,spent,healed,immune};
 },
 travel() {
  const map=game.mapData.garden, gate=map.portals[0];
  game.portalCool=0;trackPortalReturn(gate.to);
  game.navTarget=gate.to;
  game.p.x=gate.x;game.p.y=gate.y;followCamera(1);render();
  const step=()=>{game.time+=1/60;updatePortals(1/60,map)};
  for(let i=0;i<20;i++)step();
  game.p.x+=portalTriggerRadius(gate)+2;step();
  game.p.x=gate.x;
  for(let i=0;i<53;i++)step();
  const before=game.zone;
  step();
  const after=game.zone;
  game.mapData[after].living=[];game.mapData[after].rocks=[];game.mapData[after].shrines=[];
  update(1/60);game.p.lastHit=0;damagePlayer(5,'落点核对');
  return {before,after,route:game.records.combat(game.time).route};
 },
 trackDuringHold() {
  const map=game.mapData.garden,gate=map.portals[0];
  game.portalCool=0;game.p.x=gate.x;game.p.y=gate.y;
  const step=()=>{game.time+=1/60;updatePortals(1/60,map)};
  for(let i=0;i<20;i++)step();
  trackPortalReturn(gate.to);activeSkill('barrier');
  const began=game.time;
  for(let i=20;i<54;i++)step();
  const actual=game.time-began;
  game.time+=10;
  return {actual,combat:game.records.combat(game.time),zone:game.zone};
 },
 localFailure() {
  game.guest = false;
  const key = 'petal_realms_save_' + game.user;
  const write = Storage.prototype.setItem;
  Storage.prototype.setItem = function(k, v) { if (k === key) throw new Error('test quota'); return write.call(this, k, v); };
 },
};`;
const site = path.resolve('site');
const html = fs.readFileSync(path.join(site, 'index.html'), 'utf8')
  .replaceAll('requestAnimationFrame(loop);', '').replace('})();</script>', probe + '\n})();</script>');
const types = {'.js':'text/javascript', '.css':'text/css', '.json':'application/json'};
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) { res.setHeader('Content-Type','application/json'); res.end('{"account":null}'); return; }
  const file = path.join(site, path.basename(url.pathname));
  if (url.pathname === '/') { res.setHeader('Content-Type','text/html;charset=utf-8'); res.end(html); return; }
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
  res.end(fs.readFileSync(file));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
const checks = [];
async function check(name, run) {
  try { await run(); checks.push({name, passed:true}); }
  catch (error) { checks.push({name, passed:false, error:error.message}); console.error(name, error.message); }
}
try {
  browser = await chromium.launch({headless:true, executablePath: process.env.PETAL_CHROMIUM,
    args:['--no-sandbox','--disable-dev-shm-usage']});
  const out = 'artifacts/qa'; fs.mkdirSync(out, {recursive:true});
  for (const [label, width, height, touch] of [['desktop',1280,800,false],['phone',390,844,true],['small',320,568,true],['landscape',844,390,true],['short',568,320,true]]) {
    if (process.env.PETAL_RECEIPT_RED && label !== 'desktop') break;
    const page = await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch});
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.locator('#welcomeContinue').click();
    await page.waitForFunction(() => !document.querySelector('#authSubmit').disabled);
    await check(label + ' loaded kills and current life are independent', async () => {
      await page.evaluate(() => { encounterQA.start(1,100); encounterQA.kill(); encounterQA.kill(); encounterQA.defeat(); });
      assert.match(await page.locator('#deathDesc').innerText(), /载入后击败 2 .*累计 102/);
      assert.match(await page.locator('#deathCause').innerText(), /测试甲虫/);
      await page.screenshot({path: `${out}/encounter_${label}_death.png`});
      await page.locator('#respawnBtn').click();
      await page.evaluate(() => encounterQA.defeat());
      assert.match(await page.locator('#deathDesc').innerText(), /本次生命击败 0 .*累计 102/);
    });
    await check(label + ' kill expansion reports existing behavior and two system slots', async () => {
      const s = await page.evaluate(() => { encounterQA.start(4); return encounterQA.unlockFromKill(); });
      assert.deepEqual({level:s.level,cap:s.cap,backup:s.backup},{level:5,cap:7,backup:7});
      assert.ok(s.slot > 0, 'existing expansion reinitializes previous slots');
      assert.match(await page.locator('#encounterEquipment').textContent({timeout:1500}), /第 7 格.*背包未扣除.*原槽/);
      assert.ok(await page.locator('#panelBody').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    });
    if (process.env.PETAL_RECEIPT_RED) { await page.close(); continue; }
    await check(label + ' shrine recovery is included in the frozen life', async () => {
      await page.evaluate(() => {encounterQA.start();encounterQA.shrineHeal();encounterQA.defeat();});
      const {death}=await page.evaluate(()=>encounterQA.state().record);
      assert.equal(death.healing,10);
      assert.ok(death.events.some(event=>event.kind==='heal'&&event.source==='复苏花坛'&&event.amount===10));
    });
    await check(label + ' full, then pickup and expiry reconcile independently', async () => {
      await page.evaluate(() => {
        encounterQA.start(); encounterQA.ground(true); encounterQA.step(); encounterQA.step();
        encounterQA.freeSpace(); encounterQA.step();
        encounterQA.ground(true,.001); encounterQA.step(); encounterQA.bag();
      });
      const s = await page.evaluate(() => encounterQA.state());
      assert.equal(s.save.bag['leaf@0'],99999);
      assert.equal(s.record.ground.picked,1);
      assert.equal(s.record.ground.recovered,1);
      assert.equal(s.record.ground.expired,1);
      assert.equal(s.record.ground.active,0);
      assert.equal(Object.hasOwn(s.save,'records'),false);
      await page.locator('#encounterHarvest > summary').click();
      await page.locator('#encounterHarvest button').first().click();
      assert.equal(await page.locator('[data-equip="leaf@0"]').getAttribute('aria-pressed'),'true');
      assert.equal((await page.evaluate(() => encounterQA.state())).save.bag['leaf@0'],99999);
    });
    await check(label + ' regional reward credits actual items once', async () => {
      await page.evaluate(() => { encounterQA.start(4); encounterQA.prepareQuest(); });
      await page.locator('[data-claim="garden"]').click();
      const after = await page.evaluate(() => encounterQA.state());
      assert.equal(after.record.harvest.find(row => row.source === 'quest').count,2);
      assert.equal(after.save.bag['leaf@1'],2);
      assert.ok(await page.locator('[data-claim="garden"]').isDisabled());
    });
    await check(label + ' backup edit is conservative and local rejection is atomic', async () => {
      await page.evaluate(() => { encounterQA.start(); encounterQA.bag(); });
      const before = await page.evaluate(() => encounterQA.state());
      await page.locator('[data-deck="1"]').click();
      await page.locator('[data-slot="0"]').click();
      await page.locator('[data-equip="leaf@0"]').click();
      await page.locator('#bagQuickEquip').click();
      const edited = await page.evaluate(() => encounterQA.state());
      assert.deepEqual(edited.runtime,before.runtime);
      assert.equal(edited.save.backupSlots[0].t,'leaf');
      assert.equal(edited.save.bag['leaf@0'],before.save.bag['leaf@0']-1);
      assert.equal(edited.save.bag['basic@0'],before.save.bag['basic@0']+1);
      await page.evaluate(() => encounterQA.localFailure());
      await page.locator('[data-equip="rose@0"]').click();
      await page.locator('#bagQuickEquip').click();
      assert.deepEqual((await page.evaluate(() => encounterQA.state())).save,edited.save);
    });
    await check(label + ' accepted volley starts once, then all empty shots settle', async () => {
      await page.evaluate(() => encounterQA.start());
      await page.keyboard.press('v');
      await page.keyboard.press('v');
      let combat=await page.evaluate(() => encounterQA.combat());
      assert.equal(combat.actions.length,1);
      assert.equal(combat.actions[0].projectiles.pending,10);
      assert.equal(combat.rejected[0].reason,'cooldown');
      await page.evaluate(() => {for(let i=0;i<140;i++)encounterQA.step();});
      combat=await page.evaluate(() => encounterQA.combat());
      assert.equal(combat.actions[0].projectiles.missed,10);
      await page.keyboard.press('Escape');
      await page.locator('.combat-review > summary').click();
      assert.match(await page.locator('.combat-review').innerText(),/落空 10.*未结算 0/);
    });
    await check(label + ' healing, overkill and accepted barrier damage have separate totals',async()=>{
      const result=await page.evaluate(() => {encounterQA.start();return encounterQA.stimulate();});
      assert.deepEqual(result,{rejected:false,spent:0,healed:true,immune:false});
      const {actions}=await page.evaluate(() => encounterQA.combat());
      assert.equal(actions.find(a=>a.name==='heal').healing,3);
      assert.equal(actions.find(a=>a.name==='storm').damage,3);
      assert.equal(actions.find(a=>a.name==='barrier').contacts,1);
    });
    await check(label + ' tracked gate explains leaving, exact hold, arrival and recovery',async()=>{
      const {before,after,route}=await page.evaluate(()=>{encounterQA.start();return encounterQA.travel();});
      assert.equal(before,'garden');
      assert.notEqual(after,before);
      assert.equal(route.left,1);
      assert.equal(route.holds,2);
      assert.equal(route.steps.arrived-route.steps.hold,74);
      assert.equal(route.steps.recovered-route.steps.arrived,1);
      assert.equal(route.landingHits,1);
    });
    await check(label + ' prior hold and truncated barrier reflect actual crossing',async()=>{
      const {actual,combat,zone}=await page.evaluate(()=>{encounterQA.start();return encounterQA.trackDuringHold();});
      assert.notEqual(zone,'garden');
      assert.equal(combat.route.holds,1);
      assert.ok(Math.abs(combat.route.alreadyHeld-20/60)<1e-9);
      assert.ok(Math.abs(combat.actions[0].activeSeconds-actual)<1e-9);
    });
    await check(label + ' no runtime errors', async () => assert.deepEqual(errors,[]));
    await page.close();
  }
  fs.writeFileSync(`${out}/encounter_receipts_browser.json`, JSON.stringify({checks},null,2));
  assert.equal(checks.filter(c => !c.passed).length,0);
  console.log(JSON.stringify({passed:checks.length,total:checks.length}));
} finally { await browser?.close(); server.close(); }
