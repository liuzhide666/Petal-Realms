const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../site/index.html'),'utf8');
const ctx=vm.createContext({Math,Number});
vm.runInContext(html.slice(html.indexOf('const PETAL_WORLD_SCALE='),html.indexOf('function actMode(){',html.indexOf('const PETAL_WORLD_SCALE='))),ctx);
const collider=vm.runInContext('mobCollider',ctx), support=vm.runInContext('mobSupportRadius',ctx), overlap=vm.runInContext('mobCircleOverlap',ctx);
const actor={t:'ant',r:20,facing:0,x:1,y:-3};
const specimens=[['ant',.65,.93],['guardianscorpion',.65,.93],['bee',.8,.61],['crab',.88,.71],['spider',.81,.80],['mecha',.76,.77],['flower',.78,.78],['unclassed',.84,.84]];
const offsets=[0,-0,1e-11,-1e-10,3,17.01,-85.1,1227.78];
let compared=0;
for(const [t,wx,wy] of specimens)for(const r of [0,13,44,122])for(const raw of [0,-0,NaN,-Infinity,.05,-2.9,1.2]){
 Object.assign(actor,{t,r,facing:raw});
 const angle=Number.isFinite(raw)?raw:0,rx=(r||1)*wx,ry=(r||1)*wy,q=collider(actor),ca=Math.cos(angle),sa=Math.sin(angle);
 assert.deepEqual(Object.keys(q),['rx','ry','angle']);
 assert.ok(Object.is(q.rx,rx)&&Object.is(q.ry,ry)&&Object.is(q.angle,angle));
 for(const dx of offsets)for(const dy of offsets){
  const len=Math.hypot(dx,dy);
  const expected=len<1e-8?Math.max(rx,ry):Math.hypot(rx*((dx*ca+dy*sa)/len),ry*((-dx*sa+dy*ca)/len));
  assert.ok(Object.is(support(actor,dx,dy,len),expected),'same legacy signed support after actor mutation');
  const copy={...actor};assert.equal(overlap(actor,actor.x+dx,actor.y+dy,4),overlap(copy,actor.x+dx,actor.y+dy,4),'stale overlap after a live shape change');
  compared++;
 }
 q.rx=6000;
 assert.equal(collider(actor).rx,rx,'the public mesh projection cannot mutate collision state');
}
console.log('Live ellipse cache:',compared,'signed support equalities with matching contact flags, geometry changes and shape isolation.');
