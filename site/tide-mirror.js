(function(g){
'use strict';
const lensR=61;
function create(core,echo,x,y){return {core,echo,lens:{x,y},echoTick:null,confirmTick:null,coreHits:0,coreDamage:0,echoHits:0,echoDamage:0,events:[]};}
function atLens(run,p){return Math.hypot(p.x-run.lens.x,p.y-run.lens.y)<=lensR;}
function hit(run,event){
 if(event.target!==run.core&&event.target!==run.echo||!Number.isFinite(event.amount)||event.amount<=0)return null;
 const isCore=event.target===run.core;
 const action=isCore?'core':'echo',tick=event.tick;
 if(!isCore&&run.echoTick!==null)return null;
 run[action+'Hits']++;run[action+'Damage']+=event.amount;
 if(!isCore&&event.shattered)run.echoTick=tick;
 const confirmed=isCore&&run.echoTick!==null&&tick>run.echoTick&&event.atLens&&run.confirmTick===null;
 if(confirmed)run.confirmTick=tick;
 run.events.push(Object.freeze({target:event.target,role:action,tick,amount:event.amount,channel:event.channel,confirmed}));
 if(run.events.length>120)run.events.shift();
 return {isCore,confirmed};
}
function receipt(run){return Object.freeze({...run,lens:Object.freeze({...run.lens}),events:Object.freeze([...run.events])});}
function status(run){return run.echoTick===null?'先击碎虚线倒影 · 本体承伤独立记账':run.confirmTick===null?'移到三角观测位 · 从该处实际命中本体':'已从实位命中本体';}
function field(ctx,run){
 if(run.echoTick===null)return;const p=run.lens;ctx.save();ctx.translate(p.x,p.y);ctx.strokeStyle='#fbe6a1';ctx.fillStyle='#efca7140';ctx.lineWidth=3;ctx.setLineDash([4,6]);
 ctx.beginPath();ctx.arc(0,0,lensR,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.setLineDash([]);
 ctx.beginPath();ctx.moveTo(0,-20);ctx.lineTo(17,12);ctx.lineTo(-17,12);ctx.closePath();ctx.stroke();ctx.restore();
}
function shape(ctx,m,echo){
 ctx.save();ctx.translate(m.x,m.y);ctx.strokeStyle=echo?'#b5efff':'#ffdd94';ctx.fillStyle=echo?'#35677b78':'#84673d';ctx.lineWidth=3;
 if(echo)ctx.setLineDash([6,4]);
 ctx.beginPath();ctx.moveTo(0,-m.r);ctx.lineTo(m.r*.85,0);ctx.lineTo(0,m.r);ctx.lineTo(-m.r*.85,0);ctx.closePath();ctx.fill();ctx.stroke();
 ctx.setLineDash([]);ctx.fillStyle='#fff4d5';ctx.textAlign='center';ctx.font='600 13px system-ui';ctx.fillText(echo?'倒影 · 无真实掉落':'本体',0,-m.r-13);ctx.restore();
}
g.PetalTideMirror=Object.freeze({create,atLens,hit,receipt,status,field,shape});
})(globalThis);
