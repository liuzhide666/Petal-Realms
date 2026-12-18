(function(g){
'use strict';
const paths=Object.freeze({protect:'护卵优先',clear:'先压制守巢者'});
const radius=64;
function create(kind,cx,cy){return Object.hasOwn(paths,kind)?{
 kind,cx,cy,phase:'retrieve',egg:{x:cx+240,y:cy+65},home:{x:cx-360,y:cy-105},
 intact:3,sentryDown:false,held:false,received:null,capturedTick:null,injuries:[],protected:0
}:null;}
function can(run,p){
 const at=run.phase==='retrieve'?run.egg:run.home;
 if(run.phase==='done'||run.phase==='failed'||Math.hypot(p.x-at.x,p.y-at.y)>radius)return null;
 if(run.phase==='retrieve'&&run.kind==='clear'&&!run.sentryDown)return null;
 return {text:run.phase==='retrieve'?'拾起巢卵':'确认将卵送回'};
}
function act(run,p,time){
 if(!can(run,p))return false;
 if(run.phase==='retrieve'){run.phase='return';run.held=true;run.capturedTick=Math.round(time*60);return 'picked';}
 run.phase=run.kind==='protect'&&run.intact!==3?'failed':'done';run.held=false;run.received=Math.round(time*60);return 'returned';
}
function impact(run,amount,defend,time){
 if(!run?.held||run.phase!=='return'||amount<=0)return false;
 if(defend){run.protected++;return false;}
 const tick=Math.round(time*60),prior=run.injuries.at(-1);
 if(prior&&tick-prior.tick<48)return false;
 run.intact=Math.max(0,run.intact-1);run.injuries.push(Object.freeze({tick,amount}));
 if(!run.intact){run.phase='failed';run.held=false;}
 return true;
}
function killed(run,id){if(id==='sentry')run.sentryDown=true;}
function status(run){
 if(run.phase==='done')return '巢卵实际归还';
 if(run.phase==='failed')return run.received===null?'巢卵已破损':'已带回，但不满足无损条款';
 if(run.phase==='retrieve')return run.kind==='clear'&&!run.sentryDown?'先击退金边守巢者，再拾取巢卵':'靠近巢卵并拾起';
 return '真正返巢 · 卵壳 '+run.intact+'/3 · 守势可保护卵壳';
}
function draw(ctx,run,p){
 const {egg,home,cx,cy}=run;
 ctx.save();ctx.strokeStyle='#bfa66b';ctx.lineWidth=2;ctx.globalAlpha=.72;ctx.setLineDash([4,12]);ctx.beginPath();
 ctx.moveTo(home.x,home.y);ctx.lineTo(cx-250,cy-315);ctx.lineTo(cx+205,cy-315);ctx.lineTo(egg.x+140,egg.y-260);ctx.stroke();ctx.restore();
 if(run.held&&p){ctx.save();ctx.translate(p.x,p.y-p.r-18);ctx.lineWidth=2;ctx.strokeStyle='#f9df98';ctx.fillStyle='#533d45';
  ctx.beginPath();ctx.ellipse(0,0,8,11,0,0,Math.PI*2);ctx.fill();ctx.stroke();
  for(let i=0;i<run.intact;i++){ctx.fillStyle='#f9df98';ctx.fillRect(-8+i*6,14,4,3);}ctx.restore();}

 const at=run.phase==='retrieve'?run.egg:run.home;
 ctx.save();ctx.translate(at.x,at.y);ctx.strokeStyle='#e8d6a3';ctx.lineWidth=3;ctx.setLineDash([5,7]);ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
 ctx.strokeStyle='#eadebd';ctx.fillStyle='#3d6250';ctx.beginPath();ctx.ellipse(0,0,run.phase==='retrieve'?19:28,run.phase==='retrieve'?28:15,0,0,Math.PI*2);ctx.fill();ctx.stroke();
 ctx.fillStyle='#fff0bb';ctx.font='600 14px system-ui';ctx.textAlign='center';ctx.fillText(run.phase==='retrieve'?'巢卵':'返巢点',0,-75);ctx.restore();
}
function report(run){return Object.freeze({...run,egg:Object.freeze({...run.egg}),home:Object.freeze({...run.home}),injuries:Object.freeze([...run.injuries])});}
g.PetalNestRelay=Object.freeze({create,can,act,impact,killed,status,draw,report,paths});
})(globalThis);
