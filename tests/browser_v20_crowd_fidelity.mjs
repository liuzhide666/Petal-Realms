import { createHash } from 'node:crypto';import { execFileSync } from 'node:child_process';import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.startDenseProof = ({mode, count, seed, total}) => {
 const saved=baseSave();
 saved.p.level=30;saved.settings.movement='keyboard';
 game.guest=true;game.user='crowd-proof';
 initGame(saved,seed,'arena');
 const map=game.mapData[game.zone],types=['bee','ant','scorpion','crab','spider','mecha','flower','puff','jelly','guardianOcean'].filter(t=>mobs[t]);
 game.nextSpawn=game.nextEventAt=Infinity;
 game.p.dashIFrames=500;
 map.rocks=[{x:cx+123,y:cy-210,r:70},{x:cx-130,y:cy+58,r:45}];map.portals=[];map.shrines=[];
 map.living=Array.from({length:count},(_,i)=>{
  const t=types[i%types.length],data=mobs[t],angle=i*2.399,distance=mode==='tight'?35+(i%6)*21:230+(i%8)*45;
  return {id:++mobUid,t,x:cx+Math.cos(angle)*distance,y:cy+Math.sin(angle)*distance,
   r:data.size,level:30,rank:3,band:3,hp:1e7,max:1e7,dmg:1,speed:data.speed,
   vx:0,vy:0,a:angle,turn:1,shoot:1.2,hit:0,poison:0,poisonTime:0,calmed:0,tier:0,
   specialAt:Infinity,windup:0,stunUntil:0,facing:angle};
 });
 const trace=[];
 for(let tick=0;tick<total;tick++){
  keys.clear();keys.add(['a','w','d','s'][Math.floor(tick/45)%4]);if(tick%7<3)keys.add(' ');
  if(tick%80===20)performDash();
  update(1/60);
  if(game.dead)throw new Error('Fixture died');
  trace.push([game.p.x,game.p.y,game.p.hp,game.p.kills,game.random.snapshot(),map.living.map(m=>[m.id,m.t,m.x,m.y,m.hp,m.dead,m.r,m.facing]),game.equipped.map(e=>[e.t,e.hp,e.cd]),game.bullets.length]);
 }
 keys.clear();return trace;
};
`;
const baseline=process.env.PETAL_CROWD_BASELINE||'5e6d036c49a70dcf96685393ab8ff7457d0a25d5';
const readBase=f=>execFileSync('git',['show',baseline+':site/'+f]);
let assets,html;
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return;}const f=u.pathname==='/'?null:path.basename(u.pathname);if(f&&!assets.has(f)){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?assets.get(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
const report={baseline,engine,source:{},results:[]};
const sourceHash=s=>createHash('sha256').update(s).digest('hex'),hashes=new Map();
try{
 for(const which of ['baseline','candidate']){
  const fromGit=which==='baseline',files=fromGit?execFileSync('git',['ls-tree','--name-only',baseline+':site'],{encoding:'utf8'}).trim().split('\n'):fs.readdirSync(root);
  const read=f=>fromGit?readBase(f):fs.readFileSync(path.join(root,f));
  const raw=read('index.html');
  report.source[which]=sourceHash(raw);
  assets=new Map(files.filter(f=>/\.(js|css|json)$/.test(f)).map(f=>[f,read(f)]));
  html=raw.toString().replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
  for(const count of [112,168,220])for(const mode of ['belt','tight'])for(const seed of [520,89041]){
   const errors=[],page=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'});
   page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port);
   await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
   const trace=await page.evaluate(input=>startDenseProof(input),{mode,count,seed,total:180});
   assert.equal(trace.length,180);assert.deepEqual(errors,[]);
   const key=[count,mode,seed].join('/'),hash=sourceHash(JSON.stringify(trace));
   if(fromGit)hashes.set(key,hash);else{
    assert.equal(hash,hashes.get(key),key);
    report.results.push({count,mode,seed,ticks:180,traceHash:hash});
   }
   await page.close();
  }
 }
}finally{await browser.close();await new Promise(r=>server.close(r));fs.writeFileSync(out+'/v20-crowd-fidelity-'+engine+'.json',JSON.stringify(report,null,2)+'\n');}
console.log(engine+' '+report.results.length+' paired simulations');
