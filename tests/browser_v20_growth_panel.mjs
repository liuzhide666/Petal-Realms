import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__growthQA={
 start(max=false){game.user=max?'growth-cap-fixture':'growth-fixture';game.guest=false;const s=baseSave();s.p.level=max?999:31;s.talents=max?Object.fromEntries(Object.keys(TALENTS).map(k=>[k,5])):{vitality:4,power:5,reach:5};initGame(s);game.time=37;game.p.hp=maxHP();saveGame();showModal('talents')},
 read(){return {budget:talentBudget(),maxHP:maxHP(),nextHP:maxHP(game.p.level,game.slots,1+(talentRank('vitality')+1)*TALENTS.vitality.gain),rank:talentRank('vitality'),hp:game.p.hp,level:game.p.level,time:game.time,raw:localStorage.getItem('petal_realms_save_'+game.user),slots:game.slots,bags:game.bags,focus:document.activeElement?.getAttribute('data-growth-filter')}},
 refuse(flag){if(flag){this.saved=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('isolated quota fixture')};}else Storage.prototype.setItem=this.saved;},
 load(){const old=game.user;const s=readSave();initGame(s);game.user=old;showModal('talents');}
};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['desktop',1280,800],['phone',390,844],['short',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  const act=sel=>mobile?page.locator(sel).tap():page.locator(sel).click(),read=()=>page.evaluate(()=>__growthQA.read());
  await page.evaluate(()=>__growthQA.start());const old=await read();
  const stat=name=>page.locator('[data-growth-stat='+name+']').textContent();
  check(label+' displays six actual branches with exact allocated points',await page.locator('[data-growth-card]').count()===6&&await stat('ready')==='1'&&await stat('spent')==='14'&&await stat('earned')==='15');
  const hpText=await page.locator('[data-growth-maxhp]').textContent();
  check(label+' actual maxHP current and next preview',hpText.includes(old.maxHP+' → '+old.nextHP));
  const metrics=await page.evaluate(()=>{const panel=document.getElementById('panelBody'),els=[...panel.querySelectorAll('[data-growth-filter],[data-talent],#respecTalents')];
   return {diff:panel.scrollWidth-panel.clientWidth,min:Math.min(...els.map(n=>n.getBoundingClientRect().height)),h:els.map(n=>[n.getAttribute('data-talent')||n.getAttribute('data-growth-filter')||n.id,n.getBoundingClientRect().height,getComputedStyle(n).minHeight])};
  });
  check(label+' reflow has no horizontal scroll and controls ≥44 CSS px',metrics.diff<=1&&metrics.min>=44);
  if(process.env.PETAL_GROWTH_CAPTURE&&engine==='chromium'&&label!=='short')await page.screenshot({path:out+'/v20-growth-panel-'+label+'.png'});
  await page.locator('[data-growth-filter=ready]').focus();await page.keyboard.press('Enter');
  check(label+' keyboard filter retains focus, no false unlocked option',await page.locator('[data-growth-card]').count()===4&&(await read()).focus==='ready'&&!(await page.locator('[data-talent=power]').count()));
  await page.evaluate(()=>__growthQA.refuse(true));await act('[data-talent=vitality]');await page.evaluate(()=>__growthQA.refuse(false));
  const refused=await read();
  check(label+' quota rejection leaves GUI, runtime and archived role identical',await stat('ready')==='1'&&refused.raw===old.raw&&refused.rank===old.rank&&refused.hp===old.hp);
  await page.locator('[data-talent=vitality]').focus();await page.keyboard.press('Enter');
  const applied=await read();
  check(label+' actual spend matches preview and disappears from unavailable filter',applied.maxHP===old.nextHP&&applied.hp===old.nextHP&&applied.rank===5&&await stat('ready')==='0'&&await page.locator('.growth-empty').isVisible()&&applied.focus==='ready');
  await page.evaluate(()=>__growthQA.load());const loaded=await read();
  check(label+' reloading exact local data preserves spend, HP, slots and bags',loaded.rank===applied.rank&&loaded.hp===applied.hp&&JSON.stringify(loaded.slots)===JSON.stringify(old.slots)&&JSON.stringify(loaded.bags)===JSON.stringify(old.bags));
  await act('#respecTalents');check(label+' confirmation before reset shows actual returned count',await page.locator('#confirmAccept').isVisible()&&await page.getByText(/返还 15 点/).isVisible());
  await act('#confirmCancel');check(label+' cancel leaves exact bytes and stats',applied.raw===(await read()).raw&&await stat('spent')==='15');
  await act('#respecTalents');await act('#confirmAccept');await page.waitForFunction(()=>__growthQA.read().budget.spent===0,{},{timeout:5000});const reset=await read();
  check(label+' confirmed reallocate returns 15 real points and clamps HP',reset.budget.available===15&&reset.budget.spent===0&&reset.hp===reset.maxHP&&reset.maxHP<old.maxHP&&reset.rank===0);
  await page.evaluate(()=>__growthQA.start(true));await act('[data-growth-filter=max]');const maxed=await read();
  check(label+' 999 ceiling shows 499 earned, thirty spent and zero places',await stat('earned')==='499'&&await stat('spent')==='30'&&await stat('ready')==='0'&&await stat('capacity')==='0'&&maxed.budget.capacity===0&&await page.locator('[data-growth-card]').count()===6&&await page.locator('[data-talent]:disabled').count()===6);
  check(label+' never sends an external write and no script exception',writes.length===0&&errors.length===0);
  rows.push({label,metrics,old:[old.budget,old.maxHP],applied:[applied.budget,applied.maxHP],reset:[reset.budget,reset.maxHP],maxed:maxed.budget});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-growth-panel-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
