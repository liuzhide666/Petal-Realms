const assert=require('node:assert/strict');
(async()=>{
  const {createRaid,input,step,join}=await import('../multiplayer/raid-sim.mjs');
  for(const owned of [false,true]){
    const r=createRaid('raid.tidalCrab');
    const p=join(r,'d','D',0,owned);
    p.y=120;p.next=100;
    r.hazards=[{x:0,y:120,r:90,at:1},{x:0,y:120,r:90,at:2}];
    for(let i=1;i<=2;i++){
      input(p,{seq:i,x:0,y:0,stance:2});step(r);
    }
    assert.equal(p.hp,owned?204:188);
    assert.equal(p.tideCharges,owned?2:0);
    p.live=false;p.left=0;
    assert.equal(join(r,'d','D',1,!owned).tideShield,owned,'same encounter keeps initial loadout');
    const before=r.hp;
    input(p,{seq:3,x:0,y:0,stance:1});step(r);
    assert.equal(p.tideCharges,0);
    assert.equal(before-r.hp,owned?18000:0);
    const after=r.hp;
    step(r);
    assert.equal(r.hp,after,'no repeated discharge');
  }
  console.log('PASS tide shield mitigation, accumulation, reconnect, single discharge');
})();
