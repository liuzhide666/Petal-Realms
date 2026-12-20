import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.runHunt=()=>{
 game.user='hunt-qa';game.guest=false;
 const s=baseSave();s.p.level=31;initGame(s);game.time=12;game.paused=false;
 const map=game.mapData.garden,base=map.living.length;
 game.p.level=4;addHunter(map);if(map.living.length!==base)throw Error('early hunt');
 game.p.level=31;
 for(let i=0;i<40;i++)addHunter(map);
 const origin={x:game.p.x,y:game.p.y},nearCount=map.living.length;
 const totals=[];
 for(const level of [5,12,25]){
  map.living=map.living.filter(m=>!m.hunt);game.p.level=level;
  for(let j=0;j<12;j++){
   game.p.x=1000+j%4*1300;game.p.y=1000+Math.floor(j/4)*1300;
   for(let k=0;k<5;k++)addHunter(map);
  }
  totals.push(map.living.length);
 }
 Object.assign(game.p,origin);game.p.level=31;
 const hunters=map.living.filter(m=>m.hunt);
 if(!hunters.length||hunters.length>12)throw Error('population '+hunters.length);
 const m=hunters[0];m.x=game.p.x+125;m.y=game.p.y;m.nextHunt=0;tickHunt(m,125);
 if(!m.cast)throw Error('missing warning');
 game.p.hp=maxHP()/2;
 const delta=[];
 for(const [id,[key,t]] of Object.entries(ATTUNEMENTS)){
  game.talents={};const a=skillProfile(id);
  game.equipped[0].t=t;game.talents[key]=3;const b=skillProfile(id);
  const field={storm:'range',volley:'shots',barrier:'duration',heal:'limit',overdrive:'duration'}[id];
  delta.push([id,b[field]-a[field]]);
  if(!b.bond||b[field]<=a[field])throw Error(id);
  if(!activeSkill(id))throw Error('cast '+id);
 }
 game.time+=.18;render();
 return {base,nearCount,totals,delta};
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
try{
 for(const [width,height] of [[1280,800],[390,844]]){
 const page=await browser.newPage({viewport:{width,height},hasTouch:width<500,isMobile:width<500});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.locator('#welcomeContinue').click();
 await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
 const report=await page.evaluate(()=>runHunt());console.log(width,report);assert.deepEqual(report.totals,[116,120,124]);
 await page.screenshot({path:out+'/hunt-'+width+'.png'});
 assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close();server.close()}
