const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {assertCatalog,catalogPath}=require('../scripts/build-runtime-catalog.cjs');
assertCatalog(JSON.parse(fs.readFileSync(catalogPath,'utf8')));
// Historical evidence stays frozen; never rewrite it to match a new runtime.
assert.equal(crypto.createHash('sha256').update(fs.readFileSync('docs/manual/PROBABILITY_AUDIT_CATALOG.json')).digest('hex'),
 '5e92d9e588f076d3adf983123ea6f351b80cd544e21c6264dac58517c7b9ea81','V5.21 catalog is a frozen record');
console.log('Current probability catalog and frozen historical receipt: PASS');
