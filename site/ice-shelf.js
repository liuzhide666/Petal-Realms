(function(g){
'use strict';
const windTicks=54,runTicks=33,restTicks=65;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function create(cx,cy){
 return {cx,cy,phase:'lure',stage:0,readyTick:0,charge:null,breaks:[],staggerDamage:0,events:[],retreat:{x:cx,y:cy+330,r:56},
  plates:[-1,1].map((s,i)=>({id:i+1,x:cx+s*161,y:cy-15,r:60,s,open:false})),
  lure:[-1,1].map((s,i)=>({id:i+1,x:cx+s*252,y:cy+43,r:57})),
  flanks:[-1,1].map(s=>({x:cx+s*162,y:cy-56,r:53}))};
}
function segmentDistance(p,a,b){
 const vx=b.x-a.x,vy=b.y-a.y,len=vx*vx+vy*vy;
 const t=len>0?Math.max(0,Math.min(1,((p.x-a.x)*vx+(p.y-a.y)*vy)/len)):0;
 return Math.hypot(p.x-a.x-t*vx,p.y-a.y-t*vy);
}
function can(run,p,time){
 const tick=Math.round(time*60);
 if(run.phase==='lure'&&tick>=run.readyTick&&dist(run.lure[run.stage],p)<=run.lure[run.stage].r)return {text:'在标点引巨像冲锋'};
 if(run.phase==='retreat'&&dist(run.retreat,p)<=run.retreat.r)return {text:'确认实际撤出'};
 return null;
}
function act(run,p,time){
 if(!can(run,p,time))return false;
 const tick=Math.round(time*60);
 if(run.phase==='retreat'){run.phase='done';run.events.push({type:'return',tick});return 'retreat';}
 const a={x:run.cx,y:run.cy-121},v=run.lure[run.stage];
 const n=dist(a,v);
 const b={x:a.x+(v.x-a.x)/n*325,y:a.y+(v.y-a.y)/n*325};
 run.charge={a,b,start:tick+windTicks,stop:tick+windTicks+runTicks,last:{...a},playerChecked:false};
 run.phase='warn';run.events.push({type:'bait',plate:run.stage+1,tick});return 'bait';
}
function step(run,time,p,testRetreat){
 const tick=Math.round(time*60),c=run.charge;
 if((run.phase==='warn'||run.phase==='rush')&&tick>=c.start){
  run.phase='rush';
  const a=c.last,f=Math.max(0,Math.min(1,(tick-c.start)/runTicks)),b={x:c.a.x+(c.b.x-c.a.x)*f,y:c.a.y+(c.b.y-c.a.y)*f};
  c.last=b;
  let fractured=null,playerHit=false;
  if(!c.playerChecked&&segmentDistance(p,a,b)<(p.r||0)+34){c.playerChecked=true;playerHit=true;}
  for(const plate of run.plates){
   if(plate.open||segmentDistance(plate,a,b)>plate.r+35||!testRetreat(plate))continue;
   plate.open=true;run.breaks.push(plate.id);run.events.push({type:'fracture',plate:plate.id,tick});fractured=plate;
  }
  if(tick>=c.stop){
   run.phase='recover';run.readyTick=tick+restTicks;
   run.stage=run.plates[0].open?1:0;
  }
  return {move:b,fractured,playerHit};
 }
 if(run.phase==='recover'&&tick>=run.readyTick){
  run.phase=run.breaks.length>=2?'flank':'lure';run.charge=null;
  return {move:{x:run.cx,y:run.cy-121}};
 }
 return null;
}
function sideHit(run,p,amount,tick,qualified){
 if(run.phase!=='flank'||!qualified||amount<=0||!run.flanks.some(f=>dist(f,p)<=f.r))return false;
 run.staggerDamage+=amount;run.events.push({type:'side-hit',tick,amount});
 run.phase='retreat';return true;
}
function status(run){
 const b=run.breaks.length+'/2';
 const text={lure:'到高台外侧引招标点',warn:'冲锋路线已锁 · 离开冰纹',rush:'冲锋进行 · 保持侧撤',recover:'待巨像收招',flank:'从已开放一侧用直接攻击回击',retreat:'向南侧常开通道撤回',done:'实际完成撤退'};
 return '台面 '+b+' · '+text[run.phase];
}
function field(ctx,run,reduced){
 function circle(p,r,col,dash){
  ctx.strokeStyle=col;ctx.fillStyle=col+'22';ctx.lineWidth=3;ctx.setLineDash(dash);ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.setLineDash([]);
 }
 ctx.save();
 for(const p of run.plates){circle(p,p.r,p.open?'#bcf0fe':'#8fc7ec',p.open?[2,7]:[]);
  ctx.strokeStyle=p.open?'#bceffa':'#cee5ff';const a=p.r*.65;
  ctx.beginPath();ctx.moveTo(p.x-a,p.y-a*.6);ctx.lineTo(p.x+7,p.y+5);ctx.lineTo(p.x+a,p.y-a);
  ctx.moveTo(p.x+7,p.y+5);ctx.lineTo(p.x-a*.4,p.y+a);ctx.stroke();}
 circle(run.retreat,run.retreat.r,'#c4e7ae',[2,6]);
 if(run.phase==='lure'){const p=run.lure[run.stage];circle(p,p.r,'#e3e2ac',[7,3]);}
 if(run.phase==='flank')for(const p of run.flanks)circle(p,p.r,'#ffeab2',[3,6]);
 const c=run.charge;
 if(c&&(run.phase==='warn'||run.phase==='rush')){
  const vx=c.b.x-c.a.x,vy=c.b.y-c.a.y,len=Math.hypot(vx,vy)||1,nx=-vy/len*34,ny=vx/len*34;
  ctx.fillStyle='#ffac8336';ctx.strokeStyle='#ffe2bd';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(c.a.x+nx,c.a.y+ny);ctx.lineTo(c.b.x+nx,c.b.y+ny);ctx.lineTo(c.b.x-nx,c.b.y-ny);ctx.lineTo(c.a.x-nx,c.a.y-ny);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.strokeStyle='#ffd3a6';ctx.globalAlpha=.8;ctx.lineWidth=4;ctx.setLineDash(reduced?[8,8]:[16,5]);
  ctx.beginPath();ctx.moveTo(c.a.x,c.a.y);ctx.lineTo(c.b.x,c.b.y);ctx.stroke();ctx.setLineDash([]);
  ctx.strokeStyle='#ffb99a';ctx.lineWidth=2;
  circle(c.last,34,'#ffaf92',[]);
 }
 ctx.restore();
}
function boss(ctx,m,run){
 const r=m.r,exposed=run.phase==='flank'||run.phase==='retreat';
 const phase=run.charge,face=phase?Math.atan2(phase.b.y-phase.a.y,phase.b.x-phase.a.x):Math.PI/2;
 ctx.save();ctx.translate(m.x,m.y);ctx.rotate(face);
 ctx.strokeStyle=exposed?'#fff2b4':'#dbf1ff';ctx.lineWidth=2.5;ctx.fillStyle=exposed?'#698783':'#47798c';
 for(const sign of [-1,1])for(let i=-1;i<=1;i++){
  const x=i*r*.55;
  ctx.beginPath();ctx.moveTo(x,sign*r*.5);ctx.lineTo(x+sign*r*.1,sign*r*.94);ctx.lineTo(x-r*.31,sign*r*1.09);ctx.stroke();
 }
 ctx.beginPath();ctx.moveTo(r*1.02,0);ctx.lineTo(r*.55,r*.64);ctx.lineTo(-r*.54,r*.77);ctx.lineTo(-r*.9,0);ctx.lineTo(-r*.54,-r*.77);ctx.lineTo(r*.55,-r*.64);ctx.closePath();ctx.fill();ctx.stroke();
 ctx.beginPath();ctx.moveTo(-r*.38,-r*.55);ctx.lineTo(-r*.08,-r*.13);ctx.lineTo(r*.32,r*.07);ctx.moveTo(-r*.08,-r*.13);ctx.lineTo(-r*.45,r*.46);ctx.stroke();
 if(exposed){ctx.fillStyle='#f7cf79';ctx.beginPath();ctx.arc(r*.12,0,r*.15,0,Math.PI*2);ctx.fill();}
 ctx.restore();
}
function receipt(x){return Object.freeze({phase:x.phase,breaks:Object.freeze([...x.breaks]),staggerDamage:x.staggerDamage,events:Object.freeze(x.events.map(e=>Object.freeze({...e})))});}
g.PetalIceShelf=Object.freeze({create,can,act,step,sideHit,status,field,boss,receipt,segmentDistance});
})(globalThis);
