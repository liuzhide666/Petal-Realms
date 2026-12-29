const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('site/index.html','utf8');
function setup(){
 const start=html.indexOf('let craftOperation='),end=html.indexOf('function sanitizeCollectionGoal(',start);
 assert.ok(start>=0,'crafting needs a single guarded acceptance path');
 let stored=null,release,confirm,reads=0;
 const c={game:{active:true,dead:false,user:'A',guest:false,bags:{'basic@7':20},random:{craft:()=>{reads++;return .9}}},modal:'craft',
  itemOf:key=>/^basic@[0-9]$/.test(key)?['basic',Number(key.split('@')[1])]:null,isPetalProtected:()=>false,inventoryKey:(t,r)=>t+'@'+r,
  rarity:Array.from({length:10},(_,i)=>({chance:i===7?1:.5,en:'tier'+i})),pets:{basic:{name:'基础花瓣'}},
  takeBag:(t,r,n)=>{const k=t+'@'+r;if((c.game.bags[k]||0)<n)return false;c.game.bags[k]-=n;return true},
  addBag:(t,r)=>{const k=t+'@'+r;c.game.bags[k]=(c.game.bags[k]||0)+1},
  saveGame:()=>{stored=JSON.stringify(c.game.bags);return true},renderModal:()=>{},motionReduced:()=>false,
  askGame:()=>new Promise(r=>confirm=r),$:()=>({}),toast:()=>{},document:{activeElement:null},
  PetalFeedback:{animateCraft:()=>{assert.equal(stored,JSON.stringify(c.game.bags),'persist before presentation');return {finished:new Promise(r=>release=r),finish:()=>release?.()}}}};
 vm.runInNewContext(fs.readFileSync('site/journey.js','utf8'),c);
 vm.runInNewContext(fs.readFileSync('site/v3-core.js','utf8'),c);
 vm.runInNewContext(html.slice(start,end)+'\nglobalThis.craftState=()=>({busy:!!craftOperation,receipt:lastCraftReceipt});globalThis.newSession=()=>{craftSession++};',c);
 return{c,stored:()=>stored,release:()=>release(),accept:()=>confirm(true),reads:()=>reads};
}
test('rapid activation settles once and animation completion cannot grant again',async()=>{
 const t=setup(),first=t.c.performCraft('basic@7',1);await t.c.performCraft('basic@7',1);
 assert.equal(t.c.game.bags['basic@7'],15);assert.equal(t.c.game.bags['basic@8'],1);assert.equal(t.c.craftState().busy,true);
 assert.equal(t.c.craftState().receipt.spent,5);assert.equal(t.c.craftState().receipt.remaining,15);assert.equal(t.reads(),0);
 t.release();await first;assert.equal(t.c.craftState().busy,false);assert.equal(t.c.game.bags['basic@8'],1);
});
test('canceling presentation releases controls without changing inventory',async()=>{
 const t=setup(),first=t.c.performCraft('basic@7',1),before=t.stored();t.c.cancelCraftPresentation();await first;
 assert.equal(t.c.craftState().busy,false);assert.equal(t.stored(),before);assert.equal(t.reads(),0);
});
test('batch confirmation from an obsolete interface session cannot settle',async()=>{
 const t=setup(),first=t.c.performCraft('basic@7',5);t.c.newSession();t.accept();await first;
 assert.equal(t.c.game.bags['basic@7'],20);assert.equal(t.c.game.bags['basic@8'],undefined);
});
test('failed local persistence rolls back materials and products',async()=>{
 const t=setup();t.c.saveGame=()=>false;t.c.PetalFeedback.animateCraft=()=>({finished:Promise.resolve(),finish:()=>{}});
 await t.c.performCraft('basic@7',1);assert.equal(t.c.craftState().receipt,null);assert.equal(t.c.game.bags['basic@7'],20);assert.equal(t.c.game.bags['basic@8'],undefined);
});
test('full output stack rejects crafting before consuming materials or RNG',()=>{
 const t=setup();t.c.game.bags['basic@8']=99999;const result=t.c.craftBatch('basic@7',5);
 assert.equal(result.attempts,0);assert.equal(t.c.game.bags['basic@7'],20);assert.equal(t.reads(),0);
});

test('all crafting exhausts only the selected source and never chains new products',async()=>{
 const t=setup();t.c.game.bags['basic@7']=44;t.c.game.bags['basic@8']=12;
 const first=t.c.performCraft('basic@7','all');t.accept();await new Promise(r=>setImmediate(r));
 assert.equal(t.c.game.bags['basic@7'],4);assert.equal(t.c.game.bags['basic@8'],20);assert.equal(t.c.game.bags['basic@9'],undefined);
 assert.equal(t.c.craftState().receipt.attempts,8);t.release();await first;
});
test('all stops on destination capacity without a final wasted attempt',()=>{const t=setup();t.c.game.bags['basic@8']=99998;const r=t.c.craftBatch('basic@7','all');assert.equal(r.attempts,1);assert.equal(t.c.game.bags['basic@7'],15)});
test('all with only failed attempts has finite material-bound work',()=>{const t=setup();t.c.game.bags={'basic@0':14};t.c.game.random.craft=()=>.99;const r=t.c.craftBatch('basic@0','all');assert.equal(r.attempts,3);assert.equal(r.spent,12);assert.equal(t.c.game.bags['basic@0'],2)});
test('sweep uses original materials only, respects inclusive ceiling and lock, settles once',async()=>{
 const t=setup(),c=t.c;c.game.bags={'basic@6':25,'basic@7':5,'basic@8':10,'basic@1':20};
 c.isPetalProtected=k=>k==='basic@1';c.game.random.craft=()=>0;
 const run=c.sweepCraft(7);await c.sweepCraft(7);t.accept();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(c.game.bags['basic@7'],5);assert.equal(c.game.bags['basic@1'],20);assert.equal(c.game.bags['basic@8'],11);
 assert.equal(c.craftState().receipt.success,6);t.release();await run;
});
test('sweep skips capacity, rejects stale preview, cancels and rolls back',async()=>{
 const t=setup(),c=t.c;c.game.bags['basic@8']=99999;
 assert.equal(c.sweepPlan(7).length,0);delete c.game.bags['basic@8'];
 let run=c.sweepCraft(7);c.game.bags['basic@7']=10;t.accept();await run;
 assert.equal(t.stored(),null);
 c.askGame=async()=>false;await c.sweepCraft(7);assert.equal(t.stored(),null);
 c.askGame=async()=>true;c.saveGame=()=>false;await c.sweepCraft(7);
 assert.deepEqual(c.game.bags,{'basic@7':10});assert.equal(c.craftState().receipt,null);
});
test('target grade is never consumed, cascading products stop at the target; show every net change',async()=>{
 const t=setup(),c=t.c;c.game.random.craft=()=>0;
 c.game.bags={'basic@0':125,'basic@2':7,'basic@3':11};
 const run=c.sweepCraft(1,{cascade:true,keep:0});t.accept();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(c.game.bags['basic@2'],12);assert.equal(c.game.bags['basic@3'],11);
 assert.equal(c.game.bags['basic@1'],0);assert.equal(c.craftState().receipt.rows[1].spent,25);
 t.release();await run;
});
test('reserve best available originals once by type; equipped petals are outside bag; locked stacks never feed cascade',async()=>{
 const t=setup(),c=t.c;c.game.random.craft=()=>0;
 c.game.bags={'basic@0':54,'basic@1':1,'basic@2':1};
 c.game.slots=[{t:'basic',r:0}];c.game.backupSlots=[{t:'basic',r:0}];
 c.isPetalProtected=k=>k==='basic@1';
 const options={cascade:true,keep:5,skipEquipped:true};
 assert.equal(c.sweepPlan(2,options).length,0);
 const run=c.sweepCraft(2,{...options,skipEquipped:false});t.accept();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(c.game.bags['basic@0'],4);assert.equal(c.game.bags['basic@1'],11);assert.equal(c.game.bags['basic@2'],1);
 assert.equal(c.craftState().receipt.rows[0].reserved,4);t.release();await run;
});
test('a changed loadout or unrelated bag entry invalidates confirmation before RNG',async()=>{
 for(const change of [c=>c.game.slots.push({t:'basic',r:8}),c=>c.game.bags['basic@9']=1,c=>c.game.user='B']){
  const t=setup(),c=t.c;c.game.slots=[];const run=c.sweepCraft(7);change(c);t.accept();
  await new Promise(resolve=>setImmediate(resolve));assert.equal(t.stored(),null);assert.equal(t.reads(),0);await run;
 }
});
test('failed attempts return unused inputs without touching spares, locked sources or full outputs',async()=>{
 const t=setup(),c=t.c;c.game.bags={'basic@0':17};const run=c.sweepCraft(0,{keep:5,cascade:true});t.accept();
 await new Promise(resolve=>setImmediate(resolve));const row=c.craftState().receipt.rows[0];
 assert.equal(row.attempts,2);assert.equal(row.returned,2);assert.equal(row.spent,8);assert.equal(row.remaining,9);
 t.release();await run;
});
test('capacity freed by higher tiers never increases consumption beyond signed-off preview',async()=>{
 const t=setup(),c=t.c;c.game.bags={'basic@7':20,'basic@8':99998,'basic@9':99998};
 c.game.random.craft=()=>0;
 const run=c.sweepCraft(8);t.accept();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(c.game.bags['basic@7'],15);assert.equal(c.game.bags['basic@8'],99994);
 assert.equal(c.game.bags['basic@9'],99999);t.release();await run;
});
test('oracle is confirmed, stack specific and spends no RNG; rollback restores pity',async()=>{
 const t=setup(),c=t.c;c.game.bags={'basic@0':60};c.game.v3={pity:{'basic@0':2,'basic@2':4},pityMode:true};
 const cost=c.PetalV3.oracleCost(0,2,true,.5);const run=c.performCraft('basic@0','oracle');t.accept();
 await new Promise(resolve=>setImmediate(resolve));assert.equal(c.game.bags['basic@0'],60-cost);
 assert.equal(c.game.bags['basic@1'],1);assert.equal(t.reads(),0);assert.deepEqual({...c.game.v3.pity},{'basic@2':4});
 t.release();await run;
 const before=JSON.stringify([c.game.bags,c.game.v3]);c.askGame=async()=>true;c.saveGame=()=>false;
 await c.performCraft('basic@0',1);assert.equal(JSON.stringify([c.game.bags,c.game.v3]),before);
});
test('failures carry from single to sweep and success clears only its own stack',async()=>{
 const t=setup(),c=t.c;c.game.bags={'basic@0':10};c.game.v3={pityMode:true,pity:{'basic@3':8}};
 let rolls=[.52,.90,.52];c.game.random.craft=()=>rolls.shift();
 let run=c.performCraft('basic@0');assert.equal(c.game.v3.pity['basic@0'],1);t.release();await run;
 run=c.sweepCraft(0);t.accept();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(c.game.bags['basic@1'],1);assert.equal(c.game.bags['basic@0'],1);
 assert.deepEqual({...c.game.v3.pity},{'basic@3':8});t.release();await run;
});
