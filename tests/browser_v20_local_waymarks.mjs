import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__markQA={
 start(){game.user='mark-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();game.mapData[game.zone].living=[];game.nextSpawn=game.nextEventAt=Infinity;},
 state(){return {t:game.time,official:game.navTarget,caption:routeCaption(),p:{x:game.p.x,y:game.p.y},options:waymarkOptions(),run:game.localWaymarkRun??null,modal,paused:game.paused,save:localStorage.getItem('petal_realms_save_mark-fixture'),local:localStorage.getItem('petal_local_waymarks_v1.garden'),main:JSON.stringify(currentSaveSnapshot())}},
 move(id){
  const p=game.p,o=waymarkOptions().find(x=>x.id===id),rocks=game.mapData[game.zone].rocks;
  const lane=E.traceRoute(rocks,{width:W,height:H},[{x:p.x,y:p.y},{x:o.x,y:o.y}],p.r)[0];
  if(!lane)return null;
  joy.id=-31;
  for(const pt of lane.slice(1))for(let i=0;i<2500;i++){const x=pt.x-p.x,y=pt.y-p.y,len=Math.hypot(x,y);if(len<8||game.paused||game.dead)break;joy.dx=x/len;joy.dy=y/len;update(1/60);}
  joy.id=null;joy.dx=joy.dy=0;syncHud(true);
  return Math.hypot(p.x-o.x,p.y-o.y);
 },
 idle(n){for(let i=0;i<n;i++)update(1/60);syncHud(true)},
 restore(){const data=currentSaveSnapshot();initGame(data);game.mapData[game.zone].living=[];game.nextSpawn=game.nextEventAt=Infinity;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['desktop',1280,800],['portrait',390,844],['short',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__markQA.start());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__markQA.state()),go=id=>page.evaluate(i=>__markQA.move(i),id);
  const open=()=>act('#mapBtn');
  await open();await act('[data-nav="ocean"]');await open();
  const base=await read(),{options}=base;
  check(label+' official route exists before custom task and map read real landmarks',base.official==='ocean'&&options.length>=3&&options[0].id==='safe');
  const near=options.filter(o=>o.id!=='safe').sort((a,b)=>Math.hypot(a.x-base.p.x,a.y-base.p.y)-Math.hypot(b.x-base.p.x,b.y-base.p.y));
  const [a,b]=near;const button=(s,id)=>'[data-waymark-action="'+s+'"]'+(id?'[data-waymark-id="'+id+'"]':'');
  const sequence=()=>page.locator('#waymarkSequence li').evaluateAll(xs=>xs.map(z=>z.dataset.mark));
  const vis=await page.locator(button('add',a.id)).evaluate(n=>{const a=[];for(let p=n;p&&a.length<10;p=p.parentElement){const s=getComputedStyle(p),r=p.getBoundingClientRect();a.push([p.tagName,p.id,p.className,s.display,s.visibility,r.width,r.height]);}return a;});
  check(label+' visible custom functional studio '+JSON.stringify(vis),await page.locator(button('add',a.id)).isVisible());
  for(const o of [a,options[0],b])await act(button('add',o.id));
  check(label+' actual ordered consignment shown with truthful straight distance and backtrack preview',(await sequence()).join('|')===[a.id,'safe',b.id].join('|')&&(await page.locator('#waymarkMetrics').textContent()).includes('折返'));
  await act(button('up','safe'));check(label+' actual reorder works',(await sequence())[0]==='safe');
  await act(button('undo'));check(label+' reversible previous order restored',(await sequence())[0]===a.id);
  await act(button('remove',b.id));check(label+' non-destructive trim does not change official or persist a draft', (await sequence()).join('|')===[a.id,'safe'].join('|')&&(await read()).local===null&&(await read()).official===base.official);
  await act(button('publish'));const saved=await read();
  check(label+' validated local route is published as separate device data',JSON.parse(saved.local).list.join('|')===[a.id,'safe'].join('|')&&saved.save===base.save&&saved.caption===base.caption&&saved.official===base.official);
  check(label+' active map width and controls at least44px at configured viewport',await page.evaluate(()=>{const b=document.querySelector('#panelBody'),xs=[...b.querySelectorAll('#waymarkStudio button')];return b.scrollWidth<=b.clientWidth+1&&xs.filter(v=>!v.disabled).every(v=>v.getBoundingClientRect().height>=44);}));
  if(label==='portrait')await page.screenshot({path:out+'/v20-local-waymarks-editor-'+engine+'.png'});
  await act(button('run'));
  await page.evaluate(()=>__markQA.idle(15));const beginning=await read();
  check(label+' no teleport or credit from clicks/standing at later point',beginning.run.ix===0&&!beginning.paused&&Math.hypot(beginning.p.x-base.p.x,beginning.p.y-base.p.y)<.01);
  await go(a.id);const one=await read();
  check(label+' physically reached marked landmark in order, with actual displacement',one.run.ix===1&&one.run.seen[0].id===a.id&&Math.hypot(one.p.x-base.p.x,one.p.y-base.p.y)>150&&(await page.locator('#localWaymarkHUD').textContent()).includes('2/2'));
  await go('safe');const done=await read();
  check(label+' actual return point completes only after the first checkpoint',done.run.ix===2&&done.run.done>one.run.seen[0].tick&&done.run.seen[1].id==='safe'&&(await page.locator('#localWaymarkHUD').textContent()).includes('完成'));
  await page.evaluate(()=>__markQA.restore());await open();
  check(label+' regular re-entry reloads published device route, not a live run',(await sequence()).join('|')===[a.id,'safe'].join('|')&&!(await read()).run);
  check(label+' no network writes or app errors',!errors.length&&!writes.length);
  rows.push({label,proof:done.run,officialRoute:base.official,viewport:[width,height]});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-local-waymarks-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
