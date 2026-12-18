(function(g){
'use strict';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function create(x,y){
 const pt=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 const lane=(kind,dy)=>({kind,nodes:[pt(-157,dy,37),pt(-14,dy*1.17,35),pt(133,dy,35)]});
 return {phase:'mark',camp:pt(-276,6,42),sample:pt(252,6,42),lanes:[lane('north',-110),lane('south',124)],
  lane:null,marks:[],reads:[],crumbTick:null,endTick:null,result:null,blocked:0};
}
function can(q,p,alt){
 if(q.phase==='done')return null;
 if(!alt&&dist(p,q.camp)<=q.camp.r){
  if(q.phase==='mark')return {id:'abandon',label:'提前离洞 · 不提交发现'};
  if(q.phase==='return'&&q.reads.length===3)return {id:'exit',label:'完成逆向气味核对并实际出洞'};
  if(q.phase==='return')return {id:'camp-blocked',label:'气味线未核全 · 可重新沿线或结束试场'};
 }
 if(!alt&&q.phase==='mark'&&dist(p,q.sample)<=q.sample.r)return {id:q.marks.length===3?'collect':'sample-blocked',label:q.marks.length===3?'检查洞底痕迹 · 进入黑暗返程':'需先铺完三段气味'};
 if(!alt)return null;
 if(q.phase==='mark'){
  const k=q.marks.length;
  if(k>=3)return null;
  const choices=q.lane===null?q.lanes:[q.lanes.find(t=>t.kind===q.lane)];
  const path=choices.find(t=>dist(p,t.nodes[k])<=t.nodes[k].r);
  return path?{id:'mark',lane:path.kind,k,label:'布第 '+(k+1)+' 段气味'}:null;
 }
 const k=2-q.reads.length,at=q.marks[k];
 if(!at||dist(p,at)>at.r)return null;
 return {id:'trace',k,label:'核对自己的第 '+(k+1)+' 段气味'};
}
function act(q,p,tick,alt){
 const a=can(q,p,alt);if(!a)return null;
 if(a.id==='sample-blocked'||a.id==='camp-blocked'){q.blocked=Math.min(999,q.blocked+1);return a.id;}
 if(a.id==='mark'){
  q.lane=a.lane;q.marks.push(Object.freeze({x:p.x,y:p.y,r:38,tick,k:a.k}));return 'mark';
 }
 if(a.id==='trace'){q.reads.push(Object.freeze({k:a.k,x:p.x,y:p.y,tick}));return 'trace';}
 if(a.id==='collect'){q.crumbTick=tick;q.phase='return';return 'collect';}
 q.phase='done';q.endTick=tick;q.result=a.id;return a.id;
}
function status(q){
 if(q.phase==='mark')return '气味线 '+q.marks.length+'/3 · 选北侧或南侧，沿同一线铺到洞底';
 if(q.phase==='return')return '昏暗返程 · 自己的气味 '+q.reads.length+'/3 · 按 3→2→1 核对，最后出洞';
 return q.result==='exit'?'由自己的气味线返出':'已离洞，未确认气味线';
}
function draw(ctx,q,p,reduced){
 ctx.save();
 if(q.phase==='return'){
  if(reduced){ctx.fillStyle='#070a0d9c';const left=q.camp.x-220,right=left+970,top=q.camp.y-320,bottom=top+674;ctx.fillRect(left,top,right-left,Math.max(0,p.y-135-top));ctx.fillRect(left,p.y+135,right-left,Math.max(0,bottom-p.y-135));ctx.fillRect(left,p.y-135,Math.max(0,p.x-135-left),270);ctx.fillRect(p.x+135,p.y-135,Math.max(0,right-p.x-135),270);}
  else {const overlay=ctx.createRadialGradient(p.x,p.y,40,p.x,p.y,175);overlay.addColorStop(0,'#070a0d00');overlay.addColorStop(1,'#070a0db8');
  const minX=q.camp.x-220,minY=q.camp.y-320;
  ctx.fillStyle=overlay;ctx.fillRect(minX,minY,970,674);}
 }
 const dots=q.phase==='mark'?[...[...q.lanes].filter(v=>!q.lane||v.kind===q.lane).flatMap(v=>v.nodes.map((a,k)=>[a,'铺 '+(k+1),'#cdd4f6'])),[q.sample,'洞底','#ead9a5']]:
    q.marks.map((a,k)=>[a,'气味 '+(k+1),k===2-q.reads.length?'#d4f6b1':'#9db6a4']);
 dots.push([q.camp,'出口','#e4e8b7']);
 ctx.textAlign='center';ctx.font='bold 14px sans-serif';ctx.lineWidth=2;
 for(const [at,label,c] of dots){
  ctx.beginPath();ctx.arc(at.x,at.y,at.r,0,Math.PI*2);ctx.strokeStyle=c;ctx.stroke();
  ctx.fillStyle=c;ctx.fillText(label,at.x,at.y+5);
 }
 ctx.restore();
}
function report(q){return Object.freeze({lane:q.lane,crumbTick:q.crumbTick,endTick:q.endTick,result:q.result,blocked:q.blocked,
 marks:Object.freeze(q.marks.slice()),reads:Object.freeze(q.reads.slice())});}
g.PetalScentTrail=Object.freeze({create,can,act,status,draw,report});
})(globalThis);
