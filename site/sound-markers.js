(function(g){
'use strict';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const arrows=['东','东南','南','西南','西','西北','北','东北'];
function create(x,y){
 const at=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {phase:'search',camp:at(0,133,48),guesses:[at(-163,-39,40),at(152,-100,45),at(-79,-163,40)],
  answer:1,beacons:[],accepted:null,done:null,channel:'silent',shortcuts:0,misses:0,lastQuery:null};
}
function clues(q,p){
 const target=q.guesses[q.answer],d=dist(target,p),angle=Math.atan2(target.y-p.y,target.x-p.x);
 const octant=(Math.round(angle*4/Math.PI)+8)%8,direction=d<=55?'脚边':arrows[octant];
 const range=d<=80?'近':d<=202?'中':'远';return {direction,range,d,pulses:d<=55?9:octant+1,octave:range==='近'?2:range==='中'?1:0};
}
function mode(q,a){q.channel=a?'sound':'silent';return q.channel;}
function can(q,p,tick,alternate){
 if(q.phase==='done')return null;
 if(alternate&&q.phase==='search'){
  if(q.lastQuery!==null&&tick<q.lastQuery+54)return null;
  return {id:'query',text:'读取方向 · 文字和声音不互相依赖'};
 }
 if(!alternate&&q.phase==='search'){
  if(dist(p,q.camp)<=q.camp.r)return {id:'mode',text:q.channel==='sound'?'切回只读文字':'添加方向音码'};
  const at=q.guesses.findIndex(g=>dist(g,p)<=g.r);if(at!==-1)return {id:'touch',at,text:'检查这里的掩蔽路标'};
 }
 if(!alternate&&q.phase==='return'&&dist(p,q.camp)<=q.camp.r)return {id:'home',text:'实际回到营地确认路标'};
 return null;
}
function act(q,p,tick,alternate,beep){
 const a=can(q,p,tick,alternate);if(!a)return null;
 if(a.id==='mode'){mode(q,q.channel!=='sound');return 'mode';}
 if(a.id==='query'){
  const r=clues(q,p);q.lastQuery=tick;
  const audio=q.channel==='sound'&&!!beep?.(r.pulses,r.octave);
  q.beacons.push(Object.freeze({tick,x:p.x,y:p.y,channel:q.channel,audio,direction:r.direction,range:r.range,pulses:r.pulses}));if(q.beacons.length>24)q.beacons.shift();return 'query';
 }
 if(a.id==='touch'){
  if(a.at!==q.answer){q.misses++;return 'miss';}
  if(!q.beacons.length){q.shortcuts++;return 'unverified';}
  q.accepted=tick;q.phase='return';return 'found';
 }
 q.phase='done';q.done=tick;return 'done';
}
function status(q){
 if(q.phase==='search'){const b=q.beacons.at(-1);return b?'本次方向：'+b.direction+' · 距离 '+b.range+' · 移动后可重新读方向':'掩蔽路标 · 先读取方向，可全程静音';}
 return q.phase==='return'?'固定路标已确认 · 实际走回营地':'回营已核验';
}
function draw(ctx,q){
 ctx.save();
 const marks=q.phase==='search'?q.guesses:[q.camp];
 for(const m of marks){
  ctx.beginPath();ctx.arc(m.x,m.y,m.r,0,Math.PI*2);ctx.fillStyle='#23421f78';ctx.fill();ctx.strokeStyle='#f2ead1';ctx.setLineDash(q.phase==='search'?[2,5]:[]);ctx.lineWidth=2;ctx.stroke();ctx.setLineDash([]);
  ctx.fillStyle='#f7f0dd';ctx.font='bold 15px sans-serif';ctx.textAlign='center';ctx.fillText(q.phase==='search'?'？':'营',m.x,m.y+5);
 }
 ctx.restore();
}
function report(q){return Object.freeze({accepted:q.accepted,done:q.done,misses:q.misses,shortcuts:q.shortcuts,beacons:Object.freeze(q.beacons.slice())});}
g.PetalSoundMarkers=Object.freeze({create,clues,mode,can,act,status,draw,report});
})(globalThis);
