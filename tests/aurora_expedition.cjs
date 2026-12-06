const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const scope=vm.createContext({});
for(const name of ['frontier','frontier-world','expansion','effects']){
 vm.runInContext(fs.readFileSync('site/'+name+'.js','utf8'),scope,{filename:name+'.js'});
}
const E=scope.PetalExpansion,F=scope.PetalFrontier,FX=scope.PetalEffects;

test('remote wings extend both expedition maps while the classic bounds stay fixed',()=>{
 assert.equal(typeof E.auroraGeometry,'function','expedition bounds must expose both playable wings');
 for(const [id,width,oldWidth,height] of [['garden',12800,9600,7200],['ocean',15360,11520,8640]]){
  const classic=F.geometry(id,false),prior=F.geometry(id,true);
  assert.equal(prior.width,oldWidth);
  assert.deepEqual(E.auroraGeometry(id,classic),classic);
  const next=E.auroraGeometry(id,prior);
  assert.deepEqual({...next},{...prior,width,height});
  const lastOldColumn=Math.floor((oldWidth-1)/F.CHUNK);
  for(let y=0;y<6;y++){
   const legacy=F.terrainChunk(id,lastOldColumn,y);
   const extended=F.terrainChunk(id,lastOldColumn,y,0,width);
   for(const layer of ['rocks','spawns','decor']){
    assert.equal(JSON.stringify(extended[layer].filter(p=>p.x<oldWidth)),JSON.stringify(legacy[layer]));
   }
  }
  const fresh=F.terrainChunk(id,lastOldColumn+1,3,0,width);
  assert.ok(fresh.rocks.length>0&&fresh.spawns.length>0,'new chunks need actual terrain and encounters');
 }
});

test('aurora paths have a retreat point and higher levels inside the signposted encounter',()=>{
 assert.ok(E.AURORA_WINGS,'both wings must expose their encounter geometry');
 for(const [id,first,last] of [['garden',255,390],['ocean',420,585]]){
  const wing=E.AURORA_WINGS[id],field=wing.field,route=wing.route.waypoints;
  assert.equal(E.inClassicField(field,route.at(-2).x,route.at(-2).y),false);
  assert.equal(E.inClassicField(field,route.at(-1).x,route.at(-1).y),true);
  assert.equal(E.auroraLevel(wing,field.x-field.radius),first);
  assert.equal(E.auroraLevel(wing,field.x+field.radius),last);
  assert.ok(wing.health>1&&wing.arcane>1);
  assert.ok(route.slice(-2).every(point=>point.x>=wing.from&&point.x<wing.width));
  assert.ok(wing.loot.every(t=>['starpetal','nectar','tideNeedle','lotusMirror','windScale','prism'].includes(t)));
 }
});

test('the visible entry path stays clear for the widest character body',()=>{
 for(const [id,wing] of Object.entries(E.AURORA_WINGS)){
  const dims=E.auroraGeometry(id,F.geometry(id,true)),rocks=[];
  for(let iy=2;iy<=5;iy++)for(let ix=7;ix<Math.ceil(dims.width/F.CHUNK);ix++){
   rocks.push(...F.terrainChunk(id,ix,iy,0,dims.width).rocks.filter(o=>
    !E.protectsRoute(id,o.x,o.y,o.r)&&!E.protectsAuroraRoute(wing,o.x,o.y,o.r)));
  }
  const path=E.traceRoute(rocks,dims,wing.route.waypoints,94);
  assert.ok(path.every(leg=>leg?.length===2),id+' must guide the player around rocks');
 }
});

test('the hostile light ring keeps its inner disc and outskirts outside the blast',()=>{
 assert.ok(F.anomalies.aurora,'light ring is a real frontier spell');
 const c=F.cast('aurora',{x:12000,y:3800},12800,10);
 assert.equal(c.impact,12);
 for(const [delta,hit] of [[0,false],[c.inner-.01,false],[c.inner,true],[c.r,true],[c.r+.01,false]]){
  assert.equal(F.hazardAt(c,c.x+delta,c.y),hit);
 }
});

test('epic equipped petals amplify the intended skills at most once and while ready',()=>{
 assert.equal(typeof E.auroraResonance,'function','resonance must depend on actual equipped petals');
 const shard={t:'starpetal',r:3,cd:0,hp:40},needle={t:'tideNeedle',r:3,cd:0,hp:29};
 assert.equal(E.auroraResonance('storm',[shard,shard]).range,32);
 assert.equal(E.auroraResonance('volley',[needle]).shots,4);
 assert.equal(E.auroraResonance('storm',[{...shard,r:2}]),null);
 assert.equal(E.auroraResonance('storm',[{...shard,hp:0},{...shard,cd:.1}]),null);
 assert.equal(E.auroraResonance('barrier',[{...shard,t:'lotusMirror'}]).incoming,.50);
 assert.equal(E.auroraResonance('overdrive',[{...shard,t:'windScale'}]).contact,1.27);
});

test('usable nectar is capped by missing life and rank',()=>{
 assert.equal(typeof E.nectarDose,'function','bag nectar needs a real healing calculation');
 assert.equal(E.nectarDose(0,1000,900),100);
 assert.equal(E.nectarDose(0,1000,100),140);
 assert.equal(E.nectarDose(9,1000,100),240);
 assert.equal(E.nectarDose(3,1000,1000),0);
});

test('a reduced-motion aurora impact retains both exact boundary rings',()=>{
 const calls=[];
 const c=new Proxy({}, {get:(obj,key)=>obj[key]??((...args)=>calls.push([key,...args]))});
 const effect=Object.freeze({type:'auroraImpact',x:2,y:3,inner:43,radius:150,start:1,duration:1});
 assert.equal(FX.draw(c,effect,1.2,{low:true,reduced:true}),true,'a light ring impact is visible without decorative motion');
 assert.deepEqual(calls.filter(x=>x[0]==='arc').map(x=>x[3]),[43,150]);
});
