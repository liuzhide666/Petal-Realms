const a=require('node:assert/strict');
require('../site/shoal-trial.js');
const s=globalThis.PetalShoalTrial;
const p={x:-235,y:0,r:12},run=s.create(0,0,620);
const t=(tick)=>s.tide(run,tick/60);
for(const [tick,gate,contour] of [[0,'north','north'],[269,'north','north'],[270,null,'south'],[359,null,'south'],[360,'south','south'],[629,'south','south'],[630,null,'north'],[720,'north','north']]){
 a.equal(t(tick).open,gate);a.equal(t(tick).contour,contour);
}
a.equal(s.tide(s.create(0,0,621),0).open,'south');
a.equal(s.act(run,p,2),'shoal-north');a.equal(s.act(run,p,2.5),false);
Object.assign(p,{x:85,y:-112});s.bound(run,p,3);a.equal(run.side,-1);a.equal(run.crossings.length,0);
Object.assign(p,s.pin(run,'listen'));a.equal(s.act(run,p,4.5),'shoal-south');a.equal(run.phase,'out');
Object.assign(p,{x:-12,y:112});s.bound(run,p,6);a.equal(run.transit.lane,'south');
s.bound(run,p,10.5);a.equal(run.side,-1);a.equal(p.x,-47);a.equal(run.failedWindows,1);
Object.assign(p,{x:85,y:-112});s.bound(run,p,12);a.equal(run.side,1);
Object.assign(p,s.pin(run,'arrive'));a.equal(s.act(run,p,13),'arrival');a.equal(run.phase,'back');
Object.assign(p,{x:-85,y:112});s.bound(run,p,18);a.equal(run.side,-1);
Object.assign(p,s.pin(run,'home'));a.equal(s.act(run,p,19),'arrival');a.equal(run.phase,'done');
a.deepEqual(s.receipt(run).crossings.map(x=>[x.lane,x.to]),[['north','east'],['south','west']]);
a.ok(Object.isFrozen(s.receipt(run).crossings[0]));
console.log('Shoal: exact tide boundaries, samples, blocked shortcut, closed-window retreat, physical round trip and frozen receipt PASS');
