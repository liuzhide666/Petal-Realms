(function(g){
'use strict';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function create(x,y){
 const at=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {phase:'allocate',total:8,free:8,plot:[
  {...at(-128,-53,49),id:'sun',name:'日照苗',min:3,grow:95,kind:'leaf',put:0,ready:null,picked:null,yield:0},
  {...at(155,-87,49),id:'moon',name:'夜露苗',min:2,grow:147,kind:'nectar',put:0,ready:null,picked:null,yield:0}
 ],camp:at(0,123,49),locked:null,done:null,events:[]};
}
function can(q,p,tick,alt){
 if(q.phase==='done')return null;
 const m=q.plot.find(s=>dist(s,p)<=s.r);
 if(q.phase==='allocate'){
  if(m&&alt&&m.put>0)return {id:'refund',m,text:'收回 '+m.name+' 一份花粉'};
  if(m&&!alt&&q.free>0)return {id:'add',m,text:'分给 '+m.name+' 一份'};
  if(!alt&&q.free<q.total&&dist(q.camp,p)<=q.camp.r)return {id:'sow',text:'确定分配 · 靠实际花期起算'};
 }else{
  if(!alt&&m&&m.ready!==null&&tick>=m.ready&&m.picked===null)return {id:'harvest',m,text:'采收 '+m.name};
  if(!alt&&dist(q.camp,p)<=q.camp.r)return {id:'return',text:q.plot.some(s=>s.picked!==null)?'归营 · 只结已采作物':'离开 · 尚无真正采收'};
 }
 return null;
}
function act(q,p,tick,alt,bank){
 const c=can(q,p,tick,alt);if(!c)return null;
 const m=c.m;
 if(c.id==='add'||c.id==='refund'){
  const n=c.id==='add'?1:-1;m.put+=n;q.free-=n;q.events.push(Object.freeze({type:c.id,id:m.id,tick,free:q.free,assigned:m.put}));
 }else if(c.id==='sow'){
  q.phase='growing';q.locked=tick;
  for(const s of q.plot)if(s.put>=s.min){s.ready=tick+s.grow;s.yield=s.id==='sun'?1+Math.floor((s.put-s.min)/2):1+Math.floor((s.put-s.min)/3);}
  q.events.push(Object.freeze({type:'sow',tick,free:q.free}));
 }else if(c.id==='harvest'){
  const x=bank(m.kind,m.yield);
  if(!x||x.after-x.before!==m.yield)return null;
  m.picked=tick;q.events.push(Object.freeze({type:'harvest',id:m.id,tick,key:m.kind+'@0',before:x.before,after:x.after}));
 }else {
  q.phase='done';q.done=tick;q.events.push(Object.freeze({type:'return',tick}));
  return 'done';
 }
 return c.id;
}
function status(q,tick){
 if(q.phase==='allocate')return '有限花粉 '+q.free+'/'+q.total+' · 日照 '+q.plot[0].put+'/3 · 夜露 '+q.plot[1].put+'/2';
 return q.plot.map(s=>s.name+' '+(s.picked!==null?'已采':s.ready===null?'花粉不足':tick>=s.ready?'已成熟':Math.ceil((s.ready-tick)/6)/10+'s')).join(' · ');
}
function draw(ctx,q,tick,reduced){
 ctx.save();
 for(const m of [...q.plot,q.camp]){
  const ink=m.id==='sun'?'#ffda8f':m.id==='moon'?'#c0c3ff':'#9fe2bb';
  ctx.beginPath();ctx.arc(m.x,m.y,m.r,0,Math.PI*2);ctx.fillStyle=ink+'32';ctx.fill();ctx.strokeStyle=ink;ctx.lineWidth=reduced?3:2;ctx.stroke();
  const count=m.id?Math.max(1,Math.min(8,m.put)):1;
  if(m.id){for(let i=0;i<count;i++){const a=i*Math.PI*2/count;ctx.beginPath();ctx.ellipse(m.x+Math.cos(a)*13,m.y+Math.sin(a)*13,7,5,a,0,Math.PI*2);ctx.fillStyle=ink;ctx.globalAlpha=m.ready!==null&&tick>=m.ready ? .88 : .43;ctx.fill();}ctx.globalAlpha=1;}
  ctx.fillStyle=ink;ctx.font='bold 14px sans-serif';ctx.textAlign='center';ctx.fillText(m.id?m.name:'分配台',m.x,m.y+32);
 }
 ctx.restore();
}
function report(q){return Object.freeze({free:q.free,total:q.total,done:q.done,locked:q.locked,plots:Object.freeze(q.plot.map(m=>Object.freeze({id:m.id,put:m.put,ready:m.ready,picked:m.picked,yield:m.yield}))),events:Object.freeze(q.events.slice())});}
g.PetalPollenShares=Object.freeze({create,can,act,status,draw,report});
})(globalThis);
