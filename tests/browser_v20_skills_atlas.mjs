import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),engines=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const root=path.resolve('site'),out=path.resolve('artifacts/qa');fs.mkdirSync(out,{recursive:true});
const probe=`window.__skillsQA={
 start(){game.user='skill-fixture';game.guest=false;const s=baseSave();s.version=5;s.p.level=30;initGame(s);const a=['stinger','fang','claw','leaf','nectar','basic','rose','windScale','basic','basic'],b=['shell','gear','root','cactus','leaf','rose','basic','basic','basic','basic'];game.slots=a.map(t=>({t,r:1}));game.backupSlots=b.map(t=>({t,r:1}));resetEquip();game.time=27;game.p.hp=maxHP();game.skills.storm=game.time+5;saveGame();showModal('skills');},
 restricted(){game.trial={skillBudget:0};renderModal();},
 read(){return {time:game.time,slots:game.slots,other:game.backupSlots,selection:skillAtlasFilter,active:computeSynergies(game.slots),spare:computeSynergies(game.backupSlots),disk:localStorage.getItem('petal_realms_save_skill-fixture')}}

};`;
const html=fs.readFileSync(root+'/index.html','utf8').replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return}const f=u.pathname==='/'?null:path.join(root,path.basename(u.pathname));if(f&&!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.json')?'application/json':'text/html;charset=utf-8');res.end(f?fs.readFileSync(f):html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.PETAL_PANEL_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const checks=[],rows=[];
const check=(name,ok)=>{checks.push({name,ok:!!ok});assert.ok(ok,name)};
try{
 for(const [label,width,height] of [['desktop',1280,800],['portrait',390,844],['landscape',568,320]]){
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').click();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  await page.evaluate(()=>__skillsQA.start());const read=()=>page.evaluate(()=>__skillsQA.read()),act=id=>mobile?page.locator(id).tap():page.locator(id).click(),before=await read();
  const filters=page.locator('.skill-atlas-switch'), cards=page.locator('[data-skill-profile]');
  check(label+' skill filter is responsive and starts unfiltered',await filters.evaluate(e=>e.scrollWidth<=e.clientWidth+1)&&await cards.count()===5);
  check(label+' actual storm cooldown and full-health heal classified',await page.locator('[data-skill-profile=storm]').getAttribute('data-skill-state')==='cooldown'&&await page.locator('[data-skill-profile=heal]').getAttribute('data-skill-state')==='full');
  await act('[data-skill-filter=ready]');
  check(label+' available subset keeps actual focus',await cards.count()===3&&await page.locator('[data-skill-filter=ready]').evaluate(e=>document.activeElement===e)&&await page.locator('[data-skill-filter=ready]').getAttribute('aria-pressed')==='true');
  await act('[data-skill-filter=blocked]');
  check(label+' restricted filter includes true cooldown and not-ready full health',await cards.count()===2);
  const set=page.locator('[data-atlas-set=fortress]');
  check(label+' current and reserve have exact live slot count and tier',before.active.fortress===undefined&&before.spare.fortress===2&&(await set.textContent()).includes('当前 0 片 · 0 阶')&&(await set.textContent()).includes('备用 4 片 · 2 阶'));
  const beforeMenu=await read();check(label+' auditing never changes actual advance, equipped or save',beforeMenu.time===before.time&&beforeMenu.disk===before.disk&&JSON.stringify(beforeMenu.slots)===JSON.stringify(before.slots)&&JSON.stringify(beforeMenu.other)===JSON.stringify(before.other));
  await page.evaluate(()=>__skillsQA.restricted());
  check(label+' training budget outranks cooldown explicitly',await page.locator('[data-skill-profile=storm]').getAttribute('data-skill-state')==='restricted'&&(await page.locator('[data-skill-profile=storm]').textContent()).includes('训练次数用尽'));
  await act('[data-skill-filter=ready]');
  check(label+' empty subset is intentional and no write or error',await cards.count()===0&&(await page.locator('.skill-reference-grid').textContent()).includes('没有符合条件')&&!errors.length&&!writes.length);
  rows.push({label,active:before.active,spare:before.spare});await page.close();

 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(path.join(out,'v20-skills-atlas-'+engine+'.json'),JSON.stringify({engine,checks,rows},null,2)+'\n');
console.log(checks.length+' passed');
