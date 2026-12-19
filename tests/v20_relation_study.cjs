'use strict';
const assert=require('node:assert/strict');
require('../site/relation-study.js');const R=globalThis.PetalRelationStudy;
const q=R.create('garden','a','b'),p={x:0,y:0},one={id:1,t:'a',x:130,y:0},two={id:2,t:'b',x:175,y:0};
for(let t=10;t<=110;t+=10)R.step(q,p,[one,two],t,()=>true);
assert.equal(q.evidence,null,'stationary actors without movement cannot fabricate witnessed interaction');
for(let t=120;t<=150;t+=10){two.x-=2;R.step(q,p,[one,two],t,()=>true);}
assert.ok(q.evidence);assert.equal(R.register(q,160,[one,{...two,dead:true}]),false);
assert.equal(R.register(q,161,[one,two]),true);assert.equal(R.register(q,162,[one,two]),false);assert.ok(Object.isFrozen(q.receipt));
const quiet=R.create('garden','a','b');
for(let t=10;t<=200;t+=10){two.y+=.7;R.step(quiet,p,[one,two],t,()=>true,false);}
assert.equal(quiet.evidence,null);
console.log('Relation study: visible moving pair, no static or nonquiet inference, actual living records and nonrepeatable registration verified.');
