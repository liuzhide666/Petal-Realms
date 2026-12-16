// Measures requestAnimationFrame cadence against the real runtime on an isolated loopback origin.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES
 ? process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES + '/playwright' : 'playwright');
const site=path.resolve(process.env.PETAL_BENCH_CHECKOUT??'.','site');
const seed=Number(process.env.PETAL_BENCH_SEED??520);
const disabled=(process.env.PETAL_BENCH_DISABLE??'').split(',').filter(Boolean);
const profile=process.env.PETAL_BENCH_PROFILE;
assert.ok(Number.isSafeInteger(seed)&&seed>=0&&seed<=0xffffffff);
assert.ok(disabled.every(key=>['scene','models','fx','ui'].includes(key)));
const count = Number(process.env.PETAL_BENCH_ACTORS || 112);
const warmup = Number(process.env.PETAL_BENCH_WARMUP_SECONDS ?? 90);
const duration = Number(process.env.PETAL_BENCH_SAMPLE_SECONDS ?? 1200);
const quality = process.env.PETAL_BENCH_QUALITY || 'auto';
const desktop = process.env.PETAL_BENCH_VIEWPORT === 'desktop';
assert.ok([112, 168].includes(count));
assert.ok(['auto', 'low', 'high'].includes(quality));
assert.ok(Number.isFinite(warmup) && warmup >= 0 && Number.isFinite(duration) && duration > 0);
const viewport = desktop ? {width: 1280, height: 800} : {width: 390, height: 844};
const out = path.resolve(process.env.PETAL_BENCH_OUTPUT || 'artifacts/qa/frame_cadence.json');

const probe = `
window.startCadenceBenchmark = ({count,warmup,duration,quality,seed,disabled}) => {
 game.user='cadence-fixture';game.guest=true;
 const save=baseSave();
 save.p.level=30;save.settings.quality=quality;save.settings.movement='keyboard';
 for(const key of disabled)if(globalThis.PetalTide)PetalTide.prefs[key]=false;
 const originalSeed=crypto.getRandomValues;
 crypto.getRandomValues=values=>{values[0]=seed;return values};
 try{initGame(save)}finally{crypto.getRandomValues=originalSeed}
 const sourceMap=game.mapData[game.zone];
 const baseGeometry={zone:game.zone,rocks:sourceMap.rocks.map(o=>[o.x,o.y,o.r]),
  portals:sourceMap.portals.map(o=>[o.to,o.x,o.y,o.r]),shrines:sourceMap.shrines.map(o=>[o.type,o.x,o.y])};
 const randomAtInit=game.random.snapshot();
 game.nextSpawn=game.nextEventAt=Infinity;
 game.p.dashIFrames=1e9;
 const map=game.mapData[game.zone];
 map.rocks=[];map.portals=[];map.shrines=[];
 const types=Object.keys(mobs);
 map.living=Array.from({length:count},(_,i)=>{
  const t=types[i%types.length],data=mobs[t],angle=i*2.399,distance=250+(i%8)*37;
  return {id:++mobUid,t,x:cx+Math.cos(angle)*distance,y:cy+Math.sin(angle)*distance,
   r:data.size,level:30,rank:3,band:3,hp:1e12,max:1e12,dmg:1,speed:data.speed,
   vx:0,vy:0,a:angle,turn:1,shoot:1.2,hit:0,poison:0,poisonTime:0,calmed:0,tier:0,
   specialAt:Infinity,windup:0,stunUntil:0,facing:angle};
 });
 const initial={seed,count,level:game.p.level,actor:[game.p.x,game.p.y,game.p.r],baseGeometry,randomAtInit,
  living:map.living.map(o=>[o.id,o.t,o.x,o.y,o.r,o.hp]),viewport:[game.width,game.height],pixels:[canvas.width,canvas.height],
  dpr:game.dpr,quality,
  presentation:Object.fromEntries(['scene','models','fx','ui'].map(key=>[key,globalThis.PetalTide?.prefs[key]??false]))};
 const frames=[],updates=[],renders=[],longTasks=[],samples=[],raw=[];
 const start=performance.now(),from=start+warmup*1000,until=from+duration*1000;
 const originalUpdate=update,originalRender=render;
 let updateMs=0,renderMs=0,updateCalls=0,renderCalls=0;
 function timedUpdate(...args){
  const now=performance.now(),value=originalUpdate(...args);
  if(now>=from&&now<until){const ms=performance.now()-now;updates.push(ms);updateMs+=ms;updateCalls++}
  return value;
 }
 function timedRender(...args){
  const now=performance.now(),value=originalRender(...args);
  if(now>=from&&now<until){const ms=performance.now()-now;renders.push(ms);renderMs+=ms;renderCalls++}
  return value;
 }
 update=timedUpdate;render=timedRender;
 const longTasksSupported=globalThis.PerformanceObserver?.supportedEntryTypes?.includes('longtask')??false;
 const observer=longTasksSupported?new PerformanceObserver(list=>{
  for(const e of list.getEntries())if(e.startTime>=from&&e.startTime<until)longTasks.push([e.startTime-from,e.duration]);
 }):null;
 observer?.observe({type:'longtask'});
 const summary=values=>{
  const sorted=values.toSorted((a,b)=>a-b);
  const quantile=p=>sorted[Math.ceil(sorted.length*p)-1]??null;
  return {count:sorted.length,p50:quantile(.50),p95:quantile(.95),p99:quantile(.99),max:sorted.at(-1)??null};
 };
 let prior=start,lastSample=from-10000,previousGameTime=game.time,simAtFirst=null;
 function sample(now){
  if(prior>=from&&now<until){
   if(simAtFirst===null)simAtFirst=previousGameTime;
   frames.push(now-prior);
   raw.push([now-from,now-prior,updateCalls,updateMs,renderCalls,renderMs,game.time,framePressure(),canvas.width,canvas.height]);
  }
  prior=now;previousGameTime=game.time;
  updateMs=renderMs=updateCalls=renderCalls=0;
  if(now>=from&&now-lastSample>=10000){
   lastSample=now;
   samples.push({wallSeconds:(now-from)/1000,simulatedSeconds:game.time,actors:map.living.length,
    particles:game.particles.length,shots:game.friendlyShots.length,bullets:game.bullets.length,
    labels:game.floats.length,hitEffects:game.hitEffects?.length||0,
    heapBytes:performance.memory?.usedJSHeapSize??null,pressure:framePressure(),dpr:game.dpr});
  }
  if(now<until){requestAnimationFrame(sample);return}
  update=originalUpdate;render=originalRender;
  for(const e of observer?.takeRecords()??[])if(e.startTime>=from&&e.startTime<until)longTasks.push([e.startTime-from,e.duration]);
  observer?.disconnect();
  const sampledSeconds=frames.reduce((sum,interval)=>sum+interval,0)/1000,simulatedDuringSample=simAtFirst===null?null:raw.at(-1)[6]-simAtFirst;
  window.cadenceBenchmark={initial,frames:summary(frames),update:summary(updates),render:summary(renders),
   rawColumns:['sampleMs','intervalMs','updateCalls','updateMs','renderCalls','renderMs','gameSeconds','pressure','pixelWidth','pixelHeight'],raw,
   longTasks:longTasksSupported?summary(longTasks.map(row=>row[1])):null,rawLongTasks:longTasksSupported?longTasks:null,
   overMs:Object.fromEntries([50,100,250].map(ms=>[ms,frames.filter(x=>x>ms).length])),
   samples,wallSeconds:sampledSeconds,simulatedDuringSample,progressLoss:simulatedDuringSample===null?null:1-simulatedDuringSample/sampledSeconds,
   pixels:[canvas.width,canvas.height],renderPressure:framePressure(),dead:game.dead,simulatedSeconds:game.time};
 }
 requestAnimationFrame(sample);
};`;
const original = fs.readFileSync(path.join(site,'index.html'), 'utf8');
const html = original.replace('})();</script>', probe + '\n})();</script>');
assert.notEqual(original, html);
const contentTypes = {'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.mp3':'audio/mpeg'};
const server = http.createServer((req,res) => {
 const name = new URL(req.url, 'http://localhost').pathname;
 const file = path.join(site,name);
 if (name === '/') {
  res.setHeader('Content-Type',contentTypes['.html']);
  return res.end(html);
 }
 if (name === '/api/session') {
  res.setHeader('Content-Type',contentTypes['.json']);
  return res.end('{"account":null}');
 }
 if (!/^\/[\w.-]+\.(js|css|json|webp|mp3)$/.test(name) || !fs.existsSync(file)) {
  res.writeHead(404);return res.end();
 }
 res.setHeader('Content-Type',contentTypes[path.extname(file)]);
 res.end(fs.readFileSync(file));
});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
let browser;
try {
 browser = await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,
  args:['--no-sandbox','--disable-dev-shm-usage','--enable-precise-memory-info']});
 const page = await browser.newPage({viewport,deviceScaleFactor:desktop?1:2,isMobile:!desktop,hasTouch:!desktop});
 const errors = [];
 page.on('pageerror',error => errors.push(error.message));
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.locator('#welcomeContinue').click();
 await page.waitForFunction(() => typeof startCadenceBenchmark === 'function');
 let profiler;
 if(profile){
  profiler=await page.context().newCDPSession(page);
  await profiler.send('Profiler.enable');
  await profiler.send('Profiler.start');
 }
 await page.evaluate(config => startCadenceBenchmark(config), {count,warmup,duration,quality,seed,disabled});
 console.log(JSON.stringify({phase:'started',count,warmup,duration,quality,viewport,browser:browser.version()}));
 await page.waitForFunction(() => !!window.cadenceBenchmark, undefined, {timeout:(warmup+duration+30)*1000});
 const result = await page.evaluate(() => window.cadenceBenchmark);
 if(profiler){
  const {profile:cpu}=await profiler.send('Profiler.stop');const dest=path.resolve(profile);
  fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,JSON.stringify(cpu)+'\n');
 }
 // The semver stamp is display metadata. Keep the full fingerprint and compare
 // the actual seed, RNG counts, geometry, positions and presentation separately.
 const { version: ruleVersion, ...randomIdentity }=result.initial.randomAtInit;
 assert.match(ruleVersion,/^\d+\.\d+\.\d+$/);
 const initialFullSha256=createHash('sha256').update(JSON.stringify(result.initial)).digest('hex');
 const initialSha256=createHash('sha256').update(JSON.stringify({...result.initial,randomAtInit:randomIdentity})).digest('hex');
 const report = {scope:'Headless cadence and Canvas submission, not device display or thermal telemetry',
  browser:browser.version(),cpu:os.cpus()[0]?.model,node:process.version,viewport,count,warmup,duration,quality,seed,disabled,initialSha256,initialFullSha256,ruleVersion,initialIdentitySchema:2,
  sourceSha256:createHash('sha256').update(original).digest('hex'),errors,...result};
 fs.mkdirSync(path.dirname(out),{recursive:true});
 fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({frames:result.frames,update:result.update,render:result.render,
  longTasks:result.longTasks,progressLoss:result.progressLoss,initialSha256,samples:result.samples.length,errors}));
 assert.deepEqual(errors,[]);
 assert.ok(!result.dead&&result.frames.count>0&&result.samples.every(sample=>sample.actors===count));
} finally {
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
}
