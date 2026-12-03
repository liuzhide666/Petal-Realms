const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

const context = vm.createContext({});
for (const name of ['frontier', 'expansion', 'effects', 'route-challenges', 'trials']) {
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

test('The desert survey and ecology routes preserve stable anchors and settlement authority', () => {
 ((routes, expansion) => {
 const assert=(value,label)=>{if(!value)throw Error(label)};
 const pilot=expansion.PILOT_ZONES.desert, plan=routes.desert;
 const survey=routes.begin('survey',10,'desert');
 assert(plan?.id==='desert.sandveil_walk','Desert route needs its own stable ID');
 assert(routes.pathFor(survey).length===pilot.safeRoute.waypoints.length-1,'Survey ends at the ridge before the portal');
 assert(routes.pathFor(survey).at(-1).label==='背风脊','The existing ridge is the survey destination');
 const event=expansion.createEcologyEvent('desert',42,14,10);
 assert(!routes.bindEvent(survey,event,10),'Survey cannot authorize an ecology reward');
 assert(!routes.begin('survey',10,'garden'),'Only desert has a survey loop');
 assert(routes.retreat(survey,'surveyed',19)&&routes.finish(survey,34),'Survey returns to camp');
 const analysis=routes.report(survey);
 assert(analysis.zoneId==='desert'&&analysis.eventId===null&&analysis.reward===null,'Survey result has no ecology settlement');
 const run=routes.begin('explore',10,'desert');
 assert(routes.pathFor(run).at(-1)===pilot.ecologyAnchor,'Guidance reaches the actual ecology anchor');
 assert(routes.returnPath(100,run).at(-1)===plan.entry,'Retreat is the actual reverse approach');
 assert(!routes.bindEvent(run,expansion.createEcologyEvent('garden',42,14,11),11),'Other-zone events cannot attach');
 assert(routes.bindEvent(run,event,11),'Bind the one live event');
 assert(routes.settleRun(run,{mode:'explore',eventId:event.eventId,grantedXP:155,grantedItem:1},30),'Keep the real receipt');
 assert(routes.finish(run,45)&&routes.report(run).routeId===plan.id,'Correct route identifier');
 const practice=routes.practiceEvent(731,3400,2500,'desert');
 assert(practice.zone==='desert'&&practice.beacons[0].id===pilot.ecologyBeacons[0].id,'Practice reuses the same local template');
})(routes,expansion);
});

test('A side retreat crosses the displayed charge corridor, including on a diagonal', () => {
 const trials=context.PetalTrials;
 const diagonal=Math.SQRT1_2;
 const lane={x:0,y:0,dx:diagonal,dy:diagonal,reach:340,halfWidth:127};
 assert.equal(trials.chargeLaneContains(lane,90,90),true);
 assert.equal(trials.chargeLaneContains(lane,90-130*diagonal,90+130*diagonal),false);
 assert.equal(trials.sideExit(lane,90-130*diagonal,90+130*diagonal),true);
 assert.equal(trials.sideExit(lane,400,400),false);
});

test('Sand crossing has two consistent warning and gust boundaries', () => {
 const event=routes.practiceEvent(732,3400,2500,'desert');
 const start=event.warningUntil;
 assert.equal(event.kind,'sandVeil');
 const sand=time=>expansion.sandVeilState(event,time);
 assert.equal(sand(start-1/60).phase,'warning');
 assert.equal(sand(start).phase,'gust');
 assert.equal(sand(start+2).phase,'rest');
 assert.equal(sand(start+10).phase,'warning');
 assert.equal(sand(start+14).wave,2);
 assert.equal(sand(start+16),null);
 const gust=sand(start);
 assert.equal(expansion.inSandVeil(gust,event.x,event.y+gust.halfWidth),true);
 assert.equal(expansion.inSandVeil(gust,event.x,event.y+gust.halfWidth+.01),false);
 assert.equal(expansion.inSandVeil(gust,event.x+event.radius+.01,event.y),false);
 for(const beacon of event.beacons)assert.equal(expansion.inSandVeil(gust,beacon.x,beacon.y),false);
});
