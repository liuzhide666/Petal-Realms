import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__modelsQA={
 start(q,mode){game.user='models-fixture';game.guest=true;const sv=baseSave();sv.p.level=25;sv.settings.quality=q;
  initGame(sv,520,'return');game.mode=mode;game.p.hp=maxHP()*.6;
 },
 sample(types){
  const real=globalThis.PetalNewModels,hooks={newAvatars:0,newMobs:[]},old=Object.assign({},globalThis.PetalTide.prefs);
  const q=game.settings.quality,states=game.random.snapshot(),f=ctx.getImageData.bind(ctx);
  const map=game.mapData[game.zone];map.living=[];
  const offenders=types.map((id,i)=>({t:id,r:25+i%2,dmg:mobs[id].dmg,hp:mobs[id].hp,max:mobs[id].hp,speed:mobs[id].speed,facing:i%2?.3:0,id:i+100,x:cx+((i%2)-.5)*171,y:cy+((Math.floor(i/2)%2)-1.0)*112,rank:1,level:25,hit:0}));
  map.living=offenders;followCamera(1);
  const original=JSON.stringify({p:game.p,living:offenders,random:states,collisions:offenders.map(m=>mobCollider(m))});
  globalThis.PetalNewModels={...real,
   creature(...args){const v=real.creature(...args);if(v)hooks.newMobs.push({t:args[1].t,low:args[3].low});return v},
   avatar(...args){const v=real.avatar(...args);if(v)hooks.newAvatars++;return v}
  };
  const hash=()=>{let h=2166136261;const image=f(0,0,canvas.width,canvas.height).data;for(let i=0;i<image.length;i+=8){h^=image[i];h=Math.imul(h,16777619)}return h>>>0;};
  globalThis.PetalTide.prefs.models=false;render();const fallbackHash=hash(),fallback=hooks.newMobs.length+hooks.newAvatars;
  globalThis.PetalTide.prefs.models=true;render();const modelHash=hash(),stable=original===JSON.stringify({p:game.p,living:offenders,random:game.random.snapshot(),collisions:offenders.map(m=>mobCollider(m))});
  Object.assign(globalThis.PetalTide.prefs,old);globalThis.PetalNewModels=real;$('toast').classList.remove('show');
  return {...hooks,stable,fallback,fallbackHash,modelHash,count:real.cacheCount(),cap:real.cap,quality:q,mode:game.mode};
 }
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};





const rows=[];
try{
 for(const [label,width,height,q,mode] of [['desktop',1280,800,'high','attack'],['phone',390,844,'low','defend']]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(([q,m])=>__modelsQA.start(q,m),[q,mode]);
  const types=await page.evaluate(()=>PetalNewModels.types);
  for(let i=0;i<types.length;i+=4){
   const sample=types.slice(i,i+4);
   const proof=await page.evaluate(t=>__modelsQA.sample(t),sample);
   check(label+' genuine model branches '+sample.join(','),sample.every(t=>proof.newMobs.some(x=>x.t===t))&&proof.newAvatars===1&&proof.modelHash!==proof.fallbackHash);
   check(label+' geometry, character and RNG are unchanged',proof.stable&&proof.fallback===0&&proof.count<=proof.cap);
   check(label+' grade and avatar stance are real',proof.quality===q&&proof.mode===mode&&(q==='high'||proof.newMobs.every(m=>m.low)));
   await page.screenshot({path:out+'/v20-models-'+engine+'-'+label+'-'+i+'.png',animations:'disabled'});
   rows.push({label,sample,mode,proof});
  }
  check(label+' no script errors or external writes',!errors.length&&!writes.length);await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-new-models-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
