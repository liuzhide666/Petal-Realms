const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {test}=require('node:test');
const scope={};
for(const name of ['journey.js','expansion.js','return-trial.js'])vm.runInNewContext(fs.readFileSync('site/'+name,'utf8'),scope);
const {create,step,finish,report,damage,choose,interactable}=scope.PetalReturnTrial;
const camp={x:0,y:0,r:20}, seed={x:200,y:0,r:20}, detour={x:100,y:100,r:20};
const paths={short:[camp,seed],long:[camp,detour,seed]};

test('a flower seed must be taken, carried, and delivered alive',()=>{
 const run=create('returnGarden',{route:'short'},{start:camp,seed,paths});
 const home={...camp,hp:3};
 assert.equal(interactable(run,home),null);
 assert.equal(step(run,1,1/60,{...seed,hp:3},null),null);
 assert.equal(step(run,2,1/60,{...seed,hp:3},'collect'),'collected');
 damage(run,1);
 assert.ok(choose(run,'long',{...seed,hp:3}));
 assert.equal(step(run,3,1/60,home,null),null);
 assert.equal(interactable(run,home),'deliver');
 assert.equal(step(run,3.1,1/60,{...home,hp:0},'deliver'),null);
 assert.ok(finish(run,3.1,'defeated'));
 assert.equal(step(run,3.2,1/60,home,'deliver'),null);
 assert.equal(finish(run,3.2,'won'),false);
 assert.equal(report(run).outcome,'defeated');
 assert.equal(report(run).returnDamage,1);
 assert.equal(report(run).outboundTicks,120);
 assert.equal(report(run).returnTicks,66,'waiting with the seed is part of the return leg');
});

test('a failed outbound leg still accounts for time and keeps its stage',()=>{
 const run=create('returnGarden',{}, {start:camp,seed,paths});
 assert.ok(finish(run,15,'timeout'));
 assert.equal(report(run).phase,'outbound');
 assert.equal(report(run).outboundTicks,900);
 assert.equal(report(run).returnTicks,null);
});

test('west gate respects strict radius and 54 consecutive steps, followed by a separate reception',()=>{
 const gate={...seed,to:'garden'}, receiver={x:50,y:0,r:8};
 const run=create('returnOcean',{segment:'gate'},{start:camp,gate,landing:camp,receiver,paths});
 const player={x:gate.x,y:gate.y,r:0,hp:10};
 for(let i=1;i<=53;i++)assert.equal(step(run,i/60,1/60,player,null),null);
 assert.equal(run.arrived,null);
 const edge={...player,x:gate.x+gate.r};
 assert.equal(step(run,54/60,1/60,edge,null),null);
 assert.equal(run.left,1);
 for(let i=55;i<=107;i++)assert.equal(step(run,i/60,1/60,player,null),null);
 assert.equal(step(run,108/60,1/60,player,null),'in-garden');
 assert.equal(interactable(run,{...player,...receiver}),null);
 assert.equal(step(run,109/60,1/60,{...player,...camp},'receive'),null);
 assert.equal(report(run).controlTick,109);
 assert.equal(step(run,110/60,1/60,{...player,...receiver},null),null);
 assert.equal(step(run,111/60,1/60,{...player,...receiver},'receive'),'won');
 assert.equal(report(run).segment,'gate');
 assert.equal(report(run).holds,2);
 assert.equal(report(run).landingTicks,3);
});

test('a path preview connects waypoints around solid rocks',()=>{
 const obstacle={x:300,y:250,r:53},start={x:110,y:250},end={x:510,y:250};
 const segments=scope.PetalExpansion.traceRoute([obstacle],{width:680,height:520},[start,end],24);
 assert.equal(segments.length,1);
 const points=segments[0];
 assert.ok(points.length>2);
 assert.equal(points[0].x,start.x);
 assert.equal(points.at(-1).x,end.x);
 for(let i=0;i+1<points.length;i++)for(let j=0;j<=12;j++){
  const a=points[i],b=points[i+1];
  assert.ok(Math.hypot(a.x+(b.x-a.x)*j/12-obstacle.x,a.y+(b.y-a.y)*j/12-obstacle.y)>obstacle.r+24);
 }
});
