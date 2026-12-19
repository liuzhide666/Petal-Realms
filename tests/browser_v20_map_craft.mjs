import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__panelsQA={
 start(){game.user='portal-craft-fixture';game.guest=false;const save=baseSave();save.settings.expeditions=true;initGame(save);game.time=37;saveGame();},
 open(type){showModal(type)},
 state(){return {zone:game.zone,x:game.p.x,y:game.p.y,nav:game.navTarget,route:game.localRoute?.route.portalTo,random:JSON.stringify(game.random.snapshot()),state:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_portal-craft-fixture')}},
 craft(count,locked=false,output=0){game.bags={'basic@0':count,'basic@1':output};game.protectedPetals={'basic@0':locked};craftSelect='basic@0';showModal('craft');return this.state()},
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};




const rows=[];
try{
 for(const [label,width,height] of [['desktop',1280,800],['phone',390,844],['short',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__panelsQA.start());const original=await page.evaluate(()=>__panelsQA.state());
  const interact=id=>mobile?page.locator(id).tap():page.locator(id).click();
  await interact('#mapBtn');
  const map=page.locator('#panelBody');
  check(label+' top current location and guide distinct','花园'===await map.locator('.atlas-map-location strong').innerText()&&(await map.locator('#atlasMapCaption').innerText()).includes('未追踪'));
  const ocean=page.locator('button[data-nav="ocean"]');
  check(label+' cold ocean target first screen, native bounds min 44x44',await ocean.evaluate(e=>{const x=e.getBoundingClientRect(),y=e.closest('#panelBody').getBoundingClientRect();return x.width>=44&&x.height>=44&&x.bottom<=y.bottom+1&&x.top>=y.top-1}));
  check(label+' both visible groups truthful',await ocean.locator('small').innerText()==='相邻 · 有门'&&await page.locator('button[data-nav="hel"] small').innerText()==='多段路线');
  check(label+' map navigation does not overflow',await map.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await page.screenshot({path:out+'/v20-map-'+label+'.png',animations:'disabled'});
  await interact('button[data-nav="ocean"]');
  const selected=await page.evaluate(()=>__panelsQA.state());
  check(label+' cold native selection guides but does not move or write',selected.nav==='ocean'&&selected.route==='ocean'&&selected.zone===original.zone&&selected.x===original.x&&selected.y===original.y&&selected.saved===original.saved);
  await interact('#mapBtn');await interact('#clearRoute');
  check(label+' clear route stays in panel and clears accurate notice',(await map.locator('#atlasMapCaption').innerText()).includes('未追踪'));
  await page.locator('.world-map [data-map-region="ocean"] text').scrollIntoViewIfNeeded();
  await interact('.world-map [data-map-region="ocean"] text');
  check(label+' live touch/click at SVG label resolves same navigation',(await page.evaluate(()=>__panelsQA.state())).nav==='ocean');
  for(const [count,locked,output,want] of [[8,false,0,'ready'],[4,false,0,'stock'],[8,true,0,'locked'],[8,false,99999,'capacity']]){
   const before=await page.evaluate(args=>__panelsQA.craft(...args),[count,locked,output]);
   const flag=page.locator('#atlasCraftStatus');
   check(label+' actual craft disposition '+want,await flag.getAttribute('data-craft-state')===want && (want==='ready'?await page.locator('#allCraft').isEnabled():await page.locator('#allCraft').isDisabled()));
   const after=await page.evaluate(()=>__panelsQA.state());
   check(label+' reading craft status changes no inventory or RNG '+want,before.state===after.state&&before.random===after.random);
   if(want==='ready')await page.screenshot({path:out+'/v20-craft-'+label+'.png',animations:'disabled'});
  }
  check(label+' no script errors or writes beyond local fixture',!errors.length&&!writes.length);
  rows.push({label,width,height,nav:virtualNav(selected),tested:['ready','stock','locked','capacity']});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-map-craft.json',JSON.stringify({checks,rows},null,2));}
function virtualNav({nav,route,zone}){return {target:nav,path:route,zone};}
console.log(checks.length+' passed');
