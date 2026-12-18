import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__growthQA={
 start(max=false){game.user=max?'growth-cap-fixture':'growth-fixture';game.guest=false;const s=baseSave();s.p.level=max?999:64;s.talents=max?Object.fromEntries(Object.keys(TALENTS).map(k=>[k,5])):{vitality:4,power:5,reach:5};initGame(s);game.time=37;game.p.hp=maxHP();saveGame();showModal('talents')},
 exp(){showModal('expedition')},
 read(){return {frontier:game.frontier,budget:talentBudget(),maxHP:maxHP(),nextHP:maxHP(game.p.level,game.slots,1+(talentRank('vitality')+1)*TALENTS.vitality.gain),rank:talentRank('vitality'),hp:game.p.hp,level:game.p.level,time:game.time,raw:localStorage.getItem('petal_realms_save_'+game.user),slots:game.slots,bags:game.bags,focus:document.activeElement?.getAttribute('data-growth-filter')}},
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
  await act('#frontierGrowth');await act('#confirmCancel');
  check(label+' cancellation preserves character bytes',(await read()).raw===old.raw&&!(await read()).frontier?.growth);
  await act('#frontierGrowth');await act('#confirmAccept');await page.waitForFunction(()=>__growthQA.read().frontier?.growth===true);
  check(label+' level 64 makes one distinct frontier point',(await page.locator('#frontierGrowthBudget').textContent()).includes('剩余 1 / 1 点'));
  const first=await read();
  await page.evaluate(()=>__growthQA.refuse(true));await act('[data-specialize=wind]');
  check(label+' failed storage keeps prior valid rank and bytes',(await read()).frontier.ranks.wind===0&&(await read()).raw===first.raw);
  await page.evaluate(()=>__growthQA.refuse(false));
  check(label+' preview shows current and next-rank values',(await page.locator('[data-specialize=wind]').locator('..').textContent()).includes('下一点'));
  await act('[data-specialize=wind]');const got=await read();check(label+' same real save path, no traditional points/equipment consumed',got.frontier.ranks.wind===1&&got.budget.spent===first.budget.spent&&JSON.stringify(got.slots)===JSON.stringify(first.slots));
  await page.evaluate(()=>__growthQA.load());check(label+' reload retains actual specialization',(await read()).frontier.ranks.wind===1&&await page.locator('[data-specialize=wind]').isDisabled());
  await page.evaluate(()=>__growthQA.exp());check(label+' expedition shows same actual point distribution',(await read()).frontier.ranks.wind===1&&(await page.locator('#frontierGrowthBudget').textContent()).includes('剩余 0 / 1'));
  await act('#resetSpecializations');check(label+' reset same across both routes',(await read()).frontier.ranks.wind===0&&(await read()).budget.spent===first.budget.spent);
  check(label+' no browser or external write side effects',!errors.length&&!writes.length);rows.push({label,current:(await read()).frontier});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-frontier-growth-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
