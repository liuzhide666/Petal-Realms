import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__statsQA={
 start(lvl){
  game.user='stats-fixture';game.guest=false;const s=baseSave();s.p.level=lvl;s.p.hp=231;
  s.slots[0]={t:'basic',r:0};s.slots[1]={t:'rose',r:0};s.slots[2]={t:'soil',r:0};s.slots[3]={t:'root',r:0};
  s.bag['soil@0']=2;s.bag['root@0']=2;initGame(s);game.time=17;game.mode='defend';game.p.venomUntil=27;game.p.armorLayers=2;
  game.equipped[0].hp*=.38;game.equipped[1].hp=0;game.equipped[1].cd=2.25;
  saveGame();showModal('stats');
 },
 snapshot(){
  const {p}=game, raw=rawPetalDamage(game.equipped[0]);
  return {spd:movementSpeed(p),base:p.speed,block:rootedArmor(),raw,speed:game.p.speed,cd:game.equipped[1].cd,rld:petalReloadTime(game.slots[1].t,0),
   slots:game.slots.length,selectedSlot,alive:game.mapData[game.zone].living.filter(m=>!m.dead).length,role:JSON.stringify(currentSaveSnapshot()),
   storage:localStorage.getItem('petal_realms_save_stats-fixture')};
 }
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height,lv] of [['desktop',1280,800,61],['touch',390,844,18],['short',568,320,25]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(lvl=>__statsQA.start(lvl),lv);
  const read=()=>page.evaluate(()=>__statsQA.snapshot()),native=await read();
  const fact=id=>page.locator('[data-role-fact='+id+'] dd'), slot=(n,id)=>page.locator('[data-role-slot="'+n+'"] [data-role-fact='+id+'] dd');
  const number=async v=>Number((await v.textContent()).match(/^\d+(?:\.\d+)?/)?.[0]),fmt=(a,n)=>Number(a.toFixed(n));
  check(label+' actual current and base speeds separate including soil, defend and poison',await number(fact('speed'))===fmt(native.spd,1)&&await number(fact('base'))===native.base&&native.spd<native.base);
  check(label+' actual armor and exact actor count, no false hidden numeric',new RegExp(fmt(native.block,1)+'$').test(await fact('armor').textContent())&&await number(fact('actors'))===native.alive);
  check(label+' real damaged petal raw single hit matches and 2.25s separate cooldown',await number(slot(1,'raw'))===fmt(native.raw,2)&&await slot(2,'raw').textContent()==='不可命中'&&/2.25s/.test(await page.locator('[data-role-slot="2"] .role-slot-state').textContent()));
  check(label+' current configured reload and count fit original roster',await number(slot(2,'reload'))===fmt(native.rld,2)&&await page.locator('[data-role-slot]').count()===native.slots);
  const button=page.locator('[data-role-slot="2"] button');const size=await button.boundingBox();check(label+' 44px control',size.height>=44);
  if(process.env.PETAL_STATS_SCREENSHOTS){fs.mkdirSync(process.env.PETAL_STATS_SCREENSHOTS,{recursive:true});await page.screenshot({path:process.env.PETAL_STATS_SCREENSHOTS+'/'+label+'.png'});}
  if(mobile)await button.tap();else await button.click();
  check(label+' real slot link visits same deck second slot',await page.locator('#panelLayer').getAttribute('data-panel')==='bag'&&(await read()).selectedSlot===1);
  const done=await read();check(label+' no output changed role or disk',done.role===native.role&&done.storage===native.storage&&!errors.length&&!writes.length);
  rows.push({label,actualMove:native.spd,base:native.base,raw:native.raw,load:native.rld,slots:native.slots,controlHeight:size.height});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-stats-desk-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
