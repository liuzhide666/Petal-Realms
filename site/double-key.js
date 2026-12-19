(function(g){
'use strict';
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function create(x,y){
 const pt=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {phase:'collect',camp:pt(-260,0,47),high:pt(-88,-128,43),low:pt(-20,125,40),door:pt(132,0,48),
  sample:pt(240,0,40),wallX:x+135,steps:[],emblem:null,key:null,latched:null,entered:null,finished:null,wrong:0,result:null};
}
function open(q){return q.latched!==null;}
function near(p,at){return d(p,at)<=at.r;}
function can(q,p){
 if(q.phase==='done')return null;
 if(near(p,q.camp))return q.phase==='return'?{id:'home',text:'归营交复核结果'}:{id:'withdraw',text:'提前离开 · 不计通关'};
 if(q.phase!=='collect')return null;
 if(near(p,q.high)&&q.emblem===null)return {id:'mark',text:'拨开高架门闩'};
 if(near(p,q.low)&&q.key===null)return {id:'key',text:'在低处拿起铜钥'};
 if(near(p,q.door)&&!open(q))return q.key!==null&&q.emblem!==null?{id:'unlock',text:'用铜钥解开已松闩的中门'}:{id:'gated',text:q.key===null?'中门缺铜钥':'钥匙已有，门闩仍未松'};
 if(near(p,q.sample)&&open(q)&&q.entered!==null)return {id:'inspect',text:'验证中门另一侧的封印'};
 return null;
}
function act(q,p,t){
 const a=can(q,p);if(!a)return null;
 if(a.id==='gated'){q.wrong=Math.min(999,q.wrong+1);return 'gated';}
 if(a.id==='mark')q.emblem=t;
 else if(a.id==='key')q.key=t;
 else if(a.id==='unlock')q.latched=t;
 else if(a.id==='inspect')q.phase='return';
 else {q.phase='done';q.finished=t;q.result=a.id;}
 q.steps.push(Object.freeze({id:a.id,x:p.x,y:p.y,t}));
 return a.id;
}
function position(q,p,oldX,t){
 if(!open(q)&&oldX<=q.wallX&&p.x>q.wallX){p.x=q.wallX;return false;}
 if(open(q)&&oldX<=q.wallX&&p.x>q.wallX&&q.entered===null){
  q.entered=Object.freeze({x:p.x,y:p.y,t});return true;
 }
 return null;
}
function status(q){
 return q.phase==='return'?'封印已确认 · 回营交验':(q.emblem===null?'高闩未拨':'高闩已拨')+' · '+(q.key===null?'铜钥未取':'铜钥已取')+' · '+(open(q)?'中门已通':'中门关闭');
}
function draw(ctx,q){
 ctx.save();ctx.lineWidth=2;ctx.textAlign='center';ctx.font='bold 14px sans-serif';
 if(!open(q)){ctx.beginPath();ctx.moveTo(q.wallX,q.camp.y-260);ctx.lineTo(q.wallX,q.camp.y+260);ctx.strokeStyle='#deb47f';ctx.setLineDash([8,6]);ctx.stroke();ctx.setLineDash([]);}
 for(const [v,n,c] of [[q.camp,'营地','#b8e3ba'],[q.high,'高架闩','#e7d6a0'],[q.low,'低路钥','#b1dedb'],[q.door,'中门','#f1dbb1'],[q.sample,'封印','#d6c6ee']]){
  ctx.beginPath();ctx.arc(v.x,v.y,v.r,0,Math.PI*2);ctx.strokeStyle=c;ctx.stroke();ctx.fillStyle=c;ctx.fillText(n,v.x,v.y+5);
 }
 ctx.restore();
}
function report(q){return Object.freeze({emblem:q.emblem,key:q.key,latched:q.latched,entered:q.entered,wrong:q.wrong,
 finished:q.finished,result:q.result,steps:Object.freeze(q.steps.slice())});}
g.PetalDoubleKey=Object.freeze({create,open,can,act,position,status,draw,report});
})(globalThis);
