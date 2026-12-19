import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__tempoQA={
 start(){game.user='tempo-fixture';game.guest=false;initGame(null);game.settings.quality='low';game.time=37;saveGame();showModal('pause')},
 state(){const t=game.trial;return {type:t?.type,id:t?.runId,time:game.time,temp:t?.tempo,seed:trainingState?.seed,rank:t?.rank,base:t?.baseLevel,plan:t?.plan,source:t?.buildSource,report:t?.report,foes:game.mapData[game.zone].living.map(x=>[x.t,x.level,x.hp,x.dmg]),local:localStorage.getItem('petal_realms_save_tempo-fixture'),main:!t?JSON.stringify(currentSaveSnapshot()):null}},
 frames(n,hz){const hop=1000/hz;for(let i=0;i<n;i++)loop(last+hop);return this.state()},
 fail(){damagePlayer(1e9)}
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};



const rows=[];
try{
 for(const [label,width,height,mode,hz] of [['desktop',1280,800,'desert',60],['phone',390,844,'tideLab',120]]){
  const touch=width<600,page=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();
  await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__tempoQA.start());
  const before=await page.evaluate(()=>__tempoQA.state());
  const interact=id=>touch?page.locator(id).tap():page.locator(id).click();
  const frame=(n)=>page.evaluate(([n,h])=>__tempoQA.frames(n,h),[n,hz]);
  await interact('#trainingFromPause');
  if(touch)await page.locator('#labSeed').fill('520');
  await interact(touch?'#startLab':'[data-trial="desert"]');await interact('#confirmAccept');
  await page.waitForFunction(mode=>__tempoQA.state().type===mode,mode);
  const original=await page.evaluate(()=>__tempoQA.state());
  await interact('#pauseBtn');await interact('#toggleTrialTempo');
  check(label+' pause command really selects half',await page.locator('#toggleTrialTempo').getAttribute('aria-pressed')==='true');
  const paused=await frame(hz);
  check(label+' paused frames do not count',paused.time===0&&paused.temp.slowTicks===0);
  await interact('#resumeTraining');const slow=await frame(2*hz);
  check(label+' two wall seconds are exactly sixty simulation ticks',Math.round(slow.time*60)===60&&slow.temp.slowTicks===60&&slow.temp.normalTicks===0);
  check(label+' reduced speed appears in live HUD',(await page.locator('#eventRibbon').textContent()).includes('0.5×'));
  await interact('#pauseBtn');await interact('#toggleTrialTempo');await interact('#resumeTraining');
  const fast=await frame(2*hz);const amount=fast.temp.normalTicks;
  check(label+' switched back advances exact normal ticks',amount===120&&fast.temp.slowTicks===60&&Math.round(fast.time*60)===180);
  check(label+' genuine attack wave now spawned',fast.foes.length>0);
  await page.evaluate(()=>__tempoQA.fail());
  const first=(await page.evaluate(()=>__tempoQA.state())).report;
  check(label+' slow use is not written as normal record',first.timingClass==='tempo-practice'&&first.pace.slowTicks===60&&first.pace.normalTicks===120&&first.pace.changes.length===2);
  check(label+' report explains excluded timing',(await page.locator('#panelBody').textContent()).includes('不列入原速成绩'));
  await interact('#retryTrialNormal');
  await page.waitForFunction(id=>__tempoQA.state().id!==id&&__tempoQA.state().type,original.id);
  const restart=await page.evaluate(()=>__tempoQA.state());
  check(label+' replay has identical original setup, new run',restart.seed===original.seed&&restart.rank===original.rank&&restart.base===original.base&&restart.source===original.source&&JSON.stringify(restart.plan)===JSON.stringify(original.plan)&&restart.temp.rate===1&&restart.time===0);
  const replay=await frame(3*hz);
  check(label+' same actual wave and normal step count',JSON.stringify(replay.foes)===JSON.stringify(fast.foes)&&replay.temp.normalTicks===180&&replay.temp.slowTicks===0);
  await page.evaluate(()=>__tempoQA.fail());
  const second=(await page.evaluate(()=>__tempoQA.state())).report;
  check(label+' normal retry categorized independently',second.timingClass==='normal-isolated'&&second.pace.slowTicks===0);
  await interact('#exitTraining');
  const after=await page.evaluate(()=>__tempoQA.state());
  check(label+' exact main and no pace retained',after.main===before.main&&after.local===before.local&&after.temp===undefined);
  check(label+' no unexpected API writes or browser errors',!errors.length&&!writes.length);
  rows.push({label,hz,mode,tempo:first.pace,normal:second.pace});
  await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-training-tempo.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
