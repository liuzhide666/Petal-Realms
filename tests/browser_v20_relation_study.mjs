import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__studyQA={
 start(){game.user='study-fixture';game.guest=false;const s=baseSave();s.p.level=8;s.settings.movement='keyboard';initGame(s);game.time=6;saveGame();game.nextSpawn=game.nextEventAt=Infinity;const map=game.mapData[game.zone];map.living=[];const rows=[['ladybug',220,-39],['bee',241,38]];for(const [i,o] of rows.entries()){const [t,x,y]=o,m=classicActor('garden',t,cx+x,cy+y,F.random(311+i),{level:3,rank:1});m.id=++mobUid;m.r=16;m.hp=m.max=890;m.speed=16+i*6;m.dmg=2;map.living.push(m);}},
 read(){const q=game.relationStudy,m=game.mapData[game.zone];return {q:q&&{...q,seen:[...q.seen]},archive:game.relationArchive,t:game.time,seen:JSON.stringify(game.codex),kills:game.p.kills,actor:m.living.map(z=>({id:z.id,t:z.t,x:z.x,y:z.y,hp:z.hp})),save:localStorage.getItem('petal_realms_save_study-fixture')}},
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 wall(){const m=game.mapData[game.zone];m.rocks.push({x:cx+101,y:cy,r:46,kind:1,a:0});indexRocks(m.rocks);},
 kill(){const m=game.mapData[game.zone].living.find(z=>z.t==='bee');damageMob(m,99999,m.x,m.y);syncHud(true);},
 getZone(){return game.zone;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['observe',1280,800],['kill',390,844],['wall',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__studyQA.start());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__studyQA.read()),wait=n=>page.evaluate(t=>__studyQA.advance(t),n);
  async function codex(){if(!await page.locator('#codexBtn').isVisible())await act('#toolsMenuBtn');await act('#codexBtn');}
  await codex();
  check(label+' opens genuine read-only codex prior to observation',await page.locator('#relationStudyPanel').isVisible()&&await page.locator('#relationRegister').isDisabled());
  await page.locator('#relationFirst').selectOption('bee');await page.locator('#relationSecond').selectOption('bee');await act('#relationStart');
  check(label+' cannot record a single type as a pair', (await read()).q===null&&(await page.locator('#relationStudyStatus').textContent()).includes('不同'));
  await page.locator('#relationFirst').selectOption('ladybug');await act('#relationStart');const initial=await read();
  check(label+' both entity positions and no sightings before walking time',initial.actor.length===2&&initial.q.seen.length===0&&(await page.locator('#relationStudyHUD').textContent()).includes('未观察'));
  if(label==='wall')await page.evaluate(()=>__studyQA.wall());
  if(label==='kill')await page.evaluate(()=>__studyQA.kill());
  await wait(132);const observed=await read();
  await codex();
  if(label==='observe'){
   const e=observed.q.evidence;
   check(label+' real same two living actors coexist and move, no automatic claim',!!e&&e.witnessMotion>=4&&e.tick-e.start>=80&&observed.kills===0&&observed.archive.length===0);
   await act('#relationRegister');const done=await read();
   check(label+' explicit registration uses real habitat, no kill or save change',done.archive.length===1&&done.archive[0].first==='ladybug'&&done.archive[0].second==='bee'&&done.archive[0].x===e.x&&done.kills===0&&done.save===initial.save&&(await page.locator('#relationReceipt').textContent()).includes('花园'));
   check(label+' original Codex still contains original creature tab',await page.locator('[data-creature="bee"]').count()===1);
   rows.push({label,receipt:done.archive[0]});
  }else{
   check(label+' neither a kill nor an occluded pair creates observation evidence',!observed.q.evidence&&observed.archive.length===0&&await page.locator('#relationRegister').isDisabled()&&(label==='kill'?observed.kills===1:observed.actor.length===2&&observed.q.seen.length===0));
   rows.push({label,seen:observed.q.seen,kills:observed.kills,actor:observed.actor.length});
  }
  check(label+' no role network writes and page errors',!writes.length&&!errors.length);
  await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-relation-study-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
