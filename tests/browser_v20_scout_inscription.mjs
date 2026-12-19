import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__scoutQA={
 start(){game.user='scout-fixture';game.guest=false;const s=baseSave();s.p.level=30;initGame(s);game.p.x=cx;game.p.y=cy;game.time=37;saveGame();showModal('fieldJournal');
 const p=game.p,map=game.mapData[game.zone],target=scoutHeading(),dx=target.x-p.x,dy=target.y-p.y,len=Math.hypot(dx,dy),ax=dx/len,ay=dy/len;
 const place=(d,t,r)=>({x:p.x+ax*d,y:p.y+ay*d,t,r});
 map.living=[{...place(160,'bee',30),id:11,level:10,dead:false},{...place(610,'scorpion',30),id:12,level:50,dead:false},{...place(-160,'beetle',20),id:13,level:5,dead:false},{...place(150,'crab',36),id:14,level:45,dead:true}];
 game.drops=[{...place(195,'leaf',1),life:25},{...place(218,'bubble',1),life:-1},{...place(-149,'shell',1),life:25},{...place(770,'fang',1),life:25}];
 renderModal();
 },
 read(){return {note:game.fieldJournal.scout,active:PetalScoutInscription.active(game.fieldJournal.scout,game.zone,game.time),saved:localStorage.getItem('petal_realms_save_scout-fixture'),random:game.random.snapshot(),zone:game.zone,track:game.navTarget,level:game.p.level,current:JSON.stringify(currentSaveSnapshot()),lastZone:game.fieldJournal.scoutPreviousZone};},
 expire(){game.time=game.fieldJournal.scout.expires;renderModal()},
 draw(){const out=[];const c={save(){},restore(){},beginPath(){},moveTo(x,y){out.push([x,y]);},lineTo(){},closePath(){},fill(){},stroke(){}};PetalScoutInscription.draw(c,PetalScoutInscription.active(game.fieldJournal.scout,game.zone,game.time),()=>true);return out;},
 go(){const portal=game.mapData[game.zone].portals.find(x=>routeDestinations(game.zone).some(([to])=>to===x.to));closeModal();game.p.x=portal.x;game.p.y=portal.y;game.portalCool=0;for(let tick=0;tick<60&&game.zone==='garden';tick++)updatePortals(1/60,game.mapData[game.zone]);showModal('fieldJournal');},
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};





const rows=[];
try{
 for(const [label,width,height,kind] of [['desktop',1280,800,'danger'],['phone',390,844,'loot']]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__scoutQA.start());const before=await page.evaluate(()=>__scoutQA.read());
  const tool=page.locator('#scout-'+kind);
  check(label+' distinct choices from the actual launch area',await page.locator('#scout-danger').isEnabled()&&await page.locator('#scout-loot').isEnabled()&&(await page.locator('#scoutStatus').textContent()).includes('侦察朝向'));
  if(mobile)await tool.tap();else await tool.click();
  const after=await page.evaluate(()=>__scoutQA.read()),card=page.locator('[aria-labelledby="scoutTitle"]');
  check(label+' sees only its real in-range same-kind candidate',after.note.kind===kind&&after.note.points.length===1&&await card.locator('#scoutEvidenceList li').count()===1&&await page.locator('#scout-danger').count()===0&&await page.locator('#scout-loot').count()===0);
  check(label+' same real bag, quest, nav, save and RNG',after.current===before.current&&after.saved===before.saved&&JSON.stringify(after.random)===JSON.stringify(before.random));
  const marks=await page.evaluate(()=>__scoutQA.draw());check(label+' only one marker for the one accepted point',marks.length===1);
  if(kind==='danger'){
   await page.evaluate(()=>__scoutQA.expire());const stale=await page.evaluate(()=>__scoutQA.read());
   check(label+' exact expiry removes evidence and does not grant second selection',!stale.active&&await card.locator('#scoutEvidenceList li').count()===0&&await page.locator('#scout-danger').isDisabled()&&(await page.locator('#scoutStatus').textContent()).includes('已过期'));
  }else{
   await page.evaluate(()=>__scoutQA.go());const relocated=await page.evaluate(()=>__scoutQA.read());
   check(label+' actually crossed a portal then old note cleared',relocated.zone!=='garden'&&relocated.lastZone==='garden'&&!relocated.note&&await card.locator('#scoutEvidenceList li').count()===0&&(await card.textContent()).includes('随传送失效'));
  }
  check(label+' no page errors or remote writes',!errors.length&&!writes.length);
  rows.push({label,engine,note:after.note,marks});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-scout-inscription-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
