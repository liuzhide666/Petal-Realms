const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');

const scope = vm.createContext({});
for (const name of ['frontier', 'expansion', 'frontier-world', 'chronicle-content', 'chronicle']) {
 const filename = `site/${name}.js`;
 vm.runInContext(fs.readFileSync(filename, 'utf8'), scope, { filename });
}
const E = scope.PetalExpansion, F = scope.PetalFrontier;
const html = fs.readFileSync('site/index.html', 'utf8');
function section(start, stop) {
 const from = html.indexOf(start), to = html.indexOf(stop, from + 1);
 assert.ok(from >= 0 && to > from, `Missing playable ${start}`);
 return html.slice(from, to);
}

// Use the playable legacy generator and the same chunk-loading filters as the game.
// Combat, pruning, and rendering do not affect the generated rock positions.
vm.runInContext(`
 const FW = PetalFrontierWorld, CH = PetalChronicle, TAU = Math.PI * 2;
 const rules = PetalFrontier, ROCK_GRID = new WeakMap(), GRID_SIZE = 150;
 let F = rules, E = PetalExpansion, enabled = false, mobUid = 0;
 const game = { zone: null, mapData: {}, equipped: [], time: 0 };
 const dist = (x,y,a,b) => Math.hypot(x-a,y-b);
 const frontierEnabled = () => enabled, isFrontier = id => Object.hasOwn(F.regions, id);
 const GUARDIANS = {}, QUESTS = {}, spawnMob = () => {}, realmNow = () => 0;
 const classicActor = (id, t, x, y) => ({ t, x, y, r: 24 });
 const clearSpawn = () => false, pruneExpeditionTiles = () => {}, activatePilotArena = () => {};
 ${section('const SEED=', 'const rarity=')}
 ${section('const zones={', 'const worldLayout=')}
 ${section('function minZoneLevel(', 'function maxHP(')}
 ${section('const ZONE_BANDS=', 'const BAND_THRESHOLDS=')}
 ${section('for(const [id,z] of Object.entries(F.regions))', 'Object.assign(worldLayout')}
 ${section('function classicPortals(', 'function classicActor(')}
 ${section('function classicSlots(', 'function clearSpawn(')}
 ${section('function createLandmarks(', '// Expedition adapters:')}
 ${section('function tilePosition(', 'function pruneExpeditionTiles(')}
 ${section('function chronicleAnchor(', 'function atChronicle(')}
 globalThis.readWorld = (zone, expeditions, seedSalt = 0, beforeExpansion = false) => {
  const wing = { width: 9600, height: 7200, x: 3400, y: 2500 };
  const previousWing = beforeExpansion && Object.hasOwn(rules.wings, zone);
  F = { ...rules,
   geometry: (id, on) => previousWing && on && id === zone ? wing : rules.geometry(id, on),
   terrainChunk: (id, ix, iy) => {
    const tile = rules.terrainChunk(id, ix, iy, seedSalt);
    if (previousWing) tile.rocks = tile.rocks.filter(o => o.x < wing.width - 120 && o.y < wing.height - 120);
    return tile;
   }
  };
  E = beforeExpansion ? { ...PetalExpansion, protectsRoute: () => false } : PetalExpansion;
  enabled = expeditions;
  game.zone = zone;
  game.mapData = {};
  const dims = F.geometry(zone, expeditions);
  const map = buildMap(zone);
  const legacy = { rocks: map.baseRocks || map.rocks, decor: map.baseDecor || map.decor,
   landmarks: map.landmarks, shrines: map.shrines, portals: map.portals.filter(p => p.r === 51) };
  if (expeditions) {
   for (let iy = 0; iy < Math.ceil(dims.height / F.CHUNK); iy++) {
    for (let ix = 0; ix < Math.ceil(dims.width / F.CHUNK); ix++) {
     game.p = { x: ix * F.CHUNK + 1, y: iy * F.CHUNK + 1 };
     syncExpeditionTiles(map);
    }
   }
  }
  const addedRocks = [...map.chunks?.values() || []].flatMap(tile => tile.rocks);
  const sites = CH.catalog().regions[zone].sites.map(site => ({ id: site.id, ...chronicleAnchor(zone, site.id) }));
  return { dims, legacy, addedRocks, rocks: [...legacy.rocks, ...addedRocks], sites, portals: map.portals };
 };
`, scope, { filename: 'playable-map-geometry' });

function assertClearSegments(points, rocks, playerRadius, description) {
 for (let i = 1; i < points.length; i++) {
  const a = points[i - 1], b = points[i];
  const dx = b.x - a.x, dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  assert.ok(length > 0, `${description} repeats ${b.id}`);
  for (const rock of rocks) {
   const along = Math.max(0, Math.min(length, (rock.x - a.x) * dx / length + (rock.y - a.y) * dy / length));
   const distance = Math.hypot(a.x + along * dx / length - rock.x, a.y + along * dy / length - rock.y);
   assert.ok(distance >= rock.r + playerRadius + 1, `${description} obstructed at ${a.id} → ${b.id}`);
  }
 }
}

function checkLegacySites(world, playerRadius) {
 const options = { cellSize: 30, playerRadius };
 const samples = Array.from(world.sites, site => Array.from({ length: 9 }, (_, i) => ({
  x: site.x + (i % 3 - 1) * 54, y: site.y + (Math.floor(i / 3) - 1) * 54,
  id: `${site.id}:${i}`
 })));
 const blocked = new Set(E.verifyReachability(world.rocks, world.dims, samples.flat(), options).unreachable);
 const inaccessible = samples.filter(group => group.every(point => blocked.has(point))).map(group => group[0].id[0]);
 return inaccessible;
}

const layoutSeeds = [0, 101, 202, 303];
const measured = {};
// Classic layout snapshots from V1.0.3, commit 96baafd.
const legacyHashes = {
 garden: '9d8ca2d6ddb3a0e26b15b0d0864e9391ea836995f643909f71ed4c49c62e46d7',
 ocean: 'f17352021fc89f294bc667a7db8cce187a356b9cb30ef2d6ec41038611d7fcb3',
 desert: 'e04dcbc2e51924a5be23229026ac948113f13b1603917747e7cfea7aa47fa017',
 jungle: '4a2137f99477e2d5be9add3e215e6b415a49121542fd78ae8bf6510254c012e7',
 hel: 'be17556310b3fcc843e942afdf47740f286975397cfcc02e910093e3211151f4',
 ant: '768bc9312631cbd1ff4422fcf2977b6b33057e909184e2cd9e8f73c4bcf92b28',
 sewer: '19eea51df07c4b02ecee9599b260073a8bf38e1a44980420d0e14e5ba0ec017f',
 factory: 'af7bd23f973f7c9532a88a29e2ce8b9762901a8982cdb20bfa6a5b29c66544d2'
};
const legacyWorlds = Object.fromEntries(Object.entries(legacyHashes).map(([zone, expected]) => {
 const world = scope.readWorld(zone, false);
 assert.equal(createHash('sha256').update(JSON.stringify(world.legacy)).digest('hex'), expected, `${zone} changed the V1.0.3 layout`);
 assert.deepEqual(Array.from(world.sites, ({ id, x, y, r }) => [id, x, y, r]), [
  ['a',3400,2500,96], ['b',3690,2220,96], ['c',4030,2255,96],
  ['d',4280,2575,96], ['e',3990,2885,96], ['f',3620,2880,96]
 ]);
 return [zone, world];
}));
// The HUD calls bandLabel every few ticks after crossing the classic boundary.
for (const zone of Object.keys(legacyWorlds)) {
 const label = vm.runInContext(`enabled = true; game.zone = '${zone}';
  game.p = { x: 7000, y: 2500 }; bandLabel(game.zone, 6);`, scope);
 assert.match(label, /^扩展区域 · LV \d+–\d+$/, zone);
}
for (const zoneId of ['garden', 'desert']) {
 const pilot = E.PILOT_ZONES[zoneId];
 const legacy = legacyWorlds[zoneId];
 assert.deepEqual(legacy.dims, pilot.classicDims);
 const endpoint = pilot.safeRoute.waypoints.at(-1);
 const portal = legacy.portals.find(p => p.to === pilot.safeRoute.portalTo);
 assert.deepEqual([endpoint.x, endpoint.y], [portal.x, portal.y]);
 assert.ok(pilot.safeRoute.waypoints.some(p => p === pilot.riskBranch.waypoints[0]));
 assert.ok(pilot.riskBranch.waypoints.includes(pilot.ecologyAnchor));
 assert.equal(E.protectsSafeRoute(zoneId, pilot.ecologyAnchor.x, pilot.ecologyAnchor.y, 1050), false);
 const classicSites = checkLegacySites(legacy, 24);
 assert.deepEqual(classicSites, []);
 measured[zoneId] = [];
 const seenLayouts = new Set();
 for (const seed of layoutSeeds) {
  const world = scope.readWorld(zoneId, true, seed);
  assert.deepEqual(world.dims, pilot.expandedDims);
  assert.deepEqual(world.legacy, legacy.legacy, `${zoneId} modified a classic map fixture`);
  assert.deepEqual(world.sites, legacy.sites, `${zoneId} moved a Chronicle site`);
  assert.deepEqual(world.addedRocks, scope.readWorld(zoneId, true, seed).addedRocks);
  seenLayouts.add(JSON.stringify(world.addedRocks));
  assert.ok(world.addedRocks.length > 30, `${zoneId} lacks extension terrain`);
  assert.ok(world.addedRocks.every(o => o.x >= 6800 || o.y >= 5000));
  for (const playerRadius of [24, 94]) {
   const res = E.verifyPilotReachability(zoneId, world.rocks, world.dims, 30, playerRadius, world.portals);
   assert.equal(res.allPointsReachable, true, `${zoneId} seed ${seed}, radius ${playerRadius}: ${res.unreachable.map(p => p.id || p.to)}`);
   assert.ok(res.areaRatioVsClassic >= 1.75, `${zoneId} reachable area ratio ${res.areaRatioVsClassic} < 1.75`);
   measured[zoneId].push(res.areaRatioVsClassic);
  }
  assertClearSegments(pilot.safeRoute.waypoints, world.rocks, 94, `${zoneId} safe route seed ${seed}`);
  assertClearSegments(pilot.riskBranch.waypoints, world.rocks, 94, `${zoneId} risk route seed ${seed}`);
  assertClearSegments([pilot.guardianArena, pilot.guardianArena.retreatPoint], world.rocks, 94, `${zoneId} retreat seed ${seed}`);
  assert.deepEqual(checkLegacySites(world, 24), classicSites);
 }
 assert.equal(seenLayouts.size, layoutSeeds.length, `${zoneId} test salts did not exercise distinct worlds`);
}

const sampleDims = { width: 640, height: 480, x: 150, y: 150 };
const blockedCamp = E.verifyReachability([{ x: 150, y: 150, r: 120 }], sampleDims, [{ x: 510, y: 250 }]);
assert.equal(blockedCamp.reachableArea, 0);
const blockedPoint = { x: 310, y: 310 };
assert.equal(E.verifyReachability([{ ...blockedPoint, r: 10 }], sampleDims, [blockedPoint]).unreachable[0], blockedPoint);

// Ecology accepts only distinct live objectives inside their actual action or beacon radius.
const evA = E.createEcologyEvent('garden', 520, 3, 10);
const evB = E.createEcologyEvent('garden', 520, 3, 10);
assert.deepEqual(evA, evB);
assert.equal(E.createEcologyEvent('toString', 520, 3, 10), null);
assert.equal(E.createEcologyEvent('garden', 520, -1, 10), null);
const ledger = new Set();
const bag = {};
const start = evA.warningUntil;
const beacon = { type: 'beacon', zone: 'garden', ...evA.beacons[0] };
const otherBeacon = { type: 'beacon', zone: 'garden', ...evA.beacons[1] };
assert.ok(Math.hypot(beacon.x - otherBeacon.x, beacon.y - otherBeacon.y) > beacon.r + otherBeacon.r);
assert.equal(E.ecologyPhase(evA, start - 1), 'warning');
assert.equal(E.advanceEcologyEvent(evA, beacon, start - 1), false);
assert.equal(E.settleEcologyEvent(evA, 'combat', ledger, bag, 99999, start).reason, 'objective_incomplete');
assert.equal(E.advanceEcologyEvent(evA, { ...beacon, zone: 'desert' }, start), false);
assert.equal(E.advanceEcologyEvent(evA, { ...beacon, x: 3400 }, start), false);
assert.equal(E.advanceEcologyEvent(evA, beacon, start), true);
assert.equal(E.advanceEcologyEvent(evA, beacon, start + 1), false);
assert.equal(E.advanceEcologyEvent(evA, otherBeacon, start + 2), true);
assert.equal(E.settleEcologyEvent(evA, 'explore', ledger, bag, 99999, evA.expiresAt).reason, 'expired');
const r1 = E.settleEcologyEvent({ ...evA }, 'explore', new Set(ledger), { ...bag }, 99999, start + 2);
assert.equal(r1.ok, true);
assert.equal(r1.grantedItem, 1);
assert.equal(evA.status, 'active', 'discarding a failed save draft preserves an unsettled attempt');
assert.equal(ledger.size, 0);
assert.deepEqual(bag, {});
assert.equal(E.settleEcologyEvent(evA, 'explore', ledger, bag, 99999, start + 2).ok, true);
assert.equal(E.ecologyPhase(evA, start + 3), 'settled');
const r2 = E.settleEcologyEvent(evB, 'explore', ledger, bag, 99999, start + 3);
assert.equal(r2.ok, false);
assert.equal(r2.reason, 'duplicate_settlement');
assert.equal(r2.grantedItem, 0);
assert.equal(E.advanceEcologyEvent(evA, beacon, start + 4), false);
const evFull = E.createEcologyEvent('desert', 520, 4, 20);
const kill = { type: 'kill', zone: 'desert', x: evFull.x, y: evFull.y, id: 1, eventId: evFull.eventId };
const combatTime = evFull.warningUntil;
assert.equal(E.advanceEcologyEvent(evFull, { ...kill, eventId: evA.eventId }, combatTime), false);
assert.equal(E.advanceEcologyEvent(evFull, { ...kill, x: evFull.x + evFull.radius + 1 }, combatTime), false);
assert.equal(E.advanceEcologyEvent(evFull, kill, combatTime), true);
assert.equal(E.advanceEcologyEvent(evFull, kill, combatTime + 1), false);
for (let i = 2; i <= evFull.combatGoal; i++) {
 assert.equal(E.advanceEcologyEvent(evFull, { ...kill, id: i }, combatTime + i), true);
}
assert.equal(E.advanceEcologyEvent(evFull, { ...kill, id: 99 }, evFull.expiresAt), false);
bag[evFull.petal + '@1'] = 99999;
const rFull = E.settleEcologyEvent(evFull, 'combat', ledger, bag, 99999, combatTime + evFull.combatGoal);
assert.equal(rFull.ok, true);
assert.equal(rFull.overflow, true);
assert.equal(rFull.grantedItem, 0);
assert.equal(rFull.grantedXP, evFull.xp);
assert.equal(bag[evFull.petal + '@1'], 99999);

// 3. Giant Guardian Expedition: 70% & 35% thresholds, single-frame double-threshold guard, 1x kill settlement
const encounter = F.encounter(1,7900,5600,E.BOSS_PHASES);
assert.equal(F.advanceEncounter(encounter,.700001,10),false);
assert.equal(F.advanceEncounter(encounter,.70,10),true);
assert.equal(encounter.announceUntil,11.8);
assert.equal(F.openNode(encounter,encounter.nodes[0],11),false);
assert.equal(F.advanceEncounter(encounter,.35,11),false);
assert.equal(F.advanceEncounter(encounter,.35,11.8),true);
assert.equal(encounter.announceUntil,13.8);
const ch1=E.createBuildChallenge(9001,'garden'),ch2=E.createBuildChallenge(9001,'garden');
assert.deepEqual(ch1.wave,ch2.wave);
assert.deepEqual([ch1.wave.length,ch1.wave.filter(m=>m.tier===1).length],[8,2]);

// 5. 3 new trade-off variant petals present with distinct roles
assert.equal(Object.keys(E.VARIANT_PETALS).length, 3);


// Test the actual streamed terrain for the original seed and three independent layouts.
const branchWindows = { ocean: 4, jungle: 3, ant: 3, sewer: 3, factory: 3, hel: 4, canopy: 3, blacktide: 5, eclipse: 4 };
const routeMetrics = {};
for (const [id, zone] of Object.entries({ ...E.STAGE4_CLASSIC_ZONES, ...E.FRONTIER_BRANCHES })) {
 const route = E.branchRoute(id), anchor = zone.branchPoint ?? zone.anchor;
 assert.equal(route.waypoints.at(-1), anchor);
 assert.ok(Math.hypot(route.waypoints[0].x - anchor.x, route.waypoints[0].y - anchor.y) > zone.radius);
 const distance = route.waypoints.slice(1).reduce((sum, p, index) =>
  sum + Math.hypot(p.x - route.waypoints[index].x, p.y - route.waypoints[index].y), 0);
 measured[id] = [];
 routeMetrics[id] = { distance, seeds: [] };
 const isWing = Object.hasOwn(F.wings, id);
 const isFrontier = Object.hasOwn(F.regions, id);
 for (const seed of layoutSeeds) {
  const before = isWing || isFrontier ? scope.readWorld(id, true, seed, true) : legacyWorlds[id];
  const world = scope.readWorld(id, true, seed);
  assert.deepEqual(world.dims, zone.expandedDims ?? zone.dims);
  assert.deepEqual(world.legacy, before.legacy);
  assert.deepEqual(world.sites, before.sites);
  assert.deepEqual(world.portals, before.portals);
  assert.deepEqual(checkLegacySites(world, 24), checkLegacySites(before, 24));
  assertClearSegments(route.waypoints, world.rocks, 94, `${id} branch seed ${seed}`);
  if (!isFrontier) {
   assert.ok(world.dims.width >= before.dims.width * 1.2, `${id} width increase < 20%`);
   assert.ok(world.dims.height >= before.dims.height * 1.2, `${id} height increase < 20%`);
  }
  const { reachableArea: base } = E.verifyReachability(before.rocks, before.dims, []);
  const result = E.verifyReachability(world.rocks, world.dims, [...world.portals, ...route.waypoints]);
  assert.deepEqual(Array.from(result.unreachable), [], `${id} seed ${seed}`);
  const ratio = result.reachableArea / base;
  assert.ok(ratio >= (isFrontier ? 1 : 1.25), `${id} traversable area ratio ${ratio}`);
  measured[id].push(ratio);
  routeMetrics[id].seeds.push({ seed, beforeArea: base, afterArea: result.reachableArea,
   addedWaypointsPerMillionUnits: route.waypoints.length * 1e6 / result.reachableArea });
 }
}

function branchAt(id, time, dx = 0, dy = 0, defend = false) {
 const anchor = E.STAGE4_CLASSIC_ZONES[id]?.branchPoint ?? E.FRONTIER_BRANCHES[id].anchor;
 return E.branchState(id, anchor.x + dx, anchor.y + dy, time, defend);
}
for (const [id, warning] of Object.entries(branchWindows)) {
 assert.equal(branchAt(id, 0).phase, 'warning');
 assert.equal(branchAt(id, warning).phase, 'active');
 assert.equal(branchAt(id, warning, 1200), null);
}
assert.equal(branchAt('ant', 3).speed, .82);
assert.equal(branchAt('ant', 3, 0, 0, true).suppress, true);
assert.equal(branchAt('ant', 3, 165, 0, true).suppress, false);
assert.equal(branchAt('ocean', 4, 0, 110).speed, 1);
assert.equal(branchAt('ocean', 4, 0, 110.01).pushX, -67);
assert.equal(branchAt('jungle', 3).speed, .74);
assert.equal(branchAt('jungle', 3, 0, 0, true).speed, 1);
assert.equal(branchAt('sewer', 3, 0, 110).speed, .66);
assert.equal(branchAt('sewer', 3).speed, 1);
assert.equal(branchAt('factory', 3).pushX, 90);
assert.equal(branchAt('factory', 16).pushX, -90);
assert.equal(branchAt('hel', 4, 180).damage, .08);
assert.equal(branchAt('hel', 8).heal, .025);
assert.equal(branchAt('canopy', 3).pushY, 95);
assert.equal(branchAt('canopy', 3, 0, 0, true).pushY, 0);
assert.equal(branchAt('blacktide', 5, 150).damage, .13);
assert.equal(branchAt('blacktide', 5).damage, 0);
assert.equal(branchAt('eclipse', 4).damage, .12);
assert.equal(branchAt('eclipse', 4, 0, 0, true).damage, 0);

const ratios = Object.entries(measured).map(([id, values]) => {
 const min = Math.min(...values).toFixed(3), max = Math.max(...values).toFixed(3);
 return `${id} ${min === max ? min : min + '–' + max}×`;
});
console.log(`V1.1.0 expansion gameplay PASS: playable terrain, exact route clearances, distinct ecology inputs, branch windows and core state machines. Reachable area ${ratios.join(', ')}.`);
if (process.env.PETAL_MAP_QA_REPORT) {
 fs.writeFileSync(process.env.PETAL_MAP_QA_REPORT, JSON.stringify({ layoutSeeds, measured, routeMetrics }, null, 2) + '\n');
}
