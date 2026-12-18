const assert=require('node:assert/strict'),fs=require('node:fs');
const ledger=require('../docs/qa/V2.0_LEDGER.json');
assert.equal(ledger.mechanics.length,104);
assert.deepEqual(ledger.mechanics.map(x=>x.id),Array.from({length:104},(_,i)=>'M'+String(i+1).padStart(3,'0')));
assert.equal(new Set(ledger.mechanics.map(x=>x.name)).size,104);
const states=['planned','partial','verified','blocked'],sources=fs.readFileSync('site/index.html','utf8');
const routes=new Set(Array.from(sources.matchAll(/data-panel="([a-zA-Z]+)"|modal==='([a-zA-Z]+)'|showModal\('([a-zA-Z]+)'/g),m=>m[1]||m[2]||m[3]));
assert.equal(ledger.ui.length,31);
for(const id of routes)assert.ok(ledger.ui.some(x=>x.id===id),id);
for(const e of [...ledger.mechanics,...ledger.ui]){
 assert.ok(states.includes(e.status));
 assert.ok(['planned','partial','complete','blocked'].includes(e.developmentStatus));
 assert.ok(['pending','partial','accepted','blocked'].includes(e.reviewStatus));
 if(e.reviewStatus==='accepted'){assert.equal(e.developmentStatus,'complete');assert.equal(e.status,'verified');}
 if(e.status==='verified')assert.equal(e.reviewStatus,'accepted');
 if(e.status==='planned'){assert.equal(e.developmentStatus,'planned');assert.equal(e.reviewStatus,'pending');}
 if(e.developmentStatus==='complete')assert.ok(e.evidence.length>0&&e.candidateCommit);

 if(e.status==='planned'){assert.equal(e.candidateCommit,null);assert.equal(e.evidence.length,0)}
 if(['partial','verified'].includes(e.status)){assert.match(e.candidateCommit,/^[a-f0-9]{40}$/);assert.ok(e.evidence.length&&e.evidence.some(x=>fs.existsSync(x)))}
}
console.log('Roadmap ledger: 104 unique gameplay records, '+routes.size+' source panel routes, '+ledger.ui.length+' total UI scopes.');
