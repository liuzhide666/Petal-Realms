import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const modules = process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES;
const { chromium } = require(modules ? modules + '/playwright' : 'playwright');
const probe = `window.passageQA = {
 start(zone, seed=1100, level=15, guard=false) {
  const original=crypto.getRandomValues;
  crypto.getRandomValues=array=>{array[0]=seed;return array};
  const build=baseSave();
  build.zone=zone;
  build.p={level,hp:10000};
  const types=guard?['shell','leaf','rose','leaf','basic','rose','basic','leaf','shell']:
   ['basic','stinger','rose','basic','leaf','stinger','basic','rose','basic'];
  build.slots=types.slice(0,slotCapacity(level)).map(t=>({t,r:0}));
  game.guest=true;
  initGame(build);crypto.getRandomValues=original;
  game.portalCool=0;
 },
 point(to, offset) {
  const gate=game.mapData[game.zone].portals.find(p=>p.to===to);
  const radius=gate.r+game.p.r*.42;
  game.p.x=gate.x+radius+offset;game.p.y=gate.y;
 },
 step(count) {
  for(let i=0;i<count;i++)updatePortals(1/60,game.mapData[game.zone]);
  return game.zone;
 },
 routes(){return localRoutes().map(route=>({id:route.id,waypoints:route.waypoints,portalTo:route.portalTo}))},
 effects(){return game.skillEffects.map(({type,x,y,duration})=>({type,x,y,duration}))},
 rejectSave(){
  game.guest=false;game.user='passage-storage-fixture';
  Storage.prototype.setItem=()=>{throw Error('QuotaExceededError')};
 },
 gardenApproach(){return E.PILOT_ZONES.garden.safeRoute.waypoints},
 geometry(){
  const m=game.mapData[game.zone];
  return {zone:game.zone,portals:m.portals,rocks:m.rocks.map(({x,y,r})=>({x,y,r})),
   fields:m.classicFields.map(({x,y,radius,base})=>({x,y,radius,base})),r:game.p.r};
 },
 walk(to,points,guard){
  const from=game.zone,p=game.p;
  const gate=game.mapData[from].portals.find(g=>g.to===to);
  const path=points??[{x:gate.x,y:gate.y}];
  let elapsed=0,index=0,checkpoint={x:p.x,y:p.y};
  keys.clear();if(guard)keys.add('shift');else keys.add(' ');
  joy.id=1;
  while(elapsed<60*85&&!game.dead&&game.zone===from){
   const goal=path[index],dx=goal.x-p.x,dy=goal.y-p.y,d=Math.hypot(dx,dy);
   if(d<28&&index+1<path.length){index++;continue}
   joy.dx=d<14?0:dx/d;joy.dy=d<14?0:dy/d;
   if(p.hp<maxHP()*.76&&skillRemaining('barrier')===0)activeSkill('barrier');
   if(p.hp<maxHP()*.60&&skillRemaining('heal')===0)activeSkill('heal');
   update(1/60);elapsed++;
   if(elapsed%180===0){
    if(d>70&&Math.hypot(p.x-checkpoint.x,p.y-checkpoint.y)<10)break;
    checkpoint={x:p.x,y:p.y};
   }
  }
  resetInputs();
  return {from,to,zone:game.zone,seconds:elapsed/60,hp:game.p.hp,dead:game.dead,index,reason:damageCaption()};
 }
};`;
const html = fs.readFileSync('site/index.html', 'utf8')
  .replaceAll('requestAnimationFrame(loop);', '')
  .replace('})();</script>', probe + '\n})();</script>');
const types = { html: 'text/html', js: 'text/javascript', json: 'application/json', css: 'text/css' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const name = url.pathname.slice(1) || 'index.html';
  if (url.pathname.startsWith('/api/')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{"account":null}');
  } else if (Object.hasOwn(types, name.split('.').at(-1)) && fs.existsSync('site/' + name)) {
    res.writeHead(200, { 'Content-Type': types[name.split('.').at(-1)] });
    res.end(name === 'index.html' ? html : fs.readFileSync('site/' + name));
  } else {
    res.writeHead(404).end();
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ executablePath:process.env.PETAL_CHROMIUM, args: ['--no-sandbox'] });
try {
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:' + server.address().port);
  await page.locator('#welcomeContinue').click();
  if (process.env.PETAL_PASSAGE_GEOMETRY) {
    const layouts = await page.evaluate(() => Object.fromEntries(['garden','ocean','ant'].map(zone=>{
      passageQA.start(zone);return [zone,passageQA.geometry()];
    })));
    fs.writeFileSync(process.env.PETAL_PASSAGE_GEOMETRY, JSON.stringify(layouts));
  } else if (process.env.PETAL_PASSAGE_MATRIX) {
    const proposal = JSON.parse(fs.readFileSync(process.env.PETAL_PASSAGE_MATRIX, 'utf8'));
    const results = await page.evaluate(paths=>{
      const output=[];
      for(const [from,to] of [['ocean','garden'],['garden','ocean'],['ocean','jungle']])
       for(const level of [15,18,25])for(const seed of [1100,2219,620])for(const guard of [false,true])
        for(const guided of [false,true]){
         passageQA.start(from,seed,level,guard);
         const route=from==='garden'?passageQA.gardenApproach():paths[to].map(([x,y])=>({x,y}));
         output.push({level,seed,guard,guided,...passageQA.walk(to,guided?route:null,guard)});
        }
      return output;
    },proposal);
    fs.writeFileSync('artifacts/qa/passage-matrix.json',JSON.stringify(results,null,2)+'\n');
    for(const from of ['ocean','garden']){
      for(const to of [...new Set(results.filter(row=>row.from===from).map(row=>row.to))]){
        const group=results.filter(row=>row.from===from&&row.to===to);
        for(const guided of [false,true]){
          const rows=group.filter(row=>row.guided===guided);
          console.log(JSON.stringify({from,to,guided,passed:rows.filter(row=>row.zone===to).length,
            total:rows.length,lowest:rows.filter(row=>row.zone===to&&row.level===15).length}));
        }
      }
    }
  } else {
    const banner = page.locator('#portalBanner');
    const phase = () => banner.getAttribute('data-phase');
    const step = count => page.evaluate(n => passageQA.step(n), count);
    const point = (to, offset) => page.evaluate(args => passageQA.point(...args), [to, offset]);
    await page.evaluate(() => passageQA.start('ocean'));
    const routes=await page.evaluate(()=>passageQA.routes());
    assert.ok(routes.some(route=>route.id==='ocean.safe.return_garden'), 'the west gate has a route in classic mode');
    await point('garden', 36);
    assert.equal(await step(1), 'ocean');
    assert.equal(await phase(), 'approach', 'outside the trigger shows how to approach');
    await point('garden', -0.1);
    assert.equal(await step(53), 'ocean');
    assert.equal(await phase(), 'holding');
    assert.ok(!(await page.evaluate(()=>passageQA.effects())).some(cue=>cue.type==='portal'));
    assert.match(await page.locator('#portalMessage').innerText(), /花园/);
    await point('garden', 0.1);
    assert.equal(await step(1), 'ocean');
    assert.equal(await phase(), 'left');
    await point('garden', -0.1);
    assert.equal(await step(53), 'ocean', 'leaving clears the gate hold');
    assert.equal(await step(1), 'garden', 'tick 54 transfers to the existing destination');
    assert.equal(await phase(), 'arrived');
    const cue=(await page.evaluate(()=>passageQA.effects())).find(effect=>effect.type==='portal');
    assert.ok(cue&&cue.duration<=.6, 'successful transfer creates its own short arrival ripple');
    assert.equal(await step(1), 'garden');
    assert.match(await page.locator('#portalMessage').innerText(), /已抵达 花园/);
    await page.evaluate(() => passageQA.start('ant'));
    await point('garden', -1);
    assert.equal(await step(54), 'garden', 'the legacy Ant Hell destination works');
    await page.evaluate(()=>{passageQA.start('ocean');passageQA.rejectSave()});
    await point('garden', -1);
    assert.equal(await step(54), 'ocean', 'a rejected local save keeps the player on the current map');
    assert.equal(await phase(), 'rejected');
    for(const [width,height] of [[568,320],[844,390],[320,568],[390,844],[1280,800]]){
      const narrow=await browser.newPage({viewport:{width,height},hasTouch:width<900,isMobile:width<900,reducedMotion:'reduce'});
      await narrow.goto('http://127.0.0.1:'+server.address().port);
      await narrow.locator('#welcomeContinue').click();
      for(const [level,count] of [[1,6],[5,7],[12,8],[20,9],[30,10]]){
        await narrow.evaluate(level=>passageQA.start('garden',1100,level),level);
        const bounds=await narrow.locator('#slots .slot').evaluateAll(slots=>slots.map(slot=>{
          const {width,height,left,right,bottom}=slot.getBoundingClientRect();
          return {width,height,left,right,bottom};
        }));
        assert.equal(bounds.length,count);
        assert.ok(bounds.every(b=>b.width>=44&&b.height>=44&&b.left>=0&&b.right<=width&&b.bottom<=height),
          'tap targets and all '+count+' slots fit '+width+'x'+height+': '+JSON.stringify(bounds));
      }
      await narrow.close();
    }
    console.log('Safe passage gate states and unchanged hold boundaries passed');
  }
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
