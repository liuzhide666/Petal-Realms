const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const context = {};
vm.runInNewContext(fs.readFileSync('site/encounter-record.js', 'utf8'), context);
const { create } = context.PetalEncounter;
const make = (session = 1, scope = 'main') => create({session,scope,buildId:'candidate',ruleVersion:'reference'});

test('a bounded timeline preserves life totals and does not change a past death', () => {
 const record = make();
 record.observe('beginLife',0,'loaded');
 record.observe('kill',0,'bee');
 for (let i=0;i<529;i++) record.observe('damage',4+i/400,.5,'venom',3);
 const report = record.observe('freezeDeath',6,{totalKills:101,zone:'garden',ready:1,cause:'venom'});
 assert.equal(report.kills,1);
 assert.equal(report.totalKills,101);
 assert.equal(report.damage,264.5);
 assert.equal(report.events.length,512);
 assert.equal(report.truncated,true);
 assert.equal(new Set(report.events.map(x=>x.seq)).size,512);
 assert.ok(report.events.every(x=>x.session===1&&x.scope==='main'&&x.ruleVersion==='reference'));
 record.observe('beginLife',6,'respawn');
 record.observe('kill',7,'beetle');
 assert.equal(record.summary().death,report);
 assert.equal(record.summary().life.damage,0);
 assert.ok(Object.isFrozen(report)&&Object.isFrozen(report.events)&&Object.isFrozen(report.events[0]));
});

test('full holdup is an attribute of a drop, and completion cannot be credited twice', () => {
 const record=make();
 record.observe('beginLife',0,'born');
 const drop={life:42};
 record.observe('trackDrop',0,drop,'garden','leaf@0','ground');
 record.observe('trackDrop',0,drop,'garden','leaf@0','ground');
 for (const result of ['full','full','picked','picked','expired']) record.observe('groundOutcome',1,drop,result);
 const info=record.summary();
 assert.equal(info.harvest[0].count,1);
 assert.equal(info.ground.generated,1);
 assert.equal(info.ground.active,0);
 assert.equal(info.ground.full,1);
 assert.equal(info.ground.picked,1);
 assert.equal(info.ground.recovered,1);
 assert.equal(info.ground.expired,0);
 const other=make(2,'training');
 other.observe('beginLife',0,'born');
 assert.equal(other.summary().harvest.length,0);
});

test('a volley keeps collision, damage, empty and unresolved shots distinct', () => {
 const record = make();
 record.observe('beginLife',0,'born');
 const cast = record.observe('cast',1,'volley',{cooldown:12});
 const a={}, b={}, c={};
 for (const shot of [a,b,c]) record.observe('fire',1,cast,shot);
 record.observe('impact',2,cast,{target:7,amount:3,shot:a});
 record.observe('impact',2,cast,{target:7,amount:2,shot:a});
 record.observe('impact',2,cast,{target:8,amount:0,reason:'shield',shot:b});
 record.observe('endShot',2,a,'contact');
 record.observe('endShot',2,b,'contact');
 record.observe('endShot',3,b,'contact');
 const first = record.combat(3).actions[0];
 assert.deepEqual(JSON.parse(JSON.stringify(first.projectiles)),{fired:3,hit:1,blocked:1,zero:0,missed:0,pending:1,cleared:0});
 assert.deepEqual([first.contacts,first.targets,first.damage,first.shield],[3,1,5,1]);
 record.observe('endShot',4,c,'range');
 assert.equal(record.combat(4).actions[0].projectiles.missed,1);
 assert.equal(first.projectiles.pending,1);
});

test('continuous recovery and damage retain the earlier equipment action',()=>{
 const record=make();
 record.observe('beginLife',0,'born');
 record.observe('recordEquipment',1,{action:'swap',deck:'B',ready:0});
 for(let step=61;step<540;step++){
  record.observe('damage',step/60,.05,'毒素',0,true);
  record.observe('heal',step/60,.025,'持续恢复',true);
 }
 const report=record.observe('freezeDeath',9,{totalKills:0,zone:'garden',ready:1,cause:'毒素'});
 assert.ok(report.events.some(e=>e.kind==='equipment'));
 assert.ok(report.events.length<45);
 assert.ok(report.events.filter(e=>e.kind==='heal').every(e=>e.amount>.025));
 assert.ok(Math.abs(report.healing-479*.025)<1e-9);
});

test('return steps record destinations, leave and reject counts, and bounded landing risk', () => {
 const record=make();
 record.observe('beginLife',0,'born');
 record.observe('trackReturn',1,{from:'ocean',to:'garden'});
 record.observe('returnStep',2,'factory','inside');
 assert.equal(record.combat(2).route.steps.inside,undefined);
 for (const [at,stage] of [[2,'marker'],[3,'inside'],[3,'hold'],[3.2,'left'],[4,'inside'],[4,'hold'],[4.9,'rejected'],[6,'inside'],[6,'hold'],[6.9,'arrived'],[7,'recovered']]) {
  record.observe('returnStep',at,'garden',stage);
 }
 record.observe('damage',11.9,5,'bee',2);
 record.observe('damage',12,10,'bee',2);
 const route=record.combat(12).route;
 assert.equal(route.steps.start,60);
 assert.equal(route.steps.inside,180);
 assert.equal(route.steps.arrived,414);
 assert.equal(route.steps.recovered,420);
 assert.equal(route.holds,3);
 assert.equal(route.left,1);
 assert.equal(route.rejected,1);
 assert.equal(route.landingDamage,5);
});

test('cleared effects stop accruing and same-tick restart is a new route',()=>{
 const record=make();
 record.observe('beginLife',0,'born');
 record.observe('cast',1,'barrier',{cooldown:20,until:5.5});
 record.observe('cast',1,'overdrive',{cooldown:28,until:8});
 record.observe('stopBuffs',2.25);
 assert.deepEqual(record.combat(10).actions.map(a=>a.activeSeconds).join(','),'1.25,1.25');
 assert.equal(record.observe('trackReturn',10,{from:'ocean',to:'garden'}),true);
 record.observe('returnStep',10,'garden','cancelled');
 assert.equal(record.observe('trackReturn',10,{from:'ocean',to:'garden'}),true);
 assert.equal(record.combat(10).route.outcome,'active');
 assert.equal(record.observe('trackReturn',11,{from:'ocean',to:'garden'}),false);
});
