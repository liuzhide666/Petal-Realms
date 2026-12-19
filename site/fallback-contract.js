(function(g){
'use strict';
const at=(q,x,y,r=46)=>({x:q.x+x,y:q.y+y,r});
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const near=(p,o)=>d(p,o)<=o.r;
function create(x,y){
 const q={x,y,state:'brief',begin:null,deadline:null,missed:null,done:null,route:null,final:null,score:null,held:false,events:[]};
 q.camp=at(q,0,134);q.counter=at(q,-192,-121);q.signal=at(q,151,-53);q.scrap=at(q,-132,20);q.ledger=at(q,115,69);
 return q;
}
function event(q,tick,type,extra){q.events.push(Object.freeze({tick,type,...extra}));}
function advance(q,tick){
 if(q.state==='urgent'&&tick>q.deadline){q.state='choice';q.missed=q.deadline+1;event(q,q.missed,'missed',{deadline:q.deadline});}
}
function can(q,p,tick,alt){
 if(q.state==='brief'&&near(p,q.camp)&&!alt)return {id:'begin',text:'启封 · 限时去西北交签'};
 if(q.state==='urgent'&&tick<=q.deadline&&!alt&&near(p,q.counter))return {id:'full',text:'准时交签 · 全额'};
 if(q.state==='choice'&&near(p,q.camp))return alt?{id:'stop',text:'止损归营 · 不结奖励'}:{id:'undertake',text:'接受补救 · 先通知两处'};
 if(q.state==='makegood'&&!alt){
  if(!q.held&&!q.route&&near(p,q.signal))return {id:'signal',text:'点亮延误灯 · 仅一次'};
  if(!q.held&&q.route&&near(p,q.scrap))return {id:'collect',text:'拾取掉落的旧签'};
  if(q.held&&near(p,q.ledger))return {id:'partial',text:'送验旧签 · 只结补救'};
 }
 return null;
}
function act(q,p,tick,alt){
 advance(q,tick);const c=can(q,p,tick,alt);if(!c)return null;
 if(c.id==='begin'){q.state='urgent';q.begin=tick;q.deadline=tick+102;}
 if(c.id==='undertake')q.state='makegood';
 if(c.id==='signal'){if(q.route)return null;q.route='salvage';}
 if(c.id==='collect')q.held=true;
 if(c.id==='full'||c.id==='stop'||c.id==='partial'){
  q.state='done';q.done=tick;q.final=c.id;q.score=c.id==='full'?5:c.id==='partial'?2:0;
 }
 event(q,tick,c.id,c.id==='begin'?{deadline:q.deadline}:q.state==='done'?{score:q.score}:undefined);
 return q.state==='done'?'done':c.id;
}
function status(q,tick){
 switch(q.state){
 case 'brief':return '营地启封后，限时去西北交签；先认路';
 case 'urgent':return '限时交签 · 剩余 '+(Math.max(0,q.deadline-tick)/60).toFixed(1)+'s';
 case 'choice':return '主目标已逾时 · 归营，选补救或止损';
 case 'makegood':return q.held?'已拾旧签 · 去东南送验':q.route?'延误灯已点 · 去西侧拾回旧签':'去东北点亮延误灯';
 default:return q.final==='full'?'准时全额':q.final==='partial'?'仅补救部分':'止损无奖励';
 }
}
function draw(ctx,q,tick,reduced){
 ctx.save();
 const markers=[[q.camp,'营','#bde8c3'],[q.counter,'时','#f7de9d'],[q.signal,'灯','#f7a969'],[q.scrap,'签','#accfff'],[q.ledger,'验','#e0b8ef']];
 for(const [p,word,color] of markers){
  const active=q.state==='urgent'?p===q.counter:q.state==='makegood'?p===(q.held?q.ledger:q.route?q.scrap:q.signal):p===q.camp;
  ctx.globalAlpha=active?1:.35;
  ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fillStyle=color+'29';ctx.fill();ctx.lineWidth=active?3:1;ctx.strokeStyle=color;ctx.stroke();
  ctx.font='bold 19px sans-serif';ctx.fillStyle=color;ctx.textAlign='center';ctx.fillText(word,p.x,p.y+6);
 }
 ctx.restore();
}
function report(q){const {begin,deadline,missed,done,route,final,score}=q;return Object.freeze({begin,deadline,missed,done,route,final,score,events:Object.freeze(q.events.slice())});}
g.PetalFallbackContract=Object.freeze({create,advance,act,can,status,draw,report});
})(globalThis);
