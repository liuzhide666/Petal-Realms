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
 geometry(){
  const m=game.mapData[game.zone];
  return {zone:game.zone,portals:m.portals,rocks:m.rocks.map(({x,y,r})=>({x,y,r})),
   fields:m.classicFields.map(({x,y,radius,base})=>({x,y,radius,base})),r:game.p.r};
 },
 walk(to,points,guard){
  const from=game.zone,p=game.p;
  const gate=game.mapData[from].portals.find(g=>g.to===to);
  const path=points??[{x:gate.x,y:gate.y}];
  let elapsed=0,index=0;
  keys.clear();if(guard)keys.add('shift');else keys.add(' ');
  joy.id=1;
  while(elapsed<60*85&&!game.dead&&game.zone===from){
   const goal=path[index],dx=goal.x-p.x,dy=goal.y-p.y,d=Math.hypot(dx,dy);
   if(d<28&&index+1<path.length){index++;continue}
   joy.dx=d<14?0:dx/d;joy.dy=d<14?0:dy/d;
   update(1/60);elapsed++;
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
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:' + server.address().port);
  await page.locator('#welcomeContinue').click();
  if (process.env.PETAL_PASSAGE_GEOMETRY) {
    const layouts = await page.evaluate(() => Object.fromEntries(['garden','ocean','ant'].map(zone=>{
      passageQA.start(zone);return [zone,passageQA.geometry()];
    })));
    fs.writeFileSync(process.env.PETAL_PASSAGE_GEOMETRY, JSON.stringify(layouts));
  } else {
    const banner = page.locator('#portalBanner');
    const phase = () => banner.getAttribute('data-phase');
    const step = count => page.evaluate(n => passageQA.step(n), count);
    const point = (to, offset) => page.evaluate(args => passageQA.point(...args), [to, offset]);
    await page.evaluate(() => passageQA.start('ocean'));
    await point('garden', 36);
    assert.equal(await step(1), 'ocean');
    assert.equal(await phase(), 'approach', 'outside the trigger shows how to approach');
    await point('garden', -0.1);
    assert.equal(await step(53), 'ocean');
    assert.equal(await phase(), 'holding');
    assert.match(await page.locator('#portalMessage').innerText(), /花园/);
    await point('garden', 0.1);
    assert.equal(await step(1), 'ocean');
    assert.equal(await phase(), 'left');
    await point('garden', -0.1);
    assert.equal(await step(53), 'ocean', 'leaving clears the gate hold');
    assert.equal(await step(1), 'garden', 'tick 54 transfers to the existing destination');
    assert.equal(await phase(), 'arrived');
    assert.equal(await step(1), 'garden');
    assert.match(await page.locator('#portalMessage').innerText(), /已抵达 花园/);
    await page.evaluate(() => passageQA.start('ant'));
    await point('garden', -1);
    assert.equal(await step(54), 'garden', 'the legacy Ant Hell destination works');
    console.log('Safe passage gate states and unchanged hold boundaries passed');
  }
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
