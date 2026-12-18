(function(g){
'use strict';
const period=269,start=82,stop=191;
function create(cx,cy){return {phase:'active',target:{x:cx+108,y:cy+31,r:34},launch:{x:cx,y:cy},slot:0,observed:null,used:null,switched:0,ordinary:0,actual:0,sideLoss:0,sideAt:-1,lastFailed:null,events:[],finish:null};}
function stage(t){const cycle=Math.floor(t/period),age=t%period;return {cycle,age,dir:cycle%2===0?-1:1,open:age>=start&&age<=stop};}
function side(q,p,t){
 const s=stage(t);const y=q.launch.y+s.dir*98;
 return {inside:Math.abs(p.y-y)<30+p.r&&p.x>q.launch.x-119&&p.x<q.target.x+104,fire:s.age===72,y,minX:q.launch.x-119,maxX:q.target.x+104};
}
function damaged(q,t,n){q.sideLoss+=n;q.sideAt=t;q.events.push({type:'side-hit',tick:t,amount:n});}
function clicked(q,t,dir){
 const s=stage(t);if(q.phase!=='active')return false;
 q.switched++;q.events.push({type:'reverse',tick:t,dir,cycle:s.cycle});
 if(s.age>=45&&s.age<=stop&&dir===s.dir){q.observed={tick:t,cycle:s.cycle,dir};return true;}
 q.observed=null;return false;
}
function contact(q,t,dir,slot,x,y,amount){
 if(amount<=0||q.phase!=='active'||q.used)return '';
 q.actual+=amount;const s=stage(t),weak=Math.hypot(x-q.target.x,y-q.target.y)<=q.target.r+16;
 if(q.observed?.cycle===s.cycle&&q.observed?.dir===dir&&s.open&&dir===s.dir&&slot===q.slot&&weak){
  q.used={tick:t,cycle:s.cycle,dir,slot:slot+1,amount,x,y};q.events.push({type:'side-counter',...q.used});return 'counter';
 }
 q.ordinary++;
 if(q.lastFailed!==t&&(s.open||q.events.length<3)){q.lastFailed=t;q.events.push({type:'ordinary',tick:t,slot:slot+1,dir,amount,reason:dir!==s.dir?'direction':slot!==q.slot?'slot':!weak?'location':!s.open?'timing':'not-switched'});}
 if(q.events.length>96)q.events.shift();
 return 'ordinary';
}
function finish(q,t){if(q.used&&q.finish===null){q.finish=t;q.phase='done';return true;}return false;}
function status(q,t,dir){const s=stage(t);return '换向反击 · 目标 '+(s.dir<0?'逆':'顺')+'时针，点亮第 1 槽'+(s.open?' · 反击窗口':' · 等侧招')+' · 当前 '+(dir<0?'逆':'顺')+'向 · 普通接触 '+q.ordinary;}
function draw(ctx,q,t,reduced){
 const s=stage(t),a=q.target;
 ctx.save();
 if(s.age>=45&&s.age<=85){
  const lane=side(q,{x:q.launch.x,y:q.launch.y,r:0},t);
  ctx.fillStyle=s.age===72?'#faad8c85':'#cf8f6939';ctx.strokeStyle='#ffd4aa';ctx.setLineDash([6,7]);
  ctx.beginPath();ctx.rect(lane.minX,lane.y-30,lane.maxX-lane.minX,60);ctx.fill();ctx.stroke();ctx.setLineDash([]);
 }
 ctx.strokeStyle=s.open?'#e5efaa':'#c4c9b4';ctx.lineWidth=3;ctx.setLineDash(s.open?[]:[7,7]);
 const z=s.dir<0?-1:1;
 ctx.beginPath();ctx.arc(a.x,a.y,a.r+13,-1.4*z,.8*z,z<0);ctx.stroke();ctx.setLineDash([]);
 const theta=.8*z,x=a.x+Math.cos(theta)*(a.r+13),y=a.y+Math.sin(theta)*(a.r+13);
 ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-13,y-5*z);ctx.lineTo(x+3,y-12*z);ctx.closePath();ctx.fillStyle=s.open?'#eef9bf':'#a9c1aa';ctx.fill();
 if(s.open&&!reduced){ctx.strokeStyle='#d1eeac88';ctx.beginPath();ctx.arc(a.x,a.y,a.r+(t%24)*.28,0,Math.PI*2);ctx.stroke();}
 ctx.restore();
}
function report(q){return Object.freeze({used:q.used&&Object.freeze({...q.used}),ordinary:q.ordinary,damage:q.actual,sideLoss:q.sideLoss,finish:q.finish,events:Object.freeze(q.events.map(e=>Object.freeze({...e})))});}
g.PetalOrbitRiposte=Object.freeze({create,stage,side,damaged,clicked,contact,finish,status,draw,report});
})(globalThis);
