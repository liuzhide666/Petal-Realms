const assert = require('node:assert/strict');
const fs = require('node:fs');
assert.ok(fs.existsSync('site/frontier.js'), 'Frontier rules must be shared by the playable game and tests');
const vm = require('node:vm');
const scope = vm.createContext({});
vm.runInContext(fs.readFileSync('site/frontier.js', 'utf8'), scope);
const F = scope.PetalFrontier;
const json = v => JSON.parse(JSON.stringify(v));
assert.equal(F.reference(999), 806);
assert.equal(F.xpNeed(999), 0);
assert.equal(Array.from({length:998}, (_,i)=>F.xpNeed(i+1)).reduce((a,b)=>a+b,0), 502103265);
assert.equal(F.points(63), 0);
assert.equal(F.points(64), 1);
assert.equal(F.points(999), 312);
assert.equal(F.gain(0), 0);
assert.equal(F.gain(120), 1);
assert.ok(F.gain(40)>F.gain(80)-F.gain(40));
assert.equal(F.monsterStats(620,'champion',.65).hp,40552);
assert.equal(F.monsterStats(760,'guardian',.7).hp,126947);
assert.equal(F.monsterStats(999,'apex',1).hp,194152);
const invalid = F.progress({ruleset:'frontier-1',ranks:{ring:900,ward:20,arcane:30},honor:-1,site:'eclipse'}, 64);
assert.equal(invalid.ranks.ring,1); assert.equal(invalid.ranks.ward,0);
assert.equal(invalid.honor,0);
assert.equal(F.resumeSite('ocean', invalid, {}, true),'ocean');
assert.equal(F.resumeSite('ocean', F.progress({site:'blacktide'},619), {ocean:1}, true),'blacktide');
assert.equal(F.resumeSite('ocean', F.progress({site:'blacktide'},619), {ocean:1}, false),'ocean');
assert.deepEqual(json(F.geometry('ocean',true)),{width:11520,height:8640,x:3400,y:2500});
assert.deepEqual(json(F.geometry('jungle',true)),{width:11520,height:8640,x:3400,y:2500});
assert.deepEqual(json(F.geometry('jungle',false)),{width:6800,height:5000,x:3400,y:2500});
assert.equal(F.routeLevel('blacktide', .01),430);
assert.equal(F.routeLevel('blacktide', 1),799);
assert.equal(F.routeLevel('eclipse', 1),990);
assert.equal(F.routeLevel('canopy', 1),430);
assert.equal(F.activeChunks(1,1,{width:9600,height:7200}).length,4);
assert.equal(F.activeChunks(5000,4500,{width:9600,height:7200}).length,9);
assert.deepEqual(json(F.terrainChunk('blacktide',3,2)),json(F.terrainChunk('blacktide',3,2)));
let checked=0;
for(const kind of Object.keys(F.kinds))for(const affix of [0,.25,.5,.75,1])for(const eligible of [false,true]){
 let previous = Array(10).fill(0);
 for(let l=1;l<=999;l++){
  const tails=F.lootTails(l,kind,affix,eligible);
  assert.equal(tails[0],1);
  assert.ok(tails.every((v,i)=>v>=previous[i]-1e-13 && (i===0 || v<=tails[i-1])));
  assert.ok(tails.slice(F.dropCap(l,kind,eligible)+1).every(v=>v===0));
  previous=tails; checked++;
 }
}
assert.deepEqual([F.dropCap(759,'apex',true),F.dropCap(760,'champion',true),
 F.dropCap(899,'apex',true),F.dropCap(900,'guardian',true),F.dropCap(900,'apex',true),
 F.dropCap(999,'apex',false)], [7,8,8,8,9,7]);
assert.equal(F.liveDrop(999,'apex',1,0),7);
assert.equal(F.previewDrop(999,'apex',1,0),9);
assert.ok(F.liveDrop(999,'apex',1,1)===0);
const cast=F.cast('tide',{x:4000,y:3000}, 2000, 10);
assert.equal(cast.impact,16);
assert.equal(F.hazardAt(cast,cast.x,cast.y),true);
assert.equal(F.hazardAt(cast,cast.x,cast.y+cast.r+1),false);
const boss=F.encounter(1, 1000, 1000);
assert.ok(F.encounterGuard(boss, .99, 0)===false);
assert.ok(F.encounterGuard(boss, .75, 1)===true);
assert.ok(F.openNode(boss,{x:1000-175,y:1000+115},2));
assert.ok(!F.openNode(boss,{x:1000-175,y:1000+115},2));
assert.ok(F.openNode(boss,{x:1000+175,y:1000+115},3));
assert.equal(F.encounterGuard(boss, .7, 3), false);
assert.equal(F.encounterGuard(boss, .7, 7.01), true);
assert.equal(F.encounterGuard(boss, .32, 8), false);
const version1=F.progress({ruleset:'frontier-1',honor:200,site:'canopy'},999);
assert.equal(F.progress(version1,999).honor,200);
const migrated=F.migrateXP(61, 1150, 4370);
assert.equal(migrated,Math.floor(1150/4370*F.xpNeed(61)));
assert.equal(F.migrateXP(999,Infinity,0),0);
assert.ok(F.xpAward(999,999,'apex')===0);
assert.ok(F.xpAward(850,900,'elite')>F.xpAward(850,50,'elite')*4);
console.log('Frontier rules PASS: '+checked+' rarity boundary cases plus progression, geometry, cast and shield checks');

const keptFrontier=F.progress({growth:true,eventSlot:100,cooldowns:{canopy:240000}},100);
assert.ok(F.preserves(keptFrontier,F.progress({growth:true,eventSlot:101,cooldowns:{canopy:250000}},100)));
for(const backup of [undefined,{...keptFrontier,growth:false},{...keptFrontier,eventSlot:99},{...keptFrontier,cooldowns:{}}])assert.equal(F.preserves(keptFrontier,backup),false);
