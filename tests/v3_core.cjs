'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const corePath = path.join(__dirname, '..', 'site', 'v3-core.js');
assert.ok(fs.existsSync(corePath), 'site/v3-core.js must exist');
const ctx = { TextEncoder, TextDecoder, Math, Object, Array, Number, String, JSON, Map, Set, Uint8Array, ArrayBuffer, DataView, Date, crypto: require('node:crypto').webcrypto };
vm.runInNewContext(fs.readFileSync(corePath, 'utf8'), ctx, { filename: 'site/v3-core.js' });
const V3 = ctx.PetalV3;
assert.ok(V3, 'PetalV3 global must be exported');

// 1. Petals, Assemble recipes, Oracle deterministic exchange, Pity ramp
assert.ok(Object.keys(V3.petals).length >= 26, 'Should define >= 26 V3 mechanism/magic petals');
assert.ok(V3.assembleRecipes.length >= 10, 'Should define >= 10 cross-species Assemble recipes');
for (const r of V3.assembleRecipes) {
  assert.ok(r.id && r.output && r.inputs.length >= 2, `Recipe ${r.id} must have >=2 inputs and output`);
}
assert.equal(V3.oracleCost(0), 7, 'Common->Unusual deterministic Oracle cost = ceil(6.40625) = 7');
assert.equal(V3.oracleCost(5), 128, 'Mythic->Ultra deterministic Oracle cost = ceil(127.5) = 128');
assert.equal(V3.oracleCost(6), 253, 'Ultra->Super deterministic Oracle cost = ceil(252.5) = 253');
assert.ok(V3.pityChance(0.16, 0) === 0.16, 'Zero failed attempts keeps base chance');
assert.ok(V3.pityChance(0.16, 5) > 0.16 && V3.pityChance(0.16, 500) <= 1, 'Pity ramps up and caps at 1');

// 2. Orthogonal 6-axis speed decoupling + Ring multiplicative reload
const speed = V3.computeSpeedAxes({
  baseMove: 252, windScales: 3, feathers: 1, soil: 0,
  faster: 2, rings: [0.18, 0.18], hasted: false,
});
assert.ok(speed.moveSpeed > 252);
assert.ok(speed.orbitRate > 1);
assert.ok(Math.abs(speed.reloadFactor - (0.82 * 0.82)) < 1e-9, 'Two 18% Rings multiply to 0.6724');
const hastedSpeed = V3.computeSpeedAxes({
  baseMove: 252, windScales: 3, feathers: 1, soil: 0,
  faster: 2, rings: [0.18, 0.18], hasted: true,
});
assert.ok(hastedSpeed.reloadFactor < speed.reloadFactor, 'Haste further reduces reload factor');
assert.ok(hastedSpeed.reloadFactor >= 0.45, 'Reload factor clamped at >= 0.45 (max 55% reduction)');
assert.equal(speed.moveSpeed, V3.computeSpeedAxes({ baseMove: 252, windScales: 3, feathers: 1, soil: 0, faster: 0, rings: [0.18, 0.18], hasted: false }).moveSpeed, 'Faster orbit must NOT alter movement speed');

// 3. Slot topology: Fission / Mimic / Symmetry
const topo = V3.evaluateTopology([
  { t: 'fission', r: 4 }, { t: 'stinger', r: 5 }, { t: 'mimic', r: 3 },
  { t: 'basic', r: 2 }, { t: 'compass', r: 3 }, { t: 'ring', r: 4 },
  { t: 'basic', r: 2 }, { t: 'yinyang', r: 5 }
]);
assert.equal(topo.splitTargets[1], true, 'Fission splits immediate right slot (index 1)');
assert.equal(topo.mimicMap[2], 1, 'Mimic copies immediate left slot (index 1)');
assert.equal(topo.compassActive, true);
assert.equal(topo.orbitLayers, 2, 'Yin-Yang creates dual orbit layer');

// 4. Mana & 18-spell Spellbook + Elemental reactions + Morph Runes
assert.equal(V3.spells.length, 18, 'Must provide 18 selectable active spells (incl. 3 Ultimates)');
const ults = V3.spells.filter(s => s.ultimate);
assert.equal(ults.length, 3, 'Must provide 3 Ultimate spells');
for (const s of V3.spells) {
  assert.equal(s.runes.length, 3, `Spell ${s.id} must have 3 morph runes`);
  assert.ok(s.mana >= 0 && s.cd > 0);
}
assert.equal(V3.resolveElementalReaction('wet', 'shock').id, 'electroCharge');
assert.equal(V3.resolveElementalReaction('chill', 'heavy').id, 'shatter');
assert.equal(V3.resolveElementalReaction('poison', 'bloom').id, 'contagionBurst');
assert.equal(V3.resolveElementalReaction('burn', 'gale').id, 'wildfire');
assert.equal(V3.resolveElementalReaction('wet', 'wet'), null);

// 5. Magic Claw mana fraction multiplier & Magic Scythe full-mana check
assert.equal(V3.magicClawMultiplier(1.0), 3.4, 'Full mana Magic Claw = 1 + 2.4*1^2 = 3.4x');
assert.equal(V3.magicClawMultiplier(0.0), 1.0, 'Empty mana Magic Claw = 1.0x');
assert.ok(V3.canTriggerMagicScythe(100, 100) && !V3.canTriggerMagicScythe(99, 100));

// 6. 8 Million-HP World Raid Bosses + elastic scaling + 1% / squad loot credit
assert.equal(V3.raidBosses.length, 8, 'Must define 8 World Raid Bosses');
for (const b of V3.raidBosses) {
  assert.ok(b.baseHp >= 1_000_000, `Raid boss ${b.id} must have >= 1,000,000 HP`);
  assert.ok(b.parts.length >= 2, `Raid boss ${b.id} must have >= 2 breakable parts`);
  assert.ok(b.phases.length >= 3, `Raid boss ${b.id} must have >= 3 phases`);
  assert.ok(b.staggerMax > 0);
}
assert.equal(V3.raidScaledHp(1_200_000, 1), 1_200_000);
assert.ok(V3.raidScaledHp(1_200_000, 8) > 1_200_000 && V3.raidScaledHp(1_200_000, 8) < 1_200_000 * 8, 'Elastic scaling is sublinear');
assert.equal(V3.qualifiesForRaidLoot({ totalHp: 1_000_000, dealt: 10_000, squadAvgShare: 0, rank: 10 }), true, 'Exact 1% qualifies');
assert.equal(V3.qualifiesForRaidLoot({ totalHp: 1_000_000, dealt: 9_999, squadAvgShare: 0.009, rank: 10 }), false, 'Under 1% solo fails');
assert.equal(V3.qualifiesForRaidLoot({ totalHp: 1_000_000, dealt: 4_000, squadAvgShare: 0.015, rank: 20, activeSeconds: 20 }), true, 'Squad avg >=1% with active participation qualifies');
assert.equal(V3.qualifiesForRaidLoot({ totalHp: 1_000_000, dealt: 50_000, squadAvgShare: 0.05, rank: 26 }), false, 'Outside top 25 fails');

// 7. 100-Floor Spire, Wave Energy Budget, Crisis Affixes
assert.equal(V3.spire.maxFloors, 100);
assert.equal(V3.spire.checkpointEvery, 10);
assert.ok(V3.dewBlessings.length >= 12);
assert.equal(V3.crisisAffixes.length, 12);
const wave10 = V3.generateWaveBudget(10, 20261227);
assert.ok(wave10.energy > 0 && wave10.spawns.length > 0 && wave10.bossWave === true);
assert.ok(V3.crisisScore(['vengeance', 'mirrorWalls', 'glassCannon']) > 0);
assert.ok(V3.dailySeed('2026-12-27') === V3.dailySeed('2026-12-27') && V3.dailySeed('2026-12-27') !== V3.dailySeed('2026-12-28'));

// 8. PvP Fair Rules: CC Diminishing Returns, Fatigue, Balanced Normalize, Parry
assert.equal(V3.applyCrowdControlDR(2.0, 0), 2.0);
assert.equal(V3.applyCrowdControlDR(2.0, 1), 1.0);
assert.equal(V3.applyCrowdControlDR(2.0, 2), 0.5);
assert.equal(V3.applyCrowdControlDR(2.0, 3), 0.0, '4th CC within 8s is immune');
assert.equal(V3.battleFatigueHealing(100, 60), 100, 'No decay before 90s');
assert.ok(V3.battleFatigueHealing(100, 110) < 100, 'Healing decays after 90s');
assert.equal(V3.normalizePvPLoadout([{ t: 'stinger', r: 9 }])[0].r, 4, 'Balanced duel caps/normalizes rarity to Legendary (4)');
assert.equal(V3.checkPetalParry(80).parried, true, 'First 150ms outward clash parries');
assert.equal(V3.checkPetalParry(220).parried, false);

// 9. Chat smart tags, XSS-safe tokenizer, Public Tag, Tactical Ping Wheel
assert.equal(V3.pingWheel.length, 8);
const tokens = V3.tokenizeChat('看 [[p:prism@7]] 和 [[pos:ocean:1200,3400]] <script>alert(1)</script>');
assert.equal(tokens.some(t => t.type === 'petal' && t.id === 'prism' && t.rank === 7), true);
assert.equal(tokens.some(t => t.type === 'pos' && t.zone === 'ocean' && t.x === 1200 && t.y === 3400), true);
assert.equal(tokens.every(t => t.type !== 'html'), true, 'Never emits raw html tokens');
assert.ok(/^[A-HJ-NP-Z2-9]{4}$/.test(V3.makePublicTagSuffix('0123456789abcdef')));

// 10. Binary WebSocket frame codec roundtrip (24 bytes)
const encoded = V3.encodeWorldFrame({ slot: 7, x: 4321, y: 2987, angle: 1.5, posture: 1, skin: 3, flags: 5 });
assert.equal(encoded.byteLength, 24);
const decoded = V3.decodeWorldFrame(encoded);
assert.equal(decoded.slot, 7);
assert.equal(decoded.x, 4321);
assert.equal(decoded.y, 2987);
assert.equal(decoded.posture, 1);
assert.equal(decoded.skin, 3);
assert.equal(decoded.flags, 5);
assert.ok(Math.abs(decoded.angle - 1.5) < 0.05);

// 11. Spatial Hash Grid O(n) queries
const grid = V3.createSpatialHash(150);
grid.insert({ id: 1, x: 100, y: 100, r: 20 });
grid.insert({ id: 2, x: 140, y: 120, r: 20 });
grid.insert({ id: 3, x: 2000, y: 2000, r: 20 });
const near = grid.query(110, 110, 60);
assert.deepEqual(Array.from(near.map(x => x.id).sort()), [1, 2]);

// 12. Botanical skins & 12 expressions & 6-axis radar
assert.ok(V3.skins.length >= 8);
assert.equal(V3.expressions.length, 12);
assert.equal(V3.radarAxes.length, 6);

console.log('PASS tests/v3_core.cjs — all V3 core assertions passed');
for(let r=0;r<=8;r++){
 const p=r===7?1:.64/2**r;
 assert.equal(V3.oracleCost(r),Math.ceil(5+2.5*(1-p)/p));
 let survival=1,expected=5;
 for(let k=0;survival>1e-15;k++){survival*=1-Math.min(1,p*(1+.08*k));expected+=2.5*survival}
 assert.equal(V3.oracleCost(r,0,true),Math.ceil(expected));
 assert.equal(V3.oracleCost(r,5000,true),5);
}
