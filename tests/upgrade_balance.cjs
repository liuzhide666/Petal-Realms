const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');
let report;

function study() {
 if (report) return report;
 const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'petal-upgrade-balance-'));
 try {
  const result = spawnSync(process.execPath, [path.join(root, 'scripts/simulate-upgrade-balance.cjs')], {
   cwd: directory, encoding: 'utf8'
  });
  assert.equal(result.status, 0, result.stderr);
  report = JSON.parse(fs.readFileSync(path.join(directory, 'artifacts/qa/v110_probability_balance_ab.json'), 'utf8'));
  return report;
 } finally {
  fs.rmSync(directory, { recursive: true, force: true });
 }
}

function close(actual, expected, tolerance = 1e-12) {
 assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);
}

test('finite all-craft accounts for early stock stop, destination cap and protected sources', () => {
 const { uniqueToEternalBaseline025: baseline } = study().craftingAB;
 assert.ok(Array.isArray(baseline.finiteStock), 'the A/B report must include actual all-craft and batch inventory cases');
 const tiny = baseline.finiteStock.find(row => row.stock === 6);
 const p = 1 / 400;
 const probability = p + (1 - p) / 4 * p;
 const remaining = p + (1 - p) / 4 * ((1 - p) * 2.5 + 4 + 3 + 2);
 close(tiny.all.probabilityAtLeastOne, probability);
 close(tiny.all.outputMass[0], 1 - probability);
 close(tiny.all.outputMass[1], probability);
 close(tiny.all.expectedRemaining, remaining);

 const batch = baseline.finiteStock.find(row => row.stock === 25);
 close(batch.batch.probabilityAtLeastOne, 1 - (1 - p) ** 5);
 assert.ok(batch.all.probabilityAtLeastOne > batch.batch.probabilityAtLeastOne);
 close(batch.all.outputMass.reduce((sum, probability) => sum + probability, 0), 1);
 close(batch.all.outputMass.reduce((sum, probability, wins) => sum + probability * wins, 0), batch.all.expectedOutputs);

 for (const guarded of baseline.guardedAll.filter(row => row.protected || row.outputCapacity === 0)) {
  assert.deepEqual(guarded.outputMass, [1]);
  assert.equal(guarded.expectedRemaining, guarded.stock);
  assert.equal(guarded.probabilityAtLeastOne, 0);
 }
 assert.equal(baseline.guardedAll.filter(row => row.protected || row.outputCapacity === 0).length, 2);
 const oneSpace = baseline.guardedAll.find(row => row.outputCapacity === 1);
 assert.ok(oneSpace.probabilityAtLeastOne > 0);
 assert.equal(oneSpace.outputMass.length, 2);
 close(oneSpace.expectedOutputs, oneSpace.probabilityAtLeastOne);
});

test('rare-event confidence intervals use a fixed attempt denominator and exact quantiles include tails', () => {
 const { uniqueToEternalBaseline025: baseline, uniqueToEternalCandidate035: candidate } = study().craftingAB;
 for (const [arm, p, p50, p95] of [[baseline, 0.0025, 696, 2996], [candidate, 0.0035, 498, 2140]]) {
  assert.ok(arm.perAttempt, 'the replenished first-success sample conditions on a win and needs a separate fixed-attempt check');
  const { attempts, successes, expectedSuccesses, probability, craftDraws, ci95 } = arm.perAttempt;
  assert.ok(arm.trials >= 100000);
  assert.ok(attempts >= 100000 && expectedSuccesses >= 200);
  close(expectedSuccesses, attempts * p);
  close(probability, successes / attempts);
  assert.equal(craftDraws, 2 * attempts - successes);
  assert.ok(ci95.low < probability && ci95.high > probability);
  assert.equal(arm.exactCostQuantiles.p50, p50);
  assert.equal(arm.exactCostQuantiles.p95, p95);
  assert.ok(arm.failureStreak.exactP50 < arm.failureStreak.exactP95);
  assert.ok(arm.meanCostCi95.low < arm.mcMean && arm.meanCostCi95.high > arm.mcMean);
 }
});

test('hourly model compares equal inputs and discards unsupported combat win labels', () => {
 const { craftingAB, tailProbabilityAudit, combatMatrix, combatModel } = study();
 assert.ok(craftingAB.hourlyModel, 'asymptotic material cost alone is not a finite hourly production model');
 const oneAttempt = craftingAB.hourlyModel.rows.find(row => row.sameTypeSuperPerHour === 25);
 assert.equal(oneAttempt.uniqueMaterial, 5);
 close(oneAttempt.baselineFirstHourEternal, 0.0025);
 close(oneAttempt.candidateFirstHourEternal, 0.0035);
 close(oneAttempt.firstHourRatio, 1.4);
 assert.equal(craftingAB.hourlyModel.gameplayTelemetryUsed, false);
 assert.equal(craftingAB.liveProbability, 0.0025);
 assert.equal(craftingAB.selection, 'retain-baseline-pending-measured-material-flow');
 assert.ok(craftingAB.hourlyModel.rows.every(row => row.firstHourRatio === null || row.firstHourRatio <= 1.45));
 assert.equal(tailProbabilityAudit.classicMaximumObservedRank, 7);
 assert.equal(tailProbabilityAudit.frontierMaximumObservedRank, 7);
 assert.ok(tailProbabilityAudit.threatOrderChecks > 0);
 assert.equal(combatModel.gameplayTelemetryUsed, false);
 assert.ok(combatMatrix.every(row => !Object.hasOwn(row, 'winRatePct')));
});
