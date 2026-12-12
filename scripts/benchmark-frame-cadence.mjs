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
window.startCadenceBenchmark = ({count,warmup,duration,quality}) => {
 game.user='cadence-fixture';game.guest=true;
 const save=baseSave();
 save.p.level=30;save.settings.quality=quality;save.settings.movement='keyboard';
 initGame(save);
 game.random=PetalRules.streams(520);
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
 const frames=[],updates=[],renders=[],longTasks=[],samples=[];
 const start=performance.now(),from=start+warmup*1000,until=from+duration*1000;
 const originalUpdate=update,originalRender=render;
 const measure=(next,times,args)=>{
  const now=performance.now();
  const value=next(...args);
  if(now>=from&&now<until)times.push(performance.now()-now);
  return value;
 };
 update=(...args)=>measure(originalUpdate,updates,args);
 render=(...args)=>measure(originalRender,renders,args);
 const observer=new PerformanceObserver(list=>{
  for(const e of list.getEntries())if(e.startTime>=from&&e.startTime<until)longTasks.push(e.duration);
 });
 observer.observe({type:'longtask'});
 const summary=values=>{
  const sorted=values.toSorted((a,b)=>a-b);
  const quantile=p=>sorted[Math.ceil(sorted.length*p)-1]??null;
  return {count:sorted.length,p50:quantile(.50),p95:quantile(.95),p99:quantile(.99),max:sorted.at(-1)??null};
 };
 let prior=start,lastSample=from-10000;
 function sample(now){
  if(prior>=from&&now<until)frames.push(now-prior);
  prior=now;
  if(now>=from&&now-lastSample>=10000){
   lastSample=now;
   samples.push({wallSeconds:(now-from)/1000,simulatedSeconds:game.time,actors:map.living.length,
    particles:game.particles.length,shots:game.friendlyShots.length,bullets:game.bullets.length,
    labels:game.floats.length,hitEffects:game.hitEffects?.length||0,
    heapBytes:performance.memory?.usedJSHeapSize??null,pressure:framePressure(),dpr:game.dpr});
  }
  if(now<until){requestAnimationFrame(sample);return}
  update=originalUpdate;render=originalRender;observer.disconnect();
  window.cadenceBenchmark={frames:summary(frames),update:summary(updates),render:summary(renders),
   longTasks:summary(longTasks),samples,wallSeconds:(now-from)/1000,pixels:[canvas.width,canvas.height],
   renderPressure:framePressure(),dead:game.dead,simulatedSeconds:game.time};
 }
 requestAnimationFrame(sample);
};`;
const original = fs.readFileSync('site/index.html', 'utf8');
const html = original.replace('})();</script>', probe + '\n})();</script>');
assert.notEqual(original, html);
const contentTypes = {'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.mp3':'audio/mpeg'};
const server = http.createServer((req,res) => {
 const name = new URL(req.url, 'http://localhost').pathname;
 const file = path.join('site',name);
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
 await page.evaluate(config => startCadenceBenchmark(config), {count,warmup,duration,quality});
 console.log(JSON.stringify({phase:'started',count,warmup,duration,quality,viewport,browser:browser.version()}));
 await page.waitForFunction(() => !!window.cadenceBenchmark, undefined, {timeout:(warmup+duration+30)*1000});
 const result = await page.evaluate(() => window.cadenceBenchmark);
 const report = {scope:'Headless cadence and Canvas submission, not device display or thermal telemetry',
  browser:browser.version(),cpu:os.cpus()[0]?.model,node:process.version,viewport,count,warmup,duration,quality,
  sourceSha256:createHash('sha256').update(original).digest('hex'),errors,...result};
 fs.mkdirSync(path.dirname(out),{recursive:true});
 fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({frames:result.frames,update:result.update,render:result.render,
  longTasks:result.longTasks,samples:result.samples.length,errors}));
 assert.deepEqual(errors,[]);
 assert.ok(!result.dead&&result.frames.count>0&&result.samples.every(sample=>sample.actors===count));
} finally {
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
}
