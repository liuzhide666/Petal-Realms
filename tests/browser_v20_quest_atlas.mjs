import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__questAtlasQA={
 start(stock){game.guest=false;game.user='quest-pilot-'+stock;const profile=baseSave();profile.p.level=4;profile.p.xp=100;
 const r=questReward('garden');profile.bag[r.key]=stock;profile.journal.garden={kills:QUESTS.garden.goal,claimed:false};
 initGame(profile,620);saveGame();showModal('quests');},
 state(){const r=questReward('garden');return {bag:game.bags[r.key]||0,claimed:game.journal.garden.claimed,xp:game.p.xp,level:game.p.level,slots:game.slots.length,receipt:game.regionReceipts.garden,disk:JSON.parse(localStorage.getItem('petal_realms_save_'+game.user)),active:document.activeElement.dataset.questRegion||document.activeElement.dataset.questView||null}},
 denySave(){Storage.prototype.setItem=()=>{throw new Error('fixture storage refused')}},
};`;
let html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[];const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};





const rows=[];
try{
 for(const [label,width,height,stock] of [['desktop',1280,800,0],['portrait',320,568,0],['short',568,320,99998]]){
  const mobile=width<600;
  const page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(n=>__questAtlasQA.start(n),stock);
  const before=await page.evaluate(()=>__questAtlasQA.state()), act=id=>mobile?page.locator(id).tap():page.locator(id).click();
  const card=page.locator('[data-quest-region="garden"]'),claim=page.locator('[data-claim="garden"]');
  check(label+' starts with current region and operable sibling menus',await card.isVisible()&&await page.locator('.region-mission-head').isVisible()&&(await page.locator('.region-mission-status').textContent()).includes(stock?'暂不可领':'可领取')&&await page.locator('#journalFieldBook').isVisible());
  const boxes=await page.locator('.region-missionbook').evaluate(e=>({client:e.clientWidth,width:e.scrollWidth,smallest:Math.min(...Array.from(e.querySelectorAll('button'),b=>b.offsetHeight)),failure:Array.from(e.querySelectorAll('button')).filter(b=>b.offsetHeight<44).map(b=>[b.textContent,b.offsetHeight])}));
  check(label+' no horizontal overflow and 44px touch controls',boxes.width<=boxes.client+1&&boxes.smallest>=44);
  if(engine==='chromium')await page.screenshot({path:out+'/v20-quest-atlas-'+label+'.png'});
  if(stock){
   await act('[data-quest-view="blocked"]');
   check(label+' blocked status reflects actual full item stack',await claim.isDisabled()&&(await claim.textContent()).includes('2 个库存空位')&&await card.getAttribute('data-status')==='blocked');
   await act('[data-quest-view="ready"]');check(label+' false readiness is not shown',await card.count()===0);
  }else{
   if(label==='portrait'){
    await page.evaluate(()=>__questAtlasQA.denySave());await act('[data-claim="garden"]');
    const refused=await page.evaluate(()=>__questAtlasQA.state());check(label+' save refusal permits no wallet, XP, claim or semantic receipt change',refused.bag===before.bag&&refused.xp===before.xp&&!refused.claimed&&!refused.receipt);
   }else{
    await act('[data-quest-view="ready"]');check(label+' genuine ready subgroup with focus',await card.isVisible()&&(await page.evaluate(()=>__questAtlasQA.state())).active==='ready');
    await act('[data-claim="garden"]');
    const awarded=await page.evaluate(()=>__questAtlasQA.state());check(label+' actual inventory, XP rep and disk changed once',awarded.bag===2&&awarded.claimed&&awarded.receipt.xp>0&&awarded.disk.journal.garden.claimed&&awarded.active==='ready');
    await act('[data-quest-view="claimed"]');check(label+' verified amount available on closed row without repeat',await claim.isDisabled()&&(await card.locator('[data-region-receipt="garden"]').textContent()).includes(awarded.receipt.xp+' XP'));
   }
  }
  await act('#chronicleOpen');
  check(label+' old chronicle entry explicitly distinct and no remote writes',await page.locator('#panelLayer').getAttribute('data-panel')==='chronicle'&&!writes.length&&!errors.length);
  rows.push({label,engine,boxes,proof:await page.evaluate(()=>__questAtlasQA.state()).then(s=>({bag:s.bag,level:s.level,xp:s.xp,receipt:s.receipt}))});await page.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(out+'/v20-quest-atlas-'+engine+'.json',JSON.stringify({checks,rows},null,2));}
console.log(checks.length+' passed');
