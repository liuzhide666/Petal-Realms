const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const html=fs.readFileSync('site/index.html','utf8');
const section=(a,b)=>{let start=html.indexOf(a),end=html.indexOf(b,start+1);assert(start>=0&&end>start,a);return html.slice(start,end)};
const game={p:{level:5,x:0,y:0},equipped:[],talents:{},time:1};
const c={game,dist:(x,y,a,b)=>Math.hypot(x-a,y-b),damagePlayer:()=>c.hits++,hits:0,TAU:2*Math.PI};
vm.runInNewContext(section('const HUNTS=', 'function spawnMob(')+section('const ATTUNEMENTS=', 'function skillProfile(')+';this.h=HUNTS;this.a=ATTUNEMENTS',c);
assert.equal(Object.keys(c.h).length,8);
for(const [id,[,title,shape]] of Object.entries(c.h)){
 game.zone=id;
 const m={x:100,y:0,hunt:id,dmg:10,stunUntil:0};
 game.time=1;c.tickHunt(m,100);
 assert(m.cast,title);assert(!c.inHunt(m.cast,900,900));
 assert.equal(c.inHunt(m.cast,0,0),shape!=='ring');
 game.time=3;c.tickHunt(m,100);
 if(['hel','ant','sewer','factory'].includes(id)){
  assert(m.cast.echo);game.time=5;c.tickHunt(m,100);
 }
 assert(!m.cast);
 game.time=20;c.tickHunt(m,100);m.stunUntil=24;c.tickHunt(m,100);assert(!m.cast);
}
assert.equal(c.hits,9);
for(const [id,[key,petal]] of Object.entries(c.a)){
 game.talents={[key]:3};game.equipped=[{t:petal}];
 assert(c.attuned(id));game.trial={};assert(!c.attuned(id));game.trial=null;
 game.talents[key]=2;assert(!c.attuned(id));
}
console.log('PASS eight patrols, delayed geometry, stun cancellation, five loadout gates');
