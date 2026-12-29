import { scrypt, randomBytes, randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import '../../site/frontier.js';
import '../../site/frontier-world.js';
import '../../site/chronicle-content.js';
import '../../site/chronicle.js';
import '../../site/v3-core.js';
import { ensureProfile, handleV3Route, handleV3GetOnly, handleV3PostExtra } from './_v3.js';
const CH=globalThis.PetalChronicle;
const V3=globalThis.PetalV3;

// Secrets are never accepted as player IDs or put into a save/export.
const COOKIE = '__Host-petal_session';
// OWASP's 16 MiB scrypt profile; native Workers PBKDF2 rejects >100000 iterations.
const SCRYPT = Object.freeze({N:16384,r:8,p:5,maxmem:33554432});
const MAX_BODY = 1048576;
const PETALS = new Set(['basic','rose','leaf','stinger','cactus','bubble','sand','claw','iris','lightning','gear','fang','magma','shell','antenna','poison','starpetal','nectar','missile','grape','puff','bloom','glass','root','soil','wing','magnet','prism','frost']);
const ZONES = new Set(['garden','desert','ant','ocean','sewer','jungle','hel','factory']);
const FRONTIER_PETALS=new Set(Object.keys(globalThis.PetalFrontierWorld.petals));
for(const key of FRONTIER_PETALS)PETALS.add(key);
for(const key of Object.keys(V3.petals))PETALS.add(key);
for(const rec of V3.assembleRecipes)PETALS.add(rec.output);
const hash = value => createHash('sha256').update(value).digest('hex');
const now = () => Math.floor(Date.now()/1000);
class APIError extends Error {
  constructor(status, message, retry=0) { super(message); this.status=status; this.retry=retry; }
}
const fail = (status,message) => {throw new APIError(status,message);};
const statement = (db,sql,...args) => db.prepare(sql).bind(...args);
function reply(data,status=200,headers={}) {
  return Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
}
function username(value) {
  if(typeof value!=='string') fail(400,'请输入注册邮箱。');
  const name=value.normalize('NFKC').trim().toLowerCase();
  const parts=name.split('@'),local=parts[0],domain=parts[1]||'';
  const labels=domain.split('.');
  if(name.length>254||parts.length!==2||!local||local.length>64||! /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local)||local.startsWith('.')||local.endsWith('.')||local.includes('..')||labels.length<2||!labels.every(x=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(x))||!/^[a-z]{2,63}$/i.test(labels.at(-1))) fail(400,'请输入有效的邮箱地址，例如 name@example.com。');
  return name;
}
function password(value) {
  if(typeof value!=='string'||value.length<8||value.length>128) fail(400,'密码需为 8—128 个字符。');
  return value;
}
const derive = (pass,salt) => new Promise((resolve,reject)=>scrypt(pass,salt,32,SCRYPT,(err,key)=>err?reject(err):resolve(key)));
let passwordRuntimeReady;
function verifyPasswordRuntime(){
  return passwordRuntimeReady??=(async()=>{
    const key=await derive('fixed-public-runtime-probe','fixed-public-salt');
    if(key.toString('hex')!=='964969a05a3b287285cf7576af1ffcdc6bc82f271132dcc5915c14dd7bea6767')throw Error('Password runtime self-test failed');
  })();
}
async function makePassword(pass) {
  const salt=randomBytes(16).toString('hex');
  return JSON.stringify({algorithm:'scrypt',version:1,N:SCRYPT.N,r:SCRYPT.r,p:SCRYPT.p,salt,key:(await derive(pass,salt)).toString('hex')});
}
function currentPasswordRecord(record){
  return record?.algorithm==='scrypt'&&record.version===1&&record.N===SCRYPT.N&&record.r===SCRYPT.r&&record.p===SCRYPT.p;
}
function currentAccount(account){
  if(!account||!account.username.includes('@'))return false;
  try{return currentPasswordRecord(JSON.parse(account.password_record))}catch{return false}
}
async function checkPassword(pass,record) {
  if(typeof pass!=='string'||pass.length>128) return false;
  const p=record?JSON.parse(record):{algorithm:'scrypt',version:1,...SCRYPT,salt:'00000000000000000000000000000000',key:'0'.repeat(64)};
  if(!currentPasswordRecord(p))return false;
  const actual=await derive(pass,p.salt);
  const expected=Buffer.from(p.key,'hex');
  return actual.length===expected.length&&timingSafeEqual(actual,expected)&&!!record;
}
async function bodyOf(request) {
  if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||'')) fail(415,'请求必须使用 JSON。');
  if(Number(request.headers.get('Content-Length'))>MAX_BODY) fail(413,'请求文件过大。');
  const reader=request.body?.getReader(); if(!reader) fail(400,'缺少请求内容。');
  let total=0;const chunks=[];
  for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>MAX_BODY){await reader.cancel();fail(413,'请求文件过大。')}chunks.push(value)}
  try {const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}const body=JSON.parse(new TextDecoder().decode(bytes));if(!body||typeof body!=='object'||Array.isArray(body))throw Error();return body;}
  catch {fail(400,'请求内容格式无效。');}
}
async function limit(db,bucket,max,seconds) {
  const t=now();
  const row=await statement(db,`INSERT INTO rate_limits(bucket,attempts,reset_at) VALUES(?,1,?)
    ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN reset_at<=? THEN 1 ELSE attempts+1 END,
    reset_at=CASE WHEN reset_at<=? THEN excluded.reset_at ELSE reset_at END RETURNING attempts,reset_at`,bucket,t+seconds,t,t).first();
  if(row.attempts>max) throw new APIError(429,'操作过于频繁，请等待后再试。',Math.max(1,row.reset_at-t));
}
function cookieToken(request) {
  const match=(request.headers.get('Cookie')||'').match(/(?:^|;\s*)__Host-petal_session=([a-f0-9]{64})(?:;|$)/);
  return match?.[1]||null;
}
async function accountFor(db,request) {
  const token=cookieToken(request);if(!token)return null;
  const account=await statement(db,`SELECT p.id,p.username,p.display_name,p.password_record,p.recovery_hash,p.credential_version FROM sessions s JOIN players p ON p.id=s.player_id
    WHERE s.token_hash=? AND s.expires_at>? AND s.credential_version=p.credential_version`,hash(token),now()).first();
  return currentAccount(account)?account:null;
}
const publicAccount = a => ({id:a.id,username:a.username,displayName:a.display_name});
async function sessionCookie(db,account,remember) {
  await statement(db,'DELETE FROM sessions WHERE token_hash IN (SELECT token_hash FROM sessions WHERE expires_at<=? LIMIT 100)',now()).run();
  await statement(db,'DELETE FROM rate_limits WHERE bucket IN (SELECT bucket FROM rate_limits WHERE reset_at<=? LIMIT 100)',now()).run();
  const token=randomBytes(32).toString('hex'), duration=remember?30*86400:12*3600;
  const r=await statement(db,`INSERT INTO sessions(token_hash,player_id,credential_version,expires_at)
    SELECT ?,id,credential_version,? FROM players WHERE id=? AND credential_version=?`,hash(token),now()+duration,account.id,account.credential_version).run();
  if(r.meta.changes!==1) fail(409,'账号安全设置已改变，请重新登录。');
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict${remember?'; Max-Age='+duration:''}`;
}
function validateSave(payload) {
  if(!payload||typeof payload!=='object'||Array.isArray(payload)||payload.version!==5||!ZONES.has(payload.zone)) fail(400,'不支持的存档版本或地图。');
  const p=payload.p;
  if(!p||typeof p!=='object'||!Number.isSafeInteger(p.level)||p.level<1||p.level>999||!['xp','kills','hp'].every(k=>Number.isFinite(p[k])&&p[k]>=0&&p[k]<=1e12)) fail(400,'角色数值无效。');
  const item=x=>x&&typeof x==='object'&&PETALS.has(x.t)&&Number.isInteger(x.r)&&x.r>=0&&x.r<10;
  if(!Array.isArray(payload.slots)||payload.slots.length>10||!payload.slots.every(item)) fail(400,'装备数据无效。');
  if(payload.backupSlots!==undefined&&(!Array.isArray(payload.backupSlots)||payload.backupSlots.length>10||!payload.backupSlots.every(item))) fail(400,'备用装备数据无效。');
  if(payload.deck!==undefined&&![0,1,2].includes(payload.deck))fail(400,'构筑编号无效。');
  const spare=payload.v3?.thirdSlots;
  if(payload.deck===2||spare!==undefined){
    const capacity=p.level>=30?10:p.level>=20?9:p.level>=12?8:p.level>=5?7:6;
    if(!Array.isArray(spare)||spare.length!==capacity||!spare.every(item)||
       payload.slots.length!==capacity||payload.backupSlots?.length!==capacity)
      fail(400,'三套构筑的槽位或花瓣无效。');
  }
  if(payload.v3!==undefined){
    const state=payload.v3;
    if(!state||typeof state!=='object'||Array.isArray(state)||
       (state.pityMode!==undefined&&typeof state.pityMode!=='boolean'))fail(400,'工坊选项无效。');
    if(state.pity!==undefined){
      if(!state.pity||typeof state.pity!=='object'||Array.isArray(state.pity)||
         Object.keys(state.pity).length>PETALS.size*8)fail(400,'工坊记录无效。');
      for(const [key,count] of Object.entries(state.pity)){
        const m=/^([a-zA-Z]+)@([0-68])$/.exec(key);
        if(!m||!PETALS.has(m[1])||!Number.isInteger(count)||count<1||
           count>Math.ceil((2**Number(m[2])/.64-1)/.08))fail(400,'工坊连败记录无效。');
      }
    }
  }
  const bag=payload.bag;
  if(!bag||typeof bag!=='object'||Array.isArray(bag)||Object.keys(bag).length>PETALS.size*10) fail(400,'背包数据无效。');
  for(const [k,n]of Object.entries(bag)){const m=/^([a-zA-Z]+)@(0|[1-9])$/.exec(k);if(!m||!PETALS.has(m[1])||!Number.isInteger(n)||n<0||n>99999)fail(400,'背包物品无效。')}
  if(payload.goal!=null&&(!PETALS.has(payload.goal.t)||!Number.isInteger(payload.goal.r)||payload.goal.r<0||payload.goal.r>9))fail(400,'收集目标无效。');
  if(payload.chronicle!==undefined&&!CH.valid(payload.chronicle,CH.day(Date.now())+1))fail(400,'任务簿存档格式或进度无效。');
  const frontier=payload.frontier;
  if(frontier!==undefined&&!globalThis.PetalFrontier.validRecord(payload))fail(400,'边境存档无效：请检查版本、专精点数与安全落点。');
  if(frontier===undefined&&([...(payload.backupSlots||[]),...(spare||[]),...payload.slots].some(o=>FRONTIER_PETALS.has(o.t))||
    Object.keys(bag).some(k=>FRONTIER_PETALS.has(k.split('@')[0]))))fail(400,'新花瓣需要边境存档。');
  const text=JSON.stringify(payload);
  if(new TextEncoder().encode(text).length>MAX_BODY) fail(413,'存档超过大小限制。');
  return text;
}
async function putSave(db,id,expected,payload) {
  if(expected!==null&&(!Number.isSafeInteger(expected)||expected<1||expected>=Number.MAX_SAFE_INTEGER)) fail(400,'存档版本号无效。');
  const text=validateSave(payload),t=now(),f=payload.frontier,c=f?.cooldowns;
  // Read only the exact revision that the conditional UPDATE would replace.
  // A concurrent write cannot pass that UPDATE with the previous revision.
  if(expected!==null&&payload.chronicle){
    const before=await statement(db,"SELECT json_extract(payload,'$.chronicle') AS chronicle FROM saves WHERE player_id=? AND revision=?",id,expected).first();
    if(before?.chronicle&&!CH.preserves(JSON.parse(before.chronicle),payload.chronicle))fail(409,'任务簿已有较新的剧情或奖励记录；已保留本机备份。');
  }
  // The same CAS blocks old clients without a Chronicle payload.

  const row=expected===null
    ?await statement(db,'INSERT INTO saves(player_id,schema_version,revision,payload,updated_at) VALUES(?,5,1,?,?) ON CONFLICT(player_id) DO NOTHING RETURNING revision',id,text,t).first()
    :await statement(db,`UPDATE saves SET revision=revision+1,payload=?,updated_at=?
     WHERE player_id=? AND revision=? AND (json_extract(payload,'$.frontier.ruleset') IS NULL OR
      (?=1 AND COALESCE(json_extract(payload,'$.frontier.growth'),0)<=?
       AND COALESCE(json_extract(payload,'$.frontier.eventSlot'),0)<=?
       AND COALESCE(json_extract(payload,'$.frontier.cooldowns.canopy'),0)<=?
       AND COALESCE(json_extract(payload,'$.frontier.cooldowns.blacktide'),0)<=?
       AND COALESCE(json_extract(payload,'$.frontier.cooldowns.eclipse'),0)<=?))
       AND (json_extract(payload,'$.chronicle.format') IS NULL OR ?=1)
       AND (json_type(payload,'$.v3.thirdSlots') IS NULL OR ?=1)
     RETURNING revision`,text,t,id,expected,f?1:0,f?.growth?1:0,f?.eventSlot||0,c?.canopy||0,c?.blacktide||0,c?.eclipse||0,payload.chronicle?1:0,payload.v3?.thirdSlots?1:0).first();
  if(!row) fail(409,'云存档已更新或包含新版构筑。已保留本机进度，请先导出备份并核对版本。');
  return row;
}
export async function onRequest({request,env}) {
  try {
    if(!env.PETAL_DB) fail(503,'云账号服务暂未就绪，可稍后重试或选择游客试玩。');
    const db=env.PETAL_DB, url=new URL(request.url), path=url.pathname.slice(5), method=request.method;
    if(!['GET','POST','PUT'].includes(method)) return reply({error:'请求方法不支持。'},405,{Allow:'GET, POST, PUT'});
    if(method!=='GET'&&request.headers.get('Origin')!==url.origin) fail(403,'请求来源不匹配。请从游戏主站重新操作。');
    if(method==='GET'&&/^world\/(garden|ocean|desert|jungle|hel|ant|sewer|factory|canopy|blacktide|eclipse|arctic)$/.test(path)){
      if(!env.BEACONS||request.headers.get('Upgrade')?.toLowerCase()!=='websocket')fail(426,'需要实时连接');
      if(request.headers.get('Origin')!==url.origin||request.headers.get('Sec-WebSocket-Protocol')!=='petal-world-v1')fail(403,'来源不匹配');
      const account=await accountFor(db,request);
      if(!account)fail(401,'请登录');
      const shard=Math.max(1,Math.min(99,Math.floor(Number(url.searchParams.get('shard'))||1)));
      const scope=url.hostname+':'+path+':'+shard;
      const id=env.BEACONS.idFromName(hash(scope));
      const prof=await ensureProfile(db,account,V3).catch(()=>null);
      const safeName=prof?.nickname||(!String(account.display_name||'').includes('@')?account.display_name:'花灵')||'花灵';
      return env.BEACONS.get(id).fetch(new Request(url.origin+'/world',{headers:{
        Upgrade:'websocket','Sec-WebSocket-Protocol':'petal-world-v1',
        'x-room-actor':hash(scope+':'+account.id).slice(0,32),
        'x-player-id':account.id,
        'x-public-tag':encodeURIComponent(prof?.public_tag||'花灵#0000'),
        'x-display-name':encodeURIComponent(safeName)
      }}));
    }
    if(path==='beacon'&&method==='GET'){
      if(!env.BEACONS)return reply({available:false});
      const upgrade=request.headers.get('Upgrade')?.toLowerCase()==='websocket';
      if(upgrade&&request.headers.get('Origin')!==url.origin)fail(403,'来源不匹配');
      const account=await accountFor(db,request);
      if(!upgrade)return reply({available:!!account});
      if(!account)fail(401,'请登录后加入');
      const offered=request.headers.get('Sec-WebSocket-Protocol')||'';
      const room=/^petal-v1, *room[.]([A-HJ-NP-Z2-9]{26})$/.exec(offered)?.[1];
      if(!room)fail(400,'房间码无效');
      const id=env.BEACONS.idFromName(hash(url.hostname+':'+room));
      const actor=hash(room+':'+account.id).slice(0,32);
      return env.BEACONS.get(id).fetch(new Request(url.origin+'/join',{headers:{
        Upgrade:'websocket','Sec-WebSocket-Protocol':'petal-v1','x-room-actor':actor
      }}));
    }
    if(path==='migrate')fail(410,'旧角色迁移已关闭，请注册新的邮箱云账号。');
    if(method==='GET'&&path==='session') {const a=await accountFor(db,request);return reply({account:a?publicAccount(a):null});}
    if(method==='GET'&&path==='health') {await db.prepare('SELECT id FROM players LIMIT 1').first();await verifyPasswordRuntime();return reply({ok:true,version:'3.0.4',provider:'cloudflare',passwordHash:'scrypt'});}
    const account=await accountFor(db,request);
    if(account&&['save','auth/password','auth/logout','raids/orders'].includes(path)&&request.headers.get('X-Petal-Account')!==account.id)
      fail(409,'此浏览器已切换到其他账号。已停止操作，请在当前标签页重新登录。');
    if(path==='save'&&method==='GET') {
      if(!account)fail(401,'请重新登录游戏账号。');
      const row=await statement(db,'SELECT revision,payload,updated_at FROM saves WHERE player_id=?',account.id).first();
      const saved=row?{revision:row.revision,payload:JSON.parse(row.payload),updatedAt:row.updated_at}:{revision:null,payload:null};
      return reply({accountId:account.id,...saved,serverTime:Date.now()});
    }
    if(method==='GET'&&(path==='guilds'||path==='chat')) {
      if(path==='chat'&&!account)fail(401,'请先登录邮箱云账号。');
      const v3Get=await handleV3GetOnly({path,url,db,account,reply,fail});
      if(v3Get)return v3Get;
    }
    const v3Early=await handleV3Route({path,method,url,request,env,db,account,bodyOf,limit,reply,fail,V3});
    if(v3Early)return v3Early;
    if(method==='GET')fail(404,'接口不存在。');
    const body=await bodyOf(request),ip=request.headers.get('CF-Connecting-IP')||'unknown';
    if(path==='save'&&method==='PUT') {
      if(!account)fail(401,'请重新登录游戏账号。');
      await limit(db,'save:'+account.id,120,60);
      const saved=await putSave(db,account.id,body.expectedRevision,body.payload);
      return reply({...saved,serverTime:Date.now()});
    }
    if(method!=='POST')fail(405,'请求方法不支持。');
    if(path==='chat'||path==='raids/claim'||path==='raids/orders'||path==='challenges/submit'||path==='pvp/record') {
      if(!account)fail(401,'请先登录邮箱云账号。');
      const v3Post=await handleV3PostExtra({path,url,env,db,account,body,limit,reply,fail,V3});
      if(v3Post)return v3Post;
    }
    if(path==='auth/logout') {
      const token=cookieToken(request);if(token)await statement(db,'DELETE FROM sessions WHERE token_hash=?',hash(token)).run();
      return reply({ok:true},200,{'Set-Cookie':`${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`});
    }
    if(!['auth/register','auth/login','auth/password','auth/recover'].includes(path))fail(404,'接口不存在。');
    await limit(db,'auth-ip:'+hash(ip),30,300);
    if(path==='auth/password') {
      if(!account)fail(401,'请重新登录游戏账号。');
      await limit(db,'password:'+account.id,10,300);
      if(!await checkPassword(body.currentPassword,account.password_record))fail(401,'当前密码不正确。');
      const record=await makePassword(password(body.newPassword));
      const changed=await statement(db,'UPDATE players SET password_record=?,credential_version=credential_version+1 WHERE id=? AND credential_version=? RETURNING credential_version',record,account.id,account.credential_version).first();
      if(!changed)fail(409,'账号安全设置已改变，请重新登录。');
      return reply({ok:true},200,{'Set-Cookie':await sessionCookie(db,{...account,...changed},body.remember===true)});
    }
    const name=username(body.username);
    await limit(db,'auth-name:'+hash(name),15,300);
    if(path==='auth/register') {
      await limit(db,'register:'+hash(ip),5,3600);
      const record=await makePassword(password(body.password)),id=randomUUID(),recoveryCode=randomBytes(32).toString('hex');
      const row=await statement(db,'INSERT INTO players(id,username,display_name,password_record,recovery_hash,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(username) DO NOTHING RETURNING id,username,display_name,credential_version',id,name,body.username.normalize('NFKC').trim(),record,hash(recoveryCode),now()).first();
      if(!row)fail(409,'该邮箱已经注册，请登录或使用恢复码找回。');
      return reply({account:publicAccount(row),recoveryCode},201,{'Set-Cookie':await sessionCookie(db,row,body.remember===true)});
    }
    const row=await statement(db,'SELECT * FROM players WHERE username=?',name).first();
    if(row&&!currentAccount(row))fail(401,'此账号无法登录，请注册新的邮箱云账号。');
    if(path==='auth/recover') {
      password(body.newPassword);
      const recovery=typeof body.recoveryCode==='string'?body.recoveryCode.trim().toLowerCase():'';
      if(!row||!/^[a-f0-9]{64}$/.test(recovery)||!timingSafeEqual(Buffer.from(hash(recovery),'hex'),Buffer.from(row.recovery_hash,'hex')))fail(401,'游戏账号或恢复码不正确。');
      const recoveryCode=randomBytes(32).toString('hex'),record=await makePassword(body.newPassword);
      const changed=await statement(db,'UPDATE players SET password_record=?,recovery_hash=?,credential_version=credential_version+1 WHERE id=? AND credential_version=? AND recovery_hash=? RETURNING credential_version',record,hash(recoveryCode),row.id,row.credential_version,row.recovery_hash).first();
      if(!changed)fail(409,'恢复码已使用，请重新核对。');
      return reply({account:publicAccount(row),recoveryCode},200,{'Set-Cookie':await sessionCookie(db,{...row,...changed},false)});
    }
    if(!await checkPassword(body.password,row?.password_record))fail(401,'游戏账号或密码不正确。');
    return reply({account:publicAccount(row)},200,{'Set-Cookie':await sessionCookie(db,row,body.remember===true)});
  } catch(error) {
    if(error instanceof APIError)return reply({error:error.message},error.status,error.retry?{'Retry-After':String(error.retry)}:{});
    console.error('Petal API operation failed:',error?.name||'Error');
    return reply({error:'云端操作暂未完成，本机进度仍保留，请稍后重试。'},503);
  }
}
