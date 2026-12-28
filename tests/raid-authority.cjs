const assert=require('node:assert/strict');
(async()=>{
  const {createRaid,join,step,input}=await import('../multiplayer/raid-sim.mjs');
  const V=globalThis.PetalV3;
  for(const boss of V.raidBosses){
    const r=createRaid(boss.id);
    const p=join(r,'a','甲',0);
    assert.equal(input(p,{action:'hit',dmg:30000}),false);
    for(let i=0;i<20;i++)step(r);
    assert.equal(r.hp,r.maxHp);
    const frame={seq:1,x:0,y:-1,stance:1,spell:'storm'};
    assert(input(p,frame));assert(!input(p,frame));
    step(r);assert(p.mana<100);assert.equal(p.y,214-14.5);
    input(p,{...frame,seq:2});step(r);assert(p.mana>100-V.spells.find(s=>s.id==='storm').mana);
    assert.equal(join(r,'a','甲',500),p);
    const initialDamage=p.damage, fraction=r.hp/r.maxHp;
    for(let i=1;i<16;i++)assert(join(r,'p'+i,'乙',500));
    assert(!join(r,'extra','丙',501));
    assert.equal(r.maxHp,Math.min(50000000,V.raidScaledHp(boss.baseHp,16)));
    // Late joins scale only surviving HP. Raw output equals pre-join hits plus
    // the scaled remainder; percentage credit spans both health pools.
    assert.ok(Math.abs(r.hp/r.maxHp-fraction)<0.000001);
    const remaining=r.hp;
    for(let t=0;t<6000&&r.hp>0;t++){
      for(const q of Object.values(r.players))input(q,{seq:t+3,x:0,y:q.y>108?-1:0,stance:1});
      step(r);
    }
    assert.equal(r.hp,0);assert.equal(Object.values(r.players).reduce((n,q)=>n+q.damage,0),initialDamage+remaining);
    assert.ok(Math.abs(Object.values(r.players).reduce((n,q)=>n+q.share,0)-1)<0.000001);
    assert.equal(r.phaseIndex,boss.phases.length-1);
  }
  console.log('8 bosses × 16 seats, damage conservation, spell cost, cooldown, movement, sequence and capacity PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
