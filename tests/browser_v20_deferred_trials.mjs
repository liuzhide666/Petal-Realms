import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__coldQA={
 start(){game.user='cold-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.zone='garden';initGame(s);saveGame();showModal('trials');},
 begin(mode){void startTraining(mode,30,1,null,false,mode==='blacktide'?{sequence:true}:null);},
 read(){return {trial:game.trial?.type??null,zone:game.zone,user:game.user,body:getComputedStyle($('gate')).backgroundImage,svg:$('gate').querySelector('svg.entrance-terraces').getBoundingClientRect().width,save:localStorage.getItem('petal_realms_save_cold-fixture')};},
 finish(){exitTraining();showModal('trials');}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
const map={sandRidge:'sand-ridge',shoal:'shoal-trial',blacktide:'order-shield',tideMirror:'tide-mirror',nestRelay:'nest-relay',iceShelf:'ice-shelf',spiderLines:'spider-lines',sandRotor:'sand-rotor',moonBeat:'moon-beat',dewCore:'dew-core',bossRetreat:'boss-retreat',orbitRiposte:'orbit-riposte',threadIntercept:'thread-intercept',arcGround:'arc-ground',lineSuppression:'line-suppression',lilyCrossing:'lily-crossing',currentKnot:'current-knot',counterTide:'counter-tide',feintReversal:'feint-reversal'};
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 const errors=[],writes=[],loads=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{loads.push(new URL(r.url()).pathname);if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
 await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').tap();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
 let gate=await page.evaluate(()=>__coldQA.read());check('narrow gate original vector remains actually visible without wide background bytes',gate.svg>=150&&!gate.body.includes('tide-garden.webp')&&!loads.some(x=>x.endsWith('tide-garden.webp')));
 check('no trial-specific eager requests',Object.values(map).every(f=>!loads.includes('/'+f+'.js')));
 await page.evaluate(()=>__coldQA.start());const initial=await page.evaluate(()=>__coldQA.read());
 for(const [mode,file] of Object.entries(map)){
  await page.evaluate(m=>__coldQA.begin(m),mode);await page.locator('#confirmAccept').tap();await page.waitForFunction(m=>__coldQA.read().trial===m,mode,{timeout:12000});
  check(mode+' starts with exactly one requested module',loads.filter(x=>x==='/'+file+'.js').length===1);await page.evaluate(()=>__coldQA.finish());
 }
 const after=await page.evaluate(()=>__coldQA.read());
 check('all returned to same main role and fixed fixture bytes',after.save===initial.save&&after.user===initial.user&&!errors.length&&!writes.length);
 await page.close();
 const desk=await browser.newPage({viewport:{width:1280,height:800}});const wide=[];desk.on('request',r=>wide.push(new URL(r.url()).pathname));
 await desk.goto('http://127.0.0.1:'+server.address().port);await desk.locator('#welcomeContinue').click();await desk.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
 check('wide gate still displays original full landscape art',(await desk.evaluate(()=>__coldQA.read())).body.includes('tide-garden.webp')&&wide.some(x=>x.endsWith('tide-garden.webp')));
 await desk.close();
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-trial-defer-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
