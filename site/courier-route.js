(function(g){
'use strict';
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const order=Object.freeze({direct:Object.freeze(['issue','signature']),relay:Object.freeze(['issue','post','seal','signature'])});
const labels=Object.freeze({issue:'花园寄信簿',post:'花园驿站',seal:'海洋验封台',signature:'海洋收信人'});
const titles=Object.freeze({issue:'签出密封信',post:'将信交给安全驿站',seal:'核对驿站转运验封',signature:'请实际收信人签收'});
const zoneOf=id=>id==='issue'||id==='post'?'garden':'ocean';
function fixedSite(id,geometry,rocks){
 const base={issue:[-165,70],post:[227,-101],seal:[-184,101],signature:[250,-142]}[id];
 const x=geometry.x+base[0],y=geometry.y+base[1];
 for(let ri=0;ri<=3;ri++){
  const distance=ri*64;
  for(let ai=0;ai<(ri?12:1);ai++){
   const a=ai*Math.PI/6,p={x:x+distance*Math.cos(a),y:y+distance*Math.sin(a),r:45,id,zone:zoneOf(id),label:labels[id]};
   if(p.x>100&&p.y>100&&p.x<geometry.width-100&&p.y<geometry.height-100&&!rocks.some(r=>d(p,r)<r.r+50))return p;
  }
 }
 return null;
}
function create(route,tick){if(!Object.hasOwn(order,route))return null;return {route,tick,receipt:[],travel:[],finished:null,manifest:order[route]};}
function stage(q){return q.manifest[q.receipt.length]??null;}
function site(q,zone,geometry,rocks){
 const id=stage(q);return id&&zone===zoneOf(id)?fixedSite(id,geometry,rocks):null;
}
function onTravel(q,from,to,tick){
 if(!q||q.finished!==null||from===to)return false;
 // Keep the useful limited roll; transport never writes signature or handoffs.
 q.travel.push(Object.freeze({from,to,tick}));if(q.travel.length>12)q.travel.shift();return true;
}
function can(q,zone,p,geometry,rocks){
 if(!q||q.finished!==null)return null;
 const mark=site(q,zone,geometry,rocks);return mark&&d(mark,p)<=mark.r?{text:titles[mark.id],mark}:null;
}
function act(q,zone,p,tick,geometry,rocks){
 const c=can(q,zone,p,geometry,rocks);if(!c)return null;
 const item=Object.freeze({step:c.mark.id,zone,tick,x:p.x,y:p.y});
 q.receipt.push(item);if(c.mark.id==='signature')q.finished=tick;return item;
}
function report(q){return Object.freeze({route:q.route,started:q.tick,finished:q.finished,receipt:Object.freeze(q.receipt.slice()),travel:Object.freeze(q.travel.slice())});}
g.PetalCourierRoute=Object.freeze({create,can,act,onTravel,report,site,stage,zoneOf,labels,titles,fixedSite});
})(globalThis);
