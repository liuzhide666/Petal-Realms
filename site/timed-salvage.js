(function(g){
'use strict';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function create(x,y){
 const site=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 const bag=(id,name,dx,dy,deadline,value)=>({...site(dx,dy,38),id,name,deadline,value,state:'pending'});
 return {phase:'open',camp:site(0,137,48),bags:[
  bag('tonic','急救露',-149,15,174,3),bag('seed','种子匣',120,-83,327,4),bag('signal','信号灯',-92,-165,475,2)
 ],held:null,tick:0,events:[],score:0,done:null};
}
function update(q,tick){
 if(q.phase!=='open'||!Number.isSafeInteger(tick)||tick<q.tick)return;
 q.tick=tick;
 for(const b of q.bags)if((b.state==='pending'||b.state==='held')&&tick>=b.deadline){
  if(q.held===b.id)q.held=null;
  b.state='expired';q.events.push(Object.freeze({type:'expired',id:b.id,tick}));
 }
}
function can(q,p){
 if(q.phase!=='open')return null;
 if(distance(q.camp,p)<=q.camp.r)return q.held?{id:'deliver',text:'交回手中物资'}:q.events.length?{id:'leave',text:'收工 · 按已交回物资结算'}:null;
 if(q.held)return null;
 const b=q.bags.find(e=>e.state==='pending'&&q.tick<e.deadline&&distance(e,p)<=e.r);
 return b?{id:b.id,text:'拿起 '+b.name}:null;
}
function act(q,p,time){
 update(q,Math.round(time*60));
 const c=can(q,p);if(!c)return false;
 if(c.id==='leave'){
  q.phase='done';q.done=q.tick;q.events.push(Object.freeze({type:'leave',tick:q.tick}));return 'leave';
 }
 if(c.id==='deliver'){
  const b=q.bags.find(e=>e.id===q.held);
  b.state='delivered';q.held=null;q.score+=b.value;q.events.push(Object.freeze({type:'delivered',id:b.id,tick:q.tick,value:b.value}));return 'deliver';
 }
 const b=q.bags.find(e=>e.id===c.id);
 b.state='held';q.held=b.id;q.events.push(Object.freeze({type:'picked',id:b.id,tick:q.tick}));return 'pick';
}
function status(q){
 const available=q.bags.filter(e=>e.state==='pending'||e.state==='held').map(b=>b.name+' '+(Math.max(0,b.deadline-q.tick)/60).toFixed(1)+'s').join(' · ');
 return (q.held?'一次一袋 · 回营交付':'一次一袋 · 自选顺序')+' · 已保 '+q.score+(available?' · '+available:' · 可收工');
}
function draw(ctx,q,reduced){
 ctx.save();
 for(const [i,b] of [...q.bags,q.camp].entries()){
  if(b.state==='held'||b.state==='delivered')continue;
  const base=i===3?'#83ead1':b.state==='expired'?'#c8aaa5':'#ffdea2';
  ctx.beginPath();ctx.arc(b.x,b.y,b.r,0,Math.PI*2);ctx.fillStyle=base+'38';ctx.fill();
  ctx.lineWidth=reduced?3:2;ctx.strokeStyle=base;ctx.stroke();ctx.fillStyle=base;ctx.font='bold 14px sans-serif';ctx.textAlign='center';
  const x=b.x,y=b.y-3;
  ctx.save();ctx.translate(x,y);ctx.fillStyle=base;ctx.strokeStyle=base;ctx.lineWidth=2;
  if(i===0){ctx.fillRect(-6,-15,12,5);ctx.beginPath();ctx.roundRect(-10,-9,20,19,5);ctx.fill();ctx.strokeStyle='#654532';ctx.beginPath();ctx.moveTo(-4,2);ctx.lineTo(4,2);ctx.moveTo(0,-2);ctx.lineTo(0,6);ctx.stroke();}
  else if(i===1){ctx.strokeRect(-12,-8,24,17);ctx.beginPath();ctx.moveTo(-12,-1);ctx.lineTo(12,-1);ctx.moveTo(-6,9);ctx.lineTo(6,-8);ctx.stroke();}
  else if(i===2){ctx.beginPath();ctx.moveTo(-8,8);ctx.lineTo(8,8);ctx.lineTo(6,-7);ctx.lineTo(-6,-7);ctx.closePath();ctx.stroke();ctx.fillRect(-3,-3,6,7);ctx.strokeRect(-3,-12,6,4);}
  else{ctx.beginPath();ctx.moveTo(-15,8);ctx.lineTo(0,-12);ctx.lineTo(15,8);ctx.closePath();ctx.stroke();ctx.moveTo(-5,8);ctx.lineTo(0,-2);ctx.lineTo(5,8);ctx.stroke();}
  if(b.state==='expired'){ctx.strokeStyle='#e9a99b';ctx.beginPath();ctx.moveTo(-13,11);ctx.lineTo(13,-13);ctx.stroke();}
  else if(i<3&&!reduced){ctx.strokeStyle=base;ctx.beginPath();ctx.arc(0,0,25,-Math.PI/2,-Math.PI/2+Math.max(0,1-q.tick/b.deadline)*Math.PI*2);ctx.stroke();}
  ctx.restore();
  ctx.fillText(i===3?'回收营':b.state==='expired'?'已失效':b.name,b.x,b.y+25);
 }
 ctx.restore();
}
function report(q){return Object.freeze({score:q.score,done:q.done,finalTick:q.tick,bags:Object.freeze(q.bags.map(b=>Object.freeze({id:b.id,state:b.state,deadline:b.deadline,value:b.value}))),events:Object.freeze(q.events.slice())});}
g.PetalTimedSalvage=Object.freeze({create,update,can,act,status,draw,report});
})(globalThis);
