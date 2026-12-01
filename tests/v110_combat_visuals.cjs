const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const math = Object.create(Math);
math.random = () => { throw Error('Presentation must not advance simulation RNG'); };
const scope = vm.createContext({ Math: math, Number, Object, Array, String });
vm.runInContext(fs.readFileSync('site/combat-visuals.js', 'utf8'), scope, { filename: 'site/combat-visuals.js' });
const V = scope.PetalVisuals;

const budget = { pressure: 0, time: 0, slow: 0, quietWindows: 0 };
const frames = (count, elapsed) => {
 for (let i = 0; i < count; i++) V.updateFramePressure(budget, elapsed);
 return budget.pressure;
};
assert.equal(frames(30, 1000 / 30 + 1e-7), 1, 'a sustained slow window drops one rendering step');
assert.equal(frames(135, 1000 / 30 + 1e-7), 4, 'slow frames cannot drop past the DPR floor');
assert.equal(V.updateFramePressure(budget, 5000), 4, 'background gaps do not count as render pressure');
assert.equal(frames(240, 1000 / 60 + 1e-7), 4, 'brief recovery does not cause oscillation');
assert.equal(frames(60, 1000 / 60 + 1e-7), 3, 'sustained recovery restores one rendering step');

// 1. Exact reference calibration: L=L0, Q=1 => r = r0 * clamp(s_t, a_t, b_t)
assert.equal(V.bodyRadius({ r0: 33, L0: 20, L: 20, tier: 'ordinary', Q: 1 }), 33);
assert.ok(Math.abs(V.bodyRadius({ r0: 33, L0: 20, L: 20, tier: 'elite', Q: 1 }) - 33 * 1.22) < 1e-9);
assert.ok(Math.abs(V.bodyRadius({ r0: 33, L0: 20, L: 20, tier: 'guardian', Q: 1 }) - 33 * 1.75) < 1e-9);
assert.ok(Math.abs(V.bodyRadius({ r0: 33, L0: 20, L: 20, tier: 'colossus', Q: 1 }) - 33 * 2.90) < 1e-9);

// 2. Monotonicity scan in L and Q across all tiers (strictly increasing in unclamped region, non-decreasing in clamped)
for (const [tier, cfg] of Object.entries(V.TIER_SCALE)) {
 let prev = 0;
 for (const L of [1, 5, 15, 30, 60, 120, 400, 760, 999]) {
  const r = V.bodyRadius({ r0: 25, L0: 20, L, tier, Q: 1 });
  assert.ok(r >= prev - 1e-12, `L monotonicity failed for ${tier} at L=${L}`);
  assert.ok(r >= 25 * cfg.min - 1e-12 && r <= 25 * cfg.max + 1e-12);
  prev = r;
 }
 prev = 0;
 for (const Q of [0.1, 0.5, 1.0, 1.5, 2.5, 5.0, 20.0]) {
  const r = V.bodyRadius({ r0: 25, L0: 20, L: 20, tier, Q });
  assert.ok(r >= prev - 1e-12, `Q monotonicity failed for ${tier} at Q=${Q}`);
  prev = r;
 }
}

// 3. Giant Guardian prototype diameter ratio: 3.0-3.8x same-family ordinary at reference level & threat
const ordCrab = V.bodyRadius({ r0: 33, L0: 430, L: 430, tier: 'ordinary', Q: 1 });
const colossusQ = V.relativeThreat({ ehp: 126947, dps: 1594, refEhp: 26000, refDps: 450 });
const colossusR = V.bodyRadius({ r0: 33, L0: 430, L: 760, tier: 'colossus', Q: colossusQ });
const diameterRatio = (colossusR * 2) / (ordCrab * 2);
assert.ok(diameterRatio >= 3.0 && diameterRatio <= 3.8, `Colossus diameter ratio ${diameterRatio} outside [3.0, 3.8]`);

// 4. Domain guards: L0 < 1, Q <= 0, NaN, Infinity must throw
for (const bad of [
 { r0: 0, L0: 1, L: 1, Q: 1 },
 { r0: 20, L0: 0, L: 1, Q: 1 },
 { r0: 20, L0: 1, L: 0, Q: 1 },
 { r0: 20, L0: 1, L: 1, Q: 0 },
 { r0: 20, L0: 1, L: 1, Q: -2 },
 { r0: 20, L0: 1, L: NaN, Q: 1 },
 { r0: 20, L0: 1, L: 1, Q: Infinity }
]) {
 assert.throws(() => V.bodyRadius(bad), { name: 'RangeError' });
}

// 5. Multi-chunk spatial coverage when Giant Guardian crosses a 1024-unit seam
const seam2 = V.multiChunkKeys(1024, 500, 118, 1024, { width: 9600, height: 7200 });
assert.equal(seam2.length, 2);
const seam4 = V.multiChunkKeys(1024, 1024, 118, 1024, { width: 9600, height: 7200 });
assert.equal(seam4.length, 4);

// 6. Boss framing fits encounter geometry in portrait and landscape, including at the wall.
function assertOnScreen(frame, viewport, x, y, rx, ry) {
 const right = Math.min(viewport.worldWidth, x + rx);
 const bottom = Math.min(viewport.worldHeight, y + ry);
 for (const cameraX of [frame.minX, frame.x, frame.maxX]) {
  assert.ok((Math.max(0, x - rx) - cameraX) * frame.zoom >= -1e-8);
  assert.ok((right - cameraX) * frame.zoom <= viewport.width + 1e-8);
 }
 for (const cameraY of [frame.minY, frame.y, frame.maxY]) {
  assert.ok((Math.max(0, y - ry) - cameraY) * frame.zoom * viewport.projection >= -1e-8);
  assert.ok((bottom - cameraY) * frame.zoom * viewport.projection <= viewport.height + 1e-8);
 }
}
for (const [width, height, projection] of [[390, 844, 1], [390, 844, .76], [844, 390, .86], [320, 360, 1]]) {
 const viewport = { width, height, projection, worldWidth: 9600, worldHeight: 7200 };
 for (const [playerX, playerY, dx, dy] of [[1000, 1000, 320, 0], [9310, 106, 160, 130], [106, 6900, 88, 145], [1200, 1200, 0, -475]]) {
  const player = Object.freeze({ x: playerX, y: playerY, r: 24 });
  const boss = Object.freeze({ x: playerX + dx, y: playerY + dy, r: 118, dead: false,
   encounter: Object.freeze({ phase: 2, nodes: Object.freeze([-175, 175].map(offset => Object.freeze({ x: playerX + dx + offset, y: playerY + dy + 115 }))) }),
   arcCast: Object.freeze({ x: playerX, y: playerY, width: 282, r: 88 })
  });
  const frame = V.bossCameraFrame(.75, player, boss, viewport);
  assert.ok(frame.zoom > 0 && frame.zoom <= .75);
  assert.equal(V.bossCameraZoom(.75, player, boss, viewport), frame.zoom);
  assert.ok(frame.x >= 0 && frame.y >= 0);
  assert.ok(frame.x + width / frame.zoom <= viewport.worldWidth + 1e-8);
  assert.ok(frame.y + height / (frame.zoom * projection) <= viewport.worldHeight + 1e-8);
  assertOnScreen(frame, viewport, player.x, player.y, 95, 95);
  assertOnScreen(frame, viewport, boss.x, boss.y, 1.25*boss.r, 1.25*boss.r);
  assertOnScreen(frame, viewport, player.x, player.y, 282, 88);
  for (const node of boss.encounter.nodes) assertOnScreen(frame, viewport, node.x, node.y, 37, 37);
 }
}
const viewport = { width: 390, height: 844 };
assert.equal(V.bossCameraFrame(.75, { x: 0, y: 0 }, { x: 20, y: 0, r: 118, dead: true }, viewport), null);
assert.equal(V.bossCameraZoom(.75, { x: 0, y: 0 }, { x: 1200, y: 0, r: 118 }, viewport), .75);

// 7. Hit feedback profiles: light 70-120ms, heavy 120-180ms, shake <= 6px, reduced motion shake === 0
assert.ok(V.HIT_PROFILES.light.duration >= 0.07 && V.HIT_PROFILES.light.duration <= 0.12);
assert.ok(V.HIT_PROFILES.heavy.duration >= 0.12 && V.HIT_PROFILES.heavy.duration <= 0.18);
for (const kind of Object.keys(V.HIT_PROFILES)) {
 const fx = V.createHitFeedback(kind, 100, 100, '42', { time: 1.0, reduced: false });
 assert.ok(fx.shake <= 6, `Shake ${fx.shake} exceeds 6 CSS px for ${kind}`);
 const fxReduced = V.createHitFeedback(kind, 100, 100, '42', { time: 1.0, reduced: true });
 assert.equal(fxReduced.shake, 0, `Reduced motion must have 0 shake for ${kind}`);
}

// 8. Pure rendering smoke test with mock Canvas 2D context (player + 4 families + giant guardian + debug)
function mockCtx() {
 const calls = [];
 const saved = [];
 const style = { globalAlpha: .72, fillStyle: '#3f4c58', strokeStyle: '#798877', lineWidth: 3, dash: [2, 5] };
 const before = structuredClone(style);
 const handler = {
  get(target, prop) {
   if (prop in target) return target[prop];
   if (prop in style) return style[prop];
   return (...args) => {
    assert.ok(args.every(value => typeof value !== 'number' || Number.isFinite(value)));
    calls.push([prop, ...args]);
    if (prop === 'save') saved.push({ ...style });
    if (prop === 'restore') {
     assert.ok(saved.length, 'Unpaired context restore');
     for (const key of Object.keys(style)) delete style[key];
     Object.assign(style, saved.pop());
    }
    if (prop === 'setLineDash') style.dash = Array.from(args[0]);
    if (prop === 'createRadialGradient') return { addColorStop(offset, color) { calls.push(['colorStop', offset, color]); } };
   };
  },
  set(_target, prop, value) { style[prop] = value; return true; }
 };
 return new Proxy({ _calls: calls, check() {
  assert.equal(saved.length, 0);
  assert.deepEqual(style, before);
 } }, handler);
}
const ctx = mockCtx();
V.drawPlayerModel(ctx, { x: 0, y: 0, r: 24, time: 1.2, mode: 'attack', deck: 0, vx: 210, vy: 0, equipped: [{ x: 60, y: 0, cd: 0 }] });
V.drawPlayerModel(ctx, { x: 0, y: 0, r: 24, time: 1.2, mode: 'defend', deck: 1, vx: 0, vy: 0, armorLayers: 3 });
for (const t of ['ladybug', 'bee', 'spider', 'tidalCrab', 'tideWarden']) {
 const r = t === 'tideWarden' ? 118 : 26;
 const drawn = V.drawFamilyCreature(ctx, Object.freeze({ t, r, speed: 90, id: 1, hp: 30, max: 100, tier: 1, windup: 0.4, colossus: t === 'tideWarden' }), Object.freeze({ rx: .84*r, ry: .71*r, angle: .6 }), 2.0, false, false);
 assert.equal(drawn, true, `Expected family renderer for ${t}`);
}
V.drawCollisionDebug(ctx, { x: 1024, y: 1024, r: 118, t: 'tideWarden', colossus: true }, { rx: 104, ry: 84, angle: 0 }, 1024);
assert.ok(ctx._calls.length > 50);
ctx.check();

const mobTrace = (t, opts = {}, low = true, time = 2) => {
 const ctx = mockCtx();
 const r = t === 'tideWarden' ? 118 : 26;
 assert.equal(V.drawFamilyCreature(ctx, Object.freeze({ t, r, hp: 100, max: 100, id: 17, ...opts }), Object.freeze({ rx: .84*r, ry: .71*r, angle: 1 }), time, true, low), true);
 ctx.check();
 return ctx._calls;
};
for (const t of ['ladybug', 'bee', 'spider', 'tidalCrab', 'tideWarden']) {
 const trace = mobTrace(t);
 const r = t === 'tideWarden' ? 118 : 26;
 assert.ok(trace.some(([name, x, y, rx, ry, rotation, start, end]) => name === 'ellipse' && x === 0 && y === 0 && rx === .84*r && ry === .71*r && rotation === 0 && start === 0 && end === 2*Math.PI));
 assert.ok(trace.every(([name]) => name !== 'createRadialGradient'), `${t} low quality created gradient`);
 assert.deepEqual(trace, mobTrace(t, {}, true, 5));
 assert.notDeepEqual(trace, mobTrace(t, { hit: .12 }));
 assert.notDeepEqual(trace, mobTrace(t, { windup: .4 }));
}
const none = mockCtx();
assert.equal(V.drawFamilyCreature(none, { t: 'constructor' }, null, 1, false, false), false);
assert.equal(none._calls.length, 0);

const tideTrace = (phase, changes = {}, time = 2) => mobTrace('tideWarden', { encounter: Object.freeze({ phase, index: 1, ...changes }) }, true, time);
const armored = tideTrace(2);
const exposed = tideTrace(2, { openUntil: 3 });
assert.notDeepEqual(armored, exposed);
assert.deepEqual(armored, tideTrace(2, { openUntil: 2 }));
assert.notDeepEqual(tideTrace(1), armored);
assert.notDeepEqual(tideTrace(3), exposed);
assert.notDeepEqual(tideTrace(1), mobTrace('tideWarden', { encounter: Object.freeze({ phase: 1, index: 1 }), arcCast: Object.freeze({ impact: 4 }) }));

function avatarTrace(changes) {
 const ctx = mockCtx();
 V.drawPlayerModel(ctx, Object.freeze({ x: 100, y: 100, r: 24, time: 2, reduced: true, low: true, ...changes }));
 ctx.check();
 return ctx._calls;
}
const avatar = avatarTrace();
assert.notDeepEqual(avatar, avatarTrace({ dashing: true }));
assert.notDeepEqual(avatar, avatarTrace({ hurt: true }));
assert.notDeepEqual(avatar, avatarTrace({ mode: 'defend' }));
const equipped = Object.freeze([Object.freeze({ x: 150, y: 100, cd: 0 })]);
assert.notDeepEqual(avatar, avatarTrace({ equipped }));
assert.deepEqual(avatar, avatarTrace({ equipped: [{ x: 150, y: 100, cd: 1 }] }));
assert.deepEqual(avatarTrace({ dead: true }), avatarTrace({ dead: true, equipped }));

function feedbackContour(kind) {
 const ctx = mockCtx();
 const fx = Object.freeze(V.createHitFeedback(kind, 20, 30, '42', { time: 1, reduced: true }));
 assert.equal(V.drawHitFeedback(ctx, fx, 1.03, { low: true, reduced: true }), true);
 ctx.check();
 return ctx._calls.filter(([method]) => ['moveTo', 'lineTo', 'arc', 'closePath'].includes(method)).map(call => call[0]);
}
assert.notDeepEqual(feedbackContour('break'), feedbackContour('interrupt'), 'Break and interrupt contours must differ without color or text');

console.log(`V1.1.0 Combat Visuals & Body-Size PASS: diameterRatio=${diameterRatio.toFixed(2)}x, 4 families + colossus + player + debug verified`);
