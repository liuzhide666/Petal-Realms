import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright'),engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__staticQA={
 sample(zone,scene,quality,projection){
  game.user='static-fixture';game.guest=true;const s=baseSave();s.p.level=70;s.zone=zone;s.settings.quality=quality;s.settings.projection=projection;initGame(s);
  PetalTide.prefs.scene=scene;
  const map=game.mapData[game.zone],p=game.p;game.camera.x=p.x-300;game.camera.y=p.y-230;
  const real=map.decor,size=real.length,step=quality==='low'?3:1;let reads=0;
  map.decor=new Proxy(real,{get(o,k){if(/^[0-9]+$/.test(String(k)))reads++;return o[k];}});
  const testMeta={pop:size},rocks={pop:map.rocks.length};
  function pixels(draw){ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);ctx.restore();draw();return ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height).data;}
  const saved=JSON.stringify(currentSaveSnapshot()),rng=JSON.stringify(game.random.snapshot());
  pixels(drawWorldOld);pixels(drawWorld);reads=0;
  const old=pixels(drawWorldOld),prior=reads;reads=0;const modern=pixels(drawWorld),current=reads;map.decor=real;
  let exact=true,nonzero=0;for(let i=0;i<old.length;i++){nonzero+=old[i]!==0;if(old[i]!==modern[i])exact=false;}
  return {zone:game.zone,scene,quality,projection,exact,nonzero,byteLength:old.length,decoration:{...testMeta,prior,current,target:scene?0:Math.ceil(size/step)},rocks,saveStable:saved===JSON.stringify(currentSaveSnapshot()),rngStable:rng===JSON.stringify(game.random.snapshot())};
 }
};`;
const template=fs.readFileSync(root+'/index.html','utf8');
const start=template.indexOf('function drawWorld()'),end=template.indexOf('function drawRegionBands(',start);
const begin=template.indexOf('// The alternate terrain renderer owns decoration',start),tail=template.indexOf('const rocksInView',begin);
assert.ok(start>0&&begin>start&&tail>begin&&end>tail);
const oldBlock="const decorStep=game.settings.quality==='low'||framePressure()>=1?3:1;for(let i=0;i<map.decor.length;i+=decorStep){const d=map.decor[i];if(!globalThis.PetalTide?.prefs.scene&&visible(d.x,d.y,d.s+2))drawDecor(d,FW.oldArt[game.zone]||game.zone)}\n";
const old=(template.slice(start,begin)+oldBlock+template.slice(tail,end)).replace('function drawWorld()','function drawWorldOld()');
const pageHTML=template.replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',old+'\n'+probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return;}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):pageHTML);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
const rows=[];
try{
 for(const [width,height] of [[1280,800],[390,844],[568,320]]){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),problems=[];page.on('pageerror',e=>problems.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  for(const [zone,scene,quality,projection] of [['garden',true,'high','depth'],['ocean',false,'low','classic'],['desert',false,'high','depth'],['jungle',true,'low','classic']]){
   const proof=await page.evaluate(args=>__staticQA.sample(...args),[zone,scene,quality,projection]);rows.push({...proof,width,height});
   assert.equal(proof.zone,zone);assert.ok(proof.nonzero>10000&&proof.rocks.pop>=100&&proof.decoration.pop>=950);assert.ok(proof.exact,JSON.stringify(proof));assert.equal(proof.decoration.current,proof.decoration.target);assert.ok(proof.scene?proof.decoration.prior>0:proof.decoration.prior===proof.decoration.current);assert.ok(proof.rngStable&&proof.saveStable,JSON.stringify(proof));assert.deepEqual(problems,[]);
  }
  await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-fallback-decor-'+engine+'.json',JSON.stringify(rows,null,2));}
console.log(rows.length+' pixel-identical frames; unused decoration reads removed, native fallback preserved');
