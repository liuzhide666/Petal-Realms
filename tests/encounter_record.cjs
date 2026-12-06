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
