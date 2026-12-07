import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url),{chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES
 ?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const probe=[
 "window.returnQA={",
 " start(low=false){game.guest=true;game.user='return-fixture';cfAccount=null;cloudSession=null;",
 "  initGame({...baseSave(),p:{level:14,xp:9,kills:100,hp:33},bag:{'leaf@3':9},",
 "   settings:{...DEFAULT_SETTINGS,movement:'keyboard',quality:low?'low':'high',motion:low?'reduced':'auto'}});",
 "  game.time=8;game.p.venomUntil=11;game.p.venomSource='主线毒伤';showModal('trials');return this.main();},",
 " main(){return {save:currentSaveSnapshot(),time:game.time,zone:game.zone,poison:game.p.venomUntil,random:game.random.snapshot()};},",
 " open(){showModal('trials')},",
 " state(){const t=game.trial,r=t?.returnRun;return {zone:game.zone,phase:r?.phase,carrying:r?.carrying,",
 "  hp:game.p.hp,seed:r?.seed,points:r?.points,deck:t?.loadout,report:t?.report,bag:{...game.bags},",
 "  chronicle:game.chronicle,standardEnemies:game.mapData[game.zone].living.map(m=>[m.t,m.id,m.x,m.y]),",
 "  time:game.time,trail:r?returnTrials.trail(r):[],posed:{x:game.p.x,y:game.p.y,r:game.p.r}};},",
 " frame(n=1){for(let i=0;i<n;i++)update(1/60);syncHud(true);render();return this.state();},",
 " fatal(){game.p.hp=.001;game.p.venomUntil=game.time+1;game.p.venomSource='模拟毒伤';},",
 " atLimit(seconds=1/120){game.time=returnTrials.limit-seconds;},",
 " near(point){return Math.hypot(game.p.x-point.x,game.p.y-point.y)},",
 " walk(to,within=43){",
 "  const p=game.p,map=game.mapData[game.zone],startZone=game.zone;let total=0;",
 "  const sep=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),r=p.r+7;",
 "  const free=(x,y)=>x>=r+28&&x<W-r-28&&y>=r+28&&y<H-r-28&&",
 "   nearbyRocks(map.rocks,x,y,r).every(o=>Math.hypot(o.x-x,o.y-y)>o.r+r);",
 "  const straight=(a,b)=>{const n=Math.ceil(sep(a,b)/12);for(let i=1;i<=n;i++)",
 "   if(!free(a.x+(b.x-a.x)*i/n,a.y+(b.y-a.y)*i/n))return false;return true;};",
 "  const size=44, ix=Math.round(p.x/size), iy=Math.round(p.y/size), queue=[],prev=new Map();",
 "  const add=(x,y,from)=>{const id=x+','+y;if(prev.has(id)||!free(x*size,y*size))return;",
 "   queue.push({x,y,id,at:{x:x*size,y:y*size}});prev.set(id,from);};",
 "  let way=[to];",
 "  if(!straight(p,to)){",
 "   for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)if(straight(p,{x:(ix+i)*size,y:(iy+j)*size}))add(ix+i,iy+j,null);",
 "   let reached=null;const cells=new Map();",
 "   for(let i=0;i<queue.length;i++){const a=queue[i];cells.set(a.id,a);",
 "    if(sep(a.at,to)<within*.8||straight(a.at,to)){reached=a;break;}",
 "    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]])",
 "     if(straight(a.at,{x:(a.x+dx)*size,y:(a.y+dy)*size}))add(a.x+dx,a.y+dy,a.id);",
 "   }",
 "   if(!reached)throw Error('No approach to '+to.label+' in '+startZone);",
 "   way=straight(reached.at,to)?[to]:[];",
 "   while(reached){way.unshift(reached.at);const id=prev.get(reached.id);reached=id?cells.get(id):null}",
 "  }",
 "  for(const [i,point] of way.entries()){const tolerance=i===way.length-1?within:10;let steps=0;",
 "   while(sep(p,point)>tolerance&&!game.dead&&game.zone===startZone&&steps<3500){",
 "    const d=sep(p,point);joy.id=-99;joy.dx=(point.x-p.x)/d;joy.dy=(point.y-p.y)/d;update(1/60);steps++;total++;",
 "    if(game.trial.report)break;",
 "   }",
 "   if(game.zone!==startZone)break;",
 "   if(game.dead||sep(p,point)>tolerance)throw Error('Could not walk to '+to.label+' at '+point.x+','+point.y+' phase '+game.trial.returnRun.phase+' · '+game.p.hp+' HP');",
 "  }resetInputs();syncHud(true);render();return total;",
 " },",
 "};"
].join('\n');
const site=path.resolve('site');
const html=fs.readFileSync(site+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost'),file=path.join(site,path.basename(url.pathname));
 if(url.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}
 if(url.pathname==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);return}
 if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return}
 const type={'.js':'text/javascript','.css':'text/css','.json':'application/json'}[path.extname(file)];
 res.setHeader('Content-Type',type||'application/octet-stream');res.end(fs.readFileSync(file));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
const results=[],out='artifacts/qa';
fs.mkdirSync(out,{recursive:true});
const types=['returnGarden','returnOcean'];
async function openPage(width,height,touch){
 const page=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch,reducedMotion:touch?'reduce':'no-preference'});
 page.setDefaultTimeout(10000);
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.locator('#welcomeContinue').click();
 await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
 return {page,errors};
}
const state=page=>page.evaluate(()=>returnQA.state());
const step=(page,n)=>page.evaluate(n=>returnQA.frame(n),n);
async function begin(page,type,route,seed,mode='standard'){
 await page.locator('#returnRoute').selectOption(route);
 await page.locator('#returnMode').selectOption(mode);
 await page.locator('#returnSeed').selectOption(String(seed));
 await page.locator('[data-return-trial="'+type+'"]').click();
 await page.locator('#confirmAccept').click();
 await page.waitForFunction(()=>!!returnQA.state().phase);
}
async function interact(page,touch=false){
 if(touch)await page.locator('#returnTrialAct').tap();
 else await page.keyboard.press('y');
 return step(page,1);
}
async function walk(page,point,radius){
 return page.evaluate(([p,r])=>returnQA.walk(p,r),[point,radius]);
}
async function complete(page,type,touch=false){
 let s=await state(page);
 for(const point of s.trail.slice(1))await walk(page,point);
 if(type==='returnGarden'){
  s=await interact(page,touch);
  assert.equal(s.carrying,true);
  assert.deepEqual(s.bag,{});assert.equal(s.chronicle,null);
  for(const point of s.trail.slice(1))await walk(page,point);
 }else{
  s=await step(page,56);
  assert.equal(s.zone,'garden');assert.equal(s.phase,'landed');
  assert.equal(s.report,undefined,'arrival is not delivery');
  await walk(page,s.points.receiver);
 }
 const finished=await interact(page,touch);
 assert.equal(finished.report.result,'won');
 assert.equal(finished.phase,'ended');assert.deepEqual(finished.bag,{});
 const run=finished.report.returnRun;
 assert.equal(run.outboundTicks+(type==='returnGarden'?run.returnTicks:run.landingTicks),finished.report.elapsedTicks);
 return finished.report;
}
try{
 const {page,errors}=await openPage(1280,800,false);
 const main=await page.evaluate(()=>returnQA.start());
 for(const type of types)for(const route of ['short','long'])for(const seed of [1100,2101,4180]){
  await begin(page,type,route,seed);
  const initial=await state(page);
  assert.ok(initial.standardEnemies.length>0);
  const a=await complete(page,type);
  assert.equal(a.seed,seed);assert.equal(a.returnRun.initialRoute,route);
  await page.locator('#compareTraining').click();
  assert.deepEqual((await state(page)).standardEnemies,initial.standardEnemies);
  const b=await complete(page,type);
  assert.equal(b.seed,seed);assert.equal(b.returnRun.initialRoute,route);
  assert.notEqual(a.deck,b.deck);
  assert.equal(a.startBuild.slots.length,b.startBuild.slots.length);
  assert.notDeepEqual(a.startBuild.slots,b.startBuild.slots);
  assert.notEqual(a.startBuild.walkSpeed,b.startBuild.walkSpeed);
  assert.match(await page.locator('#trialComparison').innerText(),/起步配装有 [1-9]\d* 格差异/);
  for(const report of [a,b])results.push({type,route,seed,deck:report.deck,report:report.returnRun,ticks:report.elapsedTicks});
  await page.locator('#exitTraining').click();
  assert.deepEqual(await page.evaluate(()=>returnQA.main()),main);
  await page.locator('#trainingFromPause').click();
 }
 assert.equal(results.length,24);
 assert.deepEqual(errors,[]);
 await begin(page,'returnOcean','long',1100,'calm');
 const before=await state(page);
 assert.deepEqual(before.standardEnemies,[]);
 await page.keyboard.press('f');
 await page.keyboard.press('Escape');
 assert.equal((await step(page,180)).time,before.time);
 await page.locator('#resumeTraining').click();
 await page.evaluate(()=>returnQA.fatal());await step(page,1);
 assert.equal((await state(page)).report.outcome,'defeated');
 assert.equal((await state(page)).report.combat.actions.find(a=>a.name==='barrier')?.trialStage,'去程');
 await page.locator('#retryReturnGate').click();
 const local=await complete(page,'returnOcean');
 assert.equal(local.returnRun.segment,'gate');
 await page.locator('#exitTraining').click();
 assert.deepEqual(await page.evaluate(()=>returnQA.main()),main);
 await page.locator('#trainingFromPause').click();
 await begin(page,'returnGarden','short',2101,'calm');
 let carrying=await state(page);
 for(const point of carrying.trail.slice(1))await walk(page,point);
 carrying=await interact(page);
 for(const point of carrying.trail.slice(1))await walk(page,point);
 await page.keyboard.press('y');
 await page.evaluate(()=>returnQA.fatal());
 const defeated=await step(page,1);
 assert.equal(defeated.report.outcome,'defeated','lethal simulation settles before queued delivery');
 await page.locator('#retryReturn').click();
 assert.equal((await state(page)).carrying,false);
 await page.evaluate(()=>returnQA.atLimit(30));
 await step(page,1);
 assert.match(await page.locator('#returnTrialHint').innerText(),/最后 30 秒/);
 await page.evaluate(()=>returnQA.atLimit());
 assert.equal((await step(page,1)).report.outcome,'timeout');
 await page.locator('#exitTraining').click();
 assert.deepEqual(await page.evaluate(()=>returnQA.main()),main);
 for(const [width,height] of [[320,568],[390,844],[568,320],[844,390]]){
  const {page:mobile,errors}=await openPage(width,height,true);
  await mobile.evaluate(()=>returnQA.start(true));
  await begin(mobile,'returnGarden','long',1100,'calm');
  const s=await state(mobile);
  for(const point of s.trail.slice(1))await walk(mobile,point);
  const button=mobile.locator('#returnTrialAct');
  const size=await button.boundingBox();
  assert.ok(size.width>=44&&size.height>=44&&size.y+size.height<=height);
  const hud=await mobile.locator('#returnTrialHUD').boundingBox();
  const top=await mobile.locator('#top').boundingBox();
  if(height>width)assert.ok(hud.x>=top.x+top.width,'portrait HUD leaves the left status cards visible');
  else assert.ok(hud.y+hud.height<height/2,'landscape HUD leaves the player and target visible');
  await mobile.screenshot({path:out+'/return_trial_'+width+'x'+height+'.png'});
  assert.equal((await interact(mobile,true)).carrying,true);
  assert.deepEqual(errors,[]);
  await mobile.close();
 }
 console.log(JSON.stringify({completed:results.length,deviceViewports:4,pause:true,localRetry:true,sameStepDefeat:true,timeout:true,mainUnchanged:true}));
}finally{
 fs.writeFileSync(out+'/return_trial_results.json',JSON.stringify({results},null,2));
 await browser.close();server.close();
}
