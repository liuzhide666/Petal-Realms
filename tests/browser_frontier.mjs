import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?
 process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const probe=`window.frontierQA={
 init(payload={}){
  game.user='isolated-frontier';game.guest=false;cfAccount=null;cloudSession=null;
  const b=baseSave();
  initGame({...b,...payload,p:{...b.p,...payload.p},settings:{...b.settings,...payload.settings}});
  game.nextSpawn=Infinity;game.nextEventAt=Infinity;saveGame();
 },
 show:showModal, go:transition, state(){
  return {zone:game.zone,geom:[W,H,cx,cy],level:game.p.level,xp:game.p.xp,classic:xpNeed(game.p.level),
   need:modernXP(game.p.level),main:currentSaveSnapshot(),disk:JSON.parse(localStorage.getItem('petal_realms_save_isolated-frontier')),
   actors:game.mapData[game.zone].living.length,meta:game.frontier,mode:game.settings.projection};
 },
 profile(){return JSON.stringify({save:currentSaveSnapshot(),p:game.p,seed:game.random.snapshot()})},
 move(x,y){game.p.x=x;game.p.y=y;game.camera.x=x-game.width/game.zoom/2;game.camera.y=y-viewHeight()/2;syncExpeditionTiles(game.mapData[game.zone]);render()},
 projection(){
  const out=[];
  for(const projection of ['classic','depth']){
   game.settings.projection=projection;
   const a=proj(game.p.x,game.p.y),b=proj(game.p.x,game.p.y+240);
   out.push({dist:dist(game.p.x,game.p.y,game.p.x,game.p.y+240),screen:b[1]-a[1],factor:projectionFactor(),zoom:game.zoom});
  }
  render();return out;
 },
 chunks(){
  const m=game.mapData[game.zone];
  return {cells:m.activeCells?.split('/').length,specs:m.living.filter(a=>a.frontier).map(a=>({level:a.level,kind:a.frontier.kind})),
   rocks:m.rocks.length,ports:m.portals.map(a=>({x:a.x,y:a.y,to:a.to}))};
 },
 finish:()=>finishTraining('failed','测试撤退'), draw:render,
 sampleFrames(){
  const measurements=[];
  for(const projection of ['classic','depth']){
   game.settings.projection=projection;resize();
   const frame=[];
   for(let i=0;i<150;i++){
    const start=performance.now();update(1/60);render();
    ctx.getImageData(4,4,1,1);
    if(i>=30)frame.push(performance.now()-start);
   }
   frame.sort((a,b)=>a-b);
   measurements.push({projection,quality:game.settings.quality,actors:game.mapData[game.zone].living.length,
     count:frame.length,p50:frame[59],p95:frame[113],p99:frame[118]});
  }
  return measurements;
 },
 denySave(on){
  if(on){this.setItem=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('quota')}}
  else Storage.prototype.setItem=this.setItem;
 },
 event(){
  game.frontierEvent=F.cast('merchant',game.p,W,game.time);
  game.mode='defend'; updateFrontierEvent(); updateFrontierEvent();
  return game.frontierEvent.resolved;
 },
 guardian(){
  const m=game.mapData[game.zone].frontierBoss;
  if(!m)throw Error('boss missing');
  m.hp=m.max*.20;m.settleRetryAt=0;
  damageMob(m,1e6,m.x,m.y,true);
  return {dead:m.dead,hp:m.hp,bag:{...game.bags},clears:game.guardians[game.zone]||0,meta:game.frontier};
 },
 run(){
  const t=game.trial,map=game.mapData[game.zone],miss=[],sources={};
  for(let i=0;i<25215&&!t.result;i++){
   const p=game.p, m=map.living.find(a=>!a.dead);
   touch.atk=true;touch.def=false;
   let dx=0,dy=0;
   const cast=(game.frontierEvent&&!game.frontierEvent.resolved)?game.frontierEvent:m?.arcCast;
   if(cast&&game.time<cast.impact){
    const lane=F.anomalies[cast.id].shape==='band';
    if(lane&&Math.abs(p.y-cast.y)<cast.r+38){dx=0;dy=p.y>=cast.y?1:-1}
    else if(!lane&&dist(p.x,p.y,cast.x,cast.y)<cast.r+38){dx=p.x-cast.x;dy=p.y-cast.y;if(Math.hypot(dx,dy)<2)dy=1}
    touch.def=p.hp<maxHP()*.57;touch.atk=!touch.def;
   }else if(m?.encounter?.phase===2&&m.encounter.openUntil<=game.time){
    const n=m.encounter.nodes.filter(n=>!n.done).sort((a,b)=>dist(a.x,a.y,p.x,p.y)-dist(b.x,b.y,p.x,p.y))[0];
    if(n){dx=n.x-p.x;dy=n.y-p.y;touch.def=true;touch.atk=false}
   }else if(m){
    const x=m.x-p.x,y=m.y-p.y,len=Math.hypot(x,y)||1;
    const desired=t.loadout===1?181:144;
    const step=clamp((len-desired)/23,-1,1);
    dx=x/len*step-y/len*.25;dy=y/len*step+x/len*.25;
    if(len<95){touch.def=true;touch.atk=false}
    if(i%6===0){
     if(p.hp<maxHP()*.80)activeSkill('heal');
     if(len<165&&t.loadout===0){activeSkill('storm');if(m.encounter)activeSkill('overdrive')}
     if(len<215&&t.loadout===1&&m.encounter)activeSkill('volley');
     if(p.hp<maxHP()*.65)activeSkill('barrier');
    }
   }else{dx=cx-p.x;dy=cy-p.y}
   const norm=Math.max(1,Math.hypot(dx,dy));
   joy.id=99;joy.dx=dx/norm;joy.dy=dy/norm;
   if(i%3600===0)miss.push({t:Math.round(game.time),wave:t.wave,hp:Math.round(p.hp),mob:Math.round(m?.hp??0)});
   const hit=p.lastDamage;
   update(1/60);
   if(p.lastDamage&&p.lastDamage!==hit){
    const source=p.lastDamage.source;
    sources[source]=(sources[source]||0)+Math.round(p.lastDamage.amount);
   }
  }
  const report={result:t.result,cleared:t.cleared,elapsed:t.elapsed,times:t.times,loss:t.damageTaken,
    damage:t.damageDealt,preset:trainingState.preset,miss,deck:t.loadout,sources};
  resetInputs();return report;
 }
};`;
const html=fs.readFileSync('site/index.html','utf8').replaceAll('requestAnimationFrame(loop);','')
 .replace('seed:crypto.getRandomValues(new Uint32Array(1))[0],reports:[]','seed:157620760,reports:[]')
 .replace('})();</script>',probe+'\n})();</script>');
const mime={js:'text/javascript',css:'text/css',json:'application/json',pdf:'application/pdf'};
const server=http.createServer((req,res)=>{
 const route=new URL(req.url,'http://localhost').pathname;
 if(route==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);return}
 if(route==='/api/session'){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}
 if(!/^\/[\w.-]+$/.test(route)||!fs.existsSync('site'+route)){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',mime[route.split('.').pop()]||'application/octet-stream');
 res.end(fs.readFileSync('site'+route));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox']});
const checks=[],reports=[],errors=[],frames=[];
const out='artifacts/qa';fs.mkdirSync(out,{recursive:true});
async function check(name,fn){
 try{await fn();checks.push({name,pass:true})}
 catch(error){checks.push({name,pass:false,message:error.message});console.error(name,error.stack)}
}
let page;
async function setup(options){
 const p=await browser.newPage(options);
 p.on('pageerror',error=>errors.push(error.message));
 await p.goto('http://127.0.0.1:'+server.address().port);
 await p.locator('#welcomeContinue').click();
 await p.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
 return p;
}
const action=(method,...args)=>page.evaluate(([m,args])=>frontierQA[m](...args),[method,args]);
try{
 page=await setup({viewport:{width:1280,height:820}});
 await check('opt-in migrates XP once and allocation respects budget',async()=>{
  await action('init',{p:{level:64,xp:1200},zone:'ocean',bag:{'leaf@0':3}});
  const before=await action('state');
  assert.equal(before.meta,null);assert.deepEqual(before.geom,[6800,5000,3400,2500]);
  await action('show','expedition');await page.locator('#frontierGrowth').click();await page.locator('#confirmAccept').click();
  await page.waitForFunction(()=>frontierQA.state().meta?.growth===true);
  const grown=await action('state');
  assert.equal(grown.level,64);assert.equal(grown.xp,Math.floor(1200/before.classic*grown.need));
  assert.equal(grown.disk.frontier.growth,true);
  await page.locator('[data-specialize="ring"]').click();
  assert.equal((await action('state')).disk.frontier.ranks.ring,1);
  assert.ok(await page.locator('[data-specialize="ward"]').isDisabled());
  await action('init',(await action('state')).disk);
  assert.equal((await action('state')).xp,grown.xp);
 });
 await check('guarded, connected exploration and classic anchor persist',async()=>{
  await action('show','expedition');await page.locator('#frontierToggle').click();
  assert.deepEqual((await action('state')).geom,[9600,7200,3400,2500]);
  assert.equal(await action('go','blacktide'),false);
  await action('init',{...(await action('state')).disk,guardians:{ocean:1}});
  await action('go','blacktide');
  let row=await action('state');
  assert.equal(row.zone,'blacktide');
  assert.equal(row.disk.zone,'ocean');
  assert.equal(row.disk.frontier.site,'blacktide');
  await action('init',row.disk);
  assert.equal((await action('state')).zone,'blacktide');
  assert.equal(await action('go','eclipse'),false);
  await action('move',5680,3200);const chunk=await action('chunks');
  assert.ok(chunk.cells<=9&&chunk.specs.length<=28);
  assert.ok(chunk.specs.some(m=>m.level===620&&m.kind==='champion'));
 });
 await check('the same world distance projects differently without changing collisions',async()=>{
  const [plain,tilted]=await action('projection');
  assert.equal(plain.dist,tilted.dist);
  assert.ok(Math.abs(tilted.screen/plain.screen-tilted.factor)<1e-8);
  await page.screenshot({path:out+'/v53_frontier_terrain.png'});
  frames.push(...await action('sampleFrames'));
 });
 await check('merchant reward is atomic and settles once',async()=>{
  await action('init',{...(await action('state')).disk,bag:{'leaf@0':3}});
  await action('denySave',true);
  try{assert.equal(await action('event'),false)}finally{await action('denySave',false)}
  assert.equal((await action('state')).disk.bag['leaf@0'],3);
  assert.equal(await action('event'),true);
  const b=(await action('state')).disk.bag;
  assert.equal(b['leaf@0'],1);assert.equal(b['windScale@0'],1);
 });
 await check('guardian receipt survives, and final region has a LV999 encounter',async()=>{
  await action('move',7600,3744);
  await action('denySave',true);
  try{const failed=await action('guardian');assert.equal(failed.clears,0);assert.equal(failed.hp,1)}
  finally{await action('denySave',false)}
  const ok=await action('guardian');assert.equal(ok.dead,true);assert.equal(ok.clears,1);
  assert.ok(Object.keys(ok.bag).every(k=>Number(k.split('@')[1])<=7));
  await action('go','eclipse');await action('move',7600,3744);
  assert.ok((await action('chunks')).specs.some(m=>m.level===999&&m.kind==='apex'));
  const row=await action('state');assert.equal(row.disk.zone,'hel');
 });
 await check('paired standard presets enter real encounters and leave the main world untouched',async()=>{
  await action('init',{p:{level:80,xp:875},bag:{'leaf@0':12}});
  const main=await action('profile');
  await action('show','trials');
  await page.locator('#blacktidePreset').click();await page.locator('#confirmAccept').click();
  await page.waitForFunction(()=>document.querySelector('#zoneLabel').textContent.includes('黑潮'));
  await action('draw');
  await page.screenshot({path:out+'/v53_blacktide_preview.png'});
  reports.push(await action('run'));
  await page.locator('#compareTraining').click();
  reports.push(await action('run'));
  assert.ok(await page.locator('#trialComparison').isVisible());
  await page.locator('#exitTraining').click();
  assert.equal(await action('profile'),main);
  for(const r of reports){assert.equal(r.result,'won',JSON.stringify(r));assert.equal(r.cleared,2)}
 });
 await check('mobile expedition panel and projection setting are accessible',async()=>{
  page=await setup({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await action('init');await action('show','expedition');
  assert.ok(await page.locator('#frontierToggle').isVisible());
  const before=await action('state');
  await page.locator('#frontierOdds').click();
  assert.match(await page.locator('#frontierOddsResult').textContent(), /Eternal 0\.20%/);
  assert.deepEqual((await action('state')).main.bag,before.main.bag);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth),true);
  await page.screenshot({path:out+'/v53_mobile_panel.png'});
  await action('show','settings');await page.locator('#projectionSelect').selectOption('depth');
  assert.equal((await action('state')).disk.settings.projection,'depth');
  assert.deepEqual(errors,[]);
 });
}finally{
 fs.writeFileSync(out+'/frontier_browser.json',JSON.stringify({checks,reports,frames,errors},null,2)+'\n');
 console.log(JSON.stringify({passed:checks.filter(x=>x.pass).length,total:checks.length,reports,errors}));
 await browser.close();await new Promise(resolve=>server.close(resolve));
}
assert.ok(checks.every(x=>x.pass)&&errors.length===0);
