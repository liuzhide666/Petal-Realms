(function(g){
'use strict';
const lengths={fake:59,lock:89,strike:139,counter:183,next:206};
const point=(a,axis,extent)=>({x:a.x+axis.x*extent,y:a.y+axis.y*extent});
const normal=(a,b)=>{const x=b.x-a.x,y=b.y-a.y,d=Math.hypot(x,y)||1;return {x:x/d,y:y/d};};
const sideOf=(p,a,axis)=>(p.x-a.x)*-axis.y+(p.y-a.y)*axis.x;
const inBeam=(p,o,axis)=>PetalIceShelf.segmentDistance(p,o,point(o,axis,282))<34+(p.r||0);
function create(cx,cy){
 return {origin:{x:cx,y:cy},phase:'feint',start:0,fakeAxis:{x:1,y:0},axis:null,read:false,dash:null,evaded:false,failedReads:0,realHits:0,inFake:false,fakeCrossed:false,boss:0,result:null,trace:[]};
}
function mark(q,direction,p,tick){
 if(q.phase!=='real'||!q.read||!q.axis||q.dash!==null)return false;
 const cross=Math.abs(direction.x*q.axis.y-direction.y*q.axis.x);
 if(cross<.55)return false;
 q.dash={x:p.x,y:p.y,tick};q.trace.push({type:'side-dash',tick,cross});return true;
}
function step(q,p,tick){
 if(q.result!==null)return {threat:false};
 const age=tick-q.start,hit={threat:false};
 if(q.phase==='feint'){
  const now=inBeam(p,q.origin,q.fakeAxis);
  if(now&&!q.inFake){q.fakeCrossed=true;q.trace.push({type:'walked-fake',tick});}
  q.inFake=now;
 }
 if(q.phase==='feint'&&age>=lengths.fake){
  q.read=q.fakeCrossed&&q.inFake;q.phase='quiet';
  q.trace.push({type:'feint',tick,stayed:q.read,damage:0});
 }
 if(q.phase==='quiet'&&age>=lengths.lock){
  q.axis=normal(q.origin,p);q.phase='real';q.trace.push({type:'true-lock',tick});
 }
 if(q.phase==='real'&&age>=lengths.strike){
  hit.threat=inBeam(p,q.origin,q.axis);
  const lateral=q.dash?Math.abs(sideOf(p,q.origin,q.axis)-sideOf(q.dash,q.origin,q.axis)):0;
  q.evaded=q.read&&q.dash!==null&&!hit.threat&&lateral>=56;
  q.trace.push({type:'true-sweep',tick,inReach:hit.threat,read:q.read,evaded:q.evaded,lateral});
  q.phase='recover';
 }
 if(q.phase==='recover'&&age>=lengths.next){
  if(q.result===null)q.failedReads++;
  q.start=tick;q.phase='feint';q.read=false;q.dash=null;q.evaded=false;q.fakeAxis=normal(q.origin,p);q.fakeCrossed=false;q.inFake=inBeam(p,q.origin,q.fakeAxis);
 }
 return hit;
}
function accepted(q,p,tick,amount){
 if(q.phase!=='recover'||q.result!==null||!q.evaded||tick-q.start>lengths.counter||amount<=0||Math.hypot(p.x-q.origin.x,p.y-q.origin.y)<105)return false;
 q.result={tick,amount};q.trace.push({type:'retort',tick,amount});return true;
}
function noteHit(q,tick,amount){if(amount>0){q.realHits++;q.trace.push({type:'real-player-damage',tick,amount});}}
function status(q,tick){
 if(q.result)return '识破虚招并完成实招后的有效反击';
 if(q.phase==='feint')return '断线虚蓄 · 读完，不浪费闪避';
 if(q.phase==='quiet')return '虚招未出伤 · 再等实线锁向';
 if(q.phase==='real')return '危险实线 · 横向短闪';
 if(q.phase==='recover')return q.evaded?(tick-q.start<=lengths.counter?'已侧闪 · 立即从外圈反击':'反击窗已过 · 等重整'):'本次没有正确侧闪 · 可重整';
 return '换手读招';
}
function field(ctx,q,motion){
 const a=q.origin,axis=q.phase==='real'?q.axis:q.phase==='feint'?q.fakeAxis:null;
 if(!axis)return;
 const b=point(a,axis,282),real=q.phase==='real',nx=-axis.y*34,ny=axis.x*34;
 ctx.save();ctx.strokeStyle=real?'#ffe1c2':'#9abfcf';ctx.fillStyle=real?'#ffae8449':'#75b8d11a';ctx.lineWidth=motion?2:3;ctx.setLineDash(real?[]:[8,7]);
 ctx.beginPath();ctx.moveTo(a.x+nx,a.y+ny);ctx.lineTo(b.x+nx,b.y+ny);ctx.lineTo(b.x-nx,b.y-ny);ctx.lineTo(a.x-nx,a.y-ny);ctx.closePath();ctx.fill();ctx.stroke();ctx.setLineDash([]);
 ctx.fillStyle='#fff1bd';ctx.font='600 15px system-ui';ctx.fillText(real?'实招 · 有伤':'虚招 · 无实际攻击',b.x-56,b.y-35);ctx.restore();
}
function report(q){return Object.freeze({result:q.result?Object.freeze({...q.result}):null,failedReads:q.failedReads,realHits:q.realHits,trace:Object.freeze(q.trace.slice(-80).map(o=>Object.freeze({...o})))});}
g.PetalFeintReversal=Object.freeze({create,mark,step,accepted,noteHit,status,field,report,lengths});
})(globalThis);
