/* Source-bound V1.1.0 balance study. Candidate probabilities are never applied to live play. */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const hash = contents => crypto.createHash('sha256').update(contents).digest('hex');
const html = read('site/index.html');
const browserGlobals = {};
const sourceFiles = [
 'site/rules.js', 'site/journey.js', 'site/frontier.js', 'site/frontier-world.js', 'site/expansion.js'
];
const sourceSha256 = {};
for (const file of sourceFiles) {
 const source = read(file);
 sourceSha256[file] = hash(source);
 vm.compileFunction(source, ['globalThis'], { filename: file })(browserGlobals);
}

function sourceBlock(start, end) {
 const first = html.indexOf(start);
 const last = html.indexOf(end, first + start.length);
 assert.ok(first >= 0 && last > first, 'Cannot read source block ' + start);
 return html.slice(first, last);
}

const inventoryData = sourceBlock('const rarity=', 'const SHRINE_TYPES=');
sourceSha256['site/index.html#rarity-petals-and-mobs'] = hash(inventoryData);
sourceSha256['site/index.html#craftBatch'] = hash(sourceBlock('function craftBatch(', 'function sanitizeCollectionGoal('));
const { PetalRules: R, PetalJourney: J, PetalFrontier: F, PetalFrontierWorld: FW, PetalExpansion: E } = browserGlobals;
const inventory = vm.compileFunction(inventoryData + '\nreturn {rarity,pets,mobs};', ['globalThis', 'E', 'F', 'FW']);
const { rarity, pets, mobs } = inventory(browserGlobals, E, F, FW);
const superRank = rarity.findIndex(row => row.en === 'super');
const uniqueRank = rarity.findIndex(row => row.en === 'unique');
const eternalRank = rarity.findIndex(row => row.en === 'eternal');
assert.deepEqual([superRank, uniqueRank, eternalRank], [7, 8, 9]);
const baselineP = rarity[uniqueRank].chance;
const candidateP = 0.0035;
const successCost = 5;
const failureCosts = [1, 2, 3, 4];
const meanFailureCost = 2.5;
const budgetRatio = 1.45;
const inventoryStocks = [0, 4, 5, 6, 20, 25, 50, 100, 200, 500, 1000, 2500];
const hourlySuperInputs = [5, 25, 100, 500, 1000, 5000];

function meanCost(p) {
 return successCost + meanFailureCost * (1 - p) / p;
}

// Ascending wins and descending stock form a topological order for the exact state distribution.
function exactAll(p, stock, capacity = J.stackLimit, protectedSource = false) {
 const maxOutputs = Math.min(Math.floor(stock / successCost), capacity);
 if (maxOutputs === 0 || protectedSource || p === 0) {
  return { probabilityAtLeastOne: 0, expectedOutputs: 0, expectedRemaining: stock, outputMass: [1] };
 }
 const outputMass = Array(maxOutputs + 1).fill(0);
 const missBranch = (1 - p) / failureCosts.length;
 let open = new Float64Array(stock + 1);
 let expectedRemaining = 0;
 open[stock] = 1;
 for (let wins = 0; wins <= maxOutputs; wins++) {
  const next = wins < maxOutputs ? new Float64Array(open.length - successCost) : null;
  for (let remaining = open.length - 1; remaining >= 0; remaining--) {
   const mass = open[remaining];
   if (mass === 0) continue;
   if (!next || remaining < successCost) {
    outputMass[wins] += mass;
    expectedRemaining += remaining * mass;
   } else {
    next[remaining - successCost] += p * mass;
    for (const loss of failureCosts) open[remaining - loss] += missBranch * mass;
   }
  }
  open = next;
 }
 const probabilityAtLeastOne = outputMass.slice(1).reduce((sum, mass) => sum + mass, 0);
 assert.ok(Math.abs(outputMass[0] + probabilityAtLeastOne - 1) < 1e-10, 'All-craft probability mass');
 const expectedOutputs = outputMass.reduce((sum, mass, wins) => sum + wins * mass, 0);
 return { probabilityAtLeastOne, expectedOutputs, expectedRemaining, outputMass };
}

function wilson(successes, attempts) {
 const z = 1.959963984540054;
 const probability = successes / attempts;
 const normalizer = 1 + z ** 2 / attempts;
 const center = (probability + z ** 2 / (2 * attempts)) / normalizer;
 const radius = z * Math.sqrt(probability * (1 - probability) / attempts + z ** 2 / (4 * attempts ** 2)) / normalizer;
 return { low: Math.max(0, center - radius), high: Math.min(1, center + radius) };
}

function attemptSample(p, seed) {
 const attempts = Math.max(200000, Math.ceil(400 / Math.min(baselineP, candidateP)));
 const stream = R.streams(seed);
 const rng = stream.craft;
 let successes = 0;
 for (let i = 0; i < attempts; i++) {
  if (rng() < p) successes++;
  else rng(); // The game consumes a second draw for the material loss.
 }
 const expectedSuccesses = attempts * p;
 assert.ok(Math.abs(successes - expectedSuccesses) < 6 * Math.sqrt(expectedSuccesses * (1 - p)),
  'Fixed-attempt Monte Carlo disagrees with configured probability');
 return {
  seed, attempts, successes, expectedSuccesses, probability: successes / attempts,
  craftDraws: stream.snapshot().counts.craft, ci95: wilson(successes, attempts)
 };
}

function percentile(sorted, q) {
 return sorted[Math.ceil(sorted.length * q) - 1];
}

function mcCraft(p, trials, seed, attemptSeed) {
 const stream = R.streams(seed);
 const rng = stream.craft;
 const costs = new Uint32Array(trials);
 const failures = new Uint32Array(trials);
 const finiteAllSuccesses = Array(inventoryStocks.length).fill(0);
 const finiteBatchSuccesses = Array(inventoryStocks.length).fill(0);
 let totalCost = 0;
 let totalSquaredCost = 0;
 for (let i = 0; i < trials; i++) {
  let cost = successCost;
  let misses = 0;
  while (rng() >= p) {
   cost += 1 + Math.floor(rng() * failureCosts.length);
   misses++;
  }
  costs[i] = cost;
  failures[i] = misses;
  totalCost += cost;
  totalSquaredCost += cost ** 2;
  // Replenished first-win paths also identify finite wins when both budget and attempt cap suffice.
  for (const [stockIndex, stock] of inventoryStocks.entries()) {
   if (cost > stock) continue;
   finiteAllSuccesses[stockIndex]++;
   if (misses < J.batchLimit) finiteBatchSuccesses[stockIndex]++;
  }
 }
 costs.sort();
 failures.sort();
 const exactMean = meanCost(p);
 const mcMean = totalCost / trials;
 const standardError = Math.sqrt((totalSquaredCost - totalCost ** 2 / trials) / (trials - 1) / trials);
 assert.ok(Math.abs(mcMean - exactMean) < 6 * standardError, 'First-win Monte Carlo disagrees with exact cost');
 const meanRadius = 1.959963984540054 * standardError;
 const exactCost = R.craftCDF(p, J.stackLimit);
 const logFailure = Math.log1p(-p);
 const exactFailures = q => Math.ceil(Math.log1p(-q) / logFailure) - 1;

 return {
  p,
  seed,
  trials,
  craftDraws: stream.snapshot().counts.craft,
  exactMean,
  mcMean,
  meanCostCi95: {
   low: mcMean - meanRadius, high: mcMean + meanRadius,
   includesExactMean: Math.abs(mcMean - exactMean) <= meanRadius
  },
  exactCostQuantiles: { p50: exactCost.findIndex(cdf => cdf >= .5), p95: exactCost.findIndex(cdf => cdf >= .95) },
  p10: percentile(costs, .10),
  p50: percentile(costs, .50),
  p90: percentile(costs, .90),
  p95: percentile(costs, .95),
  failureStreak: {
   exactMean: (1 - p) / p,
   exactP50: exactFailures(.50),
   exactP95: exactFailures(.95),
   mcP50: percentile(failures, .50),
   mcP95: percentile(failures, .95),
   mcMaximum: failures[trials - 1],
   thresholds: [100, 500, 1000, 2000].map(atLeast => ({ atLeast, probability: Math.exp(atLeast * logFailure) }))
  },
  perAttempt: attemptSample(p, attemptSeed),
  finiteStock: inventoryStocks.map((stock, index) => {
   const all = exactAll(p, stock);
   assert.ok(Math.abs(all.probabilityAtLeastOne - exactCost[stock]) < 1e-11, 'First-success recurrence check');
   const batch = R.craftAnalysis(p, stock, J.batchLimit);
   const allSuccesses = finiteAllSuccesses[index];
   const batchSuccesses = finiteBatchSuccesses[index];
   return {
    stock,
    all,
    batch: {
     probabilityAtLeastOne: batch.success,
     expectedOutputs: batch.outputs,
     expectedRemaining: batch.stock,
     outputMass: batch.outputMass
    },
    firstWinSample: {
     trials,
     allSuccesses,
     allCi95: wilson(allSuccesses, trials),
     batchSuccesses,
     batchCi95: wilson(batchSuccesses, trials)
    }
   };
  }),
  guardedAll: [
   { stock: J.stackLimit, outputCapacity: 0, protected: false },
   { stock: J.stackLimit, outputCapacity: 1, protected: false },
   { stock: 200, outputCapacity: J.stackLimit, protected: true }
  ].map(s => ({ ...s, ...exactAll(p, s.stock, s.outputCapacity, s.protected) }))
 };
}

function hourlyModel(baseline, candidate) {
 const longRun = (sameTypeSuperPerHour, p) => sameTypeSuperPerHour / (successCost * meanCost(p));
 const rows = hourlySuperInputs.map(sameTypeSuperPerHour => {
  const uniqueMaterial = Math.floor(sameTypeSuperPerHour / successCost);
  const baselineFirstHourEternal = exactAll(baseline.p, uniqueMaterial).expectedOutputs;
  const candidateFirstHourEternal = exactAll(candidate.p, uniqueMaterial).expectedOutputs;
  return {
   sameTypeSuperPerHour,
   uniqueMaterial,
   baselineFirstHourEternal,
   candidateFirstHourEternal,
   firstHourRatio: baselineFirstHourEternal ? candidateFirstHourEternal / baselineFirstHourEternal : null,
   baselineSteadyEternalPerHour: longRun(sameTypeSuperPerHour, baseline.p),
   candidateSteadyEternalPerHour: longRun(sameTypeSuperPerHour, candidate.p)
  };
 });

 const beetle = mobs.beetle;
 const cactusSuperPerQualifiedKill = R.targetDropChance(beetle.drop, 6, !!beetle.guardian, true, 'cactus', superRank);
 const assumedQualifiedKillsPerHour = 100;
 const sameTypeSuperPerHour = assumedQualifiedKillsPerHour * cactusSuperPerQualifiedKill;
 return {
  model: 'same-type input scenarios, with zero starting materials for first-hour estimates',
  gameplayTelemetryUsed: false,
  fixedBudgetRatioUpperBound: candidate.p / baseline.p,
  assumptions: [
   'New Super pieces of a single kind supply all material in these scenarios.',
   'First-hour estimates perform separate Super and Unique all-crafts once at the end of the hour, with unprotected stocks and enough product space.',
   'Steady rates carry residual inputs forward, ignore crafting time and assume no stack saturation or competing material use.',
   'The conditional beetle scenario includes direct Super only, assumes every qualifying kill and pickup succeeds, and fixes all 100 kills in rank-6 treasure exposure.',
   'Under a common sequence of outcome and loss rolls the higher probability uses at least as much material in each shared attempt and reaches the output cap at least as fast. So its expected attempt count is at most the baseline count for a fixed shared budget. Expected outputs equal probability times expected attempts.'
  ],
  rows,
  conditionalClassicSource: {
   enemy: 'beetle', target: 'cactus', enemyRank: 6, treasure: true,
   assumedQualifiedKillsPerHour, cactusSuperPerQualifiedKill, expectedCactusSuperPerHour: sameTypeSuperPerHour,
   baselineSteadyEternalPerHour: longRun(sameTypeSuperPerHour, baseline.p),
   candidateSteadyEternalPerHour: longRun(sameTypeSuperPerHour, candidate.p)
  }
 };
}

function auditLootTails() {
 const kinds = ['ordinary', 'elite', 'champion', 'guardian', 'apex'];
 const affixes = [0, .5, 1];
 let classicCheckedProfiles = 0;
 let checkedProfiles = 0;
 let threatOrderChecks = 0;
 let levelOrderChecks = 0;
 let classicMaximumObservedRank = 0;
 let frontierMaximumObservedRank = 0;
 for (let rank = 0; rank <= superRank; rank++) {
  for (const treasure of [false, true]) {
   const drops = R.dropRanks(rank, treasure);
   assert.ok(Math.abs(drops.reduce((sum, drop) => sum + drop.p, 0) - 1) < 1e-12);
   for (const drop of drops) {
    assert.ok(drop.p >= 0);
    if (drop.p > 0) classicMaximumObservedRank = Math.max(classicMaximumObservedRank, drop.rank);
   }
   classicCheckedProfiles++;
  }
 }
 for (const affix of affixes) {
  const previousLevel = new Map();
  for (let level = 1; level <= F.LIMIT; level++) {
   let previousKind = null;
   for (const kind of kinds) {
    const tails = F.lootTails(level, kind, affix, false);
    assert.equal(tails[0], 1);
    let mass = 0;
    for (const [rank, tail] of tails.entries()) {
     const probability = tail - (tails[rank + 1] ?? 0);
     assert.ok(Number.isFinite(tail) && probability >= -1e-12, 'Negative or invalid loot probability');
     if (rank > superRank) assert.equal(tail, 0, 'Live frontier drop exceeds the Super cap');
     if (previousKind) {
      assert.ok(tail >= previousKind[rank] - 1e-12, 'Loot tail fell when threat increased');
      threatOrderChecks++;
     }
     if (previousLevel.has(kind)) {
      assert.ok(tail >= previousLevel.get(kind)[rank] - 1e-12, 'Loot tail fell when level increased');
      levelOrderChecks++;
     }
     mass += probability;
    }
    assert.ok(Math.abs(mass - 1) < 1e-12, 'Loot probability mass');
    frontierMaximumObservedRank = Math.max(frontierMaximumObservedRank, F.liveDrop(level, kind, affix, 0));
    previousLevel.set(kind, tails);
    previousKind = tails;
    checkedProfiles++;
   }
  }
 }
 assert.equal(classicMaximumObservedRank, superRank);
 assert.equal(frontierMaximumObservedRank, superRank);
 return {
  classicCheckedProfiles, checkedProfiles, affixes, allMonotoneAndSumToOne: true, threatOrderChecks, levelOrderChecks,
  classicMaximumObservedRank, frontierMaximumObservedRank, mainLiveDropCap: 'Super (rank 7)'
 };
}

const superControl = {
 p: rarity[superRank].chance, exactMean: meanCost(rarity[superRank].chance),
 finiteStock5_1att: R.craftAnalysis(rarity[superRank].chance, 5, 1).success
};
assert.equal(superControl.p, 1);
assert.equal(superControl.finiteStock5_1att, 1);
assert.equal(exactAll(0, 5).expectedRemaining, 5);
assert.equal(exactAll(1, 5).expectedRemaining, 0);
assert.equal(baselineP, 0.0025, 'Live baseline rate drifted from the A/B design');
const baseline = mcCraft(baselineP, 100000, 51101, 61101);
const candidate = mcCraft(candidateP, 100000, 51102, 61102);
const throughputRatio = baseline.exactMean / candidate.exactMean;
const hourly = hourlyModel(baseline, candidate);
const within145Budget = throughputRatio <= budgetRatio
 && hourly.rows.every(row => row.firstHourRatio === null || row.firstHourRatio <= budgetRatio);

const midSensitivity = Array.from({ length: superRank - 2 }, (_, i) => {
 const rank = i + 2;
 const p = rarity[rank].chance;
 return {
  tier: rarity[rank].en + '->' + rarity[rank + 1].en,
  pBase: p,
  costMinus10Pct: meanCost(p * .9),
  costBase: meanCost(p),
  costPlus10Pct: meanCost(p * 1.1)
 };
});
const cumulativeCost = key => midSensitivity.reduce((product, row) => product * row[key], 1);
const cumulativeBase = cumulativeCost('costBase');

const variants = Object.fromEntries(Object.entries(E.VARIANT_PETALS).map(([id, trait]) => {
  const base = pets[trait.base];
  return [id, {...base, name:trait.name, dmg:base.dmg*(trait.contact??1), cd:base.cd*(trait.reload??1)}];
}));
const petalDefinitions = { ...pets, ...FW.petals, ...variants };
const builds = [
 { id: 'burst', gear: ['amberThorn', 'stinger', 'prism'], dpsMul: 1.38, hpMul: .84, avoid: .18 },
 { id: 'defense', gear: ['mirrorDew', 'root', 'cactus'], dpsMul: .86, hpMul: 1.52, avoid: .12 },
 { id: 'mobility', gear: ['galeSeed', 'wing', 'tideNeedle'], dpsMul: 1.08, hpMul: .96, avoid: .34 }
];
const tiers = [
 { id: 'early', label: 'LV 12 花园', mobHp: 180, mobDps: 18, baseDps: 42, baseHp: 177 },
 { id: 'mid', label: 'LV 61 沙漠', mobHp: 1450, mobDps: 88, baseDps: 195, baseHp: 520 },
 { id: 'late', label: 'LV 430 黑潮', mobHp: 22400, mobDps: 420, baseDps: 980, baseHp: 3100 }
];
const combatMatrix = tiers.flatMap(tier => builds.map(build => {
 const dps = tier.baseDps * build.dpsMul;
 const hp = tier.baseHp * build.hpMul;
 const ttkSec = tier.mobHp / dps;
 const incomingDpsAfterAvoidance = tier.mobDps * (1 - build.avoid);
 return {
  tier: tier.id, build: build.id, dps, ehp: hp / (1 - build.avoid), ttkSec,
  hpFractionConsumedBeforeKill: incomingDpsAfterAvoidance * ttkSec / hp
 };
}));
const combatModel = {
 type: 'illustrative-static-encounter-calculator',
 gameplayTelemetryUsed: false,
 limitations: [
  'Encounter inputs and build multipliers are illustrative. The calculator estimates a static single encounter from those inputs.',
  'Gear fields show the source definitions. The calculator receives its build multipliers as separate assumptions.'
 ],
 inputScenarios: tiers,
 builds: builds.map(build => ({
  ...build,
  gear: build.gear.map(id => {
   const { name, hp, dmg, cd, tradeoff } = petalDefinitions[id];
   return { id, name, baseHp: hp, baseDamage: dmg, baseReloadSec: cd, tradeoff };
  })
 }))
};

const tailProbabilityAudit = auditLootTails();
const report = {
 version: '1.1.0-candidate',
 reportSchema: 2,
 ruleset: R.version,
 sourceSha256,
 seedSet: [baseline.seed, candidate.seed, baseline.perAttempt.seed, candidate.perAttempt.seed],
 craftingAB: {
  superToUniqueControl: superControl,
  liveProbability: baselineP,
  selection: 'retain-baseline-pending-measured-material-flow',
  mechanics: { successCost, failureCosts, stackLimit: J.stackLimit, batchLimit: J.batchLimit },
  uniqueToEternalBaseline025: baseline,
  uniqueToEternalCandidate035: candidate,
  eternalThroughputRatio: throughputRatio,
  throughputRatioScope: 'steady state, equal same-type input flow',
  budgetRatio,
  within145Budget,
  hourlyModel: hourly,
  limits: [
   'Theory assumes independent eligible crafts and uniform failure losses. The Monte Carlo checks use fixed PRNG paths.',
   'Wilson intervals describe one fixed-length experiment or one finite-stock event. Finite-stock rows share first-win paths, so their intervals are marginal.',
   'Replenished cost means use a 95% normal-approximation interval from trial variance. These costs need not fit in one live stack.',
   'First-hour and steady-state ratios use assumed material flows. A live balance decision requires measured material flow, build performance and rarity distribution.'
  ]
 },
 midTierSensitivity: {
  rows: midSensitivity,
  cumulativeCostRatioMinus10All5: cumulativeCost('costMinus10Pct') / cumulativeBase,
  cumulativeCostRatioPlus10All5: cumulativeCost('costPlus10Pct') / cumulativeBase,
  scope: 'Replenished cascading mean input costs, excluding direct intermediate drops and crafting time.'
 },
 tailProbabilityAudit,
 combatModel,
 combatMatrix
};

const output = path.resolve(process.argv[2] || 'artifacts/qa/v110_probability_balance_ab.json');
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({
 output,
 eternalBaseMean: baseline.exactMean, eternalBaseMC: baseline.mcMean,
 eternalCandMean: candidate.exactMean, eternalCandMC: candidate.mcMean,
 throughputRatio, within145Budget,
 tailChecks: tailProbabilityAudit.checkedProfiles,
 combatScenarioRows: combatMatrix.length
}, null, 2));
