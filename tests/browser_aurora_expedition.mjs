import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES
 ?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const fixture=`
window.auroraQA={
 start(zone,expeditions=true,guest=true) {
  game.user='aurora-fixture';game.guest=guest;cfAccount=null;cloudSession=null;
  initGame({...baseSave(),zone,p:{level:420,xp:0,kills:0,hp:1e8},
   bag:{'nectar@3':3},frontier:F.progress({},420),
   slots:['starpetal','tideNeedle','lotusMirror','windScale','root','frost','glass','stinger','rose','shell'].map(t=>({t,r:3})),
   settings:{...DEFAULT_SETTINGS,quality:'high',movement:'keyboard',expeditions}});
  game.time=20;game.nextSpawn=game.nextEventAt=game.nextFrontierAt=Infinity;
  game.p.lastHit=-10;game.p.dashIFrames=0;
  return {width:W,height:H,portals:game.mapData[zone].portals.map(p=>[p.to,p.x,p.y])};
 },
 visit(){
  const map=game.mapData[game.zone],wing=E.AURORA_WINGS[game.zone];
  game.p.x=wing.field.x;game.p.y=wing.field.y;syncExpeditionTiles(map);followCamera(1);
  syncHud(true);render();
  return map.living.filter(m=>m.aurora).map(m=>({type:m.t,level:m.level,hp:m.hp,body:m.r,home:m.home,
   natural:F.monsterStats(m.level,m.frontier.kind,m.frontier.affix).hp,loot:combatDropSource(m).types}));
 },
 arm(){
  const map=game.mapData[game.zone],actor=map.living.find(a=>a.aurora);
  const f=actor.classicField;
  game.p.x=f.x;game.p.y=f.y;
  map.nextArcAt=0;actor.specialAt=0;
  updateFrontierMob(actor,map,215);followCamera(1);render();
  return actor.arcCast&&{...actor.arcCast};
 },
 resolve(delta){
  const map=game.mapData[game.zone],actor=map.living.find(a=>a.arcCast?.id==='aurora');
  const cast=actor.arcCast,p=game.p,hp=p.hp;
  p.x=cast.x+delta;p.y=cast.y;p.lastHit=-10;game.time=cast.impact;
  for(const e of game.equipped)if(e.t==='lotusMirror')e.cd=.5;
  updateFrontierMob(actor,map,205);followCamera(1);render();
  return {loss:hp-p.hp,casted:!actor.arcCast,effect:game.skillEffects.at(-1)?.type};
 },
 skills(){return Object.fromEntries(Object.keys(SKILL_CONFIG).map(name=>[name,skillProfile(name)]))},
 damage(){game.p.hp=maxHP()*.45;return game.p.hp},
 equipBroken(type){const e=game.equipped.find(p=>p.t===type);e.hp=0;e.cd=2},
 skill(name){const result=activeSkill(name);followCamera(1);render();
  return {result,hp:game.p.hp,shots:game.friendlyShots.length,buffs:{...game.skillBuffs},effect:game.skillEffects.at(-1)}},
 bag(){return {health:game.p.hp,count:game.bags['nectar@3']||0,readyAt:game.nectarReadyAt}},
 failWrites(){Storage.prototype.setItem=()=>{throw Error('fixture storage disabled')}},
 renderCost(){
  const p=game.p,m=game.mapData[game.zone].living.find(x=>!mobs[x.t].guardian);
  m.x=p.x+120;m.y=p.y;
  const stroke=ctx.strokeText,draw=ctx.drawImage;
  let repeatedLabels=0,reusedImages=0;
  ctx.strokeText=function(label,...args){if(label.includes(' LV '))repeatedLabels++;return stroke.call(this,label,...args)};
  ctx.drawImage=function(...args){reusedImages++;return draw.apply(this,args)};
  try{drawMob(m);drawMob(m)}
  finally{ctx.drawImage=draw;ctx.strokeText=stroke}
  const ordinary=canvas.width,setting=game.settings.quality;
  game.settings.quality='auto';frameBudget.pressure=4;sizeCanvasBuffer();
  const stressed=canvas.width;
  let stressTextures=0;
  ctx.drawImage=function(...args){stressTextures++;return draw.apply(this,args)};
  try{drawMob(m);drawMob(m)}finally{ctx.drawImage=draw}
  frameBudget.pressure=0;game.settings.quality=setting;sizeCanvasBuffer();
  return {repeatedLabels,reusedImages,ordinary,stressed,stressTextures};
 },
 effectsFrame(age){game.time+=age;followCamera(1);syncHud(true);render()},
};
`;
const src=fs.readFileSync('site/index.html','utf8');
const html=src.replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',fixture+'\n})();</script>');
assert.notEqual(src,html);
const mime={'.js':'text/javascript','.css':'text/css','.json':'application/json'};
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost'),file=path.join('site',path.basename(url.pathname));
 if(url.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(html)}
 if(url.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');return res.end('{"account":null}')}
 if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
const records=[],errors=[],out=path.resolve('artifacts/qa');
fs.mkdirSync(out,{recursive:true});
async function open(viewport,hasTouch=false){
 const page=await browser.newPage({viewport,hasTouch,isMobile:hasTouch,reducedMotion:hasTouch?'reduce':'no-preference'});
 page.setDefaultTimeout(10000);
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.locator('#welcomeContinue').click();
 await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
 return page;
}
const start=(page,zone,on=true,guest=true)=>page.evaluate(args=>auroraQA.start(...args),[zone,on,guest]);
try{
 const page=await open({width:1280,height:800});
 for(const [zone,width,low,high,hp] of [['garden',12800,255,390,1.18],['ocean',15360,420,585,1.24]]){
  const legacy=await start(page,zone,false),updated=await start(page,zone);
  assert.equal(updated.width,width,'expedition map should expand at its normal entry point');
  assert.equal(legacy.width,6800);
  assert.deepEqual(updated.portals.slice(0,legacy.portals.length),legacy.portals);
  await page.locator('#mapBtn').click();
  const route=page.locator('[data-local-route="'+zone+'.aurora"]');
  assert.equal(await route.count(),1,'new wing is reachable from the map route list');
  await route.click();
  assert.match(await page.locator('#navGuide').innerText(),zone==='garden'?/极光花境/:/镜潮礁域/);
  const actors=await page.evaluate(()=>auroraQA.visit());
  assert.ok(actors.length>=2,'new chunks spawn multiple threatened encounters');
  for(const m of actors){
   assert.ok(m.level>=low&&m.level<=high);
   assert.equal(m.hp,Math.round(m.natural*hp));
   assert.ok(m.loot.length>=3);
  }
  const cast=await page.evaluate(()=>auroraQA.arm());
  assert.equal(cast.id,'aurora');
  await page.screenshot({path:path.join(out,'aurora_'+zone+'_warning.png')});
  assert.deepEqual(await page.evaluate(()=>auroraQA.resolve(0)),{loss:0,casted:true,effect:'auroraImpact'});
  await page.evaluate(()=>auroraQA.arm());
  const struck=await page.evaluate(delta=>auroraQA.resolve(delta),(cast.r+cast.inner)/2);
  assert.ok(struck.loss>0&&struck.casted);
  records.push({zone,width,actors:actors.length,levels:actors.map(m=>m.level),contact:cast.r,inner:cast.inner});
 }
 await start(page,'garden');
 const renderCost=await page.evaluate(()=>auroraQA.renderCost());
 assert.equal(renderCost.repeatedLabels,0,'stable text should not be outlined again on every frame');
 assert.ok(renderCost.reusedImages>=2,'visible labels can be drawn from bounded cached textures');
 assert.ok(renderCost.stressed/renderCost.ordinary<.8,'the highest auto pressure reduces backing pixels even at 1x DPR');
 assert.ok(renderCost.stressTextures>renderCost.reusedImages,'stressed drawing reuses original creature shapes as well as labels');
 const skills=await page.evaluate(()=>auroraQA.skills());
 assert.equal(skills.storm.title,'极光风暴');
 assert.ok(skills.storm.range>=202);
 assert.equal(skills.volley.shots,14);
 assert.equal(skills.barrier.incoming,.5);
 assert.equal(skills.overdrive.contact,1.27);
 assert.ok(skills.heal.limit>0);
 const volley=await page.evaluate(()=>auroraQA.skill('volley'));
 assert.equal(volley.shots,14);assert.equal(volley.effect.resonant,true);
 const barrier=await page.evaluate(()=>auroraQA.skill('barrier'));
 assert.equal(barrier.buffs.barrierIncoming,.5);
 await page.evaluate(()=>auroraQA.equipBroken('lotusMirror'));
 assert.equal((await page.evaluate(()=>auroraQA.skills())).barrier.incoming,.58);
 assert.equal((await page.evaluate(()=>PetalRealmsInfo.snapshot())).skills.barrier,20);
 await page.evaluate(()=>auroraQA.skill('storm'));
 await page.evaluate(()=>auroraQA.effectsFrame(.21));
 await page.screenshot({path:path.join(out,'aurora_skills_desktop.png')});
 await page.evaluate(()=>auroraQA.damage());
 await page.locator('#bagBtn').click();
 const before=await page.evaluate(()=>auroraQA.bag());
 const dose=page.locator('#drinkNectar');
 await dose.click();
 const after=await page.evaluate(()=>auroraQA.bag());
 assert.equal(after.count,before.count-1);assert.ok(after.health>before.health);
 assert.ok(await dose.isDisabled());
 await start(page,'garden');
 await page.locator('#bagBtn').click();
 assert.ok(await dose.isDisabled(),'full health does not offer consumption');
 await page.evaluate(()=>auroraQA.damage());
 await page.locator('#protectPreview').click();
 assert.ok(await dose.isDisabled(),'protected nectar remains available for equipment only');
 await start(page,'garden',true,false);
 await page.evaluate(()=>{auroraQA.damage();auroraQA.failWrites()});
 await page.locator('#bagBtn').click();
 const pending=await page.evaluate(()=>auroraQA.bag());
 await dose.click();
 assert.deepEqual(await page.evaluate(()=>auroraQA.bag()),pending);
 await page.close();

 const phone=await open({width:390,height:844},true);
 await start(phone,'ocean');await phone.evaluate(()=>auroraQA.visit());
 await phone.evaluate(()=>auroraQA.arm());
 await phone.screenshot({path:path.join(out,'aurora_ocean_touch.png')});
 await phone.locator('#skillMenuBtn').tap();
 const button=phone.locator('[data-active="storm"]');
 assert.match(await button.getAttribute('aria-label'),/极光风暴/);
 await button.tap();
 assert.ok((await phone.evaluate(()=>PetalRealmsInfo.snapshot())).skills.storm>0);
 await phone.close();
 assert.deepEqual(errors,[]);
 const result={records,activeSkills:5,nectar:'consumed once, write failure preserves inventory and health',touch:true,errors};
 fs.writeFileSync(path.join(out,'aurora_expedition.json'),JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify(result));
}finally{await browser.close();server.close()}
