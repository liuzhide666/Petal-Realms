(function(g){
'use strict';
const period=232;
const T=t=>Math.round(t*60);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function create(cx,cy,id){
 return {phase:'active',runId:id,originX:cx-270,lineX:cx+46,start:{x:cx+186,y:cy+6},anchors:[{x:cx+46,y:cy-73,r:43},{x:cx+46,y:cy+101,r:43}],installed:null,spent:false,blocked:null,lastSpawn:-1,passed:0,failed:0,trace:[]};
}
function mark(q,t){
 const age=t%period,s=Math.floor(t/period);
 return {age,cycle:s,lane:s%2,installed:q.installed};
}
function can(q,p){
 if(q.phase!=='active'||q.spent)return null;
 const index=q.anchors.findIndex(a=>dist(a,p)<=a.r);
 if(index<0||q.installed===index)return null;
 return {index,text:index===0?'把编环系在上方弹线':'把编环系在下方弹线'};
}
function act(q,p,t){
 const a=can(q,p);if(!a)return false;
 q.installed=a.index;q.trace.push({type:'ring-installed',lane:a.index,tick:T(t)});
 return 'ring';
}
function schedule(q,t){
 const x=mark(q,t);
 if(q.phase!=='active'||x.age!==70||x.cycle===q.lastSpawn)return [];
 q.lastSpawn=x.cycle;
 const lane=q.anchors[x.lane],other=q.anchors[1-x.lane];
 const build=(y,role)=>({x:q.originX,y,vx:420,vy:0,r:9,dmg:42,life:2.6,color:role==='marked'?'#e890b6':'#88d1db',source:role==='marked'?'穿线试场 · 目标实弹':'穿线试场 · 无关实弹',thread:{role,runId:q.runId,nonce:x.cycle+':'+role,lane:x.lane}});
 q.trace.push({type:'salvo',tick:t,cycle:x.cycle,lane:x.lane});
 return [build(lane.y,'nearby'),build(other.y,'other'),build(lane.y,'marked')].map((b,i)=>({...b,x:b.x-(i===2?39:0)}));
}
function cross(q,b,x0,y0,t){
 if(q.phase!=='active'||q.spent||!b.thread||b.thread.runId!==q.runId||!(x0<q.lineX&&b.x>=q.lineX))return false;
 const y=y0+(b.y-y0)*(q.lineX-x0)/(b.x-x0);
 const m=b.thread,a=q.anchors[q.installed];
 if(m.role!=='marked'){
  if(a&&Math.abs(y-a.y)<=a.r+b.r){q.passed++;q.trace.push({type:'unrelated-passed',tick:t,shot:m.nonce,lane:q.installed});}
  return false;
 }
 if(!a||Math.abs(y-a.y)>a.r+b.r||m.lane!==q.installed){q.failed++;q.trace.push({type:'marked-missed-ring',tick:t,shot:m.nonce,wanted:m.lane,chosen:q.installed});return false;}
 q.spent=true;q.blocked={tick:t,shot:m.nonce,lane:q.installed,x:q.lineX,y};q.trace.push({type:'real-intercept',...q.blocked});
 return true;
}
function seal(q,t){
 if(q.spent&&q.phase==='active'&&t-q.blocked.tick>=18){q.phase='done';q.done=t;return true;}
 return false;
}
function status(q,t){const m=mark(q,t);return '穿线拦截 · '+(m.lane===0?'上方':'下方')+'目标弹 · '+(q.installed===null?'未装编环':q.installed===0?'已装上环':'已装下环')+' · 无关实弹穿过 '+q.passed;}
function draw(ctx,q,t,reduced){
 const m=mark(q,t);
 ctx.save();
 for(const [i,a] of q.anchors.entries()){
  ctx.strokeStyle=i===m.lane?'#ffc6de':'#9ed5de';ctx.lineWidth=i===m.lane?3:2;
  ctx.setLineDash([]);
  ctx.fillStyle='#193d46';ctx.fillRect(q.originX-25,a.y-19,34,38);
  ctx.strokeRect(q.originX-25,a.y-19,34,38);
  ctx.fillStyle=i===m.lane?'#ffc6de':'#9ed5de';ctx.fillRect(q.originX+1,a.y-4,14,8);
  ctx.setLineDash(m.age<70?[8,8]:[]);
  ctx.beginPath();ctx.moveTo(q.originX,a.y);ctx.lineTo(a.x+220,a.y);ctx.stroke();
  ctx.setLineDash([]);
  if(i===q.installed){ctx.strokeStyle=q.spent?'#f1a4c8':'#e7e6ad';ctx.beginPath();ctx.arc(a.x,a.y,a.r,0,Math.PI*2);ctx.stroke();
   ctx.strokeStyle='#74bba8';if(!reduced){for(let n=0;n<7;n++){ctx.beginPath();ctx.arc(a.x,a.y,a.r-5,n*Math.PI*2/7,n*Math.PI*2/7+.62);ctx.stroke();}}}
 }
 ctx.restore();
}
function report(q){return Object.freeze({spent:q.spent,intercept:q.blocked,ignored:q.passed,missed:q.failed,done:q.done??null,events:Object.freeze(q.trace.map(e=>Object.freeze({...e})))});}
g.PetalThreadIntercept=Object.freeze({create,mark,can,act,schedule,cross,seal,status,draw,report});
})(globalThis);
