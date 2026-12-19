/* Same-host cold boot transfer observations. Latency is diagnostic only, not device signoff. */
import {createRequire} from 'node:module';import {execFileSync} from 'node:child_process';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import http from 'node:http';import assert from 'node:assert/strict';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const base=process.argv[2];assert.match(base??'',/^[a-f0-9]{40}$/);
const root=path.resolve('site'),htmls={base:execFileSync('git',['show',base+':site/index.html']),candidate:fs.readFileSync(root+'/index.html')};
let mode='base',events=[];
const server=http.createServer((req,res)=>{
 const id=new URL(req.url,'http://localhost').pathname,key=path.basename(id);
 if(id==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(htmls[mode]);return;}
 if(id.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{"account":null}');return;}
 const f=path.join(root,key);if(!fs.existsSync(f)){res.writeHead(404);res.end();return;}
 const type={'.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.mp3':'audio/mpeg'}[path.extname(key)]||'application/octet-stream';
 const bytes=fs.readFileSync(f);
 if(key.endsWith('.js'))events.push({key,bytes:bytes.length});
 res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type',type);res.end(bytes);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
const rows=[];
try{
 for(const m of ['base','candidate','candidate','base','base','candidate','candidate','base']){
  mode=m;events=[];
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#welcomeContinue').tap();
  await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
  const nav=await page.evaluate(()=>performance.getEntriesByType('navigation')[0].toJSON());
  const js=events.slice(),jsBytes=js.reduce((t,e)=>t+e.bytes,0);assert.deepEqual(errors,[]);
  rows.push({mode:m,js,jsCount:js.length,jsBytes,htmlBytes:htmls[m].length,totalHtmlJs:htmls[m].length+jsBytes,domContentLoaded:nav.domContentLoadedEventEnd});
  await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
const old=rows.find(x=>x.mode==='base'),now=rows.find(x=>x.mode==='candidate');
assert.ok(old.jsCount>now.jsCount&&old.totalHtmlJs>now.totalHtmlJs);
assert.ok(rows.every(r=>r.jsCount===(r.mode==='base'?old:now).jsCount&&r.totalHtmlJs===(r.mode==='base'?old:now).totalHtmlJs));
const report={description:'eight alternating cold navigations on same cloud Chromium, 390×844 emulated, measured loopback bytes; wall timing is shared-load diagnostic only',baseline:base,cpu:os.cpus()[0]?.model,rows,
 delta:{requests:old.jsCount-now.jsCount,rawScriptBytes:old.jsBytes-now.jsBytes,rawCombinedBytes:old.totalHtmlJs-now.totalHtmlJs}};
fs.writeFileSync(process.env.PETAL_COLD_OUTPUT||'/tmp/petal-v20-cold-scripts.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({baseline:base,delta:report.delta,samples:rows.map(x=>[x.mode,x.jsCount,x.jsBytes,x.totalHtmlJs,x.domContentLoaded])}));
