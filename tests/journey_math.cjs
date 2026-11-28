const assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs');
const c={};vm.runInNewContext(fs.readFileSync('site/journey.js','utf8'),c);
const J=c.PetalJourney,plain=x=>JSON.parse(JSON.stringify(x));

// Enumerate every legal transition for small stocks, including stopping after a
// success fills the output. Compare maximums separately; no simulation error.
function enumerate(n,c,rate,k) {
 const pending=[[n,c,0,0]],seen=new Set();let attempts=0,spent=0,products=0;
 while(pending.length){
  const [stock,space,tries,wins]=pending.pop(),id=[stock,space,tries,wins].join(',');
  if(seen.has(id))continue;
  seen.add(id);
  if(stock<5||space<1||tries===k){
   attempts=Math.max(attempts,tries);spent=Math.max(spent,n-stock);products=Math.max(products,wins);continue;
  }
  pending.push([stock-5,space-1,tries+1,wins+1]);
  if(rate<1)for(let loss=1;loss<=4;loss++)pending.push([stock-loss,space,tries+1,wins]);
 }
 return {attempts,spent,products};
}
let cases=0;
for(let n=0;n<=24;n++)for(let s=0;s<=6;s++)for(const rate of [.64,1])for(const mode of ['single','batch','all']){
 const expected=enumerate(n,s,rate,mode==='single'?1:mode==='batch'?5:Infinity);
 assert.deepEqual(plain(J.craftBounds(n,s,rate,mode)),expected,JSON.stringify({n,s,rate,mode}));
 cases++;
}
assert.deepEqual(plain(J.craftBounds(99999,0,.64,'all')),{attempts:0,spent:0,products:0});
assert.equal(J.craftBounds(99999,1,.64,'all').attempts,99995);

const xpNeed=l=>35+Math.floor(l*18+l*l*.9);
assert.deepEqual(plain(J.awardExperience(4,100,60,xpNeed)),{level:5,xp:39});
assert.deepEqual(plain(J.awardExperience(998,xpNeed(998)-2,5,xpNeed)),{level:999,xp:3});
assert.deepEqual(plain(J.awardExperience(999,1e9,300,xpNeed)),{level:999,xp:1e9});
const graph={a:{ports:[['b'],['c']]},b:{ports:[['a'],['c']]},c:{ports:[['d']]},d:{ports:[]}};
assert.deepEqual(plain(J.shortestRoute(graph,'a','d')),['a','c','d']);
assert.deepEqual(plain(J.shortestRoute(graph,'a','a')),['a']);
assert.deepEqual(plain(J.shortestRoute(graph,'d','a')),[]);
assert.deepEqual(plain(J.shortestRoute(graph,'a','constructor')),[]);
console.log('Journey math: '+cases+' exhaustive crafting-bound cases, progression and directed routes: PASS');
