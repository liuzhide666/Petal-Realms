(function(g){
'use strict';
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function create(){return {record:null,records:[],receipts:[],next:1};}
function near(p,candidates){if(!p||!candidates)return null;return candidates.filter(m=>d(p,m)<=55).sort((a,b)=>d(p,a)-d(p,b)||a.id.localeCompare(b.id))[0]||null;}
function capture(q,zone,p,candidates,tick,picture,build){
 const m=near(p,candidates);
 if(q.records.length>=4||!m||typeof picture!=='string'||!/^data:image\/(?:png|webp);base64,[A-Za-z0-9+/=]+$/u.test(picture)||picture.length>200000)return null;
 q.record=Object.freeze({id:q.next++,zone,mark:m.id, label:m.label,x:m.x,y:m.y,tick,picture,build});
 q.records.push(q.record);return q.record;
}
function choose(q,id){
 const r=q.records.find(v=>v.id===id);if(!r)return false;q.record=r;return true;
}
function evaluate(q,zone,p,candidates,action){
 const old=q.record,mark=near(p,candidates);
 if(!old)return {why:'empty'};
 if(zone!==old.zone)return {why:'wrong-map'};
 if(!mark)return {why:'not-there'};
 const same=mark.id===old.mark&&d(mark,old)<1;
 if(action==='verify')return same?{mark}:{why:'different-anchor'};
 if(action==='correct'){
  if(same)return {why:'already-matches'};
  if(d(mark,old)>440)return {why:'too-far'};
  return {mark};
 }
 return {why:'unknown'};
}
function close(q,zone,p,candidates,action,tick){
 const e=evaluate(q,zone,p,candidates,action);
 if(!e.mark)return e;
 const old=q.record;
 if(q.receipts.some(x=>x.source.id===old.id&&x.action===action&&x.current.mark===e.mark.id))return {why:'already-recorded'};
 const source=Object.freeze({id:old.id,zone:old.zone,mark:old.mark,label:old.label,x:old.x,y:old.y,tick:old.tick,build:old.build});
 const current=Object.freeze({zone,mark:e.mark.id,label:e.mark.label,x:e.mark.x,y:e.mark.y,tick});
 const receipt=Object.freeze({source,current,action});q.receipts=[...q.receipts.slice(-5),receipt];return {receipt};
}
g.PetalLandmarkEcho=Object.freeze({create,capture,choose,evaluate,close,near});
})(globalThis);
