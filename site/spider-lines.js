(function(g){
'use strict';
const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
function create(cx,cy){
 return {cx,cy,phase:'approach',height:'floor',baited:false,cutTick:null,fallAt:null,landing:null,
  ramps:[{x:cx-300,y:cy-205,r:64},{x:cx+300,y:cy-205,r:64}],
  span:{x0:cx-306,x1:cx+306,y0:cy-253,y1:cy-156},
  bait:{x:cx-182,y:cy+108,r:61},lower:{x:cx+245,y:cy+100,r:65},
  retreat:{x:cx-320,y:cy+215,r:61},events:[],surface:null,trap:null,harvested:false};
}
function can(q,p){
 if(q.phase==='done')return null;
 if(q.phase==='return'&&q.height==='floor'&&distance(p,q.retreat)<=q.retreat.r)return {id:'return',text:'带回蛛丝勘标'};
 if(q.phase!=='return'&&q.height==='floor'&&distance(p,q.bait)<=q.bait.r&&q.cutTick===null&&!q.baited)return {id:'bait',text:'轻敲引导蛛群向南'};
 if(q.height==='floor'&&distance(p,q.ramps[0])<=q.ramps[0].r)return {id:'up',text:'上西侧蛛架'};
 if(q.height==='upper'&&distance(p,q.ramps[0])<=q.ramps[0].r)return {id:'down-west',text:'从西侧降回地面'};
 if(q.height==='upper'&&distance(p,q.ramps[1])<=q.ramps[1].r)return {id:'down-east',text:'经东侧垂梯取高架标'};
 if(q.phase!=='return'&&q.height==='floor'&&q.landing&&q.baited&&distance(p,q.lower)<=q.lower.r)return {id:'lower',text:'走地面近道取蛛丝标'};
 return null;
}
function act(q,p,time){
 const step=can(q,p);if(!step)return false;
 const tick=Math.round(time*60);
 if(step.id==='bait')q.baited=true;
 if(step.id==='up'){q.height='upper';q.events.push({type:'level',tick,height:'upper'});}
 if(step.id==='down-east'||step.id==='down-west'){
  q.height='floor';
  q.events.push({type:'level',tick,height:'floor'});
  if(step.id==='down-east'&&!q.surface){
   q.surface='upper';q.phase='return';q.harvested=true;
  }
 }
 if(step.id==='lower'){q.surface='floor';q.phase='return';q.harvested=true;}
 if(step.id==='return')q.phase='done';
 q.events.push({type:step.id,tick,x:p.x,y:p.y});return step.id;
}
function cut(q,tick){
 if(q.cutTick!==null||q.height!=='floor')return false;
 q.cutTick=tick;q.fallAt=tick+32;
 q.pending={x:q.cx+(q.baited?-80:88),y:q.cy+(q.baited?167:54)};
 q.events.push({type:'cut',tick,aim:q.baited?'baited':'early'});
 return true;
}
function update(q,time){
 const tick=Math.round(time*60);
 if(q.cutTick===null||q.landing!==null||tick<q.fallAt)return null;
 q.landing={...q.pending};q.events.push({type:'land',tick,x:q.landing.x,y:q.landing.y});
 if(!q.baited)q.trap={x:q.landing.x+68,y:q.landing.y+36,r:59};
 return q.landing;
}
function keepOnSpan(q,p){
 if(q.height!=='upper')return;
 const s=q.span;p.x=Math.max(s.x0,Math.min(p.x,s.x1));p.y=Math.max(s.y0,Math.min(p.y,s.y1));
}
function status(q){
 if(q.phase==='done')return '蛛丝勘标实际带回';
 if(q.phase==='return')return '取得'+(q.surface==='upper'?'高架':'地面')+'勘标 · 走回西南岸';
 if(q.height==='upper')return '高架层 · 沿蛛架走到东侧垂梯';
 if(q.cutTick!==null&&!q.landing)return '蛛索断裂 · 看落点剪影';
 if(q.trap)return '提前剪索，湿蛛网占住直道 · 从西侧上层恢复';
 if(q.landing)return '已诱导落到南侧 · 地面近路可走';
 return q.baited?'可在地面攻击蛛索，使蛛群落向诱饵':'先引到侧面再割索，或从西侧爬高架';
}
function draw(ctx,q){
 function mark(p,col,dash){ctx.strokeStyle=col;ctx.lineWidth=2;ctx.setLineDash(dash);ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);}
 const s=q.span;
 ctx.save();ctx.fillStyle='#193b3b78';ctx.strokeStyle='#badeae';ctx.lineWidth=3;
 ctx.fillRect(s.x0,s.y0,s.x1-s.x0,s.y1-s.y0);ctx.strokeRect(s.x0,s.y0,s.x1-s.x0,s.y1-s.y0);
 if(q.cutTick===null){
  ctx.strokeStyle='#e7e6d9';ctx.lineWidth=3;
  for(let i=-1;i<=1;i++){
   ctx.beginPath();ctx.moveTo(q.cx-85+i*4,q.cy-126);ctx.quadraticCurveTo(q.cx-48+i*4,q.cy-27,q.cx-12+i*3,q.cy-6);ctx.quadraticCurveTo(q.cx+48+i*4,q.cy-44,q.cx+102+i*4,q.cy-83);ctx.stroke();
  }
 }
 ctx.strokeStyle='#72ad9e';ctx.lineWidth=2;ctx.beginPath();for(let x=s.x0+23;x<s.x1-12;x+=40){ctx.moveTo(x,s.y0+2);ctx.lineTo(x-7,s.y1-2);}ctx.stroke();
 for(const r of q.ramps)mark(r,'#f2df9c',[5,5]);
 if(!q.baited&&q.cutTick===null)mark(q.bait,'#d2f6ad',[4,4]);
 if(q.landing&&q.baited&&!q.harvested)mark(q.lower,'#eee1a2',[3,6]);
 if(q.phase==='return')mark(q.retreat,'#b9e7bc',[3,6]);
 if(q.pending&&!q.landing)mark({...q.pending,r:63},'#ffc9a9',[7,5]);
 if(q.trap)mark(q.trap,'#e5aab7',[3,6]);
 ctx.restore();
}
function wrap(q){return Object.freeze({phase:q.phase,surface:q.surface,height:q.height,baited:q.baited,cutTick:q.cutTick,fallAt:q.fallAt,landing:q.landing?Object.freeze({...q.landing}):null,stuck:!!q.trap,events:Object.freeze(q.events.map(e=>Object.freeze({...e})))});}
g.PetalSpiderLines=Object.freeze({create,can,act,cut,update,keepOnSpan,status,draw,wrap});
})(globalThis);
