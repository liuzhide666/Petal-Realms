import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__frontierArtQA={
 start(q,zone){
  game.user='frontier-fixture';game.guest=true;const sv=baseSave();sv.zone=zone;sv.p.level=620;sv.settings.quality=q;sv.settings.projection='depth';
  initGame(sv,520,'arena');game.mode='defend';game.p.hp=maxHP()*.72;followCamera(1);
 },
 sample(zone){
  const actual=globalThis.PetalNewModels,notes=[];
  const types=zone==='canopy'?['windMantis','rootBloom','canopyWarden']:['trenchRay','tideWarden'];
  const at=game.mapData[zone],layout=types.map((t,i)=>FW.actor(zone,t,zone==='blacktide'?(i===1?760:620):(i===2?440:355),mobs[t].guardian?'guardian':'champion',.57,cx+(i-1)*130,cy,0,10+i));
  at.living=layout;const frame=()=>JSON.stringify({active:at.living,collisions:layout.map(m=>mobCollider(m)),rng:game.random.snapshot(),save:currentSaveSnapshot()});
  const before=frame(),prefs=globalThis.PetalTide.prefs.models;
  globalThis.PetalNewModels={...actual,creature(c,m,shape,modes){const result=actual.creature(c,m,shape,modes);notes.push({type:m.t,shape:[shape.rx,shape.ry],low:modes.low,result});return result;}};
  const snap=()=>{const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;let h=2166136261;for(let i=0;i<data.length;i+=5){h=Math.imul(h^data[i],16777619);}return h>>>0;};
  globalThis.PetalTide.prefs.models=false;render();const old=snap();
  globalThis.PetalTide.prefs.models=true;render();const modern=snap();
  globalThis.PetalNewModels=actual;globalThis.PetalTide.prefs.models= prefs;
  $('toast').classList.remove('show');
  return {notes,realZone:game.zone,peak:actual.cacheCount(),cap:actual.cap,colliderStable:before===frame(),old,modern};
 }
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const rows=[];
try{
 for(const [label,width,height,quality] of [['desktop',1280,800,'high'],['touch',390,844,'low'],['short',568,320,'low']]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  for(const zone of ['canopy','blacktide']){
   await page.evaluate(([q,z])=>__frontierArtQA.start(q,z),[quality,zone]);const result=await page.evaluate(z=>__frontierArtQA.sample(z),zone);
   assert.equal(result.realZone,zone);assert.ok(result.colliderStable&&result.old!==result.modern&&result.peak<=result.cap);
   assert.deepEqual(result.notes.filter(m=>m.result).map(m=>m.type),zone==='canopy'?['windMantis','rootBloom','canopyWarden']:['trenchRay']);
   if(zone==='blacktide')assert.equal(result.notes.find(m=>m.type==='tideWarden')?.result,false,'giant boss retains the normal stage-specific model');
   if(quality==='low')assert.ok(result.notes.every(m=>m.low));
   if(process.env.PETAL_FRONTIER_SCREENSHOTS){fs.mkdirSync(process.env.PETAL_FRONTIER_SCREENSHOTS,{recursive:true});await page.screenshot({path:process.env.PETAL_FRONTIER_SCREENSHOTS+'/'+label+'-'+zone+'.png'});}
   rows.push({label,zone,...result});
  }
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-frontier-silhouettes-'+engine+'.json',JSON.stringify(rows,null,2));}
console.log(rows.length+' live model scenes passed; actual Frontier actor constructors and original giant model');
