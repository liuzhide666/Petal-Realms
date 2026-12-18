(function(g){
'use strict';
const TAU=Math.PI*2,step=TAU/12, reach=122;
const dist=(p,a)=>Math.hypot(p.x-a.x,p.y-a.y),near=(p,a)=>dist(p,a)<=a.r;
const endpoint=(p,i)=>({x:p.x+Math.cos(i*step)*reach,y:p.y+Math.sin(i*step)*reach});
function create(x,y){
 const pt=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 const rods=[{...pt(-82,-70,38),id:'north',angle:4},{...pt(-81,105,38),id:'south',angle:8}];
 const targets=rods.map((p,i)=>({...endpoint(p,i?11:1),r:16}));
 return {camp:pt(-237,11,46),gate:pt(191,12,46),rods,targets,stage:'active',linked:false,discovered:null,surveyed:false,events:[],result:null};
}
function projections(q){return q.rods.map((p,i)=>{const end=endpoint(p,p.angle);return {...end,aligned:near(end,q.targets[i])};});}
function can(q,p,alt){
 if(q.stage==='done')return null;
 if(alt&&near(p,q.camp))return {id:'leave',text:'放弃并安全回营'};
 const i=q.rods.findIndex(r=>near(p,r));
 if(q.stage==='active'&&i>=0)return {id:alt?'left':'right',i,text:alt?'逆时针转伞一格':'顺时针转伞一格'};
 if(!alt&&q.linked&&!q.surveyed&&near(p,q.gate))return {id:'inspect',text:'查看真实投影显出的暗门'};
 if(!alt&&q.surveyed&&near(p,q.camp))return {id:'finish',text:'回营交接投影记录'};
 return null;
}
function act(q,p,t,alt){
 const a=can(q,p,alt);if(!a)return null;
 if(a.id==='right'||a.id==='left'){
  q.rods[a.i].angle=(q.rods[a.i].angle+(a.id==='right'?1:11))%12;
  const measured=projections(q);q.linked=measured.every(x=>x.aligned);
  q.events.push(Object.freeze({id:a.id,pole:a.i,t,x:measured[a.i].x,y:measured[a.i].y,alignment:measured.map(x=>x.aligned).join(',')}));
  if(q.linked){q.discovered=t;q.stage='return';}
  return a.id;
 }
 if(a.id==='inspect')q.surveyed=true;
 else{q.result=a.id;q.stage='done';}
 q.events.push(Object.freeze({id:a.id,t}));return a.id;
}
function report(q){return Object.freeze({linked:q.linked,discovered:q.discovered,surveyed:q.surveyed,result:q.result,events:Object.freeze(q.events.slice())});}
g.PetalSunProjection=Object.freeze({create,can,act,report,projections});
})(globalThis);
