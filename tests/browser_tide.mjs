// Isolated fixture. No production accounts, progress writes or remote assets.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?
 process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const fixture=`
window.tideQA={
 start(key,depth=false){
  if(modal)closeModal();
  const zone=({aurora:'garden',reef:'ocean'})[key]||key;
  game.user='tide-fixture';game.guest=true;cfAccount=null;cloudSession=null;
  const old=crypto.getRandomValues;crypto.getRandomValues=b=>{b[0]=1100;return b};
  try{initGame({...baseSave(),zone:F.anchor(zone),p:{level:zone==='garden'&&key==='garden'?12:998,xp:0,kills:5,hp:99999},
    guardians:{jungle:1,ocean:1,blacktide:1},frontier:{ruleset:F.RULESET,site:zone},
    settings:{...DEFAULT_SETTINGS,expeditions:true,movement:'keyboard',projection:depth?'depth':'classic',quality:'high'}})
  }finally{crypto.getRandomValues=old}
  const map=game.mapData[game.zone],p=game.p;
  game.nextSpawn=game.nextEventAt=game.nextFrontierAt=Infinity;game.time=20;
  if(key!==zone){p.x=map.aurora.field.x;p.y=map.aurora.field.y}
  if(key==='garden'||key==='ocean'){p.x=3400;p.y=2500}
  syncExpeditionTiles(map);followCamera(1);syncHud(true);render();
  return {zone:game.zone,width:W,wings:!!map.aurora,x:p.x,y:p.y,actual:PetalTide.region(game.zone,p.x,map.aurora?.from)};
 },
 draw(){render();PetalScore.tick(game,true)},
 equipPreview(){
  selectedDeck=0;game.slots[0]={t:'soil',r:0};game.p.hp=maxHP();
  const hp=game.p.hp,preview=loadoutCost('basic@0',0);
  const cap=maxHP(game.p.level,[{t:'basic',r:0},...game.slots.slice(1)]);
  const stable=game.p.hp===hp&&game.slots[0].t==='soil';
  return {hp,cap,preview,stable};
 },
 capture(){return JSON.stringify({stream:game.random.snapshot(),save:currentSaveSnapshot(),rocks:game.mapData[game.zone].rocks.map(o=>[o.x,o.y,o.r])})},
 ring(){
  const c=F.cast('aurora',game.p,W,game.time);
  const enemy=game.mapData[game.zone].living.find(m=>m.aurora);
  if(enemy){enemy.arcCast=c;render()}
  return [0,47.99,48,100,168,168.01].map(x=>F.hazardAt(c,c.x+x,c.y));
 },
 skill(id){
  if(id==='heal')game.p.hp*=.5;
  const ok=activeSkill(id);game.time+=.13;render();return ok;
 },
 current(name){if(modal)closeModal();openPanel(name,0)},
 close(){closeModal()},
 advance(){PetalScore.tick(game,true);return PetalScore.status()},
 mute(){PetalScore.tick(game,false);return PetalScore.status()}
};
`;
const src=fs.readFileSync('site/index.html','utf8');
const html=src.replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',fixture+'\n})();</script>');
const out=path.resolve(process.env.PETAL_TIDE_SHOTS||'artifacts/qa/tide');fs.mkdirSync(out,{recursive:true});
const mime={'.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.mp3':'audio/mpeg'};
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(html)}
 if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');return res.end('{"account":null}')}
 const file=path.join('site',path.basename(u.pathname));
 if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
const report={maps:[],screens:[],errors:[],audio:[],requests:0};
const zones=['garden','ocean','desert','jungle','hel','ant','sewer','factory','canopy','blacktide','eclipse','aurora','reef'];
async function open(width,height,mobile=false,broken=false){
 const p=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:mobile?'reduce':'no-preference'});
 p.setDefaultTimeout(12000);
 p.on('pageerror',e=>report.errors.push(e.message));
 p.on('request',r=>{if(r.url().includes('tide-bank'))report.requests++});
 if(broken)await p.route(/tide-.*\.(mp3|webp)/,r=>r.abort());
 await p.goto('http://127.0.0.1:'+server.address().port);
 if(!broken)await shot(p,'welcome-'+width);
 await p.locator('#welcomeContinue').click();
 await p.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
 if(!broken)await shot(p,'gate-'+width);
 return p
}
async function shot(p,id){
 await p.screenshot({path:path.join(out,id+'.jpg'),quality:87,animations:'disabled'})
}
const start=(p,key,depth=false)=>p.evaluate(([z,d])=>tideQA.start(z,d),[key,depth]);
const panel=(p,k)=>p.evaluate(k=>tideQA.current(k),k);
async function click(p,key){await p.locator('#tide-'+key).click()}
try{
 const p=await open(1366,768);
 for(const z of zones){
  const row=await start(p,z);assert.equal(row.actual,z);
  const before=await p.evaluate(()=>tideQA.capture());
  await p.evaluate(()=>tideQA.draw());
  assert.equal(await p.evaluate(()=>tideQA.capture()),before);
  await shot(p,z);report.maps.push(row);
 }
 assert.equal(report.requests,0);
 for(const z of ['aurora','reef'])for(const depth of [false,true]){
  await start(p,z,depth);
  assert.deepEqual(await p.evaluate(()=>tideQA.ring()),[false,false,true,true,true,false]);
  await shot(p,z+'-ring-'+depth);
 }
 for(const skill of ['storm','heal','barrier','volley','overdrive']){
  await start(p,'garden');assert.ok(await p.evaluate(id=>tideQA.skill(id),skill));await shot(p,'spell-'+skill)
 }
 await start(p,'garden');
 await panel(p,'settings');await shot(p,'settings');
 const snap=await p.evaluate(()=>tideQA.capture());
 for(const option of ['scene','models','fx','ui']){
  await click(p,option);await p.evaluate(()=>tideQA.draw());
  assert.equal(await p.evaluate(k=>PetalTide.prefs[k],option),false);
  await click(p,option);
 }
 assert.equal(await p.evaluate(()=>tideQA.capture()),snap);
 await click(p,'audio');
 await p.waitForFunction(()=>PetalScore.status().ready&&PetalScore.status().state==='running');
 assert.equal(report.requests,1);
 await click(p,'silent');
 assert.equal(await p.evaluate(()=>PetalScore.status().muted),true);
 await click(p,'silent');
 assert.equal(await p.evaluate(()=>PetalScore.status().muted),false);
 await p.locator('#tide-air').fill('0');
 assert.equal(await p.evaluate(()=>PetalTide.prefs.air),0);
 await p.evaluate(()=>tideQA.close());
 for(const z of zones){
  await start(p,z);
  await p.waitForFunction(z=>tideQA.advance().zone===z,z);
  report.audio.push(await p.evaluate(()=>PetalScore.status()));
 }
 assert.equal(await p.evaluate(()=>tideQA.mute().playing),false);
 await panel(p,'settings');await click(p,'audio');
 assert.equal(await p.evaluate(()=>PetalScore.status().muted),true);
 await p.evaluate(()=>tideQA.close());
 await start(p,'garden');
 const tabs=await p.locator('.panel-nav button').evaluateAll(a=>a.map(b=>b.dataset.panel));
 assert.equal(tabs.length,14);
 for(const tab of tabs){await panel(p,tab);assert.ok(await p.locator('#panelTitle').innerText());await shot(p,'tab-'+tab)}
 await panel(p,'codex');
 const book=p.locator('.tide-specimens');
 await book.locator('summary').click();
 report.petals=await book.locator('option').count();
 for(const key of await book.locator('option').evaluateAll(opts=>opts.map(o=>o.value))){
  await book.locator('select').selectOption(key);
  assert.ok(await book.locator('h3').innerText());
  assert.ok(await book.locator('canvas').evaluate(c=>c.getContext('2d').getImageData(0,0,288,288).data.some(v=>v)));
 }
 await book.locator('select').selectOption('prism');
 await shot(p,'specimen');
 await panel(p,'map');
 const folio=p.locator('.tide-folio'),title=folio.locator('h3');
 const initial=await title.innerText(),save=await p.evaluate(()=>tideQA.capture());
 report.notes=[];
 await folio.evaluate(e=>e.scrollIntoView({block:'center'}));await shot(p,'folio');
 for(let i=0;i<13;i++){
  report.notes.push(await title.innerText());
  await folio.locator('[aria-label="下一篇"]').click();
 }
 assert.equal(new Set(report.notes).size,13);assert.equal(await title.innerText(),initial);
 await folio.locator('[aria-label="上一篇"]').click();
 assert.equal(await title.innerText(),report.notes.at(-1));
 assert.equal(await p.evaluate(()=>tideQA.capture()),save);
 assert.equal(await p.locator('.world-map image').count(),11);
 await p.locator('.world-map text').filter({hasText:'海洋'}).click();
 assert.equal(await p.locator('#panelLayer').isHidden(),true);
 report.cost=await p.evaluate(()=>tideQA.equipPreview());
 const {hp,cap,preview,stable}=report.cost;
 assert.ok(stable&&hp>cap&&preview.includes('从 '+hp+' 降至 '+cap)&&preview.includes('2.5'));
 await p.close();
 const q=await open(1366,768),play=q.locator('#tidePrelude');
 await play.click();
 await q.waitForFunction(()=>{PetalScore.tick({active:false},false);return PetalScore.status().zone==='title'&&PetalScore.status().voices>0});
 report.title=await q.evaluate(()=>PetalScore.status());assert.equal(report.title.muted,false);
 await play.click();
 assert.ok(await q.evaluate(()=>!PetalScore.status().playing&&!PetalTide.prefs.audio));
 await q.close();
 for(const [w,h] of [[320,568],[390,844],[844,390],[568,320]]){
  const m=await open(w,h,true);await start(m,'reef',true);
  assert.deepEqual(await m.evaluate(()=>tideQA.ring()),[false,false,true,true,true,false]);
  await shot(m,'touch-'+w);await panel(m,'settings');await shot(m,'settings-'+w);
  const dims=await m.evaluate(()=>['#panelBody','#tide-scene','#tide-audio','#panelClose'].map(s=>{
   const e=document.querySelector(s);return [s,e.clientWidth,e.scrollWidth,e.getBoundingClientRect().height]
  }));
  report.screens.push({w,h,dims});assert.ok(dims[0][2]<=dims[0][1]+1);
  for(const row of dims.slice(1))assert.ok(row[3]>=44);
  await click(m,'fx');await click(m,'fx');await click(m,'left');await m.locator('#panelClose').click();
  const bounds=await m.evaluate(()=>['#joystick','#touchDash','#touchDef','#touchAtk'].map(id=>{
   const r=document.querySelector(id).getBoundingClientRect();
   return [r.left,r.right,r.top,r.bottom,r.width,r.height]
  }));
  assert.ok(bounds.slice(1).every(r=>r[1]<=bounds[0][0]&&r[4]>=44&&r[5]>=44));
  assert.ok(bounds.every(r=>r[0]>=0&&r[1]<=w&&r[2]>=0&&r[3]<=h));
  await shot(m,'left-'+w);
  for(const tab of ['map','codex']){
   await panel(m,tab);
   if(tab==='codex')await m.locator('.tide-specimens summary').tap();
   else await m.locator('.tide-folio [aria-label="下一篇"]').tap();
   await m.locator('.tide-folio').evaluate(e=>e.scrollIntoView({block:'center'}));
   await shot(m,tab+'-'+w);
   assert.ok(await m.locator('#panelBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1),tab+' '+w);
  }
  await m.close()
 }
 const fault=await open(390,844,true,true);await start(fault,'aurora');
 await panel(fault,'settings');await click(fault,'audio');
 await fault.waitForFunction(()=>document.getElementById('tideNotice').textContent.includes('采样'));
 await fault.evaluate(()=>tideQA.close());
 assert.deepEqual(await fault.evaluate(()=>tideQA.ring()),[false,false,true,true,true,false]);
 await fault.close();assert.deepEqual(report.errors,[]);
 report.passed=true;console.log({maps:report.maps.length,screens:report.screens.length,audio:report.audio.length,tabs:tabs.length,errors:report.errors});
}finally{
 fs.writeFileSync(path.join(out,'tide_browser.json'),JSON.stringify(report,null,2));
 await browser.close();server.close()
}
