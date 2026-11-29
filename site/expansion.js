/* Petal Realms V1.1.0 Map Expansion Pilot, Ecology Events, Giant Guardian Expedition & A/B Build Challenge.
 * Pure deterministic domain logic shared by runtime and automated QA.
 */
(() => {
 'use strict';
 const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

 const CLASSIC_DIMS = Object.freeze({ width: 6800, height: 5000, x: 3400, y: 2500 });
 const PILOT_DIMS = Object.freeze({ ...CLASSIC_DIMS, width: 9600, height: 7200 });
 const waypoint = (id, x, y, label) => Object.freeze({ id, x, y, label });
 const gate = (id, x, y, label) => waypoint(id, x * (CLASSIC_DIMS.width / 2500), y * (CLASSIC_DIMS.height / 1760), label);
 const gardenFork = waypoint('garden.route.fork', 4180, 1936, '花粉岔口');
 const desertFork = waypoint('desert.route.fork', 3020, 3160, '读风尺岔口');
 const pollenField = waypoint('garden.route.field', 7400, 2100, '密蕊花丛');
 const sandField = waypoint('desert.route.field', 7500, 2200, '沙幕断崖');

 // The shared approach and both paths follow real clearances around the classic rocks.
 const PILOT_ZONES = Object.freeze({
  garden: Object.freeze({
   id: 'garden',
   name: '花园',
   classicDims: CLASSIC_DIMS,
   expandedDims: PILOT_DIMS,
   safeRoute: Object.freeze({
    id: 'garden.safe.pollen_lane',
    name: '花粉路标主道',
    portalTo: 'ocean',
    waypoints: Object.freeze([
     waypoint('garden.route.camp', 3400, 2500, '花园营地'),
     waypoint('garden.route.ring', 3740, 2068, '露铃花径'),
     gardenFork,
     waypoint('garden.route.leaves', 4532, 2024, '叶棚弯'),
     waypoint('garden.route.lantern', 4700, 2180, '苔灯路标'),
     waypoint('garden.route.road', 4928, 1980, '向海花径'),
     waypoint('garden.route.shore', 5984, 1892, '海门坡'),
     gate('garden.route.ocean', 2230, 700, '海洋传送门')
    ])
   }),
   riskBranch: Object.freeze({
    id: 'garden.risk.briar_east',
    name: '东侧荆棘高危支路',
    mechanic: 'pollenSurge',
    waypoints: Object.freeze([
     gardenFork,
     waypoint('garden.route.brambles', 4532, 1936, '荆棘引道'),
     waypoint('garden.route.edge', 4752, 1760, '荆棘北缘'),
     waypoint('garden.route.threshold', 7128, 1848, '东侧界桩'),
     pollenField,
     waypoint('garden.route.pollen', 8600, 3600, '高阶花粉台'),
     waypoint('garden.route.arena', 7900, 5600, '日照巨兽场')
    ]),
    rewardMultiplier: 1.35
   }),
   ecologyAnchor: pollenField,
   ecologyBeacons: Object.freeze([
    waypoint('garden.ecology.lantern', 7200, 1950, '露水信标'),
    waypoint('garden.ecology.bloom', 7710, 2390, '花粉信标')
   ]),
   guardianArena: Object.freeze({
    id: 'garden.arena.sunlit',
    name: '日照巨兽场',
    x: 7900, y: 5600, radius: 640,
    retreatPoint: waypoint('garden.arena.retreat', 6750, 5100, '芦叶撤退点')
   })
  }),
  desert: Object.freeze({
   id: 'desert',
   name: '沙漠',
   classicDims: CLASSIC_DIMS,
   expandedDims: PILOT_DIMS,
   safeRoute: Object.freeze({
    id: 'desert.safe.leeward_ridge',
    name: '背风脊安全道',
    portalTo: 'ant',
    waypoints: Object.freeze([
     waypoint('desert.route.camp', 3400, 2500, '沙漠营地'),
     waypoint('desert.route.well', 3080, 3036, '陶井背风弯'),
     desertFork,
     waypoint('desert.route.ridge', 2156, 4092, '背风脊'),
     gate('desert.route.ant', 580, 1420, '蚁穴传送门')
    ])
   }),
   riskBranch: Object.freeze({
    id: 'desert.risk.sandveil_canyon',
    name: '可预告沙幕峡谷',
    mechanic: 'sandVeil',
    waypoints: Object.freeze([
     desertFork,
     waypoint('desert.route.tracks', 3388, 3168, '砂痕岔道'),
     waypoint('desert.route.wind', 4312, 2200, '风口'),
     waypoint('desert.route.clay', 4796, 2112, '砂岩台'),
     waypoint('desert.route.drift', 5676, 2508, '流沙边缘'),
     waypoint('desert.route.threshold', 5764, 2596, '东路界桩'),
     sandField,
     waypoint('desert.route.relic', 8750, 3800, '圣甲虫遗迹'),
     waypoint('desert.route.arena', 8000, 5500, '赤砂蝎王盆地')
    ]),
    rewardMultiplier: 1.40
   }),
   ecologyAnchor: sandField,
   ecologyBeacons: Object.freeze([
    waypoint('desert.ecology.flag', 7300, 2060, '读风信标'),
    waypoint('desert.ecology.oasis', 7810, 2460, '涌泉信标')
   ]),
   guardianArena: Object.freeze({
    id: 'desert.arena.scorpius',
    name: '赤砂蝎王盆地',
    x: 8000, y: 5500, radius: 660,
    retreatPoint: waypoint('desert.arena.retreat', 6800, 5000, '背风撤退点')
   })
  })
 });

 function segmentDistanceSquared(x, y, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared ? clamp(((x - a.x) * dx + (y - a.y) * dy) / lengthSquared, 0, 1) : 0;
  return (x - a.x - t * dx) ** 2 + (y - a.y - t * dy) ** 2;
 }

 function nearPath(points, x, y, clearance) {
  return points.some((p, i) => i > 0 && segmentDistanceSquared(x, y, points[i - 1], p) <= clearance ** 2);
 }

 function protectsSafeRoute(zone, x, y, radius = 0) {
  return Object.hasOwn(PILOT_ZONES, zone) && nearPath(PILOT_ZONES[zone].safeRoute.waypoints, x, y, 145 + radius);
 }

 function protectsRoute(zone, x, y, radius = 0) {
  if (!Object.hasOwn(PILOT_ZONES, zone)) {
   const anchor = STAGE4_CLASSIC_ZONES[zone]?.branchPoint ?? FRONTIER_BRANCHES[zone]?.anchor;
   return !!anchor && Math.hypot(x - anchor.x, y - anchor.y) <= 165 + radius;
  }
  const pilot = PILOT_ZONES[zone];
  const arena = pilot.guardianArena;
  return protectsSafeRoute(zone, x, y, radius) ||
   nearPath(pilot.riskBranch.waypoints, x, y, 130 + radius) ||
   nearPath([arena.retreatPoint, arena], x, y, 145 + radius) ||
   Math.hypot(x - arena.x, y - arena.y) <= arena.radius + radius ||
   pilot.ecologyBeacons.some(b => Math.hypot(x - b.x, y - b.y) <= 135 + radius);
 }

 // Variants share a stable item key with the base petal.
 const VARIANT_PETALS = Object.freeze({
  amberThorn: Object.freeze({
   base:'stinger', name:'琥珀刺', color:'#f2b866', minRank:2, reload:1.15, wound:.13,
   detail:'每 0.5 秒结算一次 13% 名义伤害的刺痕，持续 1 秒。装填时间增加 15%。'
  }),
  mirrorDew: Object.freeze({
   base:'shell', name:'镜露', color:'#9ee8e4', minRank:2, contact:.65, guard:.92, heal:.8,
   detail:'至少一片完整镜露时，守势承伤乘 0.92，并每秒恢复 0.8 HP。接触伤害乘 0.65。'
  }),
  galeSeed: Object.freeze({
   base:'wing', name:'疾风籽', color:'#b7ed9a', minRank:2, speed:1.05, spin:1.08, orbit:.90,
   detail:'至少一片完整疾风籽时，移速增加 5%，环绕转速增加 8%。飞翼轨道缩短 10%。'
  })
 });
 // Deterministic seeded PRNG for ecology events & reachability
 function mulberry32(seed) {
  let x = seed | 0;
  return () => {
   x = (x + 0x6d2b79f5) | 0;
   let t = Math.imul(x ^ (x >>> 15), 1 | x);
   t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
   return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
 }

 // The same region seed and time slot select the same event on each visit.
 const ECOLOGY_CATALOG = Object.freeze({
  garden: Object.freeze([
   Object.freeze({ kind: 'pollenSurge', name: '花粉潮涌', warning: 5, combatGoal: 6, exploreBeacons: 2, xp: 140, petal: 'leaf' }),
   Object.freeze({ kind: 'dewResonance', name: '露铃共振', warning: 4, combatGoal: 5, exploreBeacons: 2, xp: 130, petal: 'rose' })
  ]),
  desert: Object.freeze([
   Object.freeze({ kind: 'sandVeil', name: '沙幕过境', warning: 6, combatGoal: 6, exploreBeacons: 2, xp: 170, petal: 'sand' }),
   Object.freeze({ kind: 'oasisPulse', name: '背风涌泉', warning: 4, combatGoal: 5, exploreBeacons: 2, xp: 155, petal: 'cactus' })
  ])
 });

 function createEcologyEvent(zone, seed, slot, startTime = 0) {
  if (!Object.hasOwn(ECOLOGY_CATALOG, zone) || !Number.isSafeInteger(seed) ||
   !Number.isSafeInteger(slot) || slot < 0 || !Number.isFinite(startTime) || startTime < 0) return null;
  const pool = ECOLOGY_CATALOG[zone];
  const rng = mulberry32((seed ^ Math.imul(slot + 1, 2654435761)) >>> 0);
  const template = pool[Math.floor(rng() * pool.length)];
  const pilot = PILOT_ZONES[zone];
  const anchor = pilot.ecologyAnchor;
  return {
   eventId: `eco:${zone}:${seed}:${slot}`,
   zone, seed, slot,
   kind: template.kind,
   name: template.name,
   x: anchor.x, y: anchor.y,
   radius: 1050,
   warningUntil: startTime + template.warning,
   expiresAt: startTime + template.warning + 45,
   combatGoal: template.combatGoal,
   combatDone: 0,
   killIds: [],
   exploreBeacons: template.exploreBeacons,
   exploreDone: 0,
   beacons: pilot.ecologyBeacons.map(b => ({ ...b, r: 120 })),
   beaconVisits: [],
   advancedAt: startTime,
   xp: template.xp,
   petal: template.petal,
   status: 'active',
   resolvedBy: null
  };
 }

 function ecologyPhase(event, time) {
  if (!event || !Number.isFinite(time)) return null;
  if (event.status === 'settled') return 'settled';
  if (event.status === 'expired' || time >= event.expiresAt) return 'expired';
  return time < event.warningUntil ? 'warning' : 'active';
 }

 function advanceEcologyEvent(event, input, time) {
  if (ecologyPhase(event, time) !== 'active' || time < event.advancedAt ||
   input?.zone !== event.zone || !Number.isFinite(input.x) || !Number.isFinite(input.y) ||
   (input.eventId !== undefined && input.eventId !== event.eventId)) return false;
  if (input.type === 'kill') {
   if (!Number.isSafeInteger(input.id) || input.id <= 0 || event.killIds.includes(input.id) ||
    event.killIds.length >= event.combatGoal || Math.hypot(input.x - event.x, input.y - event.y) > event.radius) return false;
   event.killIds.push(input.id);
   event.combatDone = event.killIds.length;
  } else if (input.type === 'beacon') {
   const beacon = event.beacons.find(b => (input.id === undefined || input.id === b.id) &&
    !event.beaconVisits.includes(b.id) && Math.hypot(input.x - b.x, input.y - b.y) <= b.r);
   if (!beacon) return false;
   event.beaconVisits.push(beacon.id);
   event.exploreDone = event.beaconVisits.length;
  } else return false;
  event.advancedAt = time;
  return true;
 }

 function settleEcologyEvent(event, mode, ledger, inventory, stackLimit = 99999, time = event?.advancedAt) {
  const reject = reason => ({ ok: false, reason, grantedXP: 0, grantedItem: 0 });
  const phase = ecologyPhase(event, time);
  if (!phase || !ledger || !inventory || !Number.isSafeInteger(stackLimit) || stackLimit < 1) return reject('invalid_input');
  if (phase === 'settled' || ledger.has(event.eventId)) return reject('duplicate_settlement');
  if (phase !== 'active') return reject(phase);
  if (time < event.advancedAt) return reject('invalid_input');
  if (mode !== 'combat' && mode !== 'explore') return reject('invalid_mode');
  const ready = mode === 'combat' ? event.killIds.length >= event.combatGoal : event.beaconVisits.length >= event.exploreBeacons;
  if (!ready) return reject('objective_incomplete');

  ledger.add(event.eventId);
  event.status = 'settled';
  event.resolvedBy = mode;
  const key = event.petal + '@1';
  const cur = inventory[key] || 0;
  let grantedItem = 0;
  let overflow = false;
  if (cur < stackLimit) {
   inventory[key] = cur + 1;
   grantedItem = 1;
  } else {
   overflow = true;
  }
  return {
   ok: true,
   eventId: event.eventId,
   mode,
   grantedXP: event.xp,
   grantedItem,
   overflow,
   reason: overflow ? 'settled_inventory_full' : 'settled'
  };
 }

 // Stage 3: Giant Guardian Expedition state machine (HP 70% & 35% thresholds; single-frame multi-threshold guard!)
 const BOSS_PHASES = Object.freeze({
  1: Object.freeze({ id: 1, threshold: 1.00, telegraph: 1.4, pattern: 'pincer_sweep', counterplay: 'close_pressure' }),
  2: Object.freeze({ id: 2, threshold: 0.70, telegraph: 1.8, pattern: 'twin_node_shield', counterplay: 'defend_node' }),
  3: Object.freeze({ id: 3, threshold: 0.35, telegraph: 2.0, pattern: 'abyssal_surge', counterplay: 'ranged_kite' })
 });

 function createBuildChallenge(seed, zone = 'garden') {
  const rng = mulberry32(seed >>> 0);
  const wave = Array.from({ length: 8 }, (_, i) => ({
   id: i + 1,
   t: ['ladybug', 'bee', 'spider', 'crab'][Math.floor(rng() * 4)],
   x: Math.round((rng() - 0.5) * 900),
   y: Math.round((rng() - 0.5) * 700),
   tier: i >= 6 ? 1 : 0
  }));
  return { seed, zone, wave };
 }

 const CARDINAL = [[1, 0], [-1, 0], [0, 1], [0, -1]];

 function verifyReachability(rocks, dims, targets, { cellSize = 40, playerRadius = 24 } = {}) {
  if (!Number.isFinite(cellSize) || cellSize <= 0 || !Number.isFinite(playerRadius) || playerRadius < 0) {
   throw new RangeError('Invalid reachability grid');
  }
  const cols = Math.ceil(dims.width / cellSize), rows = Math.ceil(dims.height / cellSize);
  const blocked = new Uint8Array(cols * rows), visited = new Uint8Array(cols * rows);
  const wallInset = playerRadius + 27, half = cellSize / 2;
  const inside = (c, r) => c >= 0 && c < cols && r >= 0 && r < rows;
  const insideWalls = p => p.x >= wallInset && p.y >= wallInset &&
   p.x <= dims.width - wallInset && p.y <= dims.height - wallInset;
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
   if (!insideWalls({ x: col * cellSize, y: row * cellSize }) ||
    !insideWalls({ x: (col + 1) * cellSize, y: (row + 1) * cellSize })) blocked[row * cols + col] = 1;
  }
  // A counted cell is fully clear for the avatar, including at the corners used by its neighbors.
  for (const rock of rocks) {
   const radius = rock.r + playerRadius + 1;
   const left = Math.max(0, Math.floor((rock.x - radius) / cellSize));
   const right = Math.min(cols - 1, Math.floor((rock.x + radius) / cellSize));
   const top = Math.max(0, Math.floor((rock.y - radius) / cellSize));
   const bottom = Math.min(rows - 1, Math.floor((rock.y + radius) / cellSize));
   for (let row = top; row <= bottom; row++) for (let col = left; col <= right; col++) {
    const dx = Math.max(0, Math.abs(col * cellSize + half - rock.x) - half);
    const dy = Math.max(0, Math.abs(row * cellSize + half - rock.y) - half);
    if (dx * dx + dy * dy <= radius * radius) blocked[row * cols + col] = 1;
   }
  }

  function connections(point) {
   if (!insideWalls(point)) return [];
   const x = Math.floor(point.x / cellSize), y = Math.floor(point.y / cellSize), reachable = [];
   for (let row = y - 2; row <= y + 2; row++) for (let col = x - 2; col <= x + 2; col++) {
    const idx = row * cols + col;
    if (!inside(col, row) || blocked[idx]) continue;
    const center = { x: col * cellSize + half, y: row * cellSize + half };
    if (rocks.every(o => segmentDistanceSquared(o.x, o.y, point, center) > (o.r + playerRadius + 1) ** 2)) reachable.push(idx);
   }
   return reachable;
  }

  const queue = connections(dims);
  for (const idx of queue) visited[idx] = 1;
  for (let head = 0; head < queue.length; head++) {
   const idx = queue[head], row = Math.floor(idx / cols), col = idx % cols;
   for (const [dc, dr] of CARDINAL) {
    const nextCol = col + dc, nextRow = row + dr, next = nextRow * cols + nextCol;
    if (!inside(nextCol, nextRow) || blocked[next] || visited[next]) continue;
    visited[next] = 1;
    queue.push(next);
   }
  }

  const unreachable = targets.filter(point => !connections(point).some(idx => visited[idx]));
  return { reachableCells: queue.length, reachableArea: queue.length * cellSize ** 2, unreachable };
 }

 function verifyPilotReachability(zoneId, rocks, dims, cellSize = 40, playerRadius = 24, additionalTargets = []) {
  if (!Object.hasOwn(PILOT_ZONES, zoneId)) throw new RangeError('Unknown pilot zone: ' + zoneId);
  const pilot = PILOT_ZONES[zoneId], { guardianArena, classicDims } = pilot;
  const options = { cellSize, playerRadius };
  const legacyRocks = rocks.filter(o => o.x < classicDims.width && o.y < classicDims.height);
  const classic = verifyReachability(legacyRocks, classicDims, [], options);
  const points = [...new Set([...pilot.safeRoute.waypoints, ...pilot.riskBranch.waypoints,
   ...pilot.ecologyBeacons, guardianArena, guardianArena.retreatPoint, ...additionalTargets])];
  const result = verifyReachability(rocks, dims, points, options);
  return { zoneId, dims, ...result, classicArea: classic.reachableArea,
   areaRatioVsClassic: classic.reachableArea ? result.reachableArea / classic.reachableArea : 0,
   allPointsReachable: result.unreachable.length === 0, unreachableCount: result.unreachable.length };
 }


 // Stage 4: Remaining 4 classic zones (+23.5% W, +24.0% H, >= 25% reachable area) & 3 Frontier branches
 const STAGE4_CLASSIC_ZONES = Object.freeze({
  ant: Object.freeze({
   id: 'ant', name: '蚁穴',
   classicDims: CLASSIC_DIMS,
   expandedDims: Object.freeze({ width: 8400, height: 6200, x: 3400, y: 2500 }),
   mechanic: 'flank_tunnel_cutoff',
   radius: 360,
   branchPoint: waypoint('ant.branch.flank_tunnel_cutoff', 7400, 4900, '侧道断援节点')
  }),
  sewer: Object.freeze({
   id: 'sewer', name: '下水道',
   classicDims: CLASSIC_DIMS,
   expandedDims: Object.freeze({ width: 8400, height: 6200, x: 3400, y: 2500 }),
   mechanic: 'sluice_water_level',
   radius: 380,
   branchPoint: waypoint('sewer.branch.sluice_water_level', 7350, 4850, '次级蓄潮闸室')
  }),
  factory: Object.freeze({
   id: 'factory', name: '工厂',
   classicDims: CLASSIC_DIMS,
   expandedDims: Object.freeze({ width: 8400, height: 6200, x: 3400, y: 2500 }),
   mechanic: 'rail_vector_lane',
   radius: 360,
   branchPoint: waypoint('factory.branch.rail_vector_lane', 7500, 5000, '高速轨道测试廊')
  }),
  hel: Object.freeze({
   id: 'hel', name: '地狱',
   classicDims: CLASSIC_DIMS,
   expandedDims: Object.freeze({ width: 8400, height: 6200, x: 3400, y: 2500 }),
   mechanic: 'cooling_vent_platform',
   radius: 380,
   branchPoint: waypoint('hel.branch.cooling_vent_platform', 7450, 4950, '降温间歇避险台')
  })
 });

 const FRONTIER_BRANCHES = Object.freeze({
  canopy: Object.freeze({
   id: 'canopy.branch.windshear_ridge', name: '逆风剪枝支路',
   mechanic: 'wind_shear_window',
   dims: Object.freeze({ width: 8120, height: 6160, x: 1200, y: 3080 }),
   radius: 380,
   anchor: waypoint('canopy.branch.lookout', 5600, 1450, '高位风切观察台')
  }),
  blacktide: Object.freeze({
   id: 'blacktide.branch.coral_trench', name: '潮汐礁槽支路',
   mechanic: 'tidal_trench_retreat',
   dims: Object.freeze({ width: 9600, height: 7200, x: 1200, y: 3600 }),
   radius: 420,
   anchor: waypoint('blacktide.branch.shelter', 6400, 1600, '双响礁槽避潮湾')
  }),
  eclipse: Object.freeze({
   id: 'eclipse.branch.resonance_arc', name: '星影共振外弧',
   mechanic: 'shadow_resonance_lane',
   dims: Object.freeze({ width: 9600, height: 7200, x: 1200, y: 3600 }),
   radius: 400,
   anchor: waypoint('eclipse.branch.resonance', 6800, 5600, '第三影线共振台')
  })
 });

 // Each window starts with a local signal, followed by its active interval and recovery time.
 const BRANCH_WINDOWS = {
  ant: [12, 3, 5], sewer: [14, 3, 5], factory: [13, 3, 5], hel: [15, 4, 3],
  canopy: [12, 3, 4], blacktide: [18, 5, 4], eclipse: [16, 4, 4]
 };

 function branchState(zone, x, y, time, defending = false) {
  if (!Object.hasOwn(BRANCH_WINDOWS, zone) || !Number.isFinite(time) || time < 0 ||
   !Number.isFinite(x) || !Number.isFinite(y)) return null;
  const config = STAGE4_CLASSIC_ZONES[zone] ?? FRONTIER_BRANCHES[zone];
  const anchor = config.branchPoint ?? config.anchor;
  const distance = Math.hypot(x - anchor.x, y - anchor.y);
  if (distance > config.radius) return null;
  const [period, warning, activeDuration] = BRANCH_WINDOWS[zone];
  const age = time % period, cycle = Math.floor(time / period);
  const end = warning + activeDuration;
  const phase = age < warning ? 'warning' : age < end ? 'active' : 'rest';
  const state = { id: config.branchPoint ? anchor.id : config.id, name: anchor.label,
   mechanic: config.mechanic, x: anchor.x, y: anchor.y, radius: config.radius,
   phase, cycle, remaining: (phase === 'warning' ? warning : phase === 'active' ? end : period) - age,
   speed: 1, pushX: 0, pushY: 0, damage: 0, heal: 0, suppress: false };
  if (zone === 'hel' && phase === 'rest' && distance <= 120) state.heal = .025;
  if (phase !== 'active') return state;
  if (zone === 'ant') {
   state.suppress = defending && distance <= 120;
   state.speed = state.suppress ? 1 : .82;
  } else if (zone === 'sewer' && Math.abs(y - anchor.y) > 95) {
   state.speed = .66;
  } else if (zone === 'factory' && Math.abs(y - anchor.y) <= 125) {
   state.pushX = cycle % 2 ? -90 : 90;
  } else if (zone === 'hel' && distance > 120) {
   state.damage = .08;
  } else if (zone === 'canopy' && !defending) {
   state.pushY = cycle % 2 ? -95 : 95;
  } else if (zone === 'blacktide' && distance > 120) {
   state.speed = .70;
   state.damage = .13;
  } else if (zone === 'eclipse' && (!defending || distance > 105)) {
   state.damage = .12;
  }
  return state;
 }

 globalThis.PetalExpansion = Object.freeze({
  STAGE4_CLASSIC_ZONES,
  FRONTIER_BRANCHES,
  PILOT_ZONES,
  VARIANT_PETALS,
  ECOLOGY_CATALOG,
  BOSS_PHASES,
  protectsSafeRoute,
  protectsRoute,
  branchState,
  createEcologyEvent,
  ecologyPhase,
  advanceEcologyEvent,
  settleEcologyEvent,
  createBuildChallenge,
  verifyReachability,
  verifyPilotReachability
 });
})();
