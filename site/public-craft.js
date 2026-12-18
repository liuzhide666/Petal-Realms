(function(g){
'use strict';
function create(){return {ledger:[],discarded:false};}
function capture(q,receipt,input,produced,stock,output){
 if(q.discarded||!receipt||receipt.attempts<=0)return false;
 if(input-stock!==receipt.spent||output-produced!==receipt.success||receipt.attempts!==receipt.success+receipt.failed)return false;
 q.ledger.push(Object.freeze({mode:receipt.mode,key:receipt.key,attempts:receipt.attempts,success:receipt.success,fail:receipt.failed,spent:receipt.spent,input,stock,produced,output}));
 return true;
}
function close(q){q.discarded=true;}
function report(q){return Object.freeze({discarded:q.discarded,ledger:Object.freeze(q.ledger.slice()),attempts:q.ledger.reduce((s,r)=>s+r.attempts,0),success:q.ledger.reduce((s,r)=>s+r.success,0),failed:q.ledger.reduce((s,r)=>s+r.fail,0)});}
g.PetalPublicCraft=Object.freeze({create,capture,close,report});
})(globalThis);
