(function(g){
'use strict';
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function create(x,y,mode){
 if(mode!=='clear'&&mode!=='guard')return null;
 return {mode,phase:'waves',field:{x:x+168,y:y-80,r:46},bank:{x:x-390,y:y,r:53},
   item:mode==='clear'?'shell':'nectar',rank:1,waves:[],carried:null,deposited:null};
}
function advance(q,wave,tick,detail){
 if(q.phase!=='waves'||wave!==q.waves.length+1||wave>3)return false;
 if(q.mode==='clear'&&(detail.remaining!==0||detail.defeated<detail.total))return false;
 if(q.mode==='guard'&&detail.hold<120)return false;
 q.waves.push(Object.freeze({wave,tick,...detail}));if(wave===3)q.phase='collect';
 return true;
}
function can(q,p){
 if(q.phase==='collect'&&d(q.field,p)<=q.field.r)return {id:'collect',text:q.mode==='clear'?'拿取退敌后留下的壳纹标本':'拿取完成守势留下的露纹拓片'};
 if(q.phase==='return'&&d(q.bank,p)<=q.bank.r)return {id:'deposit',text:'交到漂灯埠的独立样品匣'};
 return null;
}
function act(q,p,tick,record){
 const step=can(q,p);if(!step)return null;
 if(step.id==='collect'){q.phase='return';q.carried=Object.freeze({tick,x:p.x,y:p.y});return 'sample';}
 const result=record(q.item,q.rank);
 if(!result||result.after-result.before!==1)return null;
 q.phase='done';q.deposited=Object.freeze({tick,x:p.x,y:p.y,key:q.item+'@'+q.rank,before:result.before,after:result.after});
 return 'bank';
}
function status(q){
 if(q.phase==='collect')return '三波实测完成 · 到东侧样品点领取，未入试场匣';
 if(q.phase==='return')return '样品在手 · 回左侧漂灯埠主动交账';
 return '样品入账仅限本局';
}
function draw(ctx,q,reduced){
 const m=q.phase==='collect'?q.field:q.phase==='return'?q.bank:null;
 if(!m)return;
 ctx.save();ctx.translate(m.x,m.y);
 ctx.fillStyle=q.phase==='collect'?'#f4d6953b':'#8fecd337';ctx.strokeStyle=q.phase==='collect'?'#ffe3a2':'#9aefce';ctx.lineWidth=reduced?3:2;
 ctx.beginPath();ctx.arc(0,0,m.r,0,Math.PI*2);ctx.fill();ctx.stroke();
 ctx.beginPath();ctx.roundRect(-18,-11,36,22,6);ctx.stroke();ctx.beginPath();ctx.moveTo(-8,-3);ctx.lineTo(8,-3);ctx.moveTo(-7,4);ctx.lineTo(7,4);ctx.stroke();
 ctx.fillStyle='#fff4cc';ctx.font='bold 14px sans-serif';ctx.textAlign='center';ctx.fillText(q.phase==='collect'?'现场标本':'漂灯埠样品匣',0,35);
 ctx.restore();
}
function report(q){return Object.freeze({item:q.item,rank:q.rank,mode:q.mode,waves:Object.freeze(q.waves.slice()),carried:q.carried,deposited:q.deposited});}
g.PetalTideSamples=Object.freeze({create,advance,can,act,status,draw,report});
})(globalThis);
