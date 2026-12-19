import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__flagQA={
 start(){game.user='qa-route';game.guest=false;const s=baseSave();s.p.level=81;s.settings.expeditions=true;s.zone='desert';initGame(s);
  let event;for(let seed=0;seed<100;seed++){const x=E.createEcologyEvent('desert',seed,7400,10);if(x.kind==='sandVeil'){event=x;break;}}
  game.mapData.desert.ecology=event;game.time=event.warningUntil;saveGame();showModal('pollenRoute');},
 set(mode,id){const evt=game.mapData.desert.ecology;game.time=evt.warningUntil+(mode==='warning'?-1:mode==='rest'?3:mode==='past'?19:0);
  const sand=E.sandVeilState(evt,game.time),pt=PetalMainSandFlags.points(evt,sand).find(p=>p.id===id);
  if(pt){game.p.x=pt.x;game.p.y=pt.y;}else{game.p.x=evt.x;game.p.y=evt.y;}
  renderModal();return this.read();},
 read(){const evt=game.mapData.desert.ecology;return {evt,actual:E.sandVeilState(evt,game.time),notes:game.sandFlagNotes,save:JSON.stringify(currentSaveSnapshot()),rng:game.random.snapshot(),disk:localStorage.getItem('petal_realms_save_qa-route')};}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['desktop',1280,800],['portrait',390,844],['landscape',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__flagQA.start());
  const set=(mode,id)=>page.evaluate(([a,b])=>__flagQA.set(a,b),[mode,id]),read=()=>page.evaluate(()=>__flagQA.read());
  const act=s=>mobile?page.locator(s).tap():page.locator(s).click(),button=id=>'[data-sand-flag='+id+']',note=id=>'[data-sand-receipt='+id+']';
  const inGust=await set('gust','ridge');
  check(label+' only genuinely nearby flag can be read',await page.locator(button('ridge')).isEnabled()&&await page.locator(button('gorge')).isDisabled());
  const context=page.locator('.route-desk .route-context');
  check(label+' width-safe route summary reads present zone and real warning',await context.locator('div').count()===4&&(await context.textContent()).includes('沙漠')&&(await context.textContent()).includes('风砂伤害带')&&await context.evaluate(e=>e.scrollWidth<=e.clientWidth+1)&&await page.locator('.route-steps [aria-current=step]').count()===1);
  check(label+' new sign repeats actual danger rather than inventing safety',inGust.actual.damage===.06&&inGust.actual.windX===1&&(await page.locator('.sand-flag-card').textContent()).includes('峡道正在扫带'));
  await act(button('ridge'));const ridge=await read();
  check(label+' correct phase, wave and east direction written from canonical state',ridge.notes.ridge.phase==='gust'&&ridge.notes.ridge.wave===ridge.actual.wave&&ridge.notes.ridge.direction===ridge.actual.windX&&(await page.locator(note('ridge')).textContent()).includes('向东'));
  check(label+' reading only adds a temporary receipt',ridge.disk===inGust.disk&&ridge.save===inGust.save&&JSON.stringify(ridge.rng)===JSON.stringify(inGust.rng)&&JSON.stringify(ridge.evt)===JSON.stringify(inGust.evt));
  const rest=await set('rest','gorge');await act(button('gorge'));const gorge=await read();
  check(label+' second physical flag independently reads actual temporary rest',gorge.notes.gorge.phase==='rest'&&rest.actual.damage===0&&(await page.locator(note('ridge')).textContent()).includes('历史读数'));
  await set('past','ridge');const past=await read();
  check(label+' expired sand never displays live direction or controls',past.actual===null&&await page.locator('[data-sand-flag]').count()===0&&(await page.locator('.sand-flag-card').textContent()).includes('没有可验证')&&(await page.locator(note('gorge')).textContent()).includes('历史读数')&&!errors.length&&!writes.length);
  rows.push({label,notes:past.notes});await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-main-sand-flags-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
