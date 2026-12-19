'use strict';
const assert=require('node:assert/strict');
require('../site/field-booklet.js');
const B=globalThis.PetalFieldBooklet;
const rows=B.collect([
 {id:'route1',label:'探潮',arrived:true,tick:20},{id:'route3',label:'未到达',arrived:false},
 {id:'task1',label:'寻路',claimed:true},{id:'task2',label:'未领取',claimed:false},{id:'task1',label:'重复',claimed:true}
],[
 {id:'north-1',label:'已观察',observed:true,tick:10},{id:'north-2',label:'半途撤出',observed:false}
]);
assert.deepEqual(rows.map(e=>e.key),['field:route1','claim:task1','practice:north-1']);
assert.deepEqual(B.build(rows,'craft',['field:route1','claim:unknown']).missing,['reward']);
assert.equal(B.build(rows,'coast',['field:route1','practice:north-1','practice:north-1']).evidence.length,2);
assert.equal(B.build(rows,'record',['claim:task1','practice:north-1']).complete,true);
assert.equal(B.build(rows,'random',[]),null);
assert.throws(()=>{rows[0].label='forged'},TypeError);
console.log('Booklet: only actual evidence keys, no fabricated claim, distinct selection and frozen details.');
