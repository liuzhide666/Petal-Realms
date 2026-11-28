const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
for(const f of ['chronicle-content','chronicle'])assert.ok(fs.existsSync('site/'+f+'.js'),'Playable V5.24 chronicle sources are missing: '+f);
const context=vm.createContext({});
for(const f of ['chronicle-content','chronicle'])vm.runInContext(fs.readFileSync('site/'+f+'.js','utf8'),context);
const C=context.PetalChronicle,Q=C.catalog(),json=x=>JSON.parse(JSON.stringify(x));
assert.equal(Q.list.length,1034);
assert.equal(new Set(Q.list.map(q=>q.id)).size,1034);
assert.equal(new Set(Q.list.map(q=>q.title)).size,1034);
assert.equal(Q.list.filter(q=>q.kind==='story').length,44);
assert.equal(Q.list.filter(q=>q.kind==='side').length,990);
assert.equal(Object.keys(Q.regions).length,11);
assert.equal(new Set(Q.list.filter(q=>q.kind==='side').map(q=>q.region+'/'+q.site+'/'+q.arc)).size,330);
const kind=new Set(),sig=new Set(),reached=new Set(),supports=new Set();
for(const row of Q.list){
 assert.ok(row.id===Q.get(row.id).id&&row.text.length>=22);
 assert.ok(row.stages.length&&row.stages.every(s=>s.length>0));
 const mark=JSON.stringify({prerequisites:row.requires,objectives:row.stages});
 assert.ok(!sig.has(mark),row.id+' duplicated objective path');sig.add(mark);
 for(const id of row.requires)assert.ok(Q.get(id),id);
 for(const s of row.stages)for(const option of s){
  kind.add(option.type);
  assert.ok(!option.zone||Q.regions[option.zone],row.id+' unreachable zone');
  if(option.site)assert.ok(Q.regions[option.zone].sites.some(b=>b.id===option.site));
  if(option.type==='credit'){assert.ok(Q.get(option.task));if(Q.get(option.task).kind!==row.kind)supports.add(row.id)}
 }
}
// Include optional credit edges in the acyclicity test, not just visible prerequisites.
function visit(row,onStack=new Set()){
 if(reached.has(row.id))return;
 assert.ok(!onStack.has(row.id),'cycle at '+row.id);onStack.add(row.id);
 const parents=row.requires.concat(row.stages.flat().filter(o=>o.type==='credit').map(o=>o.task));
 for(const id of parents)visit(Q.get(id),onStack);
 onStack.delete(row.id);reached.add(row.id);
}
Q.list.forEach(q=>visit(q, new Set()));
assert.ok(supports.size>=11&&kind.size>=9);
let c=C.fresh();
const start=Q.get('m.garden.arrival');
assert.equal(C.canAccept(c,start.id,()=>true),true);
assert.equal(C.canAccept(c,'m.garden.reply',()=>true),false);
assert.ok(Q.list.filter(q=>q.kind==='side'&&C.canAccept(c,q.id,()=>true)).length>=66);
assert.ok(C.accept(c,start.id,()=>true));
const first=start.stages[0][0];
assert.equal(C.apply(c,{type:first.type,zone:'eclipse',site:first.site,action:first.action}).length,0);
assert.deepEqual(json(C.apply(c,{...first})),[start.id]);
assert.deepEqual(json(C.apply(c,{...first})),[]);
assert.equal(c.active[start.id].step,start.stages.length);
const draft=C.claim(c,start.id,60,20000);
assert.ok(draft.gain>=0&&draft.gain<=Math.floor(60*.12));
assert.equal(c.done.length,0,'preparing a claim may not modify the live state');
assert.equal(draft.state.done[0],start.id);
assert.equal(C.claim(draft.state,start.id,60,20000),null,'a quest cannot be paid twice');
assert.ok(C.valid(draft.state)&&C.preserves(c,draft.state)&&!C.preserves(draft.state,c));
assert.equal(C.valid({...draft.state,done:[start.id,start.id]}),false);
assert.equal(C.valid({...draft.state,done:['m.garden.reply']}),false);
assert.equal(C.valid({...c,budget:{day:20000,xp:2001}}),false);
assert.ok(C.previewXP(start,{day:1,xp:0},0,1).gain===0);
const side=Q.list.find(q=>q.kind==='side');
const next=C.previewXP(side,{day:20000,xp:299},1000,19999);
assert.equal(next.day,20000);
assert.ok(next.spent<=300&&next.gain<=1,'clock rollback must not refill daily XP');
assert.ok(C.previewXP(side,{day:1,xp:0},1000000,2).gain<=120);
for(const q of Q.list)for(const step of q.stages)assert.ok(step.some(o=>o.type!=='credit'),q.id+' needs an actual field route');
console.log('Chronicle domain PASS: '+Q.list.length+' quests, '+reached.size+' acyclic states, '+kind.size+' objective types');

// All objectives are bound to real runtime maps and species, including alternate cross-region edges.
for(const f of ['frontier','frontier-world','journey'])vm.runInContext(fs.readFileSync('site/'+f+'.js','utf8'),context);
const runtime=JSON.parse(fs.readFileSync('docs/manual/RUNTIME_CATALOG.json','utf8'));
const portals=Object.fromEntries(Object.keys(Q.regions).map(z=>[z,{ports:[...(runtime.definitions.zones[z]?.ports||[]),...context.PetalFrontierWorld.portalPlan(z,true)]}]));
const maps=context.PetalFrontier,paths=context.PetalJourney;
for(const [id,z] of Object.entries(Q.regions)){
 assert.ok(portals[id].ports.some(([to])=>to===z.neighbor),id+' must link to the adjacent chapter');
 assert.ok(paths.shortestRoutes(portals,z.neighbor)(id).length>1,'courier can return '+id);
 for(const site of z.sites){
  assert.ok(runtime.definitions.mobs[site.actor]||runtime.frontier.monsters[site.actor],site.actor+' absent in runtime');
  for(const scale of (Object.hasOwn(maps.regions,id)?[true]:[false,true])){
   const b=maps.geometry(id,scale),x=b.x+site.offset[0],y=b.y+site.offset[1];
   assert.ok(x>96&&y>96&&x<b.width-96&&y<b.height-96,id+' '+site.id+' cannot be reached');
  }
 }
}
const chapterPath=new Set(['garden']);
for(let size=-1;size!==chapterPath.size;){
 size=chapterPath.size;
 for(const [id,z] of Object.entries(Q.regions))if(chapterPath.has(id)||chapterPath.has(z.neighbor)){
  chapterPath.add(id);chapterPath.add(z.neighbor);
 }
}
assert.equal(chapterPath.size,11,'the regional handoff graph must form one connected network');
function finish(s,id,pick){
 const q=Q.get(id);assert.ok(C.accept(s,id,()=>true),id+' prerequisites');
 while(s.active[id].step<q.stages.length){
  const opts=C.currentOptions(s,id).map(x=>x.o),real=opts.filter(o=>o.type!=='credit');
  const o=real.find(o=>o.choice===pick&&o.type==='choose')||real[0];
  assert.ok(o,id+' needs an alternate playable path');
  assert.equal(C.apply(s,{...o,amount:o.count,target:id}).length,1,id+' did not advance');
 }
 const result=C.claim(s,id,1000,20000);assert.ok(result,id+' did not settle');
 return result;
}
for(const choice of ['shelter','stand']){
 let curr=C.fresh(),xpStory=0,xpSide=0;
 for(const id of reached){
  const q=Q.get(id),result=finish(curr,id,choice);
  assert.ok(C.preserves(curr,result.state),id+' replaced claimed progress');
  curr=result.state;
  if(q.kind==='story')xpStory+=result.gain;else xpSide+=result.gain;
 }
 assert.ok(C.valid(curr));
 assert.equal(curr.done.length,1034);assert.equal(xpSide,300);
 assert.ok(xpStory>0&&xpStory<=44*120,choice+' main cap');
 assert.deepEqual(Object.values(curr.branches),Array(11).fill(choice));
 assert.ok(Buffer.byteLength(JSON.stringify(curr))<24576,'a finished ledger must remain small');
}
// Choose the local outcome in every region with no side or adjacent records.
for(const id of Object.keys(Q.regions))for(const choice of ['shelter','stand']){
 let branch=C.fresh();
 for(const stage of ['arrival','clue','decision'])branch=finish(branch,'m.'+id+'.'+stage,choice).state;
 const reply='m.'+id+'.reply';
 assert.ok(C.accept(branch,reply,()=>true));
 const options=C.currentOptions(branch,reply);
 assert.equal(options.find(({o})=>o.when)?.o.type,choice==='shelter'?'signal':'hold');
 assert.equal(options.filter(({o})=>o.when).length,1);
}
let linked=C.fresh();
for(const id of ['m.garden.arrival','s.garden.b.survey.1','s.garden.b.survey.2'])linked=finish(linked,id,'shelter').state;
assert.ok(C.accept(linked,'m.garden.clue',()=>true));
assert.equal(linked.active['m.garden.clue'].step,1,'side evidence should cover the story clue');
assert.ok(C.claim(linked,'m.garden.clue',1000,20000));
const initial=Q.list.filter(q=>q.kind==='side'&&!q.requires.length).slice(0,7);
linked=C.fresh();
for(const q of initial.slice(0,6))assert.ok(C.accept(linked,q.id,()=>true));
assert.equal(C.accept(linked,initial[6].id,()=>true),false);
assert.equal(C.valid({...linked,pin:[initial[0].id]}),false);
assert.ok(C.cancel(linked,initial[0].id)&&C.accept(linked,initial[6].id,()=>true));
console.log('Chronicle simulation PASS: both paths for all eleven chapters, 2 × 1034 settlements, real route/actor bindings, 300 XP shared daily cap at need=1000');
