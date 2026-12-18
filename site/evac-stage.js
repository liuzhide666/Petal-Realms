(function(g){
'use strict';
const prefix='petal_realms_v20_evac_stage_v1:';
const k=owner=>prefix+encodeURIComponent(owner);
const int=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
const finite=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
function valid(a,owner){
 return a?.schema===1&&owner===a.owner&&typeof owner==='string'&&owner.length<=128&&typeof a.token==='string'&&/^[a-f\d-]{36}$/i.test(a.token)&&
 ['saved','claimed','spent'].includes(a.status)&&['calm','surge'].includes(a.tier)&&['clear','guard'].includes(a.intent)&&
 ['original','burst','sustain'].includes(a.borrow)&&[2,3].includes(a.wave)&&a.cleared===a.wave-1&&
 int(a.seed,1,4294967295)&&int(a.tick,0,10440)&&int(a.level,1,999)&&int(a.rank,0,8)&&int(a.spawned,1,150)&&
 int(a.kills,0,150)&&finite(a.hp,.01,2e9)&&finite(a.damage,0,2e9)&&finite(a.taken,0,2e9)&&finite(a.combat,0,175)&&
 typeof a.signature==='string'&&a.signature.length<=850&&a.ticket===1&&Array.isArray(a.skills)&&a.skills.length===5&&a.skills.every(v=>finite(v,0,90))&&
 Array.isArray(a.equip)&&a.equip.length<=12&&a.equip.every(v=>Array.isArray(v)&&v.length===3&&typeof v[0]==='string'&&v[0].length<=30&&finite(v[1],0,2e9)&&finite(v[2],0,90));
}
function read(s,owner){
 try{const a=JSON.parse(s.getItem(k(owner))||'null');return valid(a,owner)?a:null;}catch{return null;}
}
function write(s,a){
 try{if(!valid(a,a?.owner))return false;const value=JSON.stringify(a);s.setItem(k(a.owner),value);return s.getItem(k(a.owner))===value;}catch{return false;}
}
function save(s,a){
 const previous=read(s,a.owner);
 if(previous?.token===a.token&&(previous?.status==='spent'||previous?.status==='claimed'&&previous.wave>=a.wave))return false;
 return write(s,{...a,schema:1,status:'saved'});
}
function claim(s,owner,token){
 const a=read(s,owner);
 if(a?.status!=='saved'||a.token!==token)return null;
 return write(s,{...a,status:'claimed'})?a:null;
}
function retire(s,owner,token){
 const a=read(s,owner);
 if(!a||a.token!==token||a.status==='spent')return true;
 return write(s,{...a,status:'spent'});
}
g.PetalEvacStage=Object.freeze({read,save,claim,retire});
})(globalThis);
