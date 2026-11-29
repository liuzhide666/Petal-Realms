// A reproducible synthetic local benchmark, not a hardware/mobile certification.
import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import os from 'node:os';import crypto from 'node:crypto';import {execFileSync} from 'node:child_process';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const baselineCommit=execFileSync('git',['rev-parse','--verify',(process.argv[2]||'27590a9599e3649fc9763bcf95daa46020ef1a72')+'^{commit}'],{encoding:'utf8'}).trim();
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
let source='',assets=new Map();
const bodyCount=Number(process.env.PETAL_BENCH_ACTORS||112);
if(![112,168].includes(bodyCount))throw new RangeError('PETAL_BENCH_ACTORS must be 112 or 168');

const probe=`window.__perfQA={sample(quality,effects){game.user='perf-fixture';game.guest=true;const save=baseSave();save.p.level=30;save.settings.quality=quality;save.settings.movement='keyboard';initGame(save);game.random=globalThis.PetalRules.streams(520);game.nextSpawn=Infinity;game.nextEventAt=Infinity;game.p.dashIFrames=1e6;const map=game.mapData[game.zone];map.rocks=[];map.decor=[];map.shrines=[];map.landmarks=[];map.portals=[];const types=Object.keys(mobs);map.living=Array.from({length:${bodyCount}},(_,i)=>{const t=types[i%types.length],def=mobs[t],a=i*2.399,d=250+(i%8)*37;return{id:++mobUid,t,x:cx+Math.cos(a)*d,y:cy+Math.sin(a)*d,r:def.size,level:30,rank:3,band:3,hp:1e8,max:1e8,dmg:1,speed:def.speed,vx:0,vy:0,a,turn:1,shoot:1.2,hit:0,poison:0,poisonTime:0,calmed:0,tier:0,specialAt:Infinity,windup:0,stunUntil:0,facing:a}});const frames=[],updates=[],renders=[],flushes=[];let maximumShots=0;
for(let i=0;i<180;i++){if(effects){game.skillEffects=Array.from({length:12},(_,k)=>({type:['storm','heal','volley','barrier','overdrive'][k%5],x:game.p.x,y:game.p.y,radius:k%5===0?170:54,start:game.time-.2,duration:.8}));game.skillBuffs={barrier:game.time+4.5,overdrive:game.time+7}}const start=performance.now();update(1/60);const updated=performance.now();render();const rendered=performance.now();ctx.getImageData(0,0,1,1);const flushed=performance.now(),ms=flushed-start;if(i>=30){frames.push(ms);updates.push(updated-start);renders.push(rendered-updated);flushes.push(flushed-rendered)}maximumShots=Math.max(maximumShots,game.bullets.length)}const timing=a=>{a.sort((x,y)=>x-y);return{p50:a[Math.floor(a.length*.5)],p95:a[Math.floor(a.length*.95)],p99:a[Math.floor(a.length*.99)]}};const phases={update:timing(updates),renderSubmission:timing(renders),pixelFlush:timing(flushes)};frames.sort((a,b)=>a-b);return{phases,quality,effects,frames:frames.length,p50:frames[Math.floor(frames.length*.5)],p95:frames[Math.floor(frames.length*.95)],p99:frames[Math.floor(frames.length*.99)],max:frames.at(-1),remainingMobs:map.living.length,maximumShots,alive:!game.dead}}};`;
const server=http.createServer((req,res)=>{
 const {pathname}=new URL(req.url,'http://localhost');
 if(pathname.startsWith('/api/')){
  res.setHeader('Content-Type','application/json');res.end('{"account":null}');return;
 }
 if(pathname==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(source);return;}
 const file=pathname.slice(1);
 if(!assets.has(file)){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(file)]);
 res.end(assets.get(file));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
const report={scope:'Synthetic '+bodyCount+'-body clear arena, fixed60Hz update + Canvas render + pixel-read flush, 30 warmups and150 samples; headless Linux, not device FPS/battery/thermal acceptance. Stress effects are newly rendered only in candidate.',cpu:os.cpus()[0]?.model,platform:os.platform(),node:process.version,browser:browser.version(),results:[]};
try{
 for(const baseline of [true,false]){
  const read=file=>baseline?execFileSync('git',['show',baselineCommit+':site/'+file]):fs.readFileSync(path.join(root,file));
  const files=baseline?execFileSync('git',['ls-tree','--name-only',baselineCommit+':site'],{encoding:'utf8'}).trim().split('\n'):fs.readdirSync(root);
  assets=new Map(files.filter(name=>/\.(js|css|json)$/.test(name)).sort().map(name=>[name,read(name)]));
  const raw=read('index.html');
  source=raw.toString().replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
  const assetHashes=Object.fromEntries([...assets].map(([name,bytes])=>[name,sha(bytes)]));
  for(const quality of ['low','high'])for(const effects of [false,true]){
   const page=await browser.newPage({viewport:{width:960,height:640},deviceScaleFactor:1});
   const errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   page.on('response',response=>{if(response.status()>=400)errors.push(response.url()+' '+response.status())});
   await page.goto('http://127.0.0.1:'+server.address().port);
   await page.locator('#welcomeContinue').click();
   await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
   const result=await page.evaluate(([q,e])=>__perfQA.sample(q,e),[quality,effects]);
   if(errors.length)throw Error(errors.join('\n'));
   report.results.push({baseline,sourceCommit:baseline?baselineCommit:null,sourceSha256:sha(raw),assetHashes,...result});
   await page.close();
  }
 }
fs.writeFileSync(out+'/runtime_performance_'+bodyCount+'.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));}finally{await browser.close();server.close()}
