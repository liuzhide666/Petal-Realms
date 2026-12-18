(function(g){
'use strict';
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const round=n=>Math.round(n*100)/100;
function create(x,y,seed){
 const mark=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 const band=seed%12;
 return {phase:'field',start:mark(-274,139,44),exit:mark(-259,125,43),base:mark(222,-174,44),
  near:[{...mark(-117,-119,41),name:'北针',bias:round(.8+band*.03),phase:0},{...mark(133,112,41),name:'南针',bias:round(-1.2+band*.02),phase:19}],
  reference:null,samples:[],events:[],done:null,outcome:null};
}
function pointReading(id,tick,phase){return round((id===0?6:4.6)+Math.sin((tick+phase)*Math.PI/157)*.72);}
function can(q,p,choice){
 if(q.phase!=='field')return null;
 if(d(q.base,p)<=q.base.r&&!q.reference&&choice!=='raw')return {id:'reference',text:'读取远端标准尺'};
 for(const [i,m] of q.near.entries()){
  if(d(m,p)>m.r||q.samples.some(s=>s.id===i&&s.kind==='calibrated'))continue;
  if(choice==='raw')return q.samples.some(s=>s.id===i&&s.kind==='raw')?null:{id:'sample',i,mode:'raw',text:'保留未经校准的 '+m.name+' 原读数'};
  if(q.reference)return {id:'sample',i,mode:'calibrated',text:'用远端标准校正 '+m.name};
  return q.samples.some(s=>s.id===i)?null:{id:'sample',i,mode:'raw',text:'记录 '+m.name+' 原读数'};
 }
 if(d(q.exit,p)<=q.exit.r&&choice!=='raw'&&q.events.length)return {id:'return',text:q.samples.filter(s=>s.kind==='calibrated').length===2?'带回双站校准记录':'安全返营 · 仅有原读数或缺站'};
 return null;
}
function act(q,p,tick,choice){
 const c=can(q,p,choice);if(!c)return null;
 if(c.id==='reference'){
  q.reference=Object.freeze({tick,corrections:Object.freeze(q.near.map(m=>round(-m.bias)))});
  q.events.push(Object.freeze({step:'reference',tick}));return 'reference';
 }
 if(c.id==='return'){
  q.done=tick;q.outcome=q.samples.filter(s=>s.kind==='calibrated').length===2?'calibrated':'uncalibrated';q.phase='done';
  q.events.push(Object.freeze({step:'return',tick}));return 'done';
 }
 const m=q.near[c.i],base=pointReading(c.i,tick,m.phase),observed=round(base+m.bias),corrected=c.mode==='raw'?null:round(observed+q.reference.corrections[c.i]);
 const row=Object.freeze({id:c.i,tick,kind:c.mode,observed,corrected,referenceTick:c.mode==='raw'?null:q.reference.tick});
 q.samples.push(row);q.events.push(Object.freeze({step:'reading',...row}));return c.mode;
}
function status(q){
 const c=q.samples.filter(s=>s.kind==='calibrated').length;
 return (q.reference?'已拿远端基准':'缺远端基准 · 可先留原读数')+' · 校准 '+c+'/2 · 可随时返营';
}
function draw(ctx,q,reduced){
 ctx.save();
 const list=[{...q.base,mark:'标准尺',ink:'#f8d2a1'},{...q.exit,mark:'返营',ink:'#9bebc7'},...q.near.map((m,i)=>({...m,mark:m.name,ink:i?'#c9dcfb':'#9edcfa'}))];
 for(const m of list){ctx.beginPath();ctx.arc(m.x,m.y,m.r,0,Math.PI*2);ctx.fillStyle=m.ink+'32';ctx.fill();ctx.strokeStyle=m.ink;ctx.lineWidth=reduced?3:2;ctx.stroke();
  ctx.save();ctx.translate(m.x,m.y);ctx.beginPath();ctx.moveTo(-12,2);ctx.lineTo(-12,-12);ctx.lineTo(13,-7);ctx.lineTo(-12,-2);ctx.stroke();ctx.fillStyle=m.ink;ctx.font='bold 14px sans-serif';ctx.textAlign='center';ctx.fillText(m.mark,0,22);ctx.restore();}
 ctx.restore();
}
function report(q){return Object.freeze({outcome:q.outcome,done:q.done,reference:q.reference,readings:Object.freeze(q.samples.slice()),events:Object.freeze(q.events.slice())});}
g.PetalWeatherLink=Object.freeze({create,act,can,draw,status,report,pointReading});
})(globalThis);
