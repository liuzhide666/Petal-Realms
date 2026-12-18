import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__trialQA={
 draw(){syncHud(true);game.camera={x:game.p.x-game.width/game.zoom/2,y:game.p.y-viewHeight()/2};render()},
 terrain(region,q,projection){
  game.user='art-fixture';game.guest=true;
  const base={aurora:'garden',reef:'ocean',canopy:'jungle',blacktide:'ocean',eclipse:'hel'}[region]||region;
  const save=baseSave();save.zone=base;save.p.level=160;save.settings.quality=q;save.settings.expeditions=true;save.settings.projection=projection;
  if(['canopy','blacktide','eclipse'].includes(region)){
   save.guardians={jungle:1,ocean:1,blacktide:1};save.frontier={ruleset:F.RULESET,site:region};
  }
  initGame(save);
  const map=game.mapData[game.zone],wing=map.aurora;
  const x=['aurora','reef'].includes(region)?wing.from+550:cx;
  if(map.chunks){game.p.x=x;game.p.y=cy;syncExpeditionTiles(map)}
  const terrain=map.rocks,zoneAt=o=>globalThis.PetalTide.region(game.zone,o.x,wing?.from);
  const picked=[...terrain].filter(o=>zoneAt(o)===region).sort((a,b)=>Math.hypot(a.x-x,a.y-cy)-Math.hypot(b.x-x,b.y-cy))[0];
  if(!picked)throw Error('no actual generated stone for '+region+' zone '+game.zone);
  game.p.x=picked.x-48;game.p.y=picked.y+82;
  const snap=()=>{const r={...game.random.snapshot()};delete r.visual;return JSON.stringify({p:game.p,rocks:terrain,rng:r})};
   const before=snap(),original=globalThis.PetalFieldRestyle;
  function sequence(candidate){
   globalThis.PetalFieldRestyle=candidate?original:{...original,drawRock:()=>false};
   for(let i=0;i<24;i++){render();ctx.getImageData(0,0,1,1)}
   const a=[];
   for(let i=0;i<90;i++){const now=performance.now();render();ctx.getImageData(0,0,1,1);a.push(performance.now()-now);}
   return a;
  }
  globalThis.PetalTide.prefs.scene=true;
  this.draw();
  const results=[];
  try{for(const pair of [false,true,false]){
   const first=sequence(pair),second=sequence(!pair);
   results.push(pair?{base:second,candidate:first}:{base:first,candidate:second});
  }}finally{globalThis.PetalFieldRestyle=original;}
  return {region,q,projection,shape:terrain.length,cached:original.cacheCount(),stateUnchanged:before===snap(),results};
 }
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};

const runs=[];
const fifth=(a,p)=>[...a].sort((x,y)=>x-y)[Math.ceil(a.length*p)-1];
try{
 for(const args of [['jungle','low','depth'],['reef','high','depth']]){
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  const value=await page.evaluate(a=>__trialQA.terrain(...a),args);
  assert.ok(value.stateUnchanged&&value.cached<=12);
  const stats=value.results.map(({base,candidate})=>Object.fromEntries([['base',base],['candidate',candidate]].map(([k,values])=>[k,{p50:fifth(values,.5),p95:fifth(values,.95),p99:fifth(values,.99)}])));
  runs.push({...value,stats});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
const receipt={scope:'Software Chromium: synchronous canvas render with pixel flush. Fixed actual terrain and cached sprites, no live update, not frame cadence or physical device, no qualification.',samples:90,warmup:24,runs};
fs.writeFileSync(out+'/v20-art-material-diagnostic.json',JSON.stringify(receipt,null,2));console.log(JSON.stringify(runs.map(({region,q,stats})=>({region,q,stats}))));
