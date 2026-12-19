'use strict';
const assert=require('node:assert/strict');require('../site/gearless-scout.js');const E=globalThis.PetalGearlessScout,q=E.create(1000,1000);
assert.equal(E.act(q,q.start,0,{rocks:[],visible:true},'secondary'),'borrow');assert.equal(q.charges,2);
const p={x:q.target.x-190,y:q.target.y},wall={x:q.target.x-100,y:q.target.y,r:28};
assert.equal(E.act(q,p,1,{rocks:[wall],visible:true}),'scan');assert.equal(q.charges,1);assert.equal(q.found,false);
assert.equal(E.act(q,p,2,{rocks:[],visible:true}),'scan');assert.equal(q.found,true);assert.equal(q.charges,0);assert.equal(q.sample.d,190);
assert.equal(E.act(q,q.camp,3,{rocks:[],visible:true}),'done');assert.equal(q.outcome,'verified');assert.ok(Object.isFrozen(E.report(q).events));
const aborted=E.create(1000,1000);E.act(aborted,aborted.camp,0,{});E.act(aborted,aborted.camp,1,{});assert.equal(aborted.outcome,'no-target');
console.log('Gearless scout: actual range, wall, used charges, witnessed mark, and bounded withdrawal verified.');
