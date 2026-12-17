const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const zones=['garden','ocean','desert','jungle','hel','ant','sewer','factory','canopy','blacktide','eclipse','aurora','reef'];
const page=fs.readFileSync('site/index.html','utf8'),version=JSON.parse(fs.readFileSync('site/release.json')).version;
const box={localStorage:{getItem(){throw Error('blocked')}},document:{body:{dataset:{}},addEventListener(){}},addEventListener(){}};
for(const file of ['tide.js','score.js']){
 assert.ok(page.includes('src="'+file+'?v='+version+'"'));
 const src=fs.readFileSync('site/'+file,'utf8');
 assert.doesNotMatch(src,/Math\.random|game\.random|fetch\(['"]\/api/);
 vm.runInNewContext(src,box);
}
for(const key of zones){
 assert.ok(box.PetalTide.palettes[key],key);
 const score=box.PetalScore.arrangements[key];
 assert.ok(score,key);
 const seconds=score.bars*score.beats*60/score.bpm;
 assert.ok(seconds>=80&&seconds<=144,key+' '+seconds);
}
assert.equal(box.PetalTide.prefs.audio,false);
assert.equal(box.PetalTide.region('garden',9599.99,9600),'garden');
assert.equal(box.PetalTide.region('garden',9600,9600),'aurora');
assert.equal(box.PetalTide.region('ocean',11520,11520),'reef');
assert.equal(box.PetalTide.region('ocean',12000,undefined),'ocean');
assert.equal(new Set(Object.values(box.PetalTide.palettes).map(row=>row[0])).size,13);
const assets=JSON.parse(fs.readFileSync('site/tide-assets.json'));
for(const [file,hash] of Object.entries(assets.hashes)){
 assert.equal(crypto.createHash('sha256').update(fs.readFileSync('site/'+file)).digest('hex'),hash,file);
}
assert.ok(assets.audioBytes<350*1024);
console.log('Flower Tide · 13 art and score profiles, preference isolation, assets and sound budget OK');

// All illustrated entries need an accessible fallback, including both wings.
assert.deepEqual(Object.keys(box.PetalTide.entries).sort(),zones.slice().sort());
assert.equal(new Set(Object.values(box.PetalTide.entries).map(row=>row[0])).size,13);
assert.equal(new Set(Object.values(box.PetalScore.arrangements).map(p=>p.theme)).size,6);
assert.ok(assets.hashes['tide-folio.webp']);
assert.match(page.slice(page.indexOf('function drawLoot('),page.indexOf('function drawFlower(')),/PetalTide\?\.icon/);
assert.ok(page.includes('function loadoutCost('));
assert.ok(page.includes('id="tidePrelude"'));
// The pressure path caches the passive body, never the live guardian's warning.
assert.match(page,/const reuse=framePressure\(\)>=3&&!m\.colossus/);
assert.match(fs.readFileSync('site/tide.js','utf8'),/crestTiles/);
