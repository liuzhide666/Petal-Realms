import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__fallenQA={
 start(){game.user='fall-fixture';game.guest=false;const s=baseSave();s.zone='ocean';s.bag['leaf:0']=7;s.p.level=15;s.settings.movement='keyboard';initGame(s);game.p.x=cx+230;game.p.y=cy+125;game.time=14;game.p.hp=19;game.p.lastHit=0;saveGame();},
 wound(){damagePlayer(6,'实测蟹侧撞');game.time+=.55;},
 end(){damagePlayer(99999,'实测真潮击');},
 unknown(){game.p.lastDamage=null;die();},
 read(){return {role:game.user,zone:game.zone,stock:{...game.bags},slots:JSON.stringify(game.slots),deck:game.deck,paused:game.paused,dead:game.dead,focus:document.activeElement?.id,p:{x:game.p.x,y:game.p.y,hp:game.p.hp},time:game.time,cx,cy,max:maxHP(),inert:$('ui').inert&&canvas.inert,staleHud:getComputedStyle($('ui')).visibility==='visible',visible:!$('death').classList.contains('hidden'),shown:!$('panelLayer').classList.contains('hidden'),save:localStorage.getItem('petal_realms_save_fall-fixture')}},
 post(){update(1/60);syncHud(true)},
 pre(){showModal('pause')}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['desktop',1280,800],['portrait',390,844],['short',568,320],['narrow',320,568]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__fallenQA.start());const initial=await page.evaluate(()=>__fallenQA.read());
  const act=id=>mobile?page.locator(id).tap():page.locator(id).click(),read=()=>page.evaluate(()=>__fallenQA.read());
  await page.evaluate(()=>{__fallenQA.wound();__fallenQA.end()});
  const fallen=await read();
  check(label+' real last accepted hit brings role to zero with frozen world',fallen.dead&&fallen.paused&&fallen.p.hp===0&&fallen.visible&&fallen.inert&&!fallen.staleHud&&fallen.focus==='fallenTitle');
  check(label+' actual source and real safe return label',await page.locator('#deathCause').textContent()==='最后伤害：实测真潮击 · 13 HP'&&(await page.locator('#deathSafety').textContent())==='海洋安全点');
  const size=await page.evaluate(()=>{const b=document.querySelector('#respawnBtn').getBoundingClientRect(),d=document.querySelector('.fallen-panel');return {h:b.height,bottom:b.bottom,left:b.left,right:b.right,innerHeight,innerWidth,scroll:d.scrollWidth,client:d.clientWidth};});
  check(label+' accessible independent dialog and sticky usable 44px return '+JSON.stringify(size),await page.getByRole('dialog',{name:'花朵凋零'}).isVisible()&&size.h>=44&&size.bottom<=size.innerHeight+.1&&size.left>=0&&size.right<=size.innerWidth+.1&&size.scroll<=size.client+1);
  if(label==='short'||label==='portrait')await page.screenshot({path:out+'/v20-fallen-'+label+'-overview-'+engine+'.png'});
  await page.keyboard.press('Escape');await page.evaluate(()=>__fallenQA.post());const frozen=await read();
  check(label+' Escape cannot open underlying pause and tick does not advance',frozen.time===fallen.time&&!frozen.shown);
  await page.keyboard.press('Tab');check(label+' Tab advances into source records rather than world',await page.evaluate(()=>document.activeElement?.tagName==='SUMMARY'));
  await page.keyboard.press('Shift+Tab');check(label+' Shift-Tab wraps to real safe return', (await read()).focus==='respawnBtn');
  await page.evaluate(()=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',repeat:true,bubbles:true,cancelable:true})));
  check(label+' held Enter cannot trigger legacy control', (await read()).dead);
  await act('#deathReview summary');
  check(label+' real eight-second entries show both actual sources and damage',await page.locator('.death-timeline').isVisible()&&await page.locator('.death-timeline').getByText('实测真潮击',{exact:false}).count()===1&&await page.locator('.death-timeline').getByText('实测蟹侧撞',{exact:false}).count()===1);
  if(label==='short')await page.screenshot({path:out+'/v20-fallen-short-'+engine+'.png'});
  await act('#respawnBtn');const after=await read();
  check(label+' real respawn same region and original equipment/inventory, full HP, focus canvas',!after.dead&&!after.paused&&!after.inert&&after.staleHud&&!after.visible&&after.p.x===after.cx&&after.p.y===after.cy&&after.p.hp===after.max&&after.zone===initial.zone&&after.deck===initial.deck&&after.slots===initial.slots&&JSON.stringify(after.stock)===JSON.stringify(initial.stock)&&after.focus==='game');
  const beforeDuplicate=await read();await page.evaluate(()=>document.querySelector('#respawnBtn').click());const unchanged=await read();
  check(label+' duplicate click cannot trigger a second state change',JSON.stringify(unchanged)===JSON.stringify(beforeDuplicate));
  await page.evaluate(()=>__fallenQA.unknown());
  check(label+' absent source shows bounded fallback, not invented fatal hit', (await page.locator('#deathCause').textContent())==='本次没有可确认的最后伤害');
  check(label+' no page errors or HTTP writes',!errors.length&&!writes.length);
  rows.push({label,before:{hp:initial.p.hp,zone:initial.zone},fallen:{time:fallen.time,focus:fallen.focus},after:{hp:after.p.hp,zone:after.zone,focus:after.focus}});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-fallen-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
