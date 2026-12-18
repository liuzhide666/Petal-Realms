import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES
 ?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const probe=[
 "window.returnQA={",
 " start(low=false){game.guest=true;game.user='return-fixture';cfAccount=null;cloudSession=null;",
 "  initGame({...baseSave(),p:{level:14,xp:9,kills:100,hp:33},bag:{'leaf@3':9},",
 "   settings:{...DEFAULT_SETTINGS,movement:'keyboard',quality:low?'low':'high',motion:low?'reduced':'auto'}});",
 "  game.time=8;game.p.venomUntil=11;game.p.venomSource='主线毒伤';showModal('trials');return this.main();},",
 " main(){return {save:currentSaveSnapshot(),time:game.time,zone:game.zone,poison:game.p.venomUntil,random:game.random.snapshot()};},",
 " pressure(){const p=game.p,before=p.hp;game.mode='defend';p.lastHit=-100;damagePlayer(76,'对照花篱碰撞');game.mode='normal';syncHud(true);return before-p.hp;},",
 " open(){showModal('trials')},",
 " state(){const t=game.trial,r=t?.returnRun;return {zone:game.zone,phase:r?.phase,carrying:r?.carrying,gear:r?.gear,route:r?.route,startBuild:t?.startBuild,",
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
const engine=process.env.PETAL_PANEL_ENGINE||'chromium';const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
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
 for(const [which,width,height,expectedRoute] of [['light',1280,800,'short'],['guard',390,844,'long']]){
  const touch=width<600,{page,errors}=await openPage(width,height,touch),writes=[];
  page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  const original=await page.evaluate(()=>returnQA.start());await page.locator('#returnGear').selectOption(which);
  await begin(page,'returnGarden',expectedRoute==='short'?'long':'short',1100,'calm');
  const init=await state(page);assert.equal(init.route,expectedRoute);assert.equal(init.gear.stock,1);
  assert.equal(init.gear.key,which);assert.match(await page.locator('#returnTrialHint').textContent(),/剩余补给 1/);
  const site=init.trail[1];await walk(page,site);
  assert(await page.locator('#returnSupplyAct').isDisabled(),'no spending while unhurt');
  assert((await page.locator('#returnSupplyAct').boundingBox()).height>=44,'real touch area');
  const actualDamage=await page.evaluate(()=>returnQA.pressure());assert(actualDamage>0);
  const hull=await state(page);assert(await page.locator('#returnSupplyAct').isEnabled());
  if(touch)await page.locator('#returnSupplyAct').tap();else{await page.keyboard.press('u');await page.keyboard.press('u');}
  const resupplied=await state(page);
  assert.equal(resupplied.gear.stock,0);assert(resupplied.gear.used.healed>0&&resupplied.hp>hull.hp);
  assert.equal(resupplied.gear.used.healed,resupplied.hp-hull.hp);assert(!await page.locator('#returnSupplyAct').isVisible());
  const final=await complete(page,'returnGarden',touch),record=final.returnRun;
  assert.equal(record.outcome,'won');assert.equal(record.initialRoute,expectedRoute);assert.equal(record.gear.used.healed,resupplied.gear.used.healed);
  assert(Math.abs(record.outboundDamage-actualDamage)<1e-8);
  const exit=page.locator('#exitTraining');if(touch)await exit.tap();else await exit.click();
  assert.deepEqual(await page.evaluate(()=>returnQA.main()),original);assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  results.push({which,engine,gear:record.gear,measuredDamage:actualDamage,route:record.initialRoute,walk:final.startBuild.walkSpeed,slotKeys:final.startBuild.slots.map(s=>s.key),ticks:[record.outboundTicks,record.returnTicks]});await page.close();
 }
 const [a,b]=results;assert.deepEqual(a.slotKeys,b.slotKeys);assert(a.walk>b.walk);assert(Math.abs(b.measuredDamage/a.measuredDamage-.78)<1e-8);
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-return-gears-'+engine+'.json',JSON.stringify({results},null,2)+'\n');}
console.log('Two same-budget real routes: physical take/return, true guarded damage and one successful site supply.');
