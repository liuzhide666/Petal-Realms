import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__cadenceQA={
 start(){game.user='cadence-skill-fixture';game.guest=false;const s=baseSave();s.p.level=30;initGame(s);game.time=37;saveGame();showModal('pause')},
 state(){return {run:game.trial?.lab?.skillCadence,time:game.time,casts:game.trial?.activeSkills,records:game.trial?.skillUses,hp:game.p.hp,timers:{...game.skills},barrier:game.skillBuffs.barrier,baseBarrier:skillProfile('barrier').duration,baseStorm:skillProfile('storm').range,foe:game.mapData[game.zone].living.find(m=>m.id===888888)?.hp,source:recentTrialReports[0],saved:localStorage.getItem('petal_realms_save_cadence-skill-fixture'),main:game.trial?null:JSON.stringify(currentSaveSnapshot())}},
 step(){update(1/60);syncHud(true);},
 place(){const p=game.p,m={id:888888,t:'bee',x:p.x+skillProfile('storm').range+17+13,y:p.y,r:17,hp:1234,max:1234,level:2,dmg:1,speed:0,facing:0,a:0,shoot:360,tier:0,hit:0,stunUntil:0};game.mapData[game.zone].living.push(m);},
 pause(){showModal('pause')},
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};





const rows=[];
try{
 for(const [label,width,height,order,same] of [['desktop',1280,800,'shieldFirst',false],['phone',390,844,'stormFirst',false],['same-frame',1280,800,'shieldFirst',true]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__cadenceQA.start());const main=await page.evaluate(()=>__cadenceQA.state());
  const interact=id=>mobile?page.locator(id).tap():page.locator(id).click();
  await interact('#trainingFromPause');await page.locator('#labSkillCadence').selectOption(order);await page.locator('#labSeed').fill('520');
  await interact('#startLab');await interact('#confirmAccept');await page.waitForFunction(()=>__cadenceQA.state().run);
  const s=await page.evaluate(()=>__cadenceQA.state()),first=order==='shieldFirst'?'barrier':'storm',second=order==='shieldFirst'?'storm':'barrier';
  const fire=async skill=>{if(mobile){if(!await page.locator('[data-active="'+skill+'"]').isVisible())await interact('#skillMenuBtn');await interact('[data-active="'+skill+'"]');}else await page.keyboard.press(skill==='storm'?'z':'f');};
  if(order==='shieldFirst')await page.evaluate(()=>__cadenceQA.place());
  await fire(first);const armed=await page.evaluate(()=>__cadenceQA.state());
  check(label+' first skill accepted into real cooldown and link first mark',armed.run.firstTick===0&&armed.casts===1&&armed.timers[first]>s.time);
  if(!same)await page.evaluate(()=>__cadenceQA.step());
  await fire(second);const done=await page.evaluate(()=>__cadenceQA.state());
  check(label+' both accepted skills stay in real original budget',done.casts===2&&done.records[first]===1&&done.records[second]===1);
  if(same){
   check(label+' same-tick second cast does not falsely activate extended reach',done.run.paired===null&&done.run.discardedSameTick===1&&done.foe===1234);
  }else{
   check(label+' actual geometry or timer changed by the correct reverse order',done.run.paired.second===second&&(second==='storm'?done.foe<1234:Math.abs(done.barrier-done.time-done.baseBarrier-1)<1e-9));
   await page.evaluate(()=>__cadenceQA.step());
   check(label+' actual success marks both stages',(await page.locator('#eventRibbon').textContent()).includes('✓ → ✓'));
  }
  await page.evaluate(()=>__cadenceQA.pause());await interact('#exitTraining');const after=await page.evaluate(()=>__cadenceQA.state());
  check(label+' persisted main save and actual combo receipt unchanged across exit',after.saved===main.saved&&after.main===main.main&&JSON.stringify(after.source.lab.skillCadence)===JSON.stringify(done.run)&&!errors.length&&!writes.length);
  rows.push({label,engine,skillCadence:after.source.lab.skillCadence,observedFoe:done.foe,actualBarrierDuration:done.barrier-done.time});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-skill-cadence-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
