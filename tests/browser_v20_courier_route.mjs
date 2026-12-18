import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__mailQA={
 calm(){game.mapData[game.zone].living=[];game.nextSpawn=game.nextEventAt=Infinity;},
 start(){game.user='courier-fixture';game.guest=false;const s=baseSave();s.p.level=35;s.settings.movement='keyboard';initGame(s);game.time=37;saveGame();this.calm();},
 read(){return {q:game.courierActive,last:game.courierReceipts,p:{x:game.p.x,y:game.p.y},zone:game.zone,goal:game.navTarget,
 branch:JSON.stringify(currentSaveSnapshot()),saved:localStorage.getItem('petal_realms_save_courier-fixture'),portals:game.mapData[game.zone].portals.map(p=>({x:p.x,y:p.y,to:p.to,r:p.r}))};},
 move(o){
  const p=game.p,z=game.zone,rocks=game.mapData[z].rocks;
  const lane=E.traceRoute(rocks,{width:W,height:H},[{x:p.x,y:p.y},{x:o.x,y:o.y}],p.r)[0];
  if(!lane)return null;
  joy.id=-31;
  for(const pt of lane.slice(1))for(let i=0;i<2500;i++){const x=pt.x-p.x,y=pt.y-p.y,len=Math.hypot(x,y);if(len<8||game.paused||game.dead||z!==game.zone)break;joy.dx=x/len;joy.dy=y/len;update(1/60);}
  joy.id=null;joy.dx=joy.dy=0;syncHud(true);
  return Math.hypot(p.x-o.x,p.y-o.y);
 },
 where(id){const a=courierInput();return PetalCourierRoute.fixedSite(id,a.geometry,a.rocks);},
 idle(n){for(let i=0;i<n;i++)update(1/60);syncHud(true);},
 paint(){render();return ctx.canvas.width>0;}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const durable=x=>{const p=JSON.parse(x);delete p.p.hp;if(p.chronicle)delete p.chronicle.lastTick;return JSON.stringify(p)};
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['direct',1280,800],['relay',390,844]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__mailQA.start());const initial=await page.evaluate(()=>__mailQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__mailQA.read()),wait=n=>page.evaluate(t=>__mailQA.idle(t),n);
  const point=id=>page.evaluate(i=>__mailQA.where(i),id),move=o=>page.evaluate(v=>__mailQA.move(v),o);
  const visit=async id=>{const o=await point(id);assert.ok(o);assert.ok((await move(o))<o.r);await act('#tideWorkshopAct');};
  const openDesk=async()=>{await act('#pauseBtn');await act('[data-panel=fieldJournal]');};
  await openDesk();await act('#courier-'+label);const started=await read();
  check(label+' beginning opens actual geographic task, not automatic issuance',started.q.route===label&&!started.q.receipt.length&&started.zone==='garden'&&await page.evaluate(()=>__mailQA.paint()));
  await visit('issue');
  const issued=await read();
  check(label+' real issue point; persistent role unmodified '+JSON.stringify({issued:issued.q,delta:Object.keys(JSON.parse(issued.branch)).filter(k=>JSON.stringify(JSON.parse(initial.branch)[k])!==JSON.stringify(JSON.parse(issued.branch)[k]))}),issued.q.receipt.map(r=>r.step).join()==='issue'&&durable(issued.branch)===durable(initial.branch)&&!Object.hasOwn(JSON.parse(issued.saved),'courierActive'));
  if(label==='relay'){
   const wrong=await point('seal');await move(wrong);await page.keyboard.press('y');
   check('same coordinates on the wrong map cannot count', (await read()).q.receipt.length===1);
   await visit('post');const post=await read();check('post office handoff does not record signature',post.q.receipt.map(r=>r.step).join()==='issue,post'&&!post.last.length);
  }
  await openDesk();await act('#courierTrack');const target=await read();
  check(label+' selects normal existing Ocean route without warping',target.goal==='ocean'&&target.zone==='garden');
  const portal=target.portals.find(z=>z.to==='ocean');assert.ok(portal);
  await move(portal);await wait(72);await page.waitForFunction(()=>__mailQA.read().zone==='ocean',null,{timeout:3000});
  await page.evaluate(()=>__mailQA.calm());
  const arrival=await read();
  check(label+' physically traverses actual portal and records travel separately',arrival.zone==='ocean'&&arrival.q.travel.at(-1)?.from==='garden'&&arrival.q.travel.at(-1)?.to==='ocean'&&!arrival.last.length);
  if(label==='relay'){
   const finalPoint=await point('signature');await move(finalPoint);await page.keyboard.press('y');
   check('actual recipient before seal cannot be skipped to',!(await read()).last.length);
   await visit('seal');const sealed=await read();
   check('Ocean terminal verification of relay still has no recipient signature',sealed.q.receipt.at(-1)?.step==='seal'&&!sealed.last.length&&sealed.q.finished===null);
  }
  await visit('signature');
  const done=await read(),expected=label==='direct'?'issue,signature':'issue,post,seal,signature';
  check(label+' terminal user action alone closes chain at real site',!done.q&&done.last.length===1&&done.last[0].finished>0&&done.last[0].receipt.map(r=>r.step).join()===expected);
  check(label+' old route save did not receive sample rewards or extra chronicle facts',durable(done.branch)===durable(arrival.branch)&&!Object.hasOwn(JSON.parse(done.saved),'courierReceipts')&&!errors.length&&!writes.length);
  await openDesk();check(label+' travel diary shows one real signature, not a fictitious archive',await page.locator('#courierReceipts li').count()===1&&(await page.locator('#courierReceipts li').innerText()).includes('实签'));
  rows.push({label,proof:done.last[0]});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-courier-route-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
