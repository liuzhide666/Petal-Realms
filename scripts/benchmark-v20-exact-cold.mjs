import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import {gzipSync} from 'node:zlib';import {createRequire} from 'node:module';
const [{},a,b,out]=process.argv.slice(1);const require=createRequire(path.join(process.env.PETAL_SOURCE,'package.json'));const {chromium}=require('playwright');
const types={'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.mp3':'audio/mpeg','.pdf':'application/pdf'};
const cache=new Map(),rows=[],byteCounts=[];let mode='A';
const hosts={A:a,B:b};
const server=http.createServer((req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname;let raw,key,mime;
 if(name==='/api/session'){raw=Buffer.from('{"account":null}');mime='application/json';key='session';}
 else{
  key=name==='/'?'index.html':name.slice(1);if(!/^[\w.-]+$/.test(key)){res.writeHead(404);return res.end();}
  const f=path.join(hosts[mode],'site',key);
  if(!fs.existsSync(f)){res.writeHead(404);return res.end();}
  raw=fs.readFileSync(f);mime=types[path.extname(key)]||'application/octet-stream';
 }
 const compress=/(text|json|svg)/.test(mime);
 const stamp=mode+':'+key;
 if(!cache.has(stamp))cache.set(stamp,compress?gzipSync(raw,{level:6}):raw);
 const payload=cache.get(stamp);
 byteCounts.push({key,bytes:payload.length,compression:compress?'gzip':'none'});
 res.setHeader('Content-Type',mime);res.setHeader('Cache-Control','no-store');res.setHeader('Content-Length',payload.length);
 if(compress)res.setHeader('Content-Encoding','gzip');res.end(payload);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const v of ['A','B','B','A']){
  mode=v;byteCounts.length=0;const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const errors=[],outside=[];
  await page.route('**/*',r=>{if(!r.request().url().startsWith('http://127.0.0.1:'+server.address().port+'/')){outside.push(r.request().url());return r.abort();}return r.continue();});
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').tap();await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  rows.push({mode,bytes:byteCounts.reduce((s,v)=>s+v.bytes,0),count:byteCounts.length,records:byteCounts.slice(),errors,outside});
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(out,JSON.stringify({scope:'same loopback exact checkout files; actual gzip-6 body bytes; no HTTP headers or TLS, no physical-device latency claim',browser:browser.version(),rows},null,2)+'\n');
console.log(JSON.stringify(rows.map(({mode,bytes,count})=>({mode,bytes,count}))));
