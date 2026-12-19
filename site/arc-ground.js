(function(g){
'use strict';
const PERIOD=258,LOCK=62,RESOLVE=122;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function create(cx,cy){
 return {phase:'active',source:{x:cx-205,y:cy},launch:{x:cx+89,y:cy},ground:{x:cx+33,y:cy,r:56},
  targets:[{x:cx+122,y:cy+176},{x:cx+199,y:cy+149}],aim:null,attempt:-1,holdUntil:-1,blocked:0,realHits:0,playerHits:0,zero:0,
  events:[],emission:null,done:null,lastEnemy:null,lastPlayer:null,dual:0};
}
function event(q,e){q.events.push(e);if(q.events.length>110)q.events.shift();}
function intersect(a,b,o){
 const dx=b.x-a.x,dy=b.y-a.y,L=dx*dx+dy*dy;
 const s=L===0?0:Math.max(0,Math.min(1,((o.x-a.x)*dx+(o.y-a.y)*dy)/L));
 return Math.hypot(a.x+dx*s-o.x,a.y+dy*s-o.y)<=o.r+15;
}
function step(q,p,t,defending){
 const age=t%PERIOD,seq=Math.floor(t/PERIOD);
 if(age===LOCK){q.emission=null;q.aim={x:p.x,y:p.y};event(q,{type:'hostile-locked',tick:t,seq});}
 if(age!==RESOLVE||!q.aim||q.attempt===seq)return 'wait';
 q.attempt=seq;
 if(!intersect(q.source,q.aim,p)){q.zero++;event(q,{type:'enemy-zero',tick:t,seq});return 'miss';}
 if(defending&&dist(q.ground,p)<=q.ground.r){
  q.emission=q.ground;q.blocked++;q.holdUntil=t+78;q.lastEnemy=t;event(q,{type:'grounded',tick:t,seq,absorber:'slot'});
  if(q.lastPlayer===t)q.dual++;
  return 'ground';
 }
 return 'threat';
}
function enemy(q,t,amount,point){if(amount>0){q.emission=point?{x:point.x,y:point.y}:q.aim;q.realHits++;q.lastEnemy=t;event(q,{type:'actual-enemy-jump',tick:t,amount});if(q.lastPlayer===t)q.dual++;}
 else {q.zero++;event(q,{type:'enemy-zero',tick:t,reason:'native-rejected'});}}
function own(q,t,from,to,amount){
 if(t<q.holdUntil){event(q,{type:'own-stored',tick:t,from,to});return false;}
 if(amount<=0){q.zero++;event(q,{type:'own-zero',tick:t,from,to});return false;}
 if(q.lastEnemy===t&&q.lastPlayer!==t)q.dual++;
 q.lastPlayer=t;q.playerHits++;event(q,{type:'own-jump',tick:t,from,to,amount});return true;
}
function ready(q,t){if(q.phase==='active'&&q.playerHits>0&&((q.blocked>0&&q.lastPlayer>=q.holdUntil)||q.realHits>0)){
 q.phase='done';q.done=t;return true;
}return false;}
function status(q,t){return '电弧接地 · 敌弧 '+q.realHits+' 实命中 / '+q.blocked+' 接地 · 我方有效连锁 '+q.playerHits+(t<q.holdUntil?' · 自身连锁接地下压':'');}
function draw(ctx,q,t,reduced){
 const age=t%PERIOD,g=q.ground;
 ctx.save();
 ctx.fillStyle='#1a474cbb';ctx.strokeStyle=t<q.holdUntil?'#fff3a1':'#92e5cd';ctx.lineWidth=3;
 ctx.beginPath();ctx.arc(g.x,g.y,g.r,0,Math.PI*2);ctx.fill();ctx.stroke();
 ctx.beginPath();ctx.moveTo(g.x,g.y-20);ctx.lineTo(g.x,g.y+13);ctx.moveTo(g.x-14,g.y+13);ctx.lineTo(g.x+14,g.y+13);ctx.moveTo(g.x-9,g.y+19);ctx.lineTo(g.x+9,g.y+19);ctx.stroke();
 const shown=age<RESOLVE?q.aim:q.emission;
 if(shown&&age>=LOCK&&age<=RESOLVE+14){
  ctx.strokeStyle=age<RESOLVE?'#fdd594':'#fff0bb';ctx.lineWidth=age<RESOLVE?2:4;
  ctx.setLineDash(age<RESOLVE?[7,8]:[]);
  const a=q.source,b=shown;ctx.beginPath();ctx.moveTo(a.x,a.y);
  if(!reduced&&age>=RESOLVE){const e=(b.y-a.y)/7,f=(b.x-a.x)/7;for(let i=1;i<7;i++)ctx.lineTo(a.x+f*i,a.y+e*i+(i%2?7:-7));}
  ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);
 }
 ctx.restore();
}
function report(q){return Object.freeze({hits:q.realHits,blocks:q.blocked,own:q.playerHits,zero:q.zero,dual:q.dual,done:q.done,events:Object.freeze(q.events.map(e=>Object.freeze({...e})))});}
g.PetalArcGround=Object.freeze({create,intersect,step,enemy,own,ready,status,draw,report});
})(globalThis);
