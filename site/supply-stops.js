(function(g){
'use strict';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function create(x,y){
 const mark=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {phase:'route',ix:0,stock:1,start:mark(-299,64,52),exit:mark(307,104,47),
  camps:[{...mark(-261,74,46),rate:.25},{...mark(-26,-64,46),rate:.37},{...mark(208,40,49),rate:.60}],
  storms:[{...mark(-137,14,90),wear:.19,tick:null},{...mark(110,-16,90),wear:.28,tick:null}],
  actions:[],damage:[],done:null,request:null};
}
function can(q,p,select){
 if(q.phase==='exit'&&dist(p,q.exit)<=q.exit.r)return select==='alternate'?null:{kind:'exit',text:'离营 · 查看各站支出'};
 const c=q.camps[q.ix];
 if(q.phase!=='route'||!c||dist(p,c)>c.r)return null;
 if(select==='alternate')return q.stock?{kind:'skip',text:q.ix===2?'不消耗补片 · 直接离营':'留补片给后面的营地'}:null;
 return q.stock?{kind:'use',text:'补第1槽 · 本局只一张 '+Math.round(c.rate*100)+'%'}:{kind:'skip',text:'查看本营 · 补片已用'};
}
function act(q,p,tick,select,repair){
 const a=can(q,p,select);if(!a)return null;
 if(a.kind==='exit'){q.phase='done';q.done=tick;return 'done';}
 const i=q.ix,c=q.camps[i],row={i,choice:a.kind,tick,remaining:q.stock,before:null,after:null};
 if(a.kind==='use'){
  const result=repair(c.rate);if(!result||!(result.after>result.before))return null;
  --q.stock;row.remaining=q.stock;row.before=result.before;row.after=result.after;
 }
 q.actions.push(Object.freeze(row));++q.ix;if(q.ix===3)q.phase='exit';
 return a.kind;
}
function update(q,p,tick,wear){
 if(q.phase==='done')return;
 for(const [i,r]of q.storms.entries()){
  if(r.tick!==null||dist(r,p)>r.r)continue;
  const result=wear(r.wear);
  r.tick=tick;
  if(result&&result.after<result.before)q.damage.push(Object.freeze({stage:i,tick,...result}));
 }
}
function status(q){
 if(q.phase==='route')return '补给站 '+(q.ix+1)+'/3 · '+(q.stock?'还有 1 张补片，可现在用或留后站':'补片已经用过，后站不补发');
 return '三站已核 · 前往出口，实际耐久见战报';
}
function draw(ctx,q,reduced){
 ctx.save();
 for(const [i,c] of [...q.camps,q.exit].entries()){
  const ink=i===3?'#9dedc6':i<q.ix?'#c9cb9a':i===q.ix?'#f3db96':'#bacfe0';
  ctx.beginPath();ctx.arc(c.x,c.y,c.r,0,Math.PI*2);ctx.fillStyle=ink+'30';ctx.fill();ctx.lineWidth=reduced?3:2;ctx.strokeStyle=ink;ctx.stroke();
  ctx.save();ctx.translate(c.x,c.y);ctx.fillStyle=ink;ctx.font='bold 15px sans-serif';ctx.textAlign='center';ctx.fillText(i===3?'出口':'营 '+(i+1),0,7);
  if(i<3){ctx.strokeRect(-17,-15,34,27);ctx.moveTo(-12,-19);ctx.restore();}else ctx.restore();
 }
 for(const c of q.storms){ctx.beginPath();ctx.arc(c.x,c.y,c.r,0,Math.PI*2);ctx.strokeStyle=c.tick===null?'#f6a76a':'#b4b4a5';ctx.lineWidth=2;ctx.setLineDash([8,7]);ctx.stroke();}
 ctx.restore();
}
function report(q){return Object.freeze({stock:q.stock,done:q.done,actions:Object.freeze(q.actions.slice()),damage:Object.freeze(q.damage.slice())});}
g.PetalSupplyStops=Object.freeze({create,can,act,update,status,draw,report});
})(globalThis);
