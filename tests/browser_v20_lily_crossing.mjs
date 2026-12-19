import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__lilyQA={
 start(){game.user='lily-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();showModal('pause')},
 read(){const q=game.trial?.lilyCrossing,map=game.mapData[game.zone];return {run:q,time:game.time,report:game.trial?.report,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},r:game.p.r,pressure:game.trial?.damageTaken,leaf:q?PetalLilyCrossing.position(q,Math.round(game.time*60)):null,walls:map.rocks.filter(r=>r.lilyShoreRock).length,clearance:map.rocks.filter(r=>r.lilyQA).reduce((z,o)=>Math.min(z,Math.hypot(o.x-game.p.x,o.y-game.p.y)-o.r-game.p.r),1e9),drops:game.drops.length,main:game.trial?null:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_lily-fixture')}},
 move(x,y,n=650){const p=game.p;joy.id=-31;
   for(let i=0;i<n;i++){const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<6||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}
   joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 install(){const p=game.p,map=game.mapData[game.zone];map.rocks.push({x:p.x+62,y:p.y+4,r:25,kind:1,a:0,lilyQA:true});indexRocks(map.rocks);}
 ,paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['first',1280,800],['miss',390,844],['wall',568,320],['overboard',320,568]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__lilyQA.start());const initial=await page.evaluate(()=>__lilyQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__lilyQA.read()),wait=n=>page.evaluate(t=>__lilyQA.advance(t),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__lilyQA.move(x,y,n),[p.x,p.y,n]);
  await act('#trainingFromPause');await act('#startLilyCrossing');await act('#confirmAccept');await page.waitForFunction(()=>__lilyQA.read().run);
  const {west,left,east}= (await read()).run;
  check(label+' actual low-quality scene and three physical shore rocks',await page.evaluate(()=>__lilyQA.paint())&&(await read()).walls===3);
  check(label+' manually advance west toward floating shore',await go({x:west-10,y:left.y})<7);
  if(label==='miss'){
   await wait(115-Math.round((await read()).time*60));
   const off=await read();
   check(label+' boarding cannot teleport to a leaf in motion',off.leaf.pose!=='west'&&!(await page.locator('#tideWorkshopAct').isVisible()));
   await go({x:west+70,y:left.y},18);check(label+' cannot merely walk across water', (await read()).p.x<=west+11);
   await wait(470-Math.round((await read()).time*60));
  }
  const pre=await read();await act('#tideWorkshopAct');const board=await read();
  check(label+' boarding changes the role phase without teleport',board.run.phase==='aboard'&&board.p.x===pre.p.x&&board.p.y===pre.p.y);
  if(label==='wall'){
   await page.evaluate(()=>__lilyQA.install());await go({x:board.p.x+95,y:board.p.y+1},23);
   const hit=await read();check(label+' authentic composed motion does not cut through actual circular blocker',hit.clearance>=.99&&hit.run.blocks>0&&hit.p.x<board.p.x+62);
   await wait(165);
   const no=await read();check(label+' physical block or lost support cannot give successful landing',no.run.finish===null&&!no.report&&no.run.blocks>0);
   rows.push({label,blocks:no.run.blocks,finish:no.run.finish,clearance:hit.clearance});
   await act('#pauseBtn');await act('#exitTraining');
  }else if(label==='overboard'){
   await wait(120-Math.round(board.time*60));const afloat=await read();
   await go({x:afloat.p.x,y:afloat.p.y+215},48);const lost=await read();
   check(label+' moving away from leaf really loses support',lost.run.recoveries>=1&&lost.p.x>west+12&&lost.run.trace.some(x=>x.type==='lost-support')&&!lost.report);
   await wait(110);const returned=await read();
   check(label+' eddy takes player back to start over time without awarding a crossing',returned.run.phase==='shore'&&returned.p.x<returned.run.west&&returned.run.trace.at(-1).type==='eddy-return'&&returned.run.trace.at(-1).tick-lost.run.trace.find(x=>x.type==='lost-support').tick>20&&!returned.report);
   rows.push({label,trace:returned.run.trace});
   await act('#pauseBtn');await act('#exitTraining');
  }else{
   const firstDock=label==='miss'?221+462:221;
   await wait(firstDock-48-Math.round((await read()).time*60));
   const early=await read();check(label+' out on a real platform with actual displacement, premature step-down absent',early.p.x>board.p.x+175&&early.run.path>180&&!(await page.locator('#tideWorkshopAct').isVisible()));
   const dock=label==='miss'?firstDock+462:firstDock;
   if(label==='miss'){
    await wait(firstDock+102-Math.round((await read()).time*60));
    const drift=await read();check(label+' missed docking waits another circuit without teleport',drift.run.phase==='aboard'&&!drift.report&&drift.p.x<east&&drift.run.path>early.run.path);
   }
   await wait(dock-Math.round((await read()).time*60));
   const before=await read();check(label+' real east overlap offers deliberate disembark',await page.locator('#tideWorkshopAct').isVisible()&&before.p.x<east);
   await act('#tideWorkshopAct');check(label+' intent does not immediately report or teleport', (await read()).run.phase==='alight'&&!(await read()).report&&(await read()).p.x===before.p.x);
   await wait(30);const done=await read();
   check(label+' genuine east shore crossing and no reward write',done.report?.result==='won'&&done.report.lilyCrossing.finish>dock&&done.p.x>=east&&done.drops===0);
   rows.push({label,proof:done.report.lilyCrossing});
   await act('#exitTraining');
  }
  const restored=await read();check(label+' original role and save byte-for-byte preserved, no HTTP writes',initial.main===restored.main&&initial.saved===restored.saved&&!writes.length&&!errors.length);
  await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-lily-crossing-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
