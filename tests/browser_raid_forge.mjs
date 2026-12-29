// Loopback only, with disposable accounts, self-signed HTTPS and in-memory D1.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {randomBytes,createHash,X509Certificate} from 'node:crypto';
import {connect} from 'node:tls';
const require=createRequire(resolve('package.json'));
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const {Miniflare,convertV4MiniflareOptions}=require('miniflare');
const contents=require('esbuild').buildSync({
  stdin:{contents:`import {onRequest} from './functions/api/[[path]].js';
   export {RaidBossDO} from './multiplayer/raid-room.mjs';
   export default {fetch(request,env){return onRequest({request,env})}}`,resolveDir:process.cwd()},
  bundle:true,write:false,platform:'node',external:['cloudflare:workers'],format:'esm'
}).outputFiles[0].text;
const mf=new Miniflare(convertV4MiniflareOptions({https:true,host:'127.0.0.1',port:0,
  compatibilityDate:'2026-10-18',compatibilityFlags:['nodejs_compat'],
  modules:[{path:resolve('local-entry.mjs'),type:'ESModule',contents}],
  d1Databases:['PETAL_DB'],durableObjects:{RAIDS:{className:'RaidBossDO',useSQLite:true}}}));
const db=await mf.getD1Database('PETAL_DB');
for(const file of ['0001_accounts','0002_social_raids_seasons','0003_raid_orders']){
  const sql=fs.readFileSync('database/cloudflare/'+file+'.sql','utf8').replace(/--[^\n]*/g,'').split(';').map(x=>x.trim()).filter(Boolean);
  for(const q of sql)await db.prepare(q).run();
}
const site=(await mf.ready).origin, version=require('./package.json').version;
assert.equal(new URL(site).hostname,'127.0.0.1');
fs.mkdirSync('artifacts/qa/v3',{recursive:true});
// Trust only the fresh test worker's local certificate key for browser sockets.
const pin=await new Promise((resolve,reject)=>{
  const socket=connect({host:'127.0.0.1',port:Number(new URL(site).port),rejectUnauthorized:false},()=>{
    const key=new X509Certificate(socket.getPeerCertificate().raw).publicKey;
    socket.end();
    resolve(createHash('sha256').update(key.export({format:'der',type:'spki'})).digest('base64'));
  });
  socket.once('error',reject);
});
const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--ignore-certificate-errors-spki-list='+pin]});
const bossId=version==='3.0.2'?'raid.sunlitBeetle':'raid.tidalCrab';
const users=[0,1].map(()=>({username:'raid-'+randomBytes(9).toString('hex')+'@example.invalid',password:randomBytes(18).toString('hex')}));
async function session(i){
 const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:i?{width:1280,height:780}:{width:390,height:844}});
 await ctx.grantPermissions(["local-network-access"],{origin:site});
 await ctx.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!==site)return route.abort();
   if(u.pathname.startsWith('/api/'))return route.continue();
   const f=resolve('site','.'+(u.pathname==='/'?'/index.html':u.pathname));
   if(!f.startsWith(resolve('site')+'/')||!fs.existsSync(f))return route.abort();
   return route.fulfill({path:f});
 });
 const probe=await ctx.newPage();await probe.goto(site+'/api/health?probe=goal');await probe.close();
 const health=await ctx.request.get(site+'/api/health?audit='+version);
 assert.equal((await health.json()).version,version);
 const res=await ctx.request.post(site+'/api/auth/'+(i===2?'login':'register'),{headers:{Origin:site},data:users[i%2]});
 console.log(i,i===2?'login':'register',res.status());assert.equal(res.status(),i===2?200:201);
 const page=await ctx.newPage();
 page.on('response',r=>{if(r.url().includes('raids/'))console.log('raid response',i,r.status())});
 page.on('pageerror',e=>console.log('pageerror',e.message.slice(0,80)));
 await page.goto(site,{waitUntil:'domcontentloaded',timeout:90000});
 await page.waitForFunction(()=>window.PetalV3Arena&&window.PetalV3Social);
 await page.locator('#welcomeContinue').click();
 return page;
}
try{
 const [a,b]=await Promise.all([0,1].map(session)),other=await session(2);
 const pair=[a,b];
 await Promise.all(pair.map(p=>p.evaluate(id=>PetalV3Arena.startRaid(id,{online:true}),bossId)));
 await Promise.all(pair.map(p=>p.waitForFunction(()=>PetalV3Arena.state.connected&&PetalV3Arena.state.allies.length===1,null,{timeout:30000})));
 console.log('same public boss',bossId);
 await Promise.all(pair.map(p=>p.evaluate(()=>{
   const a=PetalV3Arena;a.pointer.down=true;
   const ctl=setInterval(()=>{
     if(!a.active||a.state.ended){clearInterval(ctl);return;}
     const p=a.state.player,b=a.state.boss,k=performance.now()/575;
     const x=111*Math.sin(k)-p.x+b.x,y=111*Math.cos(k)-p.y+b.y;
     const len=Math.max(32,Math.hypot(x,y));a.touchMove={x:x/len,y:y/len};
   },45);
 })));
 await a.waitForFunction(()=>PetalV3Arena.state.player.share>=.025);
 const prior=await a.evaluate(()=>{const a=PetalV3Arena,s=a.state,p=s.player;a.ws.close();return [s.epoch,p.slot,p.damage]});
 await a.waitForFunction(m=>{const s=PetalV3Arena.state;return s.connected&&s.epoch===m[0]&&s.player.slot===m[1]&&s.player.damage>m[2]},prior);
 console.log('reconnect preserved',prior[2]);
 await a.evaluate(()=>PetalV3Arena.stop());
 await b.waitForFunction(()=>PetalV3Arena.state.ended,null,{timeout:120000});
 await b.waitForFunction(()=>PetalV3Arena.state.claim?.startsWith('已登记'),null,{timeout:15000});
 const inbox=p=>p.evaluate(id=>PetalV3Social.api('raids/inbox?bossId='+id),bossId);
 const before=await inbox(other);
 assert.equal(before.pending.length,1);assert.equal(before.recent.length,0);
 const results=(await Promise.all([a,other].map(p=>p.evaluate(async rc=>Promise.all(Array.from({length:5},()=>PetalV3Social.api('raids/claim',{method:'POST',body:rc}))),before.pending[0])))).flat();
 assert.equal(results.filter(x=>!x.replayed).length,1);
 const after=await inbox(a);
 assert.deepEqual(after,await inbox(other));assert.equal(after.pending.length,0);assert.equal(after.recent.length,1);
 assert.equal(after.totals.essence,results[0].rewards.essence);
 const shares=[after.recent[0],(await inbox(b)).recent[0]];
 assert.ok(Math.abs(shares.reduce((n,p)=>p.share+n,0)-1)<1e-5);
 console.log('PASS two logins ten claims one credit',shares.map(x=>[x.damage,x.share]),after.totals);
 const click=async (page,name)=>page.getByRole('button',{name,exact:true}).first().click({timeout:12000});
 await other.evaluate(()=>PetalV3UI.open('forge'));
 await click(other,'查看材料');
 await click(other,'铸造潮鸣盾');
 await click(other,'取消');
 const status=page=>page.evaluate(()=>PetalV3Social.api('raids/materials'));
 assert.equal((await status(other)).available.tideShield,0);
 await click(other,'铸造潮鸣盾');
 await click(other,'确认铸造');
 await other.getByText('潮鸣盾已入库',{exact:false}).waitFor({timeout:12000});
 const inventory=await status(a);
 console.log('crafted',inventory.available);
 assert.equal(inventory.available.tideShield,1);
 assert.equal(inventory.available.crabTrophies,0);
 assert.equal(inventory.available.essence,after.totals.essence-240);
 await a.evaluate(()=>PetalV3UI.open('forge'));
 await click(a,'查看材料');
 await a.getByText('已持有 · 讨伐时可勾选携带').waitFor({timeout:12000});
 for(const [width,height] of [[360,800],[390,844],[844,390],[1366,768]]){
   await a.setViewportSize({width,height});
   const card=a.locator('.v3-tide');
   assert.ok(await card.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth));
   await a.waitForFunction(()=>{const e=document.querySelector('#v3ModalTabs [aria-selected="true"]').getBoundingClientRect(),p=document.getElementById('v3ModalTabs').getBoundingClientRect();return e.left>=p.left-1&&e.right<=p.right+1},null,{timeout:3000});
   await a.locator('#v3ModalBody').evaluate(el=>el.scrollTop=0);
   assert.equal(await card.locator('summary').evaluate(e=>getComputedStyle(e).color),'rgb(23, 68, 86)');
   await a.screenshot({path:'artifacts/qa/v3/forge-'+width+'.png'});
 }
 await click(other,'前往携带');
 await other.getByRole('checkbox',{name:/携带潮鸣盾/}).check({timeout:8000});
 await click(other,'联机集结');
 await other.waitForFunction(()=>PetalV3Arena.state.connected&&PetalV3Arena.state.player.tideShield,null,{timeout:18000});
 await other.evaluate(()=>PetalV3Arena.stop());
 await click(a,'退火拆解');
 await click(a,'确认拆解');
 await a.getByText('退火完成',{exact:false}).waitFor({timeout:12000});
 const end=await status(other);
 assert.equal(end.available.tideShield,0);
 assert.equal(end.available.essence,inventory.available.essence+192);
 console.log('annealed',end.available);
 console.log('PASS independent sessions, cancel, forge, four widths, online carry, salvage');
}finally{await browser.close();await mf.dispose()}
