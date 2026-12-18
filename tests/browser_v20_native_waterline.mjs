import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__nativeQA={
 start(){game.user='dock-fixture';game.guest=false;const s=baseSave();s.version=5;s.zone='ocean';s.p.level=35;s.settings.movement='keyboard';const random=crypto.getRandomValues;crypto.getRandomValues=a=>{a.fill(725);return a};try{initGame(s)}finally{crypto.getRandomValues=random};for(const m of game.mapData.ocean.living){m.x=560;m.y=440;m.speed=0;m.stunUntil=1e7;}game.p.x=3400;game.p.y=2500;game.time=37;game.nextSpawn=Infinity;game.nextEventAt=Infinity;game.portalCool=0;saveGame();showModal('fieldJournal')},
 read(){const m=game.mapData[game.zone], q=game.fieldJournal.waterline;return {run:q,last:game.fieldJournal.waterlineLast,zone:game.zone,trial:!!game.trial, portals:m.portals,rocks:[...m.rocks].map(x=>[x.x,x.y,x.r]),p:{x:game.p.x,y:game.p.y,hp:game.p.hp},actors:m.living.filter(x=>!x.dead&&dist(x.x,x.y,game.p.x,game.p.y)<135).map(x=>[x.t,x.x,x.y,x.r]),dead:game.dead,bag:game.bags,slots:game.slots,saved:localStorage.getItem('petal_realms_save_dock-fixture')}},
 dock(){showModal('fieldJournal')},
 parkPortal(dest){const gate=game.mapData[game.zone].portals.find(e=>e.to===dest);game.p.x=gate.x;game.p.y=gate.y;game.portalCool=0;game.nextSpawn=Infinity;game.nextEventAt=Infinity;},
 parkDock(){game.p.x=3400;game.p.y=2500;game.nextSpawn=Infinity;game.nextEventAt=Infinity;showModal('fieldJournal');},
 tickBoundary(){game.time=game.fieldJournal.waterline.deadline-1/60;update(1/60);syncHud(true);},
 move(x,y,n=650){const p=game.p;joy.id=-31;
   for(let i=0;i<n;i++){const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<6||game.paused||game.dead)break;joy.dx=dx/d;joy.dy=dy/d;update(1/60);}
   joy.id=null;joy.dx=joy.dy=0;syncHud(true);return Math.hypot(p.x-x,p.y-y);
 },
 advance(n){for(let i=0;i<n&&!game.paused&&!game.dead;i++)update(1/60);syncHud(true)},
 paint(){render();game.settings.quality='low';render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['rope',1280,800],['raft',390,844],['travel',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__nativeQA.start());const read=()=>page.evaluate(()=>__nativeQA.read()),before=await read();
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),step=n=>page.evaluate(n=>__nativeQA.advance(n),n),go=(p,n=650)=>page.evaluate(([x,y,n])=>__nativeQA.move(x,y,n),[p.x,p.y,n]);
  check(label+' candidate dock is a real main Ocean surface',before.zone==='ocean'&&!before.trial&&await page.locator('#nativeWaterlineCard').isVisible());
  await act(label==='raft'?'#waterlineRaft':'#waterlineRope');
  await page.waitForFunction(()=>__nativeQA.read().run!==null,{},{timeout:8000});
  const s=(await read()).run,w=s.run;
  check(label+' starting preserves old map and main account bytes',!(await read()).trial&&JSON.stringify((await read()).rocks)===JSON.stringify(before.rocks)&&(await read()).saved===before.saved);
  const point=(x,y)=>({x:w.cx+x,y:w.cy+y}),move=async(x,y)=>{const left=await go(point(x,y));if(left>=8){const v=await read();console.error(JSON.stringify({left,p:v.p,dead:v.dead,actor:v.actors,annex:v.run,goal:point(x,y)}));}check(label+' real walk reaches '+x+'/'+y,left<8);};
  const use=()=>label==='rope'?page.keyboard.press('y'):act('#tideWorkshopAct');
  if(label==='travel'){
   await page.evaluate(()=>__nativeQA.parkPortal('garden'));await step(61);
   const out=await read();
   check(label+' an existing west portal still reaches Garden and cancels native work',out.zone==='garden'&&out.run===null&&out.last?.closed?.reason==='left-ocean'&&out.last.passages.length===0);
   check(label+' movement preserves persistent economy',JSON.stringify(out.bag)===JSON.stringify(before.bag)&&JSON.stringify(out.slots)===JSON.stringify(before.slots)&&writes.length===0&&!errors.length);
   await page.evaluate(()=>__nativeQA.parkPortal('ocean'));await step(61);check(label+' old garden→Ocean still walks both ways and retains no foreign annex',(await read()).zone==='ocean'&&(await read()).run===null);
   await page.evaluate(()=>__nativeQA.parkDock());await act('#waterlineRaft');await page.waitForFunction(()=>__nativeQA.read().run?.run?.pins?.stock===2);
   check(label+' fresh visit starts unbuilt with both pins and no ghost events',(await read()).run.run.phase==='build'&&(await read()).run.passages.length===0);
   await page.evaluate(()=>__nativeQA.tickBoundary());
   check(label+' exact timeout safely releases only current session',(await read()).run===null&&(await read()).last?.closed?.reason==='expired'&&!errors.length);

  }else{
   await move(-340,0);await use();const tool=(await read()).run.run;
   check(label+' physically crafts distinct tool at true temporary cost',tool.phase==='divert'&&tool.stock.fiber===(label==='rope'?0:2)&&tool.stock.reeds===(label==='rope'?2:0));
   const lane=label==='rope'?-130:130;
   await move(-235,-lane);await use();
   const anchors=(await read()).run.run.anchorLayout;
   const wrong=label==='rope'?{first:-183,second:195}:{first:-110,second:116};
   await move(wrong.first,lane);check(label+' other tool west place cannot launch this tool',!(await page.locator('#tideWorkshopAct').isVisible()));
   await move(anchors.first,lane);
   check(label+' legal matched first pin cues tool-specific interaction',(await page.locator('#tideWorkshopAct').textContent()).includes(label==='rope'?'牵引绳':'浅滩坡'));
   await use();
   await step(85);await move(wrong.second,lane);check(label+' other tool east place cannot latch this tool',!(await page.locator('#tideWorkshopAct').isVisible()));
   await move(anchors.second,lane);await use();
   const east=(await read()).run;
   check(label+' original main Ocean reached actual east shore',east.run.side===1&&east.passages.length===1&&east.passages[0].lane===lane&&east.run.pins.stock===0);
   await move(315,lane);await use();await move(anchors.second,lane);await move(anchors.first,lane);
   check(label+' real physical reverse passage', (await read()).run.passages.length===2&&(await read()).run.run.side===-1);
   let expected=2;
   if(label==='rope'){
    await page.keyboard.press('k');
    const a=await read();check('native west-bank actionable east recovery returns one, removes bridge and discards old sample',a.run.run.pins.stock===1&&a.run.run.lane===null&&a.run.run.sample===null);
    const blocked=await go(point(116,lane),90);
    check('native old opened route is physically closed after recall',blocked>=8&&(await read()).p.x<w.cx);
    await move(-110,lane);await page.keyboard.press('k');
    const b=await read();check('native west anchor refunds unique second pin and both channels clear',b.run.run.pins.stock===2&&b.run.run.divertedTo===null&&b.run.run.availableLane===null);
    await move(-235,lane);await use();await move(-110,-lane);await use();await move(116,-lane);await use();await move(315,-lane);await use();await move(116,-lane);await move(-110,-lane);
    expected=4;
   }
   await move(-340,0);await use();const end=await read();
   check(label+' finalizes all valid crossings, actual sample and two returned anchors',end.run===null&&end.last.closed.reason==='complete'&&end.last.passages.length===expected&&end.last.pins.stock===2&&end.last.sample===(label==='rope'?'干岸潮痕':'原湿水样'));
   // Native play must retain the old autosave clock; refusing an expected autosave is itself a regression.
   const pre=JSON.parse(before.saved),persisted=JSON.parse(end.saved);
   const safe=!(/waterline|anchor-recall|native-waterline/.test(end.saved))&&JSON.stringify(persisted.bag)===JSON.stringify(pre.bag)&&JSON.stringify(persisted.slots)===JSON.stringify(pre.slots)&&persisted.p.xp===pre.p.xp&&persisted.p.level===pre.p.level;
   if(!safe||JSON.stringify(end.bag)!==JSON.stringify(before.bag)||errors.length||writes.length)console.error(JSON.stringify({safe,preXP:pre.p.xp,postXP:persisted.p.xp,preBag:pre.bag,postBag:persisted.bag,nowBag:end.bag,contains:/waterline|anchor-recall|native-waterline/.test(end.saved),errors,writes}));
   check(label+' actual economic records unchanged, no annex in normal autosave',JSON.stringify(end.bag)===JSON.stringify(before.bag)&&JSON.stringify(end.slots)===JSON.stringify(before.slots)&&safe&&!errors.length&&!writes.length);
   rows.push({label,receipt:end.last});
  }
  await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-native-tools-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
