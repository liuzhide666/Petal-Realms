const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const env=vm.createContext({});
for(const file of ['frontier','rules','expansion'])vm.runInContext(fs.readFileSync('site/'+file+'.js','utf8'),env);
const R=env.PetalRules,F=env.PetalFrontier,E=env.PetalExpansion;
const direct={mode:'frontier',delivery:'inventory',types:['tideNeedle','lotusMirror','shell'],level:760,kind:'guardian',affix:.7};
const near=(actual,expected,tol=1e-12)=>assert.ok(Math.abs(actual-expected)<=tol,actual+' != '+expected);
test('BAL-01 exact conditional rewards for the Blacktide guardian',()=>{
 const profile=R.describeDrop(direct);
 near(profile.target('tideNeedle',7).probAtLeastOne,.007870574668398885);
 near(profile.target('tideNeedle',7).expectedCount,.007870574668398885);
 near(profile.outcomes.reduce((sum,row)=>sum+row.p,0),1);
 assert.equal(profile.target('basic',0).expectedCount,0);
 assert.equal(profile.target('tideNeedle',8).probAtLeastOne,0);
 assert.equal(R.describeDrop({...direct,accepts:t=>t!=='tideNeedle'}).target('tideNeedle',7).probAtLeastOne,0);
 assert.equal(R.describeDrop({...direct,eligible:false}).target('tideNeedle',7).probAtLeastOne,0);
 const queued={type:'tideNeedle',rank:7};
 assert.equal(R.describeDrop({...direct,queued}).target('tideNeedle',7).expectedCount,1);
});
test('BAL-01 classic rank boundaries, units and shared-quality bonuses',()=>{
 const source={mode:'classic',delivery:'ground',types:['basic','basic'],rank:6,guardian:true,treasure:true};
 const profile=R.describeDrop(source);
 near(profile.rankMass.find(x=>x.rank===7).p,.0336);
 const zero=R.describeDrop({...source,rank:0,treasure:false});
 assert.equal(zero.rankMass.length,1);
 near(zero.target('basic',0).probAtLeastOne,1);
 near(zero.target('basic',0).expectedCount,1.18);
 near(zero.target('basic',1).expectedCount,1);
 assert.equal(R.classicDropRank(7,.68),5);
 assert.equal(R.classicDropRank(7,.96),7);
 const draws=[.1,.01,.27,.17];
 const rolled=R.rollCombatLoot(source,()=>draws.shift());
 assert.deepEqual(JSON.parse(JSON.stringify(rolled)),[{type:'basic',rank:7,slot:'primary'},{type:'basic',rank:6,slot:'guardian'},{type:'basic',rank:5,slot:'bonus'}]);
 assert.equal(draws.length,0);
});
test('BAL-01 classic joint model matches an independent closed-form enumeration',()=>{
 const {mobs}=require('../docs/manual/RUNTIME_CATALOG.json').definitions;
 let realized=0;
 for(const {drop:types,guardian} of Object.values(mobs)){
  for(let rank=guardian?2:0;rank<=(guardian?6:7);rank++)for(const treasure of [false,true]){
   const main= rank===7?[[6,.68],[5,.28],[7,.04]]:
    [.12,.61,.21,.06].map((p,i)=>[Math.max(0,rank-i),p]);
   const probabilities=treasure?main.flatMap(([r,p])=>[[r,.72*p],[Math.min(7,r+1),.28*p]]):main;
   const profile=R.describeDrop({mode:'classic',delivery:'ground',types,rank,treasure,guardian:!!guardian});
   for(const type of new Set([...types,'basic']))for(let grade=0;grade<=7;grade++){
    let count=0,atLeastOne=0;
    for(const [r,p] of probabilities){
     const a=grade===r?types.filter(t=>type===t).length/types.length:0;
     const b=guardian&&type===types[1]&&grade===Math.max(1,r-1)?1:0;
     const c=type==='basic'&&grade===Math.max(0,r-2)?.18:0;
     count+=p*(a+b+c);atLeastOne+=p*(1-(1-a)*(1-b)*(1-c));
    }
    const actual=profile.target(type,grade);
    near(actual.expectedCount,count);near(actual.probAtLeastOne,atLeastOne);
    if(count>0)realized++;
   }
  }
 }
 assert.equal(realized,8247);
});
test('BAL-01 live and eligible frontier tails retain nonnegative ordered probability mass',()=>{
 let profiles=0;
 const kinds=['ordinary','elite','champion','guardian','apex'];
 for(const eligible of [false,true])for(const affix of [0,.5,1]){
  const old=new Map();
  for(let level=1;level<=999;level++){
   let previous;
   for(const kind of kinds){
    const tails=F.lootTails(level,kind,affix,eligible);
    const p=R.describeDrop({mode:eligible?'preview':'frontier',delivery:eligible?'preview':'inventory',types:['basic'],level,kind,affix});
    near(p.rankMass.reduce((sum,row)=>sum+row.p,0),1);
    for(const [i,tail] of tails.entries()){
     const m=tail-(tails[i+1]??0);
     assert.ok(m>=-1e-12);
     if(previous)assert.ok(tail>=previous[i]-1e-12);
     if(old.has(kind))assert.ok(tail>=old.get(kind)[i]-1e-12);
     if(!eligible&&i>7)assert.equal(tail,0);
     near(p.target('basic',i).probAtLeastOne,m);
    }
    old.set(kind,tails);previous=tails;profiles++;
   }
  }
 }
 assert.equal(profiles,29970);
});
test('BAL-02 effective damage clips on each branch and explains phase protection',()=>{
 const stats=F.monsterStats(760,'guardian',.7);
 const input={mode:'frontier',hp:1000,resistance:stats.physical};
 near(R.resolveHitAmount(100,input).applied,55.17705064993277,1e-9);
 near(R.resolveHitAmount(100,{...input,resistance:stats.magic}).applied,100*(1-stats.magic));
 assert.equal(R.resolveHitAmount(100,{...input,blocking:'announcement'}).blockedReason,'announcement');
 assert.equal(R.resolveHitAmount(100,{...input,stopHp:993}).applied,7);
 assert.equal(R.resolveHitAmount(100,{...input,stopHp:1000}).blockedReason,'phase-limit');
 const moments=R.hitMoments(6,1,{mode:'classic',hp:2,armor:5});
 near(moments.mean,1.15);
 near(moments.killChance,.15);
 assert.equal(R.resolveHitAmount(0,{mode:'classic',hp:8,armor:15}).applied,1);
});
test('BAL-12 each classic spawn slot cycles through every level in its own band',()=>{
 const zones=['garden','desert','ocean','jungle','ant','sewer','factory','hel'];
 let attempts=0;
 for(const zone of zones)for(const base of [100,200,300])for(const worldSeed of [42,1100,20261201]){
  const seed=F.zoneSeed([zone,base,worldSeed].join(':'))>>>0;
  const initial=[];
  for(let slot=0;slot<3;slot++){
   const levels=Array.from({length:100},(_,cycle)=>E.classicFieldLevel(base,slot,cycle,seed));
   initial.push(Math.floor((levels[0]-base)/25));
   assert.deepEqual([...levels].sort((a,b)=>a-b),Array.from({length:100},(_,i)=>base+i));
   for(let i=0;i<97;i++)assert.equal(new Set(levels.slice(i,i+4).map(n=>Math.floor((n-base)/25))).size,4);
   assert.equal(E.classicFieldLevel(base,slot,100,seed),levels[0]);
   attempts+=levels.length;
  }
  assert.equal(new Set(initial).size,3);
 }
 assert.equal(attempts,21600);
});
