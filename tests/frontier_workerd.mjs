// Run only against an isolated loopback Wrangler Pages server and D1.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const url=new URL(process.argv[2]||'http://127.0.0.1:8815');
assert.ok(['127.0.0.1','localhost'].includes(url.hostname)&&!url.username&&!url.password,'Loopback only');
const code=[];
let cookie='',accountId='';
async function request(label,path,status,method='GET',body){
 const response=await fetch(new URL(path,url),{method,headers:{
  ...(cookie?{Cookie:cookie,'X-Petal-Account':accountId}:{}),
  ...(body?{Origin:url.origin,'Content-Type':'application/json'}:{})
 },...(body?{body:JSON.stringify(body)}:{})});
 assert.equal(response.status,status,label);
 code.push({label,status});
 if(path==='/api/auth/register'){
  const data=await response.clone().json();
  accountId=data.account.id;cookie=response.headers.get('set-cookie').split(';')[0];
 }
 return response.json();
}
const version=(await import('../package.json',{with:{type:'json'}})).default.version;
assert.equal((await request('Worker health','/api/health',200)).version,version);
assert.equal((await request('static announcement','/release.json',200)).version,version);
assert.equal((await request('anonymous session','/api/session',200)).account,null);
await request('local disposable account','/api/auth/register',201,'POST',{
 username:'frontier-'+randomUUID()+'@example.invalid',password:randomUUID(),remember:false
});
const classic={version:5,zone:'ocean',p:{level:64,xp:10,kills:5,hp:200},slots:[{t:'basic',r:0}],bag:{'basic@0':4}};
const put=(label,status,revision,payload)=>request(label,'/api/save',status,'PUT',{expectedRevision:revision,payload});
assert.equal((await put('create classic',200,null,classic)).revision,1);
const frontier={...classic,settings:{expeditions:true,projection:'depth'},guardians:{ocean:1},
 frontier:{ruleset:'frontier-1',ranks:{ring:1,ward:0,arcane:0,wind:0,bloom:0,trace:0},
  growth:true,site:'blacktide',honor:0,eventSlot:3_500_000,cooldowns:{blacktide:1_800_000_000_000}}};
assert.equal((await put('promote in D1',200,1,frontier)).revision,2);
await put('reject a stale device',409,1,frontier);
await put('reject an old format with current revision',409,2,classic);
await put('reject cooldown replay',409,2,{...frontier,frontier:{...frontier.frontier,cooldowns:{}}});
const latest=await request('read back candidate','/api/save',200);
assert.equal(latest.revision,2);assert.deepEqual(latest.payload,frontier);
const trialDay=Math.floor(Date.now()/86400000);
const chronicle={...frontier,chronicle:{format:1,done:['m.ocean.arrival'],active:{},branches:{},pin:null,budget:{day:trialDay,xp:12}}};
assert.equal((await put('commit quest and frontier together',200,2,chronicle)).revision,3);
await put('reject unknown Chronicle ID',400,3,{...chronicle,chronicle:{...chronicle.chronicle,done:['m.fake.arrival']}});
await put('reject dropping Chronicle with current revision',409,3,frontier);
await put('reject Chronicle budget replay',409,3,{...chronicle,chronicle:{...chronicle.chronicle,budget:{day:trialDay,xp:0}}});
assert.deepEqual((await request('read back Chronicle with frontier', '/api/save',200)).payload,chronicle);
await request('logout fixture','/api/auth/logout',200,'POST',{});
cookie='';accountId='';
assert.equal((await request('session revoked','/api/session',200)).account,null);
console.log(JSON.stringify({passed:code.length,version,scope:'local Worker + isolated D1 only',code}));
