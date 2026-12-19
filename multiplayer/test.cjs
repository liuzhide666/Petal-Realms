const path=require('node:path'), fs=require('node:fs'), assert=require('node:assert/strict'), {createHash,randomBytes}=require('node:crypto');
const source=path.resolve(__dirname,'..');process.chdir(source);
const {Miniflare,convertV4MiniflareOptions}=require(path.join(source,'node_modules/miniflare'));
const a='A'.repeat(26), b='B'.repeat(26);
const ids=['fixture-a','fixture-b','fixture-c','fixture-d'];
const keys=ids.map(()=>randomBytes(32).toString('hex'));
const h=x=>createHash('sha256').update(x).digest('hex');
const record=JSON.stringify({algorithm:'scrypt',version:1,N:16384,r:8,p:5,salt:'0'.repeat(32),key:'0'.repeat(64)});
function event(ws,type,cond=()=>true){return new Promise((pass,fail)=>{
 const timeout=setTimeout(()=>{ws.removeEventListener(type,listener);fail(Error('timeout '+type))},8000);
 const listener=e=>{if(!cond(e))return;clearTimeout(timeout);ws.removeEventListener(type,listener);pass(e)};
 ws.addEventListener(type,listener);
})}
(async()=>{
 const browser=process.argv.includes('--browser');
 const roomBrowser='verifiedroom123456789abcde';
 const files={'.js':'application/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp'};
 const mf=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',port:0,modules:['multiplayer/harness.mjs','multiplayer/room.mjs','functions/api/[[path]].js','site/frontier.js','site/frontier-world.js','site/chronicle-content.js','site/chronicle.js'].map(x=>({type:'ESModule',path:path.resolve(x),contents:fs.readFileSync(x,'utf8')})),
 compatibilityDate:'2026-10-18',compatibilityFlags:['nodejs_compat'],d1Databases:['PETAL_DB'],
 durableObjects:{BEACONS:'ProtectedRoom'},serviceBindings:{ASSETS:async request=>{
   const name=new URL(request.url).pathname.slice(1);
   if(!/^[a-zA-Z0-9_.-]+$/.test(name)||name.startsWith('.'))return new Response('missing',{status:404});
   const fn=path.join(source,'site',name);
   if(!fs.existsSync(fn))return new Response('missing',{status:404});
   return new Response(fs.readFileSync(fn),{headers:{'content-type':files[path.extname(fn)]||'application/octet-stream'}});
 }}, bindings:{TEST_TTL_MS:browser?'900000':'3000'}}));
 try {
 const db=await mf.getD1Database('PETAL_DB');const schema=fs.readFileSync('database/cloudflare/0001_accounts.sql','utf8').replace(/^--.*$/gm,'');
 for(const s of schema.split(';').map(x=>x.trim()).filter(Boolean))await db.prepare(s).run();
 for(let i=0;i<ids.length;i++){
  await db.prepare('INSERT INTO players(id,username,display_name,password_record,recovery_hash,credential_version,created_at) VALUES(?,?,?,?,?,1,1)').bind(ids[i],ids[i]+'@example.invalid','Guest Fixture',record,'').run();
  await db.prepare('INSERT INTO sessions(token_hash,player_id,credential_version,expires_at) VALUES(?,?,1,?)').bind(h(keys[i]),ids[i],Math.floor(Date.now()/1000)+300).run();
 }
 if(browser){
    const payload=JSON.stringify({version:5,zone:'garden',p:{level:35,xp:0,kills:0,hp:100},bag:{'basic@0':8},slots:Array.from({length:6},()=>({t:'basic',r:0})),backupSlots:[],deck:0,settings:{movement:'keyboard'}});
    for(const id of ids)await db.prepare('INSERT INTO saves VALUES(?,5,1,?,1)').bind(id,payload).run();
    const {spawn}=require('node:child_process');
    const url=String(await mf.ready);
    await new Promise((resolve,reject)=>{
      const child=spawn(process.execPath,[process.env.PETAL_WORLD_TEST?'multiplayer/world-test.mjs':'multiplayer/browser.mjs'],{stdio:'inherit',env:{...process.env,PETAL_SOURCE:source,PETAL_RELAY_TEST_ORIGIN:url,PETAL_FIXTURE_COOKIES:JSON.stringify(keys)}});
      child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(Error('browser test exit '+code)));
    });
    const stored=await db.prepare('SELECT count(*) AS count FROM saves WHERE revision=1 AND payload=?').bind(payload).first();
    assert.equal(stored.count,4);console.log('D1 audit: four unchanged revision-1 saves after browser run');
    return;
 }
 const call=(room,k,origin='http://localhost')=>mf.dispatchFetch('http://localhost/api/beacon',{headers:{Upgrade:'websocket',Origin:origin,'Sec-WebSocket-Protocol':'petal-v1, room.'+room,...(k===null?{}:{Cookie:'__Host-petal_session='+keys[k]})}});
 const world=async k=>{
   const res=await mf.dispatchFetch('http://localhost/api/world/garden',{headers:{Upgrade:'websocket',Origin:'http://localhost','Sec-WebSocket-Protocol':'petal-world-v1',Cookie:'__Host-petal_session='+keys[k]}});
   const sock=res.webSocket;assert.ok(sock);sock.accept();return sock;
 };
 const one=await world(0),two=await world(1),hits=[];
 one.addEventListener('message',e=>{const v=JSON.parse(e.data);if(v.event==='guardian')hits.push(v.hp)});
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 one.send(JSON.stringify({x:100,y:100,hi:true,hp:0}));
 await delay(180);
 two.send(JSON.stringify({x:500,y:100,hi:true,hp:0}));
 await delay(180);
 assert.deepEqual(hits,[]);
 one.close();two.close();
 console.log('PASS solo and out-of-range cannot summon or set health');
 assert.equal((await call(a,null)).status,401);
 assert.equal((await call(a,0,'https://invalid.example')).status,403);
 assert.equal((await call('invalid',0)).status,400);
 const ws1=(await call(a,0)).webSocket;assert.ok(ws1);ws1.accept();
 assert.equal((await call(a,0)).status,409);
 const ws2=(await call(a,1)).webSocket;assert.ok(ws2);ws2.accept();
 assert.equal((await call(a,2)).status,409);
 const separate=(await call(b,2)).webSocket;separate.accept();
 let leaked=false;separate.addEventListener('message',e=>{if(JSON.parse(e.data).site)leaked=true});
 const heard=event(ws1,'message',x=>JSON.parse(x.data).site==='right');
 ws2.send(JSON.stringify({v:1,seq:0,site:'right'}));assert.equal(JSON.parse((await heard).data).seq,0);
 const left=event(ws1,'message',x=>JSON.parse(x.data).event==='peer-left');ws2.close(1000,'Explicit exit');assert.equal(JSON.parse((await left).data).event,'peer-left');
 await new Promise(resolve=>setTimeout(resolve,4200));
 assert.equal(leaked,false);
 const again=(await call(a,0)).webSocket;assert.ok(again);again.accept();again.close();
 console.log('PASS workerd Durable Object and D1 session assertions passed');
 } finally {await mf.dispose()}
})().catch(e=>{console.error(e);process.exitCode=1});
