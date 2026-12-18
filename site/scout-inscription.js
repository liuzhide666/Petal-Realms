/* Transient field evidence, not omniscient tracking or loot prediction. */
(function(g){
'use strict';
const duration=24,radius=420,cone=.64,maxRecords=3,kitRadius=530,kitRecords=4;
const types=Object.freeze({danger:'危险侦察',loot:'地掉侦察'});
function take(zone,kind,t,origin,target,candidates,enhanced=false){
 if(!Object.hasOwn(types,kind)||!Number.isFinite(t)||!origin||!target)return null;
 const headingX=target.x-origin.x,headingY=target.y-origin.y,length=Math.hypot(headingX,headingY);
 if(!(length>=1))return null;
 const ux=headingX/length,uy=headingY/length,reach=enhanced?kitRadius:radius,max=enhanced?kitRecords:maxRecords;
 const points=[];
 for(const p of candidates){
  if(p.kind!==kind||!p.valid||!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;
  const dx=p.x-origin.x,dy=p.y-origin.y,d=Math.hypot(dx,dy);
  if(d<8||d>reach||(dx*ux+dy*uy)<d*cone)continue;
  points.push({x:p.x,y:p.y,d,label:String(p.label)});
 }
 points.sort((a,b)=>a.d-b.d);
 return Object.freeze({zone,kind,started:t,expires:t+duration,...(enhanced?{enhanced:true}:{}),points:Object.freeze(points.slice(0,max).map(p=>Object.freeze(p)))});
}
function active(note,zone,time){return note&&note.zone===zone&&time<note.expires?note:null;}
function draw(ctx,note,shown){
 if(!note?.points.length)return;
 ctx.save();ctx.lineWidth=2.6;ctx.strokeStyle=note.kind==='danger'?'#f4a998':'#d9f7ae';ctx.fillStyle='#132729d9';
 for(const p of note.points){
  if(!shown(p.x,p.y,28))continue;
  const {x,y}=p;ctx.beginPath();
  if(note.kind==='danger'){ctx.moveTo(x,y-23);ctx.lineTo(x+17,y+9);ctx.lineTo(x-17,y+9);}
  else{ctx.moveTo(x,y-22);ctx.lineTo(x+14,y-5);ctx.lineTo(x,y+12);ctx.lineTo(x-14,y-5);}
  ctx.closePath();ctx.fill();ctx.stroke();
 }
 ctx.restore();
}
g.PetalScoutInscription=Object.freeze({take,active,draw,types,duration,radius,maxRecords,kitRadius,kitRecords});
})(globalThis);
