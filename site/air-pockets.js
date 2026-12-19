(function(g){
'use strict';
const near=(p,v)=>Math.hypot(p.x-v.x,p.y-v.y)<=v.r;
const MAX=234,START=114,REFILL=146;
function create(x,y,clockStart=0){
 const loc=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {phase:'ready',air:START,camp:loc(-280,45,41),sample:loc(207,0,42),pockets:[
  {...loc(-124,-6,38),id:'shell',name:'壳间气窝',remaining:true},
  {...loc(50,88,37),id:'reed',name:'海苇气窝',remaining:true},
  {...loc(139,-74,36),id:'arch',name:'石拱气窝',remaining:true}
 ],clock:clockStart,diveTick:null,sampleTick:null,endTick:null,events:[],result:null};
}
function update(q,tick){
 if(!Number.isSafeInteger(tick)||tick<=q.clock||q.phase==='done')return;
 const delta=tick-q.clock;
 if(q.phase!=='ready'){
  if(delta>=q.air){q.endTick=q.clock+q.air;q.air=0;q.phase='done';q.result='exhausted';}
  else q.air-=delta;
 }
 q.clock=tick;
}
function can(q,p){
 if(q.phase==='ready')return near(p,q.camp)?{id:'start',text:'潜入 · 开始消耗氧气'}:null;
 if(q.phase==='done')return null;
 if(near(p,q.camp))return {id:'surface',text:q.sampleTick===null?'从入水平台上岸 · 放弃样本':'从入水平台上岸 · 交回样本'};
 if(q.sampleTick===null&&near(p,q.sample))return {id:'sample',text:'拾取石下标本'};
 const a=q.pockets.find(v=>v.remaining&&near(p,v));
 return a&&q.air<MAX?{id:a.id,text:'吸取 '+a.name+' · 仅此一次'}:null;
}
function act(q,p,tick){
 update(q,tick);
 const a=can(q,p);if(!a)return null;
 if(a.id==='start'){q.phase='diving';q.diveTick=q.clock;return 'start';}
 if(a.id==='sample'){q.sampleTick=q.clock;return 'sample';}
 if(a.id==='surface'){q.phase='done';q.endTick=q.clock;q.result=q.sampleTick===null?'withdrawn':'sample';return 'surface';}
 const spot=q.pockets.find(o=>o.id===a.id), before=q.air;
 spot.remaining=false;q.air=Math.min(MAX,q.air+REFILL);
 q.events.push(Object.freeze({id:spot.id,tick:q.clock,before,after:q.air}));
 return 'air';
}
function status(q){
 if(q.phase==='ready')return '入水平台 · 可选近线或多站补气';
 if(q.phase==='done')return q.result==='exhausted'?'耗尽氧气 · 未能上岸':'上岸 · '+(q.result==='sample'?'已交回样本':'没有样本');
 const left=q.pockets.filter(x=>x.remaining).length;
 return '剩余空气 '+(q.air/60).toFixed(1)+' 秒 · '+left+' 个未用气窝 · '+(q.sampleTick===null?'从近线或远线前往石下':'已拿标本 · 保留足够空气上岸');
}
function draw(ctx,q,tick,reduced){
 ctx.save();ctx.lineWidth=2.5;ctx.textAlign='center';ctx.font='bold 14px sans-serif';
 for(const f of [{...q.camp,name:'上岸'},{...q.sample,name:'标本'},...q.pockets]){
  const used=f.remaining===false;ctx.strokeStyle=used?'#859ba9':'#a4ebdf';ctx.fillStyle=used?'#bac3cc':'#d5ffe7';
  ctx.setLineDash(used?[3,6]:[]);ctx.beginPath();ctx.arc(f.x,f.y,f.r,0,Math.PI*2);ctx.stroke();
  if(f.id&&!used&&!reduced){for(let i=0;i<3;i++){ctx.beginPath();ctx.arc(f.x-13+i*13,f.y-7-(tick+i*10)%24,3+i,0,Math.PI*2);ctx.stroke();}}
  ctx.fillText(f.name,f.x,f.y+14);
 }
 ctx.restore();
}
function report(q){
 return Object.freeze({result:q.result,diveTick:q.diveTick,sampleTick:q.sampleTick,endTick:q.endTick,remainingAir:q.air,pockets:Object.freeze(q.events.slice())});
}
g.PetalAirPockets=Object.freeze({create,update,can,act,status,draw,report,limits:Object.freeze({MAX,START,REFILL})});
})(globalThis);
