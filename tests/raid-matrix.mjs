import assert from 'node:assert/strict';
import {createRaid,join,input,step,contributions} from '../multiplayer/raid-sim.mjs';
let runs=0,joins=0;
for(const boss of PetalV3.raidBosses)for(const n of [1,2,3,4,8,16])for(const reverse of [true,false]){
  const ids=Array.from({length:n},(_,i)=>'p'+i);if(reverse)ids.reverse();
  const r=createRaid(boss.id);
  for(const id of ids){
    const before=r.hp/r.maxHp;
    const shares=Object.values(contributions(r)).map(p=>p.share);
    const p=join(r,id,id,r.tick*50);
    assert.ok(Math.abs(r.hp/r.maxHp-before)<=.51/r.maxHp);
    assert.equal(r.maxHp,Math.min(50000000,PetalV3.raidScaledHp(boss.baseHp,Object.keys(r.players).length)));
    assert.deepEqual(Object.values(contributions(r)).slice(0,-1).map(q=>q.share),shares);
    input(p,{seq:0,x:0,y:0,stance:1,spell:'storm'});
    step(r);
    const hp=r.hp;
    p.left=r.tick*50;p.live=false;
    assert.equal(join(r,id,id,p.left+50),p);assert.equal(r.hp,hp);joins++;
  }
  for(let i=0;i<10000&&r.hp;i++){
    for(const p of Object.values(r.players))input(p,{seq:i+1,x:Math.max(-1,Math.min(1,(107*Math.cos(i*.104)-p.x)/14.5)),y:Math.max(-1,Math.min(1,(107*Math.sin(i*.104)-p.y)/14.5)),stance:1,spell:i%150===0?'storm':undefined});
    step(r);
  }
  assert.equal(r.hp,0);
  assert.ok(Math.abs(Object.values(contributions(r)).reduce((n,q)=>n+q.share,0)-1)<.00001);
  runs++;
}
console.log('PASS',runs,'sequential encounters,',joins,'joins with reconnects, 8 bosses, depths 1 2 3 4 8 16, both orders');
