(function(g){
'use strict';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function create(x,y){
 const at=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {phase:'observe',start:at(-224,138,44),exit:at(-224,-140,42),pads:[at(-106,151,39),at(158,-133,39)],subjects:[],samples:[],firstDamage:null,totalDamage:0,done:null,focus:null,focusStart:null,outcome:null};
}
function clearSight(p,target,rocks){
 const dx=target.x-p.x,dy=target.y-p.y,l=dx*dx+dy*dy;
 return !rocks.some(o=>{const t=((o.x-p.x)*dx+(o.y-p.y)*dy)/l;return t>0&&t<1&&Math.hypot(p.x+t*dx-o.x,p.y+t*dy-o.y)<o.r+3;});
}
function update(q,p,tick,actors,rocks){
 if(q.phase!=='observe')return;
 const i=q.samples.length,pad=q.pads[i],m=actors.find(e=>e.id===q.subjects[i]&&!e.dead);
 const see=m&&distance(p,pad)<=pad.r&&distance(m,p)<210&&clearSight(p,m,rocks);
 if(!see){q.focus=null;q.focusStart=null;return;}
 if(q.focus!==m.id){q.focus=m.id;q.focusStart=tick;return;}
 if(tick-q.focusStart<45)return;
 q.samples.push(Object.freeze({id:m.id,species:m.t,tick,duration:tick-q.focusStart,x:m.x,y:m.y}));
 q.focus=null;q.focusStart=null;
 if(q.samples.length===q.pads.length)q.phase='exit';
}
function hit(q,target,tick,amount,channel){
 if(q.done!==null||!Number.isFinite(amount)||amount<=0)return false;
 q.totalDamage+=amount;
 q.firstDamage??=Object.freeze({target,tick,amount,channel});
 return true;
}
function can(q,p){
 if(distance(p,q.exit)>q.exit.r||q.phase==='done')return null;
 return {id:'return',text:q.firstDamage?'撤出 · 已造成实伤':q.phase==='exit'?'带观察记录撤出':'撤出 · 记录未齐'};
}
function act(q,p,time){
 if(!can(q,p))return false;
 q.outcome=q.firstDamage?'combat-invalid':q.phase==='exit'?'neutral-passage':'incomplete-survey';q.phase='done';q.done=Math.round(time*60);return 'done';
}
function status(q,tick){
 return q.firstDamage?'已有 '+q.totalDamage.toFixed(1)+' 实伤 · 可撤出，但不算无战':q.phase==='exit'?'观察 2/2 · 去西北撤离环':'观察 '+q.samples.length+'/2 · '+(q.focusStart===null?'进入第 '+(q.samples.length+1)+' 观察环并保持通视':'稳住 '+Math.min(45,tick-q.focusStart)+'/45');
}
function draw(ctx,q,reduced){
 ctx.save();
 for(const [i,o] of [...q.pads,q.exit].entries()){
  ctx.beginPath();ctx.arc(o.x,o.y,o.r,0,Math.PI*2);ctx.fillStyle=i===2?'#9ae6bd32':'#a9e6f632';ctx.fill();ctx.lineWidth=reduced?3:2;
  ctx.strokeStyle=i===2?'#b5f2c6':i<q.samples.length?'#f4e3a3':'#b5efff';ctx.stroke();
  ctx.fillStyle='#f3fffa';ctx.font='bold 16px sans-serif';ctx.textAlign='center';ctx.fillText(i===2?'出口':String(i+1),o.x,o.y+5);
 }
 ctx.restore();
}
const report=q=>Object.freeze({samples:Object.freeze(q.samples.slice()),totalDamage:q.totalDamage,firstDamage:q.firstDamage,outcome:q.outcome,done:q.done});
g.PetalNeutralSurvey=Object.freeze({create,update,hit,can,act,status,draw,report});
})(globalThis);
