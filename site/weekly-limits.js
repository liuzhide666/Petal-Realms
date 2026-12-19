(function(g){
'use strict';
const DAYS=7*86400000,MONDAY=4*86400000;
function key(ms){if(!Number.isFinite(ms))return null;const n=Math.floor((ms-MONDAY)/DAYS),start=MONDAY+n*DAYS;let v=(n>>>0)^0x60f36a13;v=Math.imul(v^(v>>>16),0x45d9f3b)>>>0;const date=new Date(start);if(!Number.isFinite(date.getTime()))return null;return {week:date.toISOString().slice(0,10),seed:v||1};}
function create(kind,week,x,y){
 if(!['ward','ring'].includes(kind)||!week?.seed)return null;
 return {kind,week:week.week,seed:week.seed,x,y,r:kind==='ring'?416:null,shields:0,edgeTouches:0,edgeLatch:false,changes:[]};
}
function barrier(q,tick,commit){
 if(q.kind==='ward'&&q.shields>=1)return false;
 if(commit){q.shields++;q.changes.push(Object.freeze({kind:'barrier',tick}));}
 return true;
}
function restrict(q,p,tick){
 if(q.kind!=='ring')return false;
 const dx=p.x-q.x,dy=p.y-q.y,d=Math.hypot(dx,dy),r=q.r-Math.max(0,p.r||0);
 if(d<=r){if(d<r-3)q.edgeLatch=false;return false;}
 p.x=q.x+dx/d*r;p.y=q.y+dy/d*r;
 if(!q.edgeLatch){q.edgeLatch=true;q.edgeTouches++;if(q.changes.length<64)q.changes.push(Object.freeze({kind:'edge',tick}));}
 return true;
}
function label(q){
 return '同周 '+q.week+' · '+(q.kind==='ward'?'护盾许可 '+(1-q.shields)+'/1':'活动圈 '+q.r+' · 边界接触 '+q.edgeTouches);
}
function draw(ctx,q){
 if(q.kind!=='ring')return;
 ctx.save();ctx.beginPath();ctx.arc(q.x,q.y,q.r,0,Math.PI*2);ctx.setLineDash([7,8]);ctx.lineWidth=2.5;ctx.strokeStyle='#eee5a0';ctx.stroke();ctx.restore();
}
function report(q){return Object.freeze({kind:q.kind,week:q.week,seed:q.seed,r:q.r,shields:q.shields,edgeTouches:q.edgeTouches,changes:Object.freeze(q.changes.slice())});}
g.PetalWeeklyLimits=Object.freeze({key,create,barrier,restrict,label,draw,report});
})(globalThis);
