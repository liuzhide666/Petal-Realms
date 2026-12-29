/* Petal Realms V1.1.0 Combat Visuals, Continuous Body-Size Formula & Hit Feedback.
 * Pure deterministic calculations + Canvas 2D presentation. No gameplay RNG or persistence writes.
 */
(() => {
 'use strict';
 const TAU = Math.PI * 2;
 const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

 // Section 2.1.3: Continuous level + relative-threat body sizing table.
 const TIER_SCALE = Object.freeze({
  ordinary: Object.freeze({ st: 1.00, min: 0.85, max: 1.55 }),
  elite:    Object.freeze({ st: 1.22, min: 1.15, max: 2.05 }),
  champion: Object.freeze({ st: 1.75, min: 1.65, max: 2.70 }),
  guardian: Object.freeze({ st: 1.75, min: 1.65, max: 2.70 }),
  colossus: Object.freeze({ st: 2.90, min: 2.70, max: 3.80 })
 });

 const LEVEL_EXP = 0.24;
 const THREAT_EXP = 0.18;
 const THREAT_FLOOR = 1e-4;
 const MAX_SHAKE_CSS_PX = 6;
 const COLOSSUS_ART_SCALE = 1.25;
 const MAX_FRAME_PRESSURE = 4;

 function updateFramePressure(budget, elapsedMs) {
  if (!(elapsedMs > 0) || elapsedMs > 250) {
   budget.time = budget.slow = budget.quietWindows = 0;
   return budget.pressure;
  }
  budget.time += elapsedMs;
  if (elapsedMs > 25) budget.slow += elapsedMs;
  if (budget.time < 1000) return budget.pressure;
  const slowRatio = budget.slow / budget.time;
  budget.time = budget.slow = 0;
  if (slowRatio >= .35) {
   budget.quietWindows = 0;
   budget.pressure = Math.min(MAX_FRAME_PRESSURE, budget.pressure + 1);
  } else {
   budget.quietWindows = slowRatio < .05 ? budget.quietWindows + 1 : 0;
   if (budget.quietWindows === 5) {
    budget.quietWindows = 0;
    budget.pressure = Math.max(0, budget.pressure - 1);
   }
  }
  return budget.pressure;
 }

 // Section 2.2: Hit feedback timing & impulse profiles (light: 70-120ms, heavy: 120-180ms).
 const HIT_PROFILES = Object.freeze({
  light:     Object.freeze({ duration: 0.095, shake: 1.5, particles: 4,  ringScale: 0.75, color: '#fff3c4', badge: '' }),
  heavy:     Object.freeze({ duration: 0.155, shake: 4.5, particles: 9,  ringScale: 1.25, color: '#ffcf86', badge: '重击' }),
  crit:      Object.freeze({ duration: 0.165, shake: 5.5, particles: 11, ringScale: 1.38, color: '#f0b8ff', badge: '暴击 ✦' }),
  break:     Object.freeze({ duration: 0.180, shake: 6.0, particles: 14, ringScale: 1.65, color: '#9df7e2', badge: '破防 ◈' }),
  interrupt: Object.freeze({ duration: 0.170, shake: 5.0, particles: 12, ringScale: 1.50, color: '#ffe08a', badge: '打断 !' }),
  block:     Object.freeze({ duration: 0.110, shake: 1.0, particles: 4,  ringScale: 0.90, color: '#b9e3f7', badge: '格挡' }),
  immune:    Object.freeze({ duration: 0.100, shake: 0.0, particles: 2,  ringScale: 0.80, color: '#d5dde8', badge: '免疫' }),
  heal:      Object.freeze({ duration: 0.120, shake: 0.0, particles: 6,  ringScale: 0.95, color: '#b2f5c5', badge: '治疗' })
 });

 // Monster family classification for the first batch of 4 ordinary families + 1 giant guardian.
 const FAMILY_MAP = Object.freeze({
  ladybug: 'beetle', beetle: 'beetle', scarab: 'beetle', helBeetle: 'beetle', guardianGarden: 'beetle',
  bee: 'wasp', wasp: 'wasp', dragonfly: 'wasp', helWasp: 'wasp', mechaWasp: 'wasp', canopyWasp: 'wasp',
  spider: 'predator', mantis: 'predator', windMantis: 'predator', helSpider: 'predator',
  mechaSpider: 'predator', riftStalker: 'predator', guardianJungle: 'predator', canopyWarden: 'predator',
  crab: 'crustacean', tidalCrab: 'crustacean', guardianOcean: 'crustacean', tideWarden: 'colossus'
 });

 function relativeThreat({ ehp, dps, refEhp, refDps }) {
  if (![ehp, dps, refEhp, refDps].every(Number.isFinite)) {
   throw new RangeError('Finite threat parameters required');
  }
  const ehpRatio = Math.max(THREAT_FLOOR, ehp / Math.max(THREAT_FLOOR, refEhp));
  const dpsRatio = Math.max(THREAT_FLOOR, dps / Math.max(THREAT_FLOOR, refDps));
  return Math.sqrt(ehpRatio * dpsRatio);
 }

 function bodyRadius({ r0, L0 = 1, L = 1, tier = 'ordinary', Q = 1 }) {
  const cfg = TIER_SCALE[tier] || TIER_SCALE.ordinary;
  if (!Number.isFinite(r0) || r0 <= 0) throw new RangeError('r0 must be finite and > 0');
  if (!Number.isFinite(L0) || L0 < 1) throw new RangeError('L0 must be finite and >= 1');
  if (!Number.isFinite(L) || L < 1) throw new RangeError('L must be finite and >= 1');
  if (!Number.isFinite(Q) || Q <= 0) throw new RangeError('Q must be finite and > 0');
  const raw = cfg.st * Math.pow(L / L0, LEVEL_EXP) * Math.pow(Math.max(THREAT_FLOOR, Q), THREAT_EXP);
  return r0 * clamp(raw, cfg.min, cfg.max);
 }

 // Multi-chunk spatial coverage for giant units spanning 1024-unit chunk seams.
 function multiChunkKeys(x, y, radius, chunkSize = 1024, dims = null) {
  if (![x, y, radius, chunkSize].every(Number.isFinite) || radius < 0 || chunkSize <= 0) {
   throw new RangeError('Invalid spatial parameters');
  }
  const minX = Math.floor((x - radius) / chunkSize);
  const maxX = Math.floor((x + radius) / chunkSize);
  const minY = Math.floor((y - radius) / chunkSize);
  const maxY = Math.floor((y + radius) / chunkSize);
  const maxIx = dims ? Math.ceil(dims.width / chunkSize) - 1 : Infinity;
  const maxIy = dims ? Math.ceil(dims.height / chunkSize) - 1 : Infinity;
  const keys = [];
  for (let iy = Math.max(0, minY); iy <= Math.min(maxIy, maxY); iy++) {
   for (let ix = Math.max(0, minX); ix <= Math.min(maxIx, maxX); ix++) {
    keys.push({ ix, iy, id: ix + ',' + iy });
   }
  }
  return keys;
 }

 // The camera can ease anywhere in this interval without losing the encounter bounds.
 function frameAxis(player, near, far, screenSpan, inset, scale, worldSpan) {
  const view = screenSpan / scale;
  const worldMin = Number.isFinite(worldSpan) ? 0 : -Infinity;
  const worldMax = Math.max(0, worldSpan - view);
  const min = clamp(far - view + inset / scale, worldMin, worldMax);
  const max = Math.max(min, clamp(near - inset / scale, worldMin, worldMax));
  return { offset: clamp(player - view / 2, min, max), min, max };
 }

 function bossCameraFrame(baseZoom, player, boss, viewport) {
  if (!boss || boss.dead) return null;
  const distance = Math.hypot(boss.x - player.x, boss.y - player.y);
  const engageRange = Math.max(920, boss.r * 9.5);
  if (distance >= engageRange) return null;
  const { width = 960, height = 640, projection = 1, worldWidth = Infinity, worldHeight = Infinity } = viewport;
  const playerMargin = Math.max(110, (player.r || 24) * 1.65);
  let left = player.x - playerMargin, right = player.x + playerMargin;
  let top = player.y - playerMargin, bottom = player.y + playerMargin;
  const include = (x, y, rx, ry = rx) => {
   left = Math.min(left, x - rx);
   right = Math.max(right, x + rx);
   top = Math.min(top, y - ry);
   bottom = Math.max(bottom, y + ry);
  };
  include(boss.x, boss.y, boss.r * COLOSSUS_ART_SCALE + 24);
  if (boss.encounter?.phase === 2) {
   for (const node of boss.encounter.nodes || []) include(node.x, node.y, 45);
  }
  if (boss.arcCast) {
   const cast = boss.arcCast;
   include(cast.x, cast.y, (cast.width || cast.r) + 34, cast.r + 34);
  }

  const fullRange = Math.max(520, boss.r * 4.5);
  const blend = clamp((engageRange - distance) / (engageRange - fullRange), 0, 1);
  const blendBound = (edge, anchor, limit) => {
   const adjusted = anchor + (edge - anchor) * blend;
   return Number.isFinite(limit) ? clamp(adjusted, 0, limit) : adjusted;
  };
  left = blendBound(left, player.x - playerMargin, worldWidth);
  right = blendBound(right, player.x + playerMargin, worldWidth);
  top = blendBound(top, player.y - playerMargin, worldHeight);
  bottom = blendBound(bottom, player.y + playerMargin, worldHeight);

  const insetX = Math.min(16, width * .06);
  const insetY = Math.min(68, height * .12);
  const zoom = Math.min(baseZoom,
   (width - 2 * insetX) / Math.max(1, right - left),
   (height - 2 * insetY) / Math.max(1, (bottom - top) * projection));
  const x = frameAxis(player.x, left, right, width, insetX, zoom, worldWidth);
  const y = frameAxis(player.y, top, bottom, height, insetY, zoom * projection, worldHeight);
  return { zoom, x: x.offset, y: y.offset, minX: x.min, maxX: x.max, minY: y.min, maxY: y.max };
 }

 function bossCameraZoom(baseZoom, player, boss, viewport) {
  return bossCameraFrame(baseZoom, player, boss, viewport)?.zoom ?? baseZoom;
 }

 function createHitFeedback(kind, x, y, value = '', opts = {}) {
  const profile = Object.hasOwn(HIT_PROFILES, kind) ? HIT_PROFILES[kind] : HIT_PROFILES.light;
  const reduced = !!opts.reduced;
  const shake = reduced ? 0 : Math.min(MAX_SHAKE_CSS_PX, profile.shake);
  return {
   kind,
   x,
   y,
   value: String(value ?? ''),
   start: Number.isFinite(opts.time) ? opts.time : 0,
   duration: profile.duration,
   shake,
   color: opts.color || profile.color,
   badge: opts.badge ?? profile.badge,
   ringScale: profile.ringScale,
   particles: reduced ? 0 : profile.particles,
   reduced
  };
 }

 function drawHitFeedback(c, fx, time, { low = false, reduced = false } = {}) {
  const age = time - fx.start;
  if (age < 0 || age >= fx.duration) return false;
  const q = age / fx.duration;
  const alpha = clamp(1 - q, 0, 1);
  const isReduced = reduced || fx.reduced;
  c.save();
  c.translate(fx.x, fx.y);
  const opacity = c.globalAlpha;
  c.globalAlpha = opacity * (isReduced ? 0.92 : alpha);
  c.setLineDash([]);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const r = (18 + (isReduced ? 8 : q * 28)) * fx.ringScale;
  c.strokeStyle = fx.color;
  c.lineWidth = fx.kind === 'break' || fx.kind === 'interrupt' ? 3.2 : fx.kind === 'heavy' || fx.kind === 'crit' ? 2.6 : 1.7;
  c.beginPath();
  if (fx.kind === 'break') {
   // A split diamond reads as a cracked shield even without its caption.
   c.moveTo(r * .20, -r * .80);
   c.lineTo(r, 0);
   c.lineTo(r * .20, r * .80);
   c.moveTo(-r * .20, r * .80);
   c.lineTo(-r, 0);
   c.lineTo(-r * .20, -r * .80);
  } else if (fx.kind === 'interrupt') {
   c.moveTo(r * .36, -r);
   c.lineTo(-r * .43, -r * .08);
   c.lineTo(r * .36, -r * .08);
   c.lineTo(-r * .30, r);
  } else {
   c.arc(0, 0, r, 0, TAU);
  }
  c.stroke();
  if (!low && !isReduced && (fx.kind === 'heavy' || fx.kind === 'crit' || fx.kind === 'break')) {
   c.beginPath();
   for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6 + q * 0.4;
    c.moveTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72);
    c.lineTo(Math.cos(a) * r * 1.18, Math.sin(a) * r * 1.18);
   }
   c.stroke();
  }
  if (fx.badge) {
   c.globalAlpha = opacity * (isReduced ? .96 : clamp(1.15 - q, 0, 1));
   c.font = '700 12px system-ui';
   c.textAlign = 'center';
   c.lineWidth = 3.5;
   c.strokeStyle = '#132420';
   c.fillStyle = fx.color;
   c.strokeText(fx.badge, 0, -r - 6);
   c.fillText(fx.badge, 0, -r - 6);
  }
  c.restore();
  return true;
 }

 function fillEllipse(c, x, y, rx, ry, fill, angle = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, angle, 0, TAU);
  c.fillStyle = fill;
  c.fill();
 }

 // Core and crown share the player collider; the orbit filaments follow live petals.
 function drawPlayerModel(c, state) {
  const {
   x = 0, y = 0, r = 24, time = 0, reduced = false, low = false, mode = 'normal',
   deck = 0, vx = 0, vy = 0, hurt = false, dashing = false, dead = false,
   armorLayers = 0, hpRatio = 1, equipped = [], showDeckBadge = true
  } = state;
  const speed = Math.hypot(vx, vy);
  const fastMove = speed > 180;
  const isDeckB = deck === 1;
  const deckAccent = deck===2?'#e2adf6':isDeckB ? '#7ee4ef' : '#f7d683';
  const deckStroke = deck===2?'#74477f':isDeckB ? '#266877' : '#7b6136';

  c.save();
  c.translate(x, y);
  c.setLineDash([]);
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // Orbit connection filaments from core to active petals (visual clarity of petal-core link).
  if (equipped && equipped.length && !dead) {
   let linked = false;
   for (const e of equipped) {
    if (e.cd > 0) continue;
    const dx = e.x - x, dy = e.y - y;
    const distance = Math.hypot(dx, dy);
    if (!Number.isFinite(distance) || distance <= r) continue;
    if (!linked) {
     c.beginPath();
     linked = true;
    }
    c.moveTo(dx * r / distance, dy * r / distance);
    c.lineTo(dx, dy);
   }
   if (linked) {
    c.strokeStyle = deckAccent + (mode === 'attack' ? '60' : '40');
    c.lineWidth = isDeckB ? 1.4 : 1.7;
    if (isDeckB) c.setLineDash([5, 5]);
    c.stroke();
    if (isDeckB) c.setLineDash([]);
   }
  }

  // Ground contact shadow
  c.fillStyle = '#0e242038';
  c.beginPath();
  c.ellipse(2, r * 0.34, r * 1.12, r * 0.68, 0, 0, TAU);
  c.fill();

  // Deck A/B inner orbit ring signifier
  if (!dead) {
   c.strokeStyle = deckAccent + '96';
   c.lineWidth = isDeckB ? 2.2 : 1.8;
   if (isDeckB) c.setLineDash([7, 5]);
   c.beginPath();
   c.arc(0, 0, r + (mode === 'attack' ? 9 : mode === 'defend' ? 4 : 6), 0, TAU);
   c.stroke();
   c.setLineDash([]);
  }

  // Dash motion streaks or fast-move wake
  if (!dead && dashing) {
   c.strokeStyle = '#fbecfc';
   c.lineWidth = 2.8;
   c.beginPath();
   for (const side of [-1, 1]) {
    c.moveTo(side * r * 1.36, -r * .29);
    c.quadraticCurveTo(side * r * 1.48, 0, side * r * 1.36, r * .29);
   }
   c.stroke();
  }
  if ((dashing || fastMove) && !low && !reduced && !dead) {
   const ang = Math.atan2(vy, vx);
   c.save();
   c.rotate(ang + Math.PI);
   c.strokeStyle = dashing ? '#e7d2ffbb' : deckAccent + '66';
   c.lineWidth = dashing ? 3 : 2;
   c.beginPath();
   for (const off of [-0.45, 0, 0.45]) {
    c.moveTo(r * 0.85, off * r);
    c.lineTo(r * (dashing ? 1.88 : 1.46), off * r * 1.15);
   }
   c.stroke();
   c.restore();
  }

  // Defend crystalline hex shield
  if (mode === 'defend' && !dead) {
   c.save();
   c.strokeStyle = '#9fe9f0';
   c.fillStyle = '#8adcf024';
   c.lineWidth = 2.4;
   c.beginPath();
   for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6 - Math.PI / 2;
    const px = Math.cos(a) * (r + 13), py = Math.sin(a) * (r + 13);
    i ? c.lineTo(px, py) : c.moveTo(px, py);
   }
   c.closePath();
   c.fill();
   c.stroke();
   c.restore();
  }

  // Root armor ring
  if (armorLayers > 0 && !dead) {
   c.strokeStyle = '#a6efde';
   c.lineWidth = 2 + Math.min(armorLayers, 5) * 0.45;
   c.beginPath();
   c.arc(0, 0, r + 17, 0, TAU);
   c.stroke();
  }

  // A rounded collar bounds the six crown petals and the inset botanical core.
  const edge = dead ? '#414d43' : hurt ? '#ff9f81' : deckStroke;
  if(dead||!globalThis.PetalTide?.crown(c,r,reduced?0:time,mode,isDeckB)){
  fillEllipse(c, 0, 0, r, r, edge);
  const rotation = reduced || dead ? 0 : time * .32;
  const crownDist = r * (mode === 'attack' ? .72 : mode === 'defend' ? .67 : .70);
  const petalLength = r * .26;
  const petalWidth = r * (mode === 'attack' ? .23 : .29);
  for (let group = 0; group < 2; group++) {
   c.fillStyle = dead ? (group ? '#86917a' : '#6b776a')
    : isDeckB ? (group ? '#c5f5f5' : '#96dde6') : (group ? '#fbe6b2' : '#f2cf84');
   c.beginPath();
   for (let i = group; i < 6; i += 2) {
    const angle = rotation + i * TAU / 6;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const px = sin * crownDist, py = -cos * crownDist;
    c.moveTo(px + cos * petalWidth, py + sin * petalWidth);
    c.ellipse(px, py, petalWidth, petalLength, angle, 0, TAU);
   }
   c.fill();
  }
  }
  fillEllipse(c, 0, 0, r * .66, r * .65, edge);
  fillEllipse(c, 0, -r * .025, r * .59, r * .58, dead ? '#bbc0a0' : hurt ? '#fff8e2' : isDeckB ? '#d9f7f6' : '#f7d88e');
  if (!low && !dead) fillEllipse(c, -r * .21, -r * .39, r * .23, r * .075, '#fffdf586', -.4);

  // Deck A has a round pollen mark and deck B has a cut prism.
  c.fillStyle = isDeckB ? '#429eb0' : '#c99346';
  if (isDeckB && !dead) {
   c.beginPath();
   c.moveTo(0, -r * .47);
   c.lineTo(r * .12, -r * .34);
   c.lineTo(0, -r * .21);
   c.lineTo(-r * .12, -r * .34);
   c.closePath();
   c.fill();
  } else if (!dead) {
   c.beginPath();
   c.arc(0, -r * .34, r * .10, 0, TAU);
   c.fill();
  }

  // Expressive eyes tracking velocity
  const lx = clamp(vx / 220, -1, 1) * r * 0.1;
  const ly = clamp(vy / 220, -1, 1) * r * 0.06;
  for (const side of [-1, 1]) {
   c.fillStyle = '#2c3d35';
   c.beginPath();
   if (dead) {
    c.strokeStyle = '#2c3d35';
    c.lineWidth = 2;
    c.moveTo((side * .26 - .11) * r, -.19 * r);
    c.lineTo((side * .26 + .11) * r, .03 * r);
    c.moveTo((side * .26 + .11) * r, -.19 * r);
    c.lineTo((side * .26 - .11) * r, .03 * r);
    c.stroke();
   } else {
    const blink = !reduced && !hurt && time % 5.2 > 5.04;
    c.ellipse(side * r * .27 + lx, -r * .07 + ly, r * .095, blink ? r * .025 : r * .12, side * (mode === 'attack' ? -.24 : .06), 0, TAU);
    c.fill();
   }
  }
  c.strokeStyle = dead ? '#50624c' : '#806046';
  c.lineWidth = Math.max(1.3, r * .065);
  c.beginPath();
  c.moveTo(-r * .17, r * .20);
  c.quadraticCurveTo(0, r * (hurt || dead ? .07 : .37), r * .17, r * .20);
  c.stroke();

  // Deck A/B compact crest badge below player
  if (showDeckBadge && !dead) {
   c.fillStyle = '#152c2be0';
   c.strokeStyle = deckAccent;
   c.lineWidth = 1.4;
   c.beginPath();
   c.roundRect(-11, r + 6, 22, 14, 4);
   c.fill();
   c.stroke();
   c.fillStyle = deckAccent;
   c.font = '700 10px system-ui';
   c.textAlign = 'center';
   c.fillText(deck===2?'C':isDeckB ? 'B' : 'A', 0, r + 16.5);
  }

  // Health bar above player
  const pct = clamp(hpRatio, 0, 1);
  c.fillStyle = '#0d2826aa';
  c.fillRect(-28, -r - 22, 56, 6);
  c.fillStyle = pct > 0.38 ? '#8fe1a0' : '#f1a08e';
  c.fillRect(-28, -r - 22, 56 * pct, 6);
  c.restore();
 }

 const TIDE_MATERIAL = Object.freeze({
  intact: { shell: '#357983', plate: '#5ba8a6', edge: '#163840', ridge: '#b3e1c0', claw: '#64aaa0' },
  guarded: { shell: '#245477', plate: '#609cb6', edge: '#163445', ridge: '#c2f5ed', claw: '#78bdce' },
  exposed: { shell: '#234653', plate: '#427d88', edge: '#142f3d', ridge: '#91e4d9', claw: '#56a7ab' },
  shed: { shell: '#60495e', plate: '#a26972', edge: '#36283b', ridge: '#ffc488', claw: '#cf8575' }
 });

 function shellLimbs(c, r, step, lift, edge, shell, claw) {
  // Six tapered walking legs share two strokes; the claws sit in a forward arc.
  c.beginPath();
  for (const side of [-1, 1]) {
   for (let joint = 0; joint < 3; joint++) {
    const wave = step * (joint % 2 ? -1 : 1) * .048;
    c.moveTo(side * r * .49, r * (joint * .19 - .1));
    c.quadraticCurveTo(side * r * .85, r * (joint * .17 - .02), side * r * (1.10 - joint * .075), r * (.13 + joint * .22 + wave));
   }
  }
  c.strokeStyle = edge;
  c.lineWidth = r * .126;
  c.stroke();
  c.strokeStyle = shell;
  c.lineWidth = r * .076;
  c.stroke();

  c.beginPath();
  for (const side of [-1, 1]) {
   c.moveTo(side * r * .53, -r * .14);
   c.quadraticCurveTo(side * r * .92, -r * .16, side * r * .87, r * (-.43 + lift));
  }
  c.strokeStyle = edge;
  c.lineWidth = r * .21;
  c.stroke();
  c.strokeStyle = shell;
  c.lineWidth = r * .13;
  c.stroke();

  c.fillStyle = claw;
  c.strokeStyle = edge;
  c.lineWidth = Math.max(1.4, r * .034);
  c.beginPath();
  for (const side of [-1, 1]) {
   c.moveTo(side * r * .76, r * (-.37 + lift));
   c.quadraticCurveTo(side * r * .70, r * (-.57 + lift), side * r * .83, r * (-.72 + lift));
   c.lineTo(side * r * .87, r * (-.53 + lift));
   c.quadraticCurveTo(side * r * .96, r * (-.54 + lift), side * r * .94, r * (-.67 + lift));
   c.quadraticCurveTo(side * r * 1.025, r * (-.58 + lift), side * r * 1.055, r * (-.43 + lift));
   c.quadraticCurveTo(side * r * 1.03, r * (-.30 + lift), side * r * .76, r * (-.37 + lift));
   c.closePath();
  }
  c.fill();
  c.stroke();
 }

 function tidalCarapace(c, x, y, form, m, time, low) {
  const palette = TIDE_MATERIAL[form];
  const bare = form === 'exposed' || form === 'shed';
  const seam = form === 'shed' ? .39 : bare ? .3 : .06;
  const announcing = (m.encounter?.transitionUntil ?? m.encounter?.announceUntil) > time;
  fillEllipse(c, 0, y * .25, x * .78, y * .66, palette.edge);

  c.beginPath();
  for (const side of [-1, 1]) {
   c.moveTo(side * x * .89, y * .2);
   c.bezierCurveTo(side * x * .95, -y * .26, side * x * .63, -y * .81, side * x * .30, -y * .87);
   c.quadraticCurveTo(side * x * .12, -y * .75, side * x * seam, -y * .59);
   c.lineTo(side * x * (seam - .03), -y * .12);
   c.lineTo(side * x * (seam + .15), y * .21);
   c.lineTo(side * x * (seam + .04), y * .54);
   c.quadraticCurveTo(side * x * .68, y * .61, side * x * .89, y * .2);
   c.closePath();
  }
  const plating = low ? null : c.createRadialGradient(-x * .40, -y * .48, 0, 0, 0, Math.max(x, y));
  if (plating) {
   plating.addColorStop(0, palette.ridge);
   plating.addColorStop(.43, palette.plate);
   plating.addColorStop(1, palette.shell);
  }
  c.fillStyle = plating || palette.plate;
  c.strokeStyle = palette.edge;
  c.lineWidth = Math.max(1.5, x * .038);
  c.fill();
  c.stroke();

  // Curved ribs make the shell read separately from teeth and legs.
  c.strokeStyle = palette.ridge;
  c.lineWidth = Math.max(1.3, x * (announcing ? .045 : .022));
  c.beginPath();
  for (const side of [-1, 1]) {
   c.moveTo(side * x * .50, -y * .49);
   c.quadraticCurveTo(side * x * .71, -y * .23, side * x * .76, y * .09);
   if (!low) {
    c.moveTo(side * x * .42, -y * .60);
    c.quadraticCurveTo(side * x * .65, -y * .27, side * x * .66, y * .11);
    c.moveTo(side * x * .52, y * .34);
    c.quadraticCurveTo(side * x * .67, y * .38, side * x * .77, y * .24);
   }
  }
  c.stroke();

  if (form === 'guarded') {
   c.fillStyle = '#2b6380';
   c.strokeStyle = '#cff6f2';
   c.lineWidth = Math.max(1.8, x * .035);
   c.beginPath();
   c.moveTo(-x * .32, -y * .30);
   c.quadraticCurveTo(0, -y * .44, x * .32, -y * .30);
   c.lineTo(x * .26, y * .21);
   c.lineTo(0, y * .45);
   c.lineTo(-x * .26, y * .21);
   c.closePath();
   c.fill();
   c.stroke();
   c.beginPath();
   c.moveTo(-x * .13, 0);
   c.lineTo(x * .13, 0);
   c.stroke();
  } else if (bare) {
   c.fillStyle = form === 'shed' ? '#ffa87c' : '#a7f1dd';
   c.beginPath();
   c.moveTo(0, -y * .42);
   c.lineTo(x * seam * .78, -y * .05);
   c.lineTo(x * .16, y * .13);
   c.lineTo(0, y * (form === 'shed' ? .62 : .42));
   c.lineTo(-x * seam * .84, y * .15);
   c.lineTo(-x * .17, -y * .05);
   c.closePath();
   c.fill();
   fillEllipse(c, 0, 0, x * .085, y * .20, '#fff3bc');
  }
 }

 function insectLegs(c, shape, r, family, spider, step) {
  const beetle = family === 'beetle';
  const pairs = spider ? 4 : 3;
  c.beginPath();
  for (let k = 0; k < pairs; k++) {
   const y = (k - (pairs - 1) / 2) * r * (spider ? .25 : .31);
   const wave = step * (k % 2 ? 1 : -1) * r * .055;
   for (const side of [-1, 1]) {
    const reach = r * (beetle ? .96 : 1.06 - Math.abs(k - 1.5) * .06);
    c.moveTo(side * shape.rx * .58, y);
    c.lineTo(side * reach * .91, y - r * .11 + wave);
    c.lineTo(side * reach, y + r * .11 + wave);
   }
  }
  c.strokeStyle = beetle ? '#422d33' : '#42343d';
  c.lineWidth = Math.max(1.9, r * .09);
  c.stroke();
 }

 // Family art is drawn in the same local orientation as the collision ellipse.
 function drawFamilyCreature(c, m, shape, time, reduced, low) {
  if (!Object.hasOwn(FAMILY_MAP, m.t)) return false;
  const family = FAMILY_MAP[m.t], r = m.r;
  const { rx, ry } = shape;
  const stunned = m.stunUntil > time;
  const windup = m.windup > 0 || m.arcCast?.impact > time;
  const step = reduced || stunned ? 0 : Math.sin(time * (3.2 + (m.speed || 60) * .02) + (m.id || 0) * .73);
  const spider = m.t.toLowerCase().includes('spider') || m.t === 'riftStalker';
  const giant = family === 'colossus';
  const elite = m.tier > 0 && !giant;
  const encounter = m.encounter;
  const armor = encounter?.phase === 3 ? 'shed' : encounter?.phase === 2
   ? (encounter.openUntil > time || encounter.index === 0 ? 'exposed' : 'guarded') : 'intact';
  const palette = TIDE_MATERIAL[armor];
  const base = giant ? palette.shell : family === 'beetle' ? (m.t === 'scarab' ? '#68a38b' : '#d86b5e')
   : family === 'wasp' ? '#e9b85b' : spider ? '#8d668d' : family === 'predator' ? '#7eb378' : '#e18a79';

  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.setLineDash([]);

  if (giant || family === 'crustacean') {
   shellLimbs(c, r, step, (windup ? -.07 : 0) + step * .023,
    giant ? palette.edge : '#573440', giant ? palette.shell : '#af5a54', giant ? palette.claw : '#f6a18b');
  } else if (family === 'wasp') {
   for (const side of [-1, 1]) {
    c.strokeStyle = '#bfdec9';
    c.lineWidth = Math.max(1.1, r * .048);
    fillEllipse(c, side * r * .59, -r * .30, r * .24, r * .53,
     '#effff1a8', side * (.54 + step * .15));
    c.stroke();
    if (!low) {
     c.strokeStyle = '#f6fff4bb';
     c.beginPath();
     c.moveTo(side * r * .37, -r * .07);
     c.quadraticCurveTo(side * r * .62, -r * .26, side * r * .73, -r * .63);
     c.stroke();
    }
   }
   c.fillStyle = windup ? '#ffc179' : '#4d382e';
   c.beginPath();
   c.moveTo(-r * .20, ry * .83);
   c.quadraticCurveTo(-r * .10, r * .79, 0, r * (windup ? 1.14 : .96));
   c.quadraticCurveTo(r * .12, r * .79, r * .20, ry * .83);
   c.closePath();
   c.fill();
  } else {
   insectLegs(c, shape, r, family, spider, step);
  }

  // The fill and the collision debug layer use the same unscaled radii.
  fillEllipse(c, 0, 0, rx, ry, base);
  c.strokeStyle = stunned ? '#ffedaa' : elite ? '#f7df9a' : giant ? palette.edge : '#28383a';
  c.lineWidth = Math.max(1.3, r * (elite || stunned ? .08 : .055));
  c.stroke();

  c.save();
  c.beginPath();
  c.ellipse(0, 0, rx * .96, ry * .96, 0, 0, TAU);
  c.clip();
  if (giant) {
   tidalCarapace(c, rx, ry, armor, m, time, low);
  } else if (family === 'beetle') {
   fillEllipse(c, 0, -ry * .72, rx * .77, ry * .31, '#483235');
   c.strokeStyle = '#563133';
   c.lineWidth = Math.max(1.5, r * .068);
   c.beginPath();
   c.moveTo(0, -ry * .49);
   c.quadraticCurveTo(rx * .06, ry * .20, 0, ry);
   c.stroke();
   c.fillStyle = '#493138';
   c.beginPath();
   for (const [sx, sy, size] of [[-.44, -.25, .13], [.44, -.25, .13], [-.49, .34, .15], [.49, .34, .15], [-.24, .70, .087], [.24, .70, .087]]) {
    c.moveTo(sx * rx + size * r, sy * ry);
    c.arc(sx * rx, sy * ry, size * r, 0, TAU);
   }
   c.fill();
  } else if (family === 'wasp') {
   c.strokeStyle = '#573d2a';
   c.lineWidth = r * .17;
   c.beginPath();
   for (const y of [-.22, .31, .82]) {
    c.moveTo(-rx, ry * (y - .11));
    c.quadraticCurveTo(0, ry * (y + .16), rx, ry * (y - .11));
   }
   c.stroke();
  } else if (spider) {
   fillEllipse(c, 0, ry * .24, rx * .75, ry * .70, '#684a6a');
   fillEllipse(c, 0, -ry * .51, rx * .62, ry * .40, '#ab7a9c');
   c.fillStyle = '#efac9e';
   c.beginPath();
   c.moveTo(-rx * .24, -ry * .01);
   c.lineTo(rx * .24, -ry * .01);
   c.lineTo(0, ry * .43);
   c.closePath();
   c.fill();
  } else {
   c.strokeStyle = family === 'crustacean' ? '#9b4947' : '#436555';
   c.lineWidth = Math.max(1.4, r * .052);
   c.beginPath();
   c.moveTo(-rx * .84, ry * .22);
   c.quadraticCurveTo(0, ry * .56, rx * .84, ry * .22);
   c.stroke();
  }
  if (!low && !giant) {
   fillEllipse(c, -rx * .30, -ry * .37, rx * .35, ry * .13, '#fff9df64', -.40);
   c.strokeStyle = '#30333c55';
   c.lineWidth = Math.max(1.3, r * .05);
   c.beginPath();
   c.ellipse(0, 0, rx * .88, ry * .87, 0, .10, Math.PI * .90);
   c.stroke();
  }
  c.restore();

  if (giant) {
   const color = windup ? '#ffde95' : palette.ridge;
   for (const side of [-1, 1]) {
    fillEllipse(c, side * rx * .46, -ry * .38, rx * .14, ry * .08, palette.edge, side * -.26);
    fillEllipse(c, side * rx * .46, -ry * .39, rx * .105, ry * .031, color, side * -.26);
   }
  } else {
   const eyeY = -ry * (family === 'beetle' ? .68 : .48);
   const eyeR = clamp(r * .092, 1.55, 4.9);
   for (const side of [-1, 1]) {
    fillEllipse(c, side * rx * .28, eyeY, eyeR * 1.04, eyeR * 1.13, '#fff2d6');
    fillEllipse(c, side * rx * .28, eyeY, eyeR * .61, eyeR * .75, '#263139');
    if (spider) fillEllipse(c, side * rx * .43, eyeY - eyeR * .76, eyeR * .42, eyeR * .50, '#f3dbc9');
   }
  }
  if (elite || windup) {
   c.strokeStyle = windup ? '#ffdf8d' : '#f2d38d';
   c.lineWidth = Math.max(1.5, r * .028);
   c.beginPath();
   c.moveTo(-rx * .31, -ry * .84);
   c.lineTo(-rx * .21, -ry * 1.10);
   c.lineTo(0, -ry * (windup ? 1.20 : .97));
   c.lineTo(rx * .21, -ry * 1.10);
   c.lineTo(rx * .31, -ry * .84);
   c.stroke();
  }
  if (m.hit > 0) fillEllipse(c, 0, 0, rx, ry, '#fff5d860');
  c.restore();
  return true;
 }

 // Collision & multi-chunk debug overlay separating hittable body from decorative aura.
 function drawCollisionDebug(c, m, collider, chunkSize = 1024) {
  c.save();
  c.setLineDash([]);
  // Hittable body ellipse
  c.save();
  c.translate(m.x, m.y);
  c.rotate(collider.angle || 0);
  c.strokeStyle = '#7bf5d8';
  c.lineWidth = 2;
  c.setLineDash([6, 4]);
  c.beginPath();
  c.ellipse(0, 0, collider.rx, collider.ry, 0, 0, TAU);
  c.stroke();
  c.setLineDash([]);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(0, -collider.ry);
  c.strokeStyle = '#ffe19e';
  c.stroke();
  // Decorative aura boundary (non-hittable)
  if (m.colossus || FAMILY_MAP[m.t] === 'colossus') {
   c.strokeStyle = '#ffbf7a88';
   c.lineWidth = 1.4;
   c.beginPath();
   c.arc(0, 0, m.r * COLOSSUS_ART_SCALE, 0, TAU);
   c.stroke();
  }
  c.restore();
  // Multi-chunk footprint for giant units
  if (m.r >= 60) {
   const chunks = multiChunkKeys(m.x, m.y, m.r, chunkSize);
   c.strokeStyle = '#ffe58855';
   c.lineWidth = 1.5;
   for (const ch of chunks) {
    c.strokeRect(ch.ix * chunkSize, ch.iy * chunkSize, chunkSize, chunkSize);
   }
  }
  c.restore();
 }

 globalThis.PetalVisuals = Object.freeze({
  TIER_SCALE,
  LEVEL_EXP,
  THREAT_EXP,
  MAX_SHAKE_CSS_PX,
  HIT_PROFILES,
  FAMILY_MAP,
  updateFramePressure,
  relativeThreat,
  bodyRadius,
  multiChunkKeys,
  bossCameraFrame,
  bossCameraZoom,
  createHitFeedback,
  drawHitFeedback,
  drawPlayerModel,
  drawFamilyCreature,
  drawCollisionDebug
 });
})();
