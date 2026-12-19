import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__codexQA={
 start(){
  game.user='codex-fixture';game.guest=false;const s=baseSave();s.p.level=35;
  s.goal={t:'leaf',r:0};initGame(s);game.codex={};game.time=37;saveGame();
  const map=game.mapData[game.zone],p=game.p;map.living=[];
  const actor=classicActor('garden','guardianGarden',p.x+260,p.y,F.random(71),{level:42,rank:1,radiusLimit:38});
  actor.id=++mobUid;actor.speed=0;actor.specialAt=Infinity;actor.shoot=Infinity;map.living.push(actor);
  game.nextSpawn=game.nextEventAt=Infinity;showModal('codex');
 },
 observe(){closeModal();update(1/60);showModal('codex');return !!game.codex.guardianGarden?.seen;},
 inspect(){return {goal:game.goal,observed:game.codex.guardianGarden,saved:JSON.parse(localStorage.getItem('petal_realms_save_codex-fixture')),inert:$('ui').inert};},
 reject(v){if(v&&!this.native){this.native=Storage.prototype.setItem;const old=this.native;Storage.prototype.setItem=function(k,v){if(k.includes('codex-fixture'))throw Error('fixture disk full');return old.call(this,k,v);};}
  else if(!v&&this.native){Storage.prototype.setItem=this.native;this.native=null;}}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['desktop',1280,800],['portrait',390,844],['short',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__codexQA.start());const read=()=>page.evaluate(()=>__codexQA.inspect()),act=id=>mobile?page.locator(id).tap():page.locator(id).click();
  const search=async val=>{await page.locator('#creatureSearch').fill(val);await act('#creatureSubmit');};
  const warning=page.locator('.creature-sheet');
  const world=()=>page.locator('#game').evaluate(c=>c.toDataURL());
  const hidden=await warning.textContent();
  check(label+' unknown masks identity and has no portrait',!hidden.includes('guardianGarden')&&!await page.locator('.creature-desk canvas').count());

  await act('[data-filter=seen]');check(label+' seen filter before native proximity has no matches',!await page.locator('[data-creature]').count()&&/无观察档案/.test(await warning.textContent()));
  await search('花园');check(label+' locked species are not searchable by unrevealed region',!await page.locator('[data-creature]').count());
  await act('#creatureClear');check(label+' physical proximity tick reveals exact real guardian',await page.evaluate(()=>__codexQA.observe()));
  const seen=await read();check(label+' near is not a kill and highest observed is real 42',seen.observed.maxLevel===42&&seen.observed.kills===0);
  await search('花园');check(label+' seen guard matches native region and exactly one portrait',await page.locator('[data-creature=guardianGarden]').isVisible()&&await page.locator('.creature-desk canvas').count()===1&&await page.locator('.creature-desk canvas').evaluate(im=>im.width===112));
  const guardCanvas=page.locator('.creature-desk canvas');
  check(label+' selected garden guard has nontransparent, varied portrait pixels',await guardCanvas.evaluate(c=>{const x=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let live=0;const colors=new Set();for(let i=0;i<x.length;i+=4)if(x[i+3]){live++;colors.add(x[i]*65536+x[i+1]*256+x[i+2]);}return live>40&&colors.size>8;}));
  const before=await world();await act('[data-filter=missing]');await act('[data-filter=seen]');
  check(label+' portrait switches leave exact game canvas unchanged',await world()===before);
  check(label+' habitat absolute consequence and gameplay caveat',/花园/.test(await warning.textContent())&&/不会增加掉落概率/.test(await warning.textContent()));
  await act('[data-filter=missing]');check(label+' filter cannot keep the guard detail and dropdown visible',!await page.locator('#codexGoalRank').count()&&!await page.locator('[data-creature=guardianGarden]').count());
  await act('[data-filter=seen]');await page.locator('#codexGoalRank').selectOption('1');
  await page.evaluate(()=>__codexQA.reject(true));await act('[data-track-drop=cactus]');
  check(label+' physical storage failure rolls back current goal and disk',((await read()).goal.t==='leaf')&&((await read()).saved.goal.t==='leaf')&&/保存失败/.test(await page.locator('#creatureGoalStatus').textContent()));
  await page.evaluate(()=>__codexQA.reject(false));await act('[data-track-drop=cactus]');
  const done=await read(),rect=await page.locator('[data-track-drop=cactus]').boundingBox();
  check(label+' successful native set saved exact cactus rank and target is at least 44px',done.goal.t==='cactus'&&done.saved.goal.r===1&&rect.height>=44);
  check(label+' keyboard or touch retains accessible focused living target and old relation',(mobile||await page.locator('[data-track-drop=cactus]').evaluate(b=>document.activeElement===b))&&await page.locator('#relationStudyPanel').count()===1);
  if(process.env.PETAL_CODEX_SCREENSHOTS){fs.mkdirSync(process.env.PETAL_CODEX_SCREENSHOTS,{recursive:true});await page.locator('#panelBody').evaluate(el=>el.scrollTop=0);await page.screenshot({path:process.env.PETAL_CODEX_SCREENSHOTS+'/'+label+'.png'});}
  check(label+' no network mutations and no page errors',!errors.length&&!writes.length);
  rows.push({label,goal:done.goal,observed:done.observed,controlHeight:rect.height});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-codex-desk-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
