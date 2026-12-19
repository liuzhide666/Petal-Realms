(function(g){
'use strict';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const surge=104;
function create(cx,cy){
 return {phase:'tasks',first:null,lastAction:null,rescued:false,sealed:false,route:null,crossed:null,followerCrossed:null,
  shelter:{x:cx-214,y:cy-89,r:61},seal:{x:cx+228,y:cy-89,r:61},
  crossings:{lee:{x:cx-119,y:cy+126,half:59},dry:{x:cx+156,y:cy+126,half:59}},
  camp:{x:cx,y:cy+263,r:62},follower:null,tailDamage:0,lastPlayerPulse:-1,lastFollowerPulse:-1,lastP:null,trace:[],end:null};
}
function gate(q){return q.route?q.crossings[q.route]:null;}
function can(q,p){
 if(q.phase==='tasks'){
  if(!q.rescued&&dist(q.shelter,p)<=q.shelter.r)return {what:'rescue',text:'协助滞留调查员起身'};
  if(!q.sealed&&dist(q.seal,p)<=q.seal.r&&(!q.rescued||dist(q.follower,p)<=161))return {what:'seal',text:'真实锁上反潮闸'};
 }
 if(q.phase==='return'&&q.crossed!==null&&q.followerCrossed!==null&&dist(q.camp,p)<=q.camp.r&&dist(q.follower,q.camp)<=91)return {what:'return',text:'核实调查员一起安全返回'};
 return null;
}
function act(q,p,t){
 const action=can(q,p);if(!action)return false;
 const tick=Math.round(t*60);const id=action.what;
 if(id==='return'){q.end=tick;q.trace.push({type:'returned',tick,route:q.route});q.phase='done';return 'returned';}
 if(!q.first)q.first=id;q.lastAction=id;
 if(id==='rescue'){q.rescued=true;q.follower={x:q.shelter.x,y:q.shelter.y,r:17,hp:100};}
 else q.sealed=true;
 q.trace.push({type:id,tick});
 if(q.sealed&&q.rescued){
  q.route=q.first==='rescue'?'lee':'dry';q.phase='return';q.lastP={x:p.x,y:p.y};
  q.trace.push({type:'route',route:q.route,tick});
 }
 return id;
}
function wave(q,tick){
 if(q.sealed)return null;
 const k=Math.floor(tick/surge),age=tick%surge;
 return {k,age,active:age>=79&&age<91,y:q.seal.y+38,half:42,minX:q.shelter.x-199,maxX:q.seal.x+199};
}
function move(q,p,dt,slide){
 const f=q.follower;if(!f)return;
 const dx=p.x-f.x,dy=p.y-f.y,d=Math.hypot(dx,dy);
 if(d<37)return;
 const length=Math.min(d-32,dt*(q.sealed?233:201));
 if(length>0)slide(f,dx/d*length,dy/d*length);
}
function state(q,p,time,dt,slide){
 if(q.phase==='done'||q.phase==='failed')return 0;
 const tick=Math.round(time*60);
 const before=q.follower?{x:q.follower.x,y:q.follower.y}:null;
 move(q,p,dt,slide);
 if(q.phase==='return'&&before&&q.followerCrossed===null){
  const g=gate(q),f=q.follower,dy=f.y-before.y;
  if(dy>0&&before.y<=g.y&&f.y>g.y){
   const x=before.x+(g.y-before.y)/dy*(f.x-before.x);
   if(Math.abs(x-g.x)<=g.half){q.followerCrossed=tick;q.trace.push({type:'follower-cross',tick,route:q.route,x});}
  }
 }
 if(q.phase==='return'&&q.crossed===null&&q.lastP){
  const g=gate(q),a=q.lastP,dy=p.y-a.y;
  if(dy>0&&a.y<=g.y&&p.y>g.y){
   const x=a.x+(g.y-a.y)/dy*(p.x-a.x);
   if(Math.abs(x-g.x)<=g.half){q.crossed=tick;q.trace.push({type:'cross',tick,route:q.route,x});}
  }
  q.lastP={x:p.x,y:p.y};
 }
 const w=wave(q,tick);
 if(!w?.active)return 0;
 const covers=o=>o.x+o.r>w.minX&&o.x-o.r<w.maxX&&Math.abs(o.y-w.y)<w.half+o.r;
 const threat=q.lastPlayerPulse!==w.k&&covers(p);
 const tail=!!q.follower&&q.lastFollowerPulse!==w.k&&covers(q.follower);
 if(threat)q.lastPlayerPulse=w.k;
 if(tail){
  q.lastFollowerPulse=w.k;
  q.tailDamage+=18;q.follower.hp=Math.max(0,q.follower.hp-18);q.trace.push({type:'follower-wave',tick,amount:18});
  if(!q.follower.hp)q.phase='failed';
 }
 return threat?1:0;
}
function status(q){
 if(q.phase==='done')return '真实封浪、救人并归来';
 if(q.phase==='failed')return '反潮伤及调查员，未安全撤出';
 if(q.phase==='return')return (q.route==='lee'?'走西侧堤背':'走东侧退水浅台')+(q.crossed===null?' · 从北向南穿标线':' · 等调查员到营地再确认');
 return '返身封浪 · '+(q.rescued?'已接上调查员，带到闸前':'可先救人')+' / '+(q.sealed?'反潮已封':'可先封闸');
}
function draw(ctx,q,tick,reduced){
 function mark(p,r,col){ctx.strokeStyle=col;ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.stroke();}
 ctx.save();
 const w=wave(q,tick);
 if(w){
  ctx.fillStyle=w.active?'#37c1e270':'#74e9f025';ctx.strokeStyle=w.active?'#c5f7ff':'#9ccada';ctx.lineWidth=reduced?2:3;ctx.setLineDash(w.active?[]:[7,7]);
  ctx.beginPath();ctx.rect(w.minX,w.y-w.half,w.maxX-w.minX,w.half*2);ctx.fill();ctx.stroke();ctx.setLineDash([]);
 }
 if(!q.rescued)mark(q.shelter,q.shelter.r,'#fcde99');
 if(!q.sealed)mark(q.seal,q.seal.r,'#b8f2da');
 if(q.follower){const f=q.follower;ctx.fillStyle='#204b4a';ctx.strokeStyle='#f0ebae';ctx.beginPath();ctx.ellipse(f.x,f.y,16,20,0,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle='#e8efc0';ctx.fillRect(f.x-14,f.y-30,28*f.hp/100,3);}
 const g=gate(q);
 if(g){ctx.strokeStyle='#dcf5a6';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(g.x-g.half,g.y);ctx.lineTo(g.x+g.half,g.y);ctx.stroke();}
 mark(q.camp,q.camp.r,'#dccfa9');ctx.restore();
}
function report(q){return Object.freeze({phase:q.phase,first:q.first,route:q.route,crossed:q.crossed,followerCrossed:q.followerCrossed,end:q.end,tailDamage:q.tailDamage,followerHP:q.follower?.hp??null,trace:Object.freeze(q.trace.map(e=>Object.freeze({...e})))});}
g.PetalCounterTide=Object.freeze({create,gate,can,act,wave,state,status,draw,report});
})(globalThis);
