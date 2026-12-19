(function(g){
'use strict';
const bucket='petal_realms_v20_retreat_ticket_v1:';
const key=owner=>bucket+encodeURIComponent(String(owner||'guest'));
const shape=(x,owner)=>x&&x.version===1&&x.owner===owner&&typeof x.run==='string'&&x.run.length<=90&&Number.isInteger(x.at)&&x.at>=0&&x.used===true&& Number.isInteger(x.seed);
function current(storage,owner){
 try{const x=JSON.parse(storage.getItem(key(owner))||'null');return shape(x,owner)?Object.freeze(x):null;}catch{return null;}
}
function spend(storage,{owner,run,at,seed}){
 try{
  const x={version:1,owner,run,at,seed,used:true};
  if(!shape(x,owner)||current(storage,owner)?.run===run)return false;
  storage.setItem(key(owner),JSON.stringify(x));
  return current(storage,owner)?.run===run;
 }catch{return false;}
}
function matches(storage,{owner,run}){return current(storage,owner)?.run===run;}
g.PetalTicketReceipt=Object.freeze({current,spend,matches,key});
})(globalThis);
