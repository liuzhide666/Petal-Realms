const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

const context = vm.createContext({});
for (const name of ['frontier', 'expansion', 'effects', 'route-challenges']) {
 const path = 'site/' + name + '.js';
 if (fs.existsSync(path)) vm.runInContext(fs.readFileSync(path, 'utf8'), context, { filename: path });
}
const routes = context.PetalRouteChallenges;
const expansion = context.PetalExpansion;

test('Pollen route uses the stable camp, fork, ecology and beacon coordinates', () => {
 assert.ok(routes, 'Pollen route rules must be available');
 const plan = routes.garden;
 const pilot = expansion.PILOT_ZONES.garden;
 assert.equal(plan.entry, pilot.safeRoute.waypoints[0]);
 assert.equal(plan.gate, pilot.safeRoute.waypoints.at(-1));
 assert.equal(plan.approach[0], plan.entry);
 assert.equal(plan.approach.at(-1), pilot.ecologyAnchor);
 assert.equal(plan.beacons, pilot.ecologyBeacons);
 assert.equal(new Set(plan.approach.map(p => p.id)).size, plan.approach.length);
 assert.equal(routes.returnPath(plan.approach.length - 1).at(-1).id, plan.entry.id);
});

test('A route run follows one current event and reports the actual branch and committed reward', () => {
 const event = expansion.createEcologyEvent('garden', 42, 14, 20);
 const earlier = {...expansion.createEcologyEvent('garden', 42, 13, 0),status:'expired'};
 const run = routes.begin('explore', 15);
 assert.equal(run.stage, 'outbound');
 assert.equal(routes.bindEvent(run, earlier, 20), false, 'An already-expired event cannot be attached as a new encounter');
 assert.equal(routes.bindEvent(run, event, 20), true);
 run.encounterDamage=123;
 run.looted['leaf@0']=2;
 assert.equal(routes.bindEvent(run, earlier, 21), false);
 assert.equal(routes.settleRun(run, {eventId: earlier.eventId, mode:'combat', grantedXP:999, grantedItem:1}, 30), false);
 assert.equal(routes.settleRun(run, {eventId: event.eventId, mode:'combat', configuredXP:140, grantedXP:0, grantedItem:0, reason:'settled_inventory_full'}, 30), true);
 assert.equal(run.reward.mode, 'combat');
 assert.equal(run.reward.grantedXP, 0);
 assert.equal(run.reward.grantedItem, 0);
 assert.equal(run.reward.configuredXP, 140);
 assert.equal(routes.settleRun(run, {eventId: event.eventId, mode:'combat', grantedXP:999, grantedItem:1}, 31), false);
 assert.equal(routes.finish(run, 42), true);
 assert.equal(run.outcome, 'cleared');
 assert.equal(run.endedAt, 42);
 assert.equal(routes.finish(run, 43), false);
 const review=routes.report(run);
 assert.equal(review.observationSeconds,27);
 assert.equal(review.encounterSeconds,10);
 assert.equal(review.effectiveDps,12.3);
 assert.equal(review.groundPickups['leaf@0'],2);
 assert.equal(review.reward.grantedXP,0);
});

test('Expiry, withdrawal and interruption preserve the distinction from a completed encounter', () => {
 const event = expansion.createEcologyEvent('garden', 42, 14, 20);
 const expired = routes.begin('combat', 19);
 assert.equal(routes.bindEvent(expired, event, 20), true);
 assert.equal(routes.retreat(expired, 'expired', 74), true);
 assert.equal(expired.reward, null);
 assert.equal(routes.finish(expired, 93), true);
 assert.equal(expired.outcome, 'expired');
 const withdrew = routes.begin('explore', 20);
 assert.equal(routes.retreat(withdrew, 'withdrew', 26), true);
 assert.equal(routes.finish(withdrew, 42), true);
 assert.equal(withdrew.outcome, 'withdrew');
 const interrupted = routes.begin('explore', 20);
 assert.equal(routes.interrupt(interrupted, 'defeated', 28), true);
 assert.equal(interrupted.stage, 'report');
 assert.equal(interrupted.outcome, 'defeated');
 assert.equal(routes.interrupt(interrupted, 'left', 29), false);
});

test('Petal bursts and lightning use bounded lifetimes, including reduced motion', () => {
 const calls = [];
 const methods = new Proxy({}, { get(_target,key) {
  return (...values) => {
   if (values.some(v => typeof v === 'number' && !Number.isFinite(v))) throw new Error('Non-finite canvas coordinate');
   calls.push(key);
  };
 }, set() { return true; } });
 const effects = context.PetalEffects;
 const burst = { type:'petals', x:20, y:30, start:10, duration:.75, radius:65 };
 const bolt = { type:'lightning', x:20, y:30, endX:100, endY:110, start:10, duration:.28 };
 for (const entry of [burst, bolt]) {
  assert.equal(effects.draw(methods, entry, 9), false);
  assert.equal(effects.draw(methods, entry, 10.12, {reduced:true,low:true}), true);
  assert.equal(effects.draw(methods, entry, 11), false);
 }
 assert.ok(calls.includes('bezierCurveTo'));
 assert.ok(calls.includes('lineTo'));
});
