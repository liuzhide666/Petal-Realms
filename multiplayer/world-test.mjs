import fs from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
const url=process.env.PETAL_RELAY_TEST_ORIGIN;
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/);
const b=await chromium.launch({executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox']});
const errors=[];
async function enter(i){
 const c=await b.newContext({viewport:i?{width:390,height:844}:{width:1280,height:800}});
 await c.addCookies([{name:'__Host-petal_session',value:JSON.parse(process.env.PETAL_FIXTURE_COOKIES)[i],url:url.replace('http:','https:'),secure:true,httpOnly:true,sameSite:'Strict'}]);
 const p=await c.newPage();p.setDefaultTimeout(15000);
 p.on('websocket',s=>s.on('framereceived',({payload})=>{if(String(payload).includes('guardian'))console.log(i,payload)}));
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 await p.route('**/*',r=>new URL(r.request().url()).origin===new URL(url).origin?r.continue():r.abort());
 const html=fs.readFileSync('site/index.html','utf8').replace('})();</script>',`window.testZone=z=>{game.zone=z;activateDimensions(z)};window.testPause=()=>{game.paused=true};})();</script>`);
 await p.route(url,r=>r.fulfill({contentType:'text/html',body:html}));
 await p.goto(url);await p.locator('#welcomeContinue').click();
 await p.waitForFunction(()=>window.PetalRealmsInfo.snapshot()?.level===35);
 await p.evaluate(()=>testPause());
 await p.waitForFunction(()=>PetalWorld.status==='online');
 return p;
}
try{
 const [a,d]=await Promise.all([enter(0),enter(1)]);
 for(const p of [a,d])await p.waitForFunction(()=>PetalWorld.peers.size===1&&[...PetalWorld.peers.values()][0].zone==='garden');
 console.log('PASS auto-join and bidirectional map presence');
 await a.waitForFunction(()=>PetalWorld.blooming);
 await a.keyboard.press('p');await a.locator('#publicGreet').click();
 await d.waitForFunction(()=>[...PetalWorld.peers.values()].some(p=>p.hello>performance.now()));
 console.log('PASS proximity bloom and greeting');
 await a.waitForFunction(()=>PetalWorld.guardian?.hp>0,{},{timeout:6000});
 const start=await a.evaluate(()=>PetalWorld.guardian.hp);
 await d.waitForFunction(n=>PetalWorld.guardian?.hp<n,start);
 for(const p of [a,d])await p.waitForFunction(()=>PetalWorld.guardian?.hp===0,null,{timeout:60000});
 console.log('PASS both players witness shared guardian damage and defeat');
 await a.keyboard.press('p');await a.locator('#worldPrivacy').click();await d.waitForFunction(()=>PetalWorld.peers.size===0);
 await a.locator('#worldPrivacy').click();await d.waitForFunction(()=>PetalWorld.peers.size===1);
 await a.waitForFunction(()=>PetalWorld.guardian?.hp===0);
 await a.evaluate(()=>testZone('ocean'));await d.waitForFunction(()=>PetalWorld.peers.size===0);
 await a.waitForFunction(()=>PetalWorld.status==='online');
 assert.equal(await a.evaluate(()=>PetalWorld.guardian),null);
 console.log('PASS defeat survives reconnect and stays map-local');
 await d.evaluate(()=>testZone('ocean'));await a.waitForFunction(()=>[...PetalWorld.peers.values()].some(p=>p.zone==='ocean'));
 console.log('PASS invisible, rejoin, automatic map isolation and reunion');
 await d.close();await a.waitForFunction(()=>PetalWorld.peers.size===0);
 assert.deepEqual(errors,[]);
 console.log('PASS clean disconnect');
}finally{await b.close()}
