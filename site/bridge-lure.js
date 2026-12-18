(function(g){
'use strict';
const near=(p,a)=>Math.hypot(p.x-a.x,p.y-a.y)<=a.r;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function create(x,y){
 const pt=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {camp:pt(-250,5,43),pen:pt(-164,-70,40),lureSpot:pt(-120,68,44),gate:pt(26,0,45),far:pt(160,2,45),hostile:pt(-132,141,21),
  animal:pt(-166,-70,13),issued:false,bond:false,tossed:false,crossed:null,playerCrossed:null,done:null,events:[]};
}
function can(q,p,alt){
 if(q.done)return null;
 if(alt&&near(p,q.camp))return {id:'leave',text:'留在本岸安全退出'};
 if(alt)return null;
 if(!q.issued&&near(p,q.lureSpot))return {id:'take',text:'领取临时引兽种籽'};
 if(q.issued&&!q.bond&&near(p,q.pen)&&near(p,{...q.animal,r:54}))return {id:'tame',text:'用种籽吸引栅中的小兽'};
 if(q.bond&&!q.tossed&&Math.abs(p.x-q.gate.x)<=38&&Math.abs(p.y-q.gate.y)<=28&&near(q.animal,{...q.gate,r:87}))return {id:'toss',text:'把最后一粒种籽抛向洞外'};
 if(q.playerCrossed&&near(p,q.far))return {id:'complete',text:'在外门验收引兽过洞'};
 return null;
}
function act(q,p,t,alt){
 const a=can(q,p,alt);if(!a)return null;
 if(a.id==='take')q.issued=true;else if(a.id==='tame')q.bond=true;else if(a.id==='toss')q.tossed=true;else q.done=a.id;
 q.events.push(Object.freeze({id:a.id,t}));return a.id;
}
function update(q,p,dt,t){
 if(!q.bond||q.done)return false;
 const a=q.animal,dest=q.tossed?q.far:p,dx=dest.x-a.x,dy=dest.y-a.y,d=Math.hypot(dx,dy);
 if(d>245||d<24)return false;
 const step=Math.min(d-24,105*dt),nx=a.x+dx/d*step,ny=a.y+dy/d*step;
 if(nx+a.r>=q.gate.x&&a.x-a.r<=q.gate.x&&!q.crossed&&Math.abs(ny-q.gate.y)>q.gate.r-a.r){a.x=Math.min(a.x,q.gate.x-a.r);a.y=ny;return false;}
 a.x=nx;a.y=ny;
 if(!q.crossed&&a.x-a.r>q.gate.x&&Math.abs(a.y-q.gate.y)<=q.gate.r-a.r){q.crossed=Object.freeze({t,x:a.x,y:a.y});q.events.push(Object.freeze({id:'animal-cross',t}));return true;}
 return false;
}
function limit(q,p,x,y,t){
 if(p.x<q.gate.x&&x>=q.gate.x){
  if(!q.crossed||Math.abs(y-q.gate.y)>q.gate.r-12)return {x:q.gate.x-0.01,y};
  if(!q.playerCrossed){q.playerCrossed=Object.freeze({t,x,y});q.events.push(Object.freeze({id:'player-cross',t}));}
 }
 if(x>=q.gate.x&&p.x>=q.gate.x)y=clamp(y,q.gate.y-85,q.gate.y+85);
 return {x,y};
}
function report(q){return Object.freeze({animalCross:q.crossed,playerCross:q.playerCrossed,result:q.done,events:Object.freeze(q.events.slice())});}
g.PetalBridgeLure=Object.freeze({create,can,act,update,limit,report});
})(globalThis);
