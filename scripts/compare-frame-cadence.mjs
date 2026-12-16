// Compare alternating runs produced by benchmark-frame-cadence.mjs. Does not drive a browser.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const files=process.argv.slice(2);
assert.ok(files.length>=2&&files.length%2===0,'Provide A.json B.json [A2.json B2.json ...]; each pair is base then candidate.');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const q=(a,p)=>a.toSorted((x,y)=>x-y)[Math.max(0,Math.ceil(a.length*p)-1)];
const median=a=>{
 const b=a.toSorted((x,y)=>x-y),m=Math.floor(b.length/2);
 return b.length%2?b[m]:(b[m-1]+b[m])/2;
};
const same=['initialSha256','browser','viewport','quality','count','seed','warmup','duration','cpu','disabled'];
const runs=[];
let timersComparable=true,longProtocol=true;
for(let i=0;i<files.length;i+=2){
 const [a,b]=[read(files[i]),read(files[i+1])];
 for(const key of same)assert.deepEqual(a[key],b[key],key+' differs for pair '+(i/2+1));
 for(const r of [a,b]){
  assert.ok(r.initialSha256&&r.raw.length&&r.errors.length===0&&!r.dead,r.sourceSha256);
  const fs=r.raw.map(x=>x[1]);
  for(const k of [50,95,99])assert.equal(q(fs,k/100),r.frames['p'+k],'cannot reproduce frame summary');
 }
 const summarize=r=>({
  p95:r.frames.p95,p99:r.frames.p99,p95Update:r.update.p95,p95Render:r.render.p95,frames:r.frames.count,
  msOver:r.overMs,loss:r.progressLoss,wallSeconds:r.wallSeconds,
  pressureFractions:Object.fromEntries([0,1,2,3,4].map(i=>[i,r.raw.filter(x=>x[7]===i).length/r.raw.length])),
  minInternalPixels:r.raw.reduce((small,x)=>Math.min(small,x[8]*x[9]),Infinity),
  maxInternalPixels:r.raw.reduce((big,x)=>Math.max(big,x[8]*x[9]),0),
 });
 const base=summarize(a),candidate=summarize(b);
 timersComparable &&=a.rawColumns.join()===b.rawColumns.join()&&Number.isFinite(base.loss)&&Number.isFinite(candidate.loss);
 longProtocol &&=a.warmup>=90&&a.duration>=1200&&base.wallSeconds>=1195&&candidate.wallSeconds>=1195;
 const ratios={ p95:candidate.p95/base.p95,p99:candidate.p99/base.p99,
  update:candidate.p95Update/base.p95Update,render:candidate.p95Render/base.p95Render };
 runs.push({base,candidate,ratios,parts:[files[i],files[i+1]],source:[a.sourceSha256,b.sourceSha256],setup:a.initialSha256});
}
assert.equal(new Set(runs.map(r=>r.source[0])).size,1,'more than one base source');
assert.equal(new Set(runs.map(r=>r.source[1])).size,1,'more than one candidate source');
assert.equal(new Set(runs.map(r=>r.setup)).size,1,'initial fingerprints differ between pairs');
const ref=read(files[0]),desktop=ref.viewport.width>=1000,target=desktop?{p95:20,p99:34}:{p95:40,p99:67};
const result={};
for(const key of ['p95','p99']){
 const a=median(runs.map(r=>r.base[key])),b=median(runs.map(r=>r.candidate[key]));
 const ratio=median(runs.map(r=>r.ratios[key])),improved=runs.filter(r=>r.candidate[key]<r.base[key]).length;
 result[key]={a,b,ratio,improved,target:target[key],passes:b<=target[key]&&ratio<=1.1&&(a<=target[key]||improved>=2)};
}
const loss=runs.every(r=>r.candidate.loss<=.01);
const render=median(runs.map(r=>r.ratios.render)),update=median(runs.map(r=>r.ratios.update));
const pressure=median(runs.map(r=>r.candidate.pressureFractions[4]-r.base.pressureFractions[4]));
console.log(JSON.stringify({scope:'Linux headless density. Confirms comparable timing only; not real-device release acceptance.',
 engine:ref.browser,viewport:ref.viewport,count:ref.count,quality:ref.quality,result,loss,render,update,pressure,rawProtocol:timersComparable,
 longProtocol,pairs:runs.length,qualified:longProtocol&&timersComparable&&runs.length>=3&&loss&&result.p95.passes&&result.p99.passes,runs},null,2));
