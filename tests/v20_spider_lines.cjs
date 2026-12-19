const assert=require('node:assert/strict');require('../site/spider-lines.js');
const M=globalThis.PetalSpiderLines;
const at=(q,id)=>id==='west'?q.ramps[0]:id==='east'?q.ramps[1]:q[id];
for(const mode of ['floor','upper','early']){
 const q=M.create(500,500);
 assert.equal(M.act(q,at(q,'retreat'),0),false);
 if(mode==='floor')assert.equal(M.act(q,at(q,'bait'),1),'bait');
 if(mode!=='upper'){
  assert.equal(M.cut(q,105),true);assert.equal(M.cut(q,106),false);
  assert.equal(M.update(q,136/60),null);
  assert.equal(M.update(q,137/60).y,500+(mode==='floor'?167:54));
  assert.equal(!!q.trap,mode==='early');
 }
 if(mode==='floor')assert.equal(M.act(q,at(q,'lower'),4),'lower');
 else{
  assert.equal(M.act(q,at(q,'lower'),4),false);
  assert.equal(M.act(q,at(q,'west'),5),'up');
  if(mode==='upper')assert.equal(M.cut(q,320),false);
  const p={x:700,y:-100};M.keepOnSpan(q,p);assert.equal(p.y,q.span.y0);
  assert.equal(M.act(q,at(q,'east'),6),'down-east');
 }
 assert.equal(q.surface,mode==='floor'?'floor':'upper');
 assert.equal(q.phase,'return');assert.equal(M.act(q,at(q,'retreat'),9),'return');assert.equal(q.phase,'done');
 assert.equal(M.act(q,at(q,'retreat'),10),false);
 assert.equal(M.wrap(q).events.at(-1).type,'return');
}
console.log('Spider lines: distinct heights, one actual land, early-cut recovery and safe return PASS');
