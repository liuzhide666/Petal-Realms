(function(g){
'use strict';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function create(cx,cy){
 return {phase:'acquire',x:cx,y:cy,start:{x:cx-185,y:cy+90},camp:{x:cx-166,y:cy+90,r:55},
  pads:[{x:cx+31,y:cy+43,r:55},{x:cx+47,y:cy-145,r:56}],target:{x:cx+230,y:cy-116,r:28},sample:null,
  kind:null,charges:0,found:false,finish:null,outcome:null,events:[]};
}
function scan(q,p,rocks,visible){
 if(!visible)return null;
 const d=dist(p,q.target);if(d<.1||d>(q.kind==='lens'?233:176))return null;
 const dx=q.target.x-p.x,dy=q.target.y-p.y,L=dx*dx+dy*dy;
 const blocked=rocks.some(o=>{const k=((o.x-p.x)*dx+(o.y-p.y)*dy)/L;return k>0&&k<1&&Math.hypot(p.x+dx*k-o.x,p.y+dy*k-o.y)<o.r+4;});
 return blocked?null:{x:q.target.x,y:q.target.y,d};
}
function can(q,p,k){
 if(q.phase==='acquire'&&dist(q.camp,p)<=q.camp.r)return k==='secondary'?{id:'lens',text:'借观测筒 · 2 次'}:{id:'flag',text:'借测向旗 · 3 次'};
 if(q.phase==='search'&&!q.found&&q.charges>0&&dist(q.camp,p)>q.camp.r+15)return k==='secondary'?null:{id:'scan',text:'以现场工具观测'};
 if((q.phase==='search'||q.phase==='return')&&dist(q.camp,p)<=q.camp.r)return k==='secondary'?null:{id:'finish',text:q.found?'返营核对实见':'止损返营 · 目标未发现'};
 return null;
}
function act(q,p,t,props,k){
 const a=can(q,p,k);if(!a)return false;const tick=Math.round(t*60);
 if(a.id==='finish'){q.phase='done';q.outcome=q.found?'verified':'no-target';q.finish=tick;q.events.push({type:'return',tick,outcome:q.outcome});return 'done';}
 if(a.id==='scan'){
  q.charges--;const seen=scan(q,p,props.rocks,props.visible);q.events.push({type:'scan',tick,x:p.x,y:p.y,left:q.charges,seen:!!seen});
  if(seen){q.found=true;q.sample={...seen,tick,kind:q.kind};q.phase='return';}
  return 'scan';
 }
 q.kind=a.id;q.charges=a.id==='lens'?2:3;q.phase='search';q.events.push({type:'borrow',tick,kind:q.kind,charges:q.charges});return 'borrow';
}
function status(q){return '无装备探索 · '+(q.phase==='acquire'?'选现场工具':q.found?'真实发现 · 回营核对':(q.charges?'尚未发现 · 剩 '+q.charges:'工具次数用完 · 只能回营'));}
function draw(ctx,q,reduced){
 ctx.save();
 ctx.lineWidth=2;ctx.strokeStyle='#f4deb2';ctx.beginPath();ctx.arc(q.camp.x,q.camp.y,q.camp.r,0,Math.PI*2);ctx.stroke();
 for(const a of q.pads){ctx.strokeStyle='#beead2';ctx.setLineDash([6,6]);ctx.beginPath();ctx.arc(a.x,a.y,a.r,0,Math.PI*2);ctx.stroke();}
 ctx.setLineDash([]);
 if(q.found){
  const a=q.target;ctx.strokeStyle='#ffe8af';ctx.beginPath();ctx.arc(a.x,a.y,a.r+(reduced?0:5),0,Math.PI*2);ctx.stroke();
 }
 ctx.restore();
}
function report(q){return Object.freeze({tool:q.kind,charges:q.charges,found:q.found,sample:q.sample&&Object.freeze({...q.sample}),finish:q.finish,outcome:q.outcome,events:Object.freeze(q.events.map(e=>Object.freeze({...e})))});}
g.PetalGearlessScout=Object.freeze({create,can,act,status,draw,report});
})(globalThis);
