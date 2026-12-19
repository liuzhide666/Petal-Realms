(function(g){
'use strict';
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const unit=(a,b)=>{const x=b.x-a.x,y=b.y-a.y,n=Math.hypot(x,y);return n>.00001?{x:x/n,y:y/n}:null;};
const dot=(a,b)=>a.x*b.x+a.y*b.y;
function create(x,y){
 const mark=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {phase:'start',origin:mark(-285,70,43),pads:[mark(-161,-116,43),mark(-161,161,43)],
 exits:[mark(95,167,45),mark(95,-130,45)],boss:mark(187,20,32),shooter:mark(251,-147,26),
 actor:null,shooterId:null,placed:null,lock:null,launched:null,maxAlong:0,ineligible:[],done:null,outcome:null};
}
function can(q,p,tick){
 if(q.phase==='start'){const k=q.pads.findIndex(v=>d(v,p)<=v.r);if(k!==-1)return {id:'place',k,text:'放下唯一草傀'};}
 if(q.phase==='safe'){
  const side=q.exits[q.placed.k];if(d(side,p)<=side.r)return {id:'cross',text:'通过实际避开冲锋的另一侧'};
 }
 if(q.placed&&q.phase!=='done'&&tick>=q.placed.expires&&d(p,q.origin)<=q.origin.r)return {id:'withdraw',text:'安全回营 · 未诱到有效冲锋'};
 return null;
}
function act(q,p,tick){
 const a=can(q,p,tick);if(!a)return null;
 if(a.id==='place'){q.phase='waiting';q.placed=Object.freeze({k:a.k,x:p.x,y:p.y,tick,expires:tick+190});return 'placed';}
 q.done=tick;q.outcome=a.id==='cross'?'diverted':'not-diverted';q.phase='done';return 'done';
}
function aim(q,m,p,tick){
 if(q.phase!=='waiting'||m.id!==q.actor||m.specialType!=='charger'||tick>=q.placed.expires||d(m,q.placed)>470)return null;
 const lure=unit(m,q.placed),player=unit(m,p);
 if(!lure||!player)return null;
 const angle=Math.acos(Math.max(-1,Math.min(1,dot(lure,player))));
 if(angle<.30)return null;
 q.lock=Object.freeze({tick,id:m.id,x:m.x,y:m.y,direction:Object.freeze(lure),original:Object.freeze(player),turn:angle});
 q.phase='locked';return lure;
}
function launched(q,m,v,tick){
 if(q.phase!=='locked'||q.lock.id!==m.id||dot(v,q.lock.direction)<.999)return false;
 q.launched=Object.freeze({tick,x:m.x,y:m.y,direction:Object.freeze({...v})});q.phase='charging';return true;
}
function update(q,actor){
 if(q.phase!=='charging'||!actor||actor.dead||actor.id!==q.actor)return;
 const v=q.launched,along=(actor.x-v.x)*v.direction.x+(actor.y-v.y)*v.direction.y;
 q.maxAlong=Math.max(q.maxAlong,along);
 if(q.maxAlong>=44)q.phase='safe';
}
function ignore(q,m,v,tick){
 if(!q.placed||q.ineligible.length>=4||m.id!==q.shooterId||m.specialType==='charger')return;
 q.ineligible.push(Object.freeze({id:m.id,tick,trait:m.specialType,original:Object.freeze({...v}),target:'player'}));
}
function status(q){
 if(q.phase==='start')return '两侧任选一处放草傀 · 一局只能放一次';
 if(q.phase==='waiting')return '位置已留 · 先走开，让瞄向你和瞄向草傀明显分离';
 if(q.phase==='locked')return '首领实际锁了草傀 · 等方向变成冲锋';
 if(q.phase==='charging')return '实际冲锋已沿草傀方向启动';
 if(q.phase==='safe')return '诱招已实际偏转 · 通过亮起的另一侧';
 return '诱招试次已结束';
}
function draw(ctx,q,reduced){
 ctx.save();
 const list=q.phase==='start'?q.pads:q.phase==='safe'?[q.exits[q.placed.k]]:[];
 for(const p of list){const c=q.phase==='start'?'#efdaa0':'#b6f1cc';ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fillStyle=c+'40';ctx.fill();ctx.strokeStyle=c;ctx.lineWidth=reduced?3:2;ctx.stroke();}
 if(q.placed){const p=q.placed;ctx.translate(p.x,p.y);ctx.strokeStyle=q.lock?'#ffe29c':'#d6bd8c';ctx.lineWidth=3;ctx.fillStyle='#a58d55';
  ctx.beginPath();ctx.moveTo(-12,19);ctx.lineTo(-9,-1);ctx.lineTo(-23,-9);ctx.lineTo(-11,-14);ctx.lineTo(0,-9);ctx.lineTo(11,-14);ctx.lineTo(23,-9);ctx.lineTo(9,-1);ctx.lineTo(12,19);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.arc(0,-16,7,0,Math.PI*2);ctx.fill();ctx.stroke();}
 ctx.restore();
}
function report(q){return Object.freeze({placed:q.placed,lock:q.lock,launched:q.launched,actualForward:q.maxAlong,rejectedActors:Object.freeze(q.ineligible.slice()),done:q.done,outcome:q.outcome});}
g.PetalStrawLure=Object.freeze({create,act,can,aim,launched,update,ignore,status,draw,report});
})(globalThis);
