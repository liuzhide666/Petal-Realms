const assert = require('node:assert/strict');
(async () => {
  const sim = await import('../multiplayer/raid-sim.mjs');
  const boss = 'raid.sunlitBeetle';
  const r = sim.createRaid(boss);
  const a = sim.join(r,'a','A',0);
  r.hp=240000; a.damage=960000; a.share=.8; r.phaseIndex=2;
  sim.join(r,'b','B',1);
  assert.equal(r.hp,403200,'late join must preserve remaining fraction');
  assert.equal(r.phaseIndex,2);
  assert.equal(a.share,.8);
  for (const age of [89950,90000,90050]) {
    const battle = sim.createRaid(boss);
    const first = sim.join(battle,'a','A',0);
    sim.join(battle,'b','B',1);
    Object.assign(first,{hp:80,damage:20160,share:.01,live:false,left:100});
    const originalSlot = first.slot;
    const restored = sim.join(battle,'a','A',100+age);
    assert.equal(restored.slot===originalSlot,age<=90000);
    assert.equal(restored.hp,80);
    assert.equal(restored.damage,20160);
    assert.equal(restored.share,.01);
    assert.equal(Object.keys(sim.contributions(battle)).length,2);
  }
  const battle=sim.createRaid(boss);
  let p=sim.join(battle,'a','A',0);
  sim.input(p,{x:0,y:0,seq:0,stance:0,spell:'storm'});
  sim.step(battle);
  const share=p.damage/battle.maxHp;
  assert.ok(share>=.01);
  assert.equal(p.share,share);
  p.live=false; p.left=100;
  sim.join(battle,'b','B',200);
  sim.join(battle,'c','C',90101);
  assert.ok(!battle.players.a);
  assert.equal(sim.contributions(battle).a.share,share);
  for(let t=0;t<3000&&battle.hp;t++){
    for(const q of Object.values(battle.players))sim.input(q,{seq:t,x:0,y:q.y>108?-1:0,stance:1});
    sim.step(battle);
  }
  assert.equal(battle.hp,0);
  const ledger=Object.values(sim.contributions(battle));
  assert.ok(Math.abs(ledger.reduce((sum,p)=>sum+p.share,0)-1)<1e-6);
  // An in-progress snapshot from 3.0.1 has no share or retired-player fields.
  const legacy=sim.createRaid(boss);
  const old=sim.join(legacy,'x','X',0);
  delete legacy.retired; delete old.share;
  old.damage=12000;legacy.hp-=old.damage;
  sim.join(legacy,'y','Y',1);
  assert.equal(sim.contributions(legacy).x.share,.01);
  console.log('PASS late join / expiring seats / preserved credit / legacy snapshot');
})().catch(e=>{console.error(e);process.exitCode=1});
