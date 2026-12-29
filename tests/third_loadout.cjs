const assert=require('node:assert/strict');
require('../site/journey.js');
const {rotateDecks,prepareThird}=PetalJourney;
for(let length=6;length<=10;length++){
 const decks=['basic','rose','leaf'].map(t=>Array.from({length},(_,r)=>({t,r})));
 const units=decks.map((_,i)=>i);
 for(const active of units){
  const state=rotateDecks({deck:0,slots:decks[0],backupSlots:decks[1],thirdSlots:decks[2]},active);
  assert.equal(state.slots,decks[active]);
  for(const target of units){
   const next=rotateDecks(state,target);
   assert.equal(next.slots,decks[target]);
   assert.deepEqual(rotateDecks(next,active),state);
   assert.equal(new Set([next.slots,next.backupSlots,next.thirdSlots]).size,3);
  }
 }
 const bag={'basic@0':length,'rose@0':4};
 const created=prepareThird(bag,Array(length).fill({t:'basic',r:0}));
 assert.deepEqual(bag,{'basic@0':length,'rose@0':4});
 assert.deepEqual(created.bag,{'rose@0':4});assert.equal(created.slots.length,length);
 assert.equal(prepareThird(bag,Array(length).fill({t:'rose',r:0})),null);
 assert.equal(rotateDecks({deck:0,slots:decks[0],backupSlots:decks[1]},2),null);
}
console.log('PASS 45 directed switches including inverses, slot capacities 6..10, immutable inventory');
