/* Browser fixture for Petal Realms V1.1.0 combat, camera and layout.
 * Verifies P0 movement/collision/death/respawn, quality-invariant simulation,
 * Giant Guardian boss camera zoom-out on mobile (390x844), multi-viewport UI,
 * and captures real Canvas 2D screenshots for visual QA.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(
 process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES
  ? process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES + '/playwright'
  : 'playwright'
);

const probe = `
window.__v110Verify = () => {
 const dt = 1 / 60;
 const out = { checks: {} };

 // 1. P0 Normal Movement: base speed 252, unobstructed, 60 ticks => exact +252.000
 const setupClean = (quality = 'high') => {
  game.guest = true; game.user = 'qa-v110';
  const save = baseSave();
  save.settings.movement = 'keyboard';
  save.settings.quality = quality;
  save.settings.showTelegraph = true;
  initGame(save);
  game.paused = false; game.time = 4;
  game.random = globalThis.PetalRules.streams(1100);
  game.nextSpawn = Infinity; game.nextEventAt = Infinity; game.portalCool = 100;
  const map = game.mapData[game.zone];
  map.rocks = []; map.shrines = []; map.portals = []; map.living = [];
  game.slots = Array.from({ length: 6 }, () => ({ t: 'basic', r: 0 }));
  resetEquip();
  return { map, p: game.p };
 };

 let { map, p } = setupClean('high');
 const x0 = p.x;
 keys.add('d');
 for (let i = 0; i < 60; i++) update(dt);
 keys.clear();
 out.checks.p0Move60Ticks = +(p.x - x0).toFixed(3);

 out.checks.frameCadence = [30, 60, 120].map(refresh => {
  ({ p } = setupClean('high'));
  const start=p.x;
  last=0;acc=0;keys.add('d');
  for(let frame=1;frame<=refresh;frame++)loop(frame*1000/refresh);
  keys.clear();
  const before=p.x;
  keys.add('d');
  loop(16000);
  keys.clear();
  return {refresh,delta:+(before-start).toFixed(4),resumed:+(p.x-before).toFixed(4)};
 });

 // 2. P0 Coincident-center deterministic separation
 ({ map, p } = setupClean('high'));
 const cx0 = p.x;
 const blocker = { id: 777, t: 'ladybug', x: cx0, y: p.y, r: 22, level: 1, rank: 0, band: 0, hp: 1e5, max: 1e5, dmg: 0, speed: 0, vx: 0, vy: 0, a: 0, turn: 10, shoot: 10, hit: 0, poison: 0, poisonTime: 0, calmed: 0, tier: 0, specialAt: Infinity, windup: 0, stunUntil: Infinity, chargeFor: 0, facing: 0 };
 map.living = [blocker];
 update(dt);
 out.checks.p0CoincidentSeparated = Number.isFinite(p.x) && Number.isFinite(blocker.x) && Math.hypot(blocker.x - p.x, blocker.y - p.y) > 0;

 // 3. P0 Lethal-frame pickup grants 0 inventory
 ({ map, p } = setupClean('high'));
 const oldStock = game.bags['basic@0'] || 0;
 game.drops = [{ x: p.x, y: p.y, t: 'basic', r: 0, life: 1, ang: 0 }];
 p.hp = 0.01; p.venomUntil = 10;
 update(dt);
 out.checks.p0LethalFrameDropDelta = (game.bags['basic@0'] || 0) - oldStock;
 out.checks.p0DiedOnce = game.dead === true;

 // 4. P2 Quality invariance: low vs high produce identical discrete simulation state under same seed & inputs
 const runSim = (quality) => {
  const { map: m, p: pl } = setupClean(quality);
  const foe = { id: 888, t: 'crab', x: pl.x + 95, y: pl.y, r: 28, level: 10, rank: 1, band: 1, hp: 500, max: 500, dmg: 12, speed: 60, vx: 0, vy: 0, a: 0, turn: 2, shoot: 2, hit: 0, poison: 0, poisonTime: 0, calmed: 0, tier: 0, specialAt: Infinity, windup: 0, stunUntil: 0, chargeFor: 0, facing: 0 };
  m.living = [foe];
  keys.add('d');
  for (let i = 0; i < 45; i++) update(dt);
  keys.clear();
  return { px: +pl.x.toFixed(4), py: +pl.y.toFixed(4), php: +pl.hp.toFixed(4), fhp: +foe.hp.toFixed(4), fx: +foe.x.toFixed(4) };
 };
 out.checks.simHigh = runSim('high');
 out.checks.simLow = runSim('low');
 out.checks.qualityInvariant = JSON.stringify(out.checks.simHigh) === JSON.stringify(out.checks.simLow);

 // 5. Stage 1 Showcase Scene: Player + 4 monster families (Ordinary & Elite) + Giant Guardian Colossus + Hit Feedback + Collision Debug
 ({ map, p } = setupClean('high'));
 game.settings.showHitboxes = true;
 game.settings.showTelegraph = true;
 const baseX = p.x, baseY = p.y;
 const boss = FW.actor('blacktide', 'tideWarden', 760, 'guardian', 0.7, baseX + 265, baseY - 25, game.time, 9001);
 boss.hp = Math.round(boss.max * 0.55); // Phase 2 visual metamorphosis
 boss.encounter.phase = 2;
 boss.windup = 0.6; boss.specialType = 'nova';
 const showcaseMobs = [
  boss,
  { id: 9002, t: 'ladybug', x: baseX - 210, y: baseY - 120, r: Math.round(PetalVisuals.bodyRadius({ r0: 22, L0: 1, L: 12, tier: 'ordinary', Q: 1 })), level: 12, rank: 1, band: 1, hp: 120, max: 120, dmg: 10, speed: 66, tier: 0, hit: 0, facing: 0.4 },
  { id: 9003, t: 'bee', x: baseX - 210, y: baseY + 110, r: Math.round(PetalVisuals.bodyRadius({ r0: 19, L0: 1, L: 25, tier: 'elite', Q: 1.32 })), level: 25, rank: 3, band: 2, hp: 240, max: 240, dmg: 18, speed: 107, tier: 1, windup: 0.4, specialType: 'charger', hit: 0, facing: 1.1 },
  { id: 9004, t: 'spider', x: baseX - 60, y: baseY - 175, r: Math.round(PetalVisuals.bodyRadius({ r0: 23, L0: 1, L: 20, tier: 'ordinary', Q: 1 })), level: 20, rank: 2, band: 2, hp: 200, max: 200, dmg: 16, speed: 100, tier: 0, hit: 0, facing: 2.3 },
  { id: 9005, t: 'crab', x: baseX - 45, y: baseY + 175, r: Math.round(PetalVisuals.bodyRadius({ r0: 28, L0: 1, L: 30, tier: 'elite', Q: 1.32 })), level: 30, rank: 4, band: 3, hp: 420, max: 420, dmg: 22, speed: 96, tier: 1, hit: 0.1, facing: -0.6 }
 ];
 map.living = showcaseMobs;
 game.hitEffects = [
  PetalVisuals.createHitFeedback('break', boss.x - 45, boss.y - 30, '1850', { time: game.time - 0.04 }),
  PetalVisuals.createHitFeedback('crit', baseX - 45, baseY + 150, '420', { time: game.time - 0.05 })
 ];
 game.settings.projection = 'depth';
 followCamera();
 render();
 out.checks.bossRadius = boss.r;
 out.checks.bossColossus = boss.colossus === true;
 out.checks.bossZoom = +game.zoom.toFixed(4);
 const inFrame=(x,y,r)=>{
  const [a,b] = proj(x-r,y-r),[c,d] = proj(x+r,y+r);
  return a>=0 && b>=0 && c<=game.width && d<=game.height;
 };
 out.checks.playerInFrame=inFrame(p.x,p.y,p.r);
 out.checks.bossShellInFrame=inFrame(boss.x,boss.y,boss.r*1.25);
 out.checks.nodesInFrame=boss.encounter.nodes.every(n=>inFrame(n.x,n.y,37));

 // 6. Stage 2 Expanded Garden 9600x7200 check
 const expandedGarden = PetalFrontier.geometry('garden', true);
 const expandedDesert = PetalFrontier.geometry('desert', true);
 out.checks.expandedGarden = expandedGarden;
 out.checks.expandedDesert = expandedDesert;
 return out;
};
`;

const html = fs.readFileSync('site/index.html','utf8')
 .replaceAll('requestAnimationFrame(loop);', '')
 .replace('})();</script>', probe + '\n})();</script>');
const mime={js:'text/javascript',css:'text/css',json:'application/json',png:'image/png'};
const server=http.createServer((req,res)=>{
 const {pathname}=new URL(req.url,'http://localhost');
 if(pathname==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);return}
 if(pathname==='/api/session'){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}
 if(!/^\/[\w.-]+$/.test(pathname)||!fs.existsSync('site'+pathname)){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',mime[pathname.split('.').at(-1)]||'application/octet-stream');res.end(fs.readFileSync('site'+pathname));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
fs.mkdirSync('artifacts/qa/screenshots', { recursive: true });
const browser = await chromium.launch({
 headless: true,
 executablePath: process.env.PETAL_CHROMIUM,
 args: ['--no-sandbox', '--disable-dev-shm-usage']
});
const origin='http://127.0.0.1:'+server.address().port;

try {
 // Desktop 1280x800 verification + Stage 1 Showcase screenshot
 const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 await page.goto(origin);
 const res = await page.evaluate(() => window.__v110Verify());
 await page.screenshot({ path: 'artifacts/qa/screenshots/v110_stage1_showcase_desktop.png' });

 assert.equal(errors.length, 0, 'Page errors: ' + errors.join('; '));
 assert.equal(res.checks.p0Move60Ticks, 252, 'P0 60-tick movement must equal 252');
 assert.deepEqual(res.checks.frameCadence,
  [30,60,120].map(refresh=>({refresh,delta:252,resumed:0})),
  'a full second executes 60 ticks at each cadence, without replaying the paused gap');
 assert.equal(res.checks.p0CoincidentSeparated, true, 'P0 coincident separation failed');
 assert.equal(res.checks.p0LethalFrameDropDelta, 0, 'P0 lethal-frame pickup must grant 0');
 assert.equal(res.checks.p0DiedOnce, true, 'P0 death trigger failed');
 assert.equal(res.checks.qualityInvariant, true, 'Low/High quality simulation diverged');
 assert.ok(res.checks.bossRadius >= 99 && res.checks.bossRadius <= 126, 'Colossus radius out of 3.0-3.8x range: ' + res.checks.bossRadius);
 assert.equal(res.checks.expandedGarden.width, 9600);
 assert.equal(res.checks.expandedGarden.height, 7200);
 assert.equal(res.checks.expandedDesert.width, 9600);
 assert.equal(res.checks.expandedDesert.height, 7200);

 // Mobile 390x844 Giant Guardian camera zoom-out & responsive check
 const mobPage = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile:true,hasTouch:true,deviceScaleFactor: 2 });
 const mobErrors = [];
 mobPage.on('pageerror', e => mobErrors.push(e.message));
 await mobPage.goto(origin);
 const mobRes = await mobPage.evaluate(() => window.__v110Verify());
 await mobPage.screenshot({ path: 'artifacts/qa/screenshots/v110_stage1_boss_mobile_390x844.png' });
 assert.equal(mobErrors.length, 0, 'Mobile page errors: ' + mobErrors.join('; '));
 assert.ok(mobRes.checks.playerInFrame && mobRes.checks.bossShellInFrame && mobRes.checks.nodesInFrame);
 assert.ok(mobRes.checks.bossZoom < 0.75, 'Mobile boss camera should zoom out: ' + mobRes.checks.bossZoom);

 // Multi-viewport layout sanity check (320x568, 568x320, 844x390)
 const viewportChecks = [];
 for (const [w, h] of [[320, 568], [568, 320], [844, 390]]) {
  await mobPage.setViewportSize({ width: w, height: h });
  const ok = await mobPage.evaluate(() => {
   window.dispatchEvent(new Event('resize'));
   return { width: window.innerWidth, height: window.innerHeight, canvasW: document.getElementById('game').clientWidth,bodyW:document.documentElement.scrollWidth };
  });
  assert.deepEqual([ok.width,ok.height,ok.canvasW,ok.bodyW],[w,h,w,w]);
  viewportChecks.push({ viewport: `${w}x${h}`, ...ok });
 }

 const report={
  status: 'PASS',
  desktop: res.checks,
  mobile390x844:mobRes.checks,
  browser:browser.version(),
  viewportChecks,
  screenshots: [
   'artifacts/qa/screenshots/v110_stage1_showcase_desktop.png',
   'artifacts/qa/screenshots/v110_stage1_boss_mobile_390x844.png'
  ]
 };
 fs.writeFileSync('artifacts/qa/v110_visual_browser.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));
} finally {
 await browser.close();server.close();
}
