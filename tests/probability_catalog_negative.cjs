// Fault-inject in memory; no actual source or save writes.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {buildCatalog,assertCatalog,catalogPath}=require('../scripts/build-runtime-catalog.cjs');
const expected=buildCatalog();
for(const [label,mutate,pattern] of [
 ['petal damage',c=>c.definitions.pets.basic.dmg++,/Catalog definitions differ/],
 ['missing function anchor',c=>c.namedFunctionAnchors.pop(),/Catalog function inventory is incomplete/],
 ['dropped current runtime file',c=>c.files.pop(),/Runtime catalog changed/],
 ['wrong trial budget',c=>c.journey.trials.modes.laststand.skills++,/Runtime catalog changed/]
]){
 const catalog=JSON.parse(fs.readFileSync(catalogPath,'utf8'));mutate(catalog);
 assert.throws(()=>assertCatalog(catalog,expected),pattern,label);
}
console.log('Catalog rejected all four in-memory defects');
