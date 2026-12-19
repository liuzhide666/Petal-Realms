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
  const before=snap(),original=globalThis.PetalFieldRestyle,prior=globalThis.PetalTide.prefs.scene;
  const usedBy={};globalThis.PetalFieldRestyle={...original,drawRock(...args){const ok=original.drawRock(...args);if(ok)usedBy[args[2]]=(usedBy[args[2]]??0)+1;return ok}};
  globalThis.PetalTide.prefs.scene=false;this.draw();const fallbackUsed=Object.keys(usedBy).length;
  globalThis.PetalTide.prefs.scene=true;this.draw();const stable=before===snap();
  globalThis.PetalFieldRestyle=original;globalThis.PetalTide.prefs.scene=prior;$('toast').classList.remove('show');
  return {projection:game.settings.projection,zone:game.zone,region:zoneAt(picked),rocks:terrain.length,used:usedBy[region]??0,stable,fallbackUsed,cache:original.limits,cached:original.cacheCount()};
 }
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};

const proof=[];
try{
 for(const [zone,quality,projection] of [['garden','high','classic'],['ocean','high','classic'],['desert','low','classic'],['jungle','low','depth'],['hel','high','classic'],['ant','high','classic'],['sewer','low','depth'],['factory','high','depth'],['canopy','high','depth'],['blacktide','low','depth'],['eclipse','high','depth'],['aurora','low','classic'],['reef','high','depth'],['ocean','high','depth']]){
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  const record=await page.evaluate(([z,q,p])=>__trialQA.terrain(z,q,p),[zone,quality,projection]);
  check(zone+' actual zone',record.region===zone&&record.projection===projection);
  check(zone+' genuine world objects use original material',record.used>0&&record.rocks>0&&record.cached<=12);
  check(zone+' game state or relevant RNG has no rendering delta',record.stable);
  check(zone+' version still allows legacy fallback',record.fallbackUsed===0);
  check(zone+' no writes or page errors',!errors.length&&!writes.length);
  await page.screenshot({animations:'disabled',path:out+'/v20-art-'+zone+(projection==='depth'?'-depth':'')+'.png'});
  proof.push({zone,quality,...record});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-field-restyle.json',JSON.stringify({checks,proof},null,2));}
console.log(checks.length+' passed');
