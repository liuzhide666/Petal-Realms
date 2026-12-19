import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve(process.env.PETAL_HUD_CHECKOUT||'.','site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__hudQA={
 start(){
  game.user='hud-fixture';game.guest=true;const s=baseSave();s.p.level=31;initGame(s);game.p.hp=maxHP();game.time=19;
  const map=game.mapData[game.zone], p=game.p,a=classicActor('garden','ant',p.x+98,p.y-17,F.random(6359),{level:15,rank:2});
  a.id=++mobUid;map.living=[a];game.nextSpawn=Infinity;game.nextEventAt=Infinity;
  syncHud(true);
 },
 measure(n){
  const ids=['questStrip','mobTarget','orbitBtn','hpFill','hpText','xpFill','xpText','levelBadge','slot0'];
  const nodes=ids.map($),observer=new MutationObserver(()=>{});
  for(const elem of nodes)observer.observe(elem,{subtree:true,childList:true,attributes:true,characterData:true});
  const snapshots=()=>nodes.map(e=>e.outerHTML).join('\\n');
  const a=snapshots(),start=performance.now();
  for(let i=0;i<n;i++)syncHud(true);
  const spent=performance.now()-start;
  const stable=observer.takeRecords().map(x=>x.type);
  const exact=snapshots()===a;
  const p=game.p,m=game.mapData[game.zone].living[0];
  p.hp-=29;p.xp=22;m.hp-=11;game.journal[game.zone].kills=1;game.equipped[0].cd=2.4;game.equipped[0].reloadTotal=3;game.p.orbitDirection=-1;
  syncHud(true);
  const changed=observer.takeRecords().map(x=>x.type);
  const after={hp:$('hpText').textContent,hpWidth:$('hpFill').style.width,xp:$('xpText').textContent,npc:$('mobTarget').textContent,quest:$('questStrip').textContent,state:$('slot0').querySelector('.slot-state').textContent,aria:$('slot0').getAttribute('aria-label'),orbit:$('orbitBtn').textContent};
  const source={p:Math.ceil(p.hp),max:maxHP(),xp:p.xp,foe:m.hp,percent:p.hp/maxHP()*100};
  const d=snapshots();syncHud(true);const stableAfter=observer.takeRecords().map(x=>x.type);const exactAfter=snapshots()===d;
  observer.disconnect();return {stable,exact,spent,changed,after,source,stableAfter,exactAfter};
 }
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[],requireQuiet=process.env.PETAL_HUD_REQUIRE_QUIET!=='0';
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['desktop',1280,800],['phone',390,844]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  const e=await page.evaluate(()=>{__hudQA.start();return __hudQA.measure(80)});
  check(label+' repeated sync does not change any HTML representation',e.exact&&e.exactAfter);
  check(label+' observes monitor mutations precisely',requireQuiet?e.stable.length===0&&e.stableAfter.length===0:e.stable.length>0&&e.stableAfter.length>0);
  check(label+' changing real HP, XP, targets and progress still first-update visible',e.after.hp===e.source.p+' / '+e.source.max+' HP'&&Math.abs(parseFloat(e.after.hpWidth)-e.source.percent)<1e-3&&e.after.xp.startsWith(e.source.xp+' /')&&e.after.npc.includes(String(Math.ceil(e.source.foe)))&&e.after.quest.includes('击败 1 /'));
  check(label+' actual countdown, orbit and accessible slot text immediately update',e.after.state==='2.4s'&&e.after.aria.includes('装填 2.4s')&&e.after.orbit.includes('↺')&&e.changed.length>=8);
  check(label+' stable interactive HTML updates without writes or errors',errors.length===0&&writes.length===0);
  const count=x=>Object.fromEntries([...new Set(x)].map(k=>[k,x.filter(j=>j===k).length]));
  rows.push({label,stable:e.stable.length,stableByType:count(e.stable),changed:e.changed.length,stableAfter:e.stableAfter.length,spent:e.spent,after:e.after});
  await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-hud-diff-'+engine+(requireQuiet?'':'-baseline')+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
