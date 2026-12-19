(function(g){
'use strict';
const near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<=b.r;
function create(x,y){
 const at=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {phase:'route',camp:at(0,148,45),starts:[at(-143,25,39),at(143,25,39)],targets:[at(-143,-108,43),at(143,-108,43)],
 bridge:at(0,-111,49),gate:at(0,-202,45),seen:[false,false],left:{dash:2,pull:2},charges:[],moves:[],steps:0,flag:null,done:null,outcome:null};
}
function canDash(q,p){
 if(q.phase!=='route'||q.left.dash<1)return null;
 const lane=q.starts.findIndex((a,i)=>!q.seen[i]&&near(p,a));
 return lane===-1?null:lane;
}
function dash(q,p,tick,lane){
 if(canDash(q,p)!==lane||lane===null)return false;
 q.left.dash--;q.steps++;q.flag={lane,tick};q.charges.push(Object.freeze({type:'dash',tick,lane,before:q.left.dash+1,after:q.left.dash}));return true;
}
function sample(q,p,tick,actuallyDashing){
 const f=q.flag;if(!f)return false;
 if(!actuallyDashing||tick-f.tick>12){q.flag=null;return false;}
 if(q.seen[f.lane]||!near(p,q.targets[f.lane]))return false;
 q.seen[f.lane]=true;q.moves.push(Object.freeze({type:'arrive',lane:f.lane,tick,x:p.x,y:p.y}));q.flag=null;return true;
}
function can(q,p,tick,alternate){
 if(q.phase==='done')return null;
 if(alternate&&near(p,q.camp))return {id:'exit',text:'安全止损 · 本局不记最短解'};
 if(alternate)return null;
 if(q.phase==='route'&&q.seen.some(Boolean)&&near(p,q.bridge)&&q.left.pull>0)return {id:'pull',text:'拉闸一次 · 开通终点'};
 if(q.phase==='gate'&&near(p,q.gate))return {id:'finish',text:'走进终点 · 结算实际动作'};
 return null;
}
function act(q,p,tick,alternate){
 const action=can(q,p,tick,alternate);if(!action)return null;
 if(action.id==='pull'){
  q.left.pull--;q.steps++;q.phase='gate';
  q.charges.push(Object.freeze({type:'pull',tick,before:q.left.pull+1,after:q.left.pull}));return 'pull';
 }
 q.phase='done';q.done=tick;q.outcome=action.id==='exit'?'withdrawn':q.steps===2?'optimal':'completed';return 'done';
}
function status(q){
 return '预算：闪避 '+q.left.dash+'/2、拉绳 '+q.left.pull+'/2 · 实际动作 '+q.steps+' · '+(q.phase==='route'?(q.seen.some(Boolean)?'去北桥拉闸，或再试另一线':'在起步圈向对应终点冲刺'):'走到打开的出口');
}
function draw(ctx,q){
 ctx.save();
 for(const [s,text,color] of [[q.camp,'营','#bdc8ad'],[q.starts[0],'↑','#bcdaee'],[q.starts[1],'↑','#bcdaee'],[q.targets[0],q.seen[0]?'✓':'●','#beda8f'],[q.targets[1],q.seen[1]?'✓':'●','#beda8f'],[q.bridge,'拉','#f1d793'],[q.gate,q.phase==='gate'?'开':'闸','#eac3af']]){
  ctx.beginPath();ctx.arc(s.x,s.y,s.r,0,Math.PI*2);ctx.lineWidth=3;ctx.strokeStyle=color;ctx.stroke();ctx.fillStyle=color;ctx.textAlign='center';ctx.font='bold 19px sans-serif';ctx.fillText(text,s.x,s.y+6);
 }
 ctx.restore();
}
function report(q){return Object.freeze({left:Object.freeze({...q.left}),steps:q.steps,charges:Object.freeze(q.charges.slice()),moves:Object.freeze(q.moves.slice()),outcome:q.outcome,done:q.done});}
g.PetalActionBudget=Object.freeze({create,canDash,dash,sample,can,act,status,draw,report});
})(globalThis);
