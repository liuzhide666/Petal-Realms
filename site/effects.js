/* Original Canvas 2D skill marks. Pure presentation, no timers, state writes or RNG. */
(()=>{'use strict';const TAU=Math.PI*2;
const colors={storm:'#efe1a2',volley:'#a2dbea',barrier:'#b7dbed',heal:'#b7e5ab',overdrive:'#f4cb82',
 portal:'#b9f1e2',refraction:'#d5ecff',ready:'#f5e7af'};
function ring(c,r,color,width=2){c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.arc(0,0,r,0,TAU);c.stroke()}
function leaf(c,x,y,angle,size,color){c.save();c.translate(x,y);c.rotate(angle);c.fillStyle=color;c.beginPath();c.ellipse(0,0,size,size*.4,0,0,TAU);c.fill();c.restore()}
function petal(c,x,y,angle,size,fill,vein){
 c.save();c.translate(x,y);c.rotate(angle);c.scale(size,size);
 c.beginPath();c.moveTo(-1,0);
 c.bezierCurveTo(-.32,-.94,.96,-.9,1,.02);c.bezierCurveTo(.74,.7,-.48,.65,-1,0);
 c.closePath();c.fillStyle=fill;c.fill();
 c.strokeStyle=vein;c.lineWidth=.1;
 c.beginPath();c.moveTo(-.72,.05);c.quadraticCurveTo(-.03,-.28,.54,-.06);c.stroke();c.restore();
}
function petalBurst(c,r,q,{low,reduced}){
 const count=reduced?5:low?7:17,spread=reduced?.58:.24+q*.87;
 ring(c,r*spread,'#fbdcaa',reduced?2:2.6);
 for(let i=0;i<count;i++){
  const a=i*2.39996+(reduced?0:q*.7),d=r*spread*(.48+.52*((i*13)%17)/16);
  const fill=['#ffd3da','#ffe7ac','#9de8bf','#fff2d2'][i%4];
  petal(c,Math.cos(a)*d,Math.sin(a)*d,a+.8,4+i%4,fill,'#fff8e3');
 }
}
function bolt(c,e,q,{low,reduced}){
 const dx=e.endX-e.x,dy=e.endY-e.y,d=Math.hypot(dx,dy);
 if(!Number.isFinite(d)||d<1)return;
 const count=low||reduced?4:7;
 c.rotate(Math.atan2(dy,dx));c.beginPath();c.moveTo(0,0);
 for(let i=1;i<count;i++){
  const width=Math.min(16,d*.18),jitter=(i%2?1:-1)*width*(.45+.55*(i*7%5)/4);
  c.lineTo(d*i/count,jitter);
 }
 c.lineTo(d,0);
 if(!low&&!reduced){
  c.strokeStyle='#81cbf37a';c.lineWidth=11-5*q;c.stroke();
 }
 c.strokeStyle='#b2e4ff';c.lineWidth=4-1.7*q;c.stroke();
 c.strokeStyle='#effbff';c.lineWidth=1.6;c.stroke();
 if(!reduced){
  c.strokeStyle='#caedff';c.lineWidth=1.2;
  for(let i=1;i<=3;i++){
   const x=d*i/4,y=i%2?-1:1;
   c.beginPath();c.moveTo(x,0);c.lineTo(x+d*.08,y*12);c.lineTo(x+d*.17,y*6);c.stroke();
  }
 }
}
function beacon(c,point,time,{done=false,low=false,reduced=false}={}){
 c.save();c.translate(point.x,point.y);
 const core=done?'#ecfbc0':'#ffddb5',edge=done?'#bce9ad':'#e7b4ca';
 c.fillStyle='#203c32';c.beginPath();c.ellipse(0,0,31,16,0,0,TAU);c.fill();
 c.strokeStyle=edge;c.lineWidth=1.8;c.stroke();
 const rise=done?2:0;
 c.strokeStyle=core;c.lineWidth=2;c.beginPath();c.moveTo(0,8);c.quadraticCurveTo(-4,-8,0,-24-rise);c.stroke();
 const count=low||reduced?3:5;
 for(let i=0;i<count;i++){
  const a=i*TAU/count+(reduced?0:time*.35),d=done?17:12;
  petal(c,Math.cos(a)*d,-22+Math.sin(a)*d*.65,a,9,edge,core);
 }
 c.fillStyle=core;c.beginPath();c.arc(0,-22-rise,done?6:4,0,TAU);c.fill();
 c.restore();
}
function draw(c,e,time,{low=false,reduced=false}={}){
 const age=time-e.start;if(age<0||age>=e.duration)return false;const q=age/e.duration,color=colors[e.type];
 if(!color&&e.type!=='petals'&&e.type!=='lightning')return false;
 c.save();c.translate(e.x,e.y);c.globalAlpha=(1-q)*.75;c.lineCap='round';
 if(e.type==='petals')petalBurst(c,e.radius,q,{low,reduced});
 else if(e.type==='lightning')bolt(c,e,q,{low,reduced});
 else if(e.type==='ready'){
  const radius=e.radius*(reduced?1:.58+q*.48);
  ring(c,radius,color,e.count>1?2:1.3);
  if(!low&&!reduced&&e.count===1)for(let i=0;i<4;i++){
   const a=i*TAU/4;
   petal(c,Math.cos(a)*radius,Math.sin(a)*radius,a,3.6,color,'#fff8e3');
  }
 }else if(e.type==='portal'){
  const radius=e.radius*(reduced?.85:.42+.63*q);
  ring(c,radius,color,3);ring(c,radius*.72,'#e6fbec',1.5);
  if(!low&&!reduced)for(let i=0;i<6;i++){
   const angle=i*TAU/6;
   leaf(c,Math.cos(angle)*radius,Math.sin(angle)*radius,angle,5,color);
  }
 }else if(e.type==='refraction'){
  c.strokeStyle=color;c.lineWidth=2.8;
  for(let i=0;i<3;i++){
   c.beginPath();c.arc(0,0,e.radius*(.67+i*.13),-Math.PI*.83,-Math.PI*.17);c.stroke();
  }
 }
 else if(e.type==='storm'){
  // This is an afterimage of the instantaneous hit radius, not another damage wave.
  ring(c,e.radius,color,1.7);const count=low||reduced?3:7;
  for(let i=0;i<count;i++){c.save();c.rotate(i*TAU/count+(reduced?0:q*1.8));c.strokeStyle=color;c.lineWidth=3;c.beginPath();c.arc(0,0,e.radius*.76,i*.07,.6+i*.07);c.stroke();c.restore()}
 }else if(e.type==='heal'){
  const count=low||reduced?4:8;for(let i=0;i<count;i++){const a=i*TAU/count,d=reduced?e.radius*.7:e.radius*(1-q*.65);leaf(c,Math.cos(a)*d,Math.sin(a)*d,a-.5,7,color)}
  c.strokeStyle=color;c.lineWidth=3;c.beginPath();c.moveTo(-8,0);c.lineTo(8,0);c.moveTo(0,-8);c.lineTo(0,8);c.stroke();
 }else if(e.type==='volley'){
  const count=low||reduced?5:10;for(let i=0;i<count;i++){const a=i*TAU/count,d=e.radius*(reduced?1:1+q*.6);c.save();c.rotate(a);c.strokeStyle=color;c.lineWidth=2;c.beginPath();c.moveTo(d-9,-5);c.lineTo(d,0);c.lineTo(d-9,5);c.stroke();c.restore()}
 }else if(e.type==='barrier'){
  ring(c,e.radius*(reduced?1:.85+q*.15),color,2);
 }else if(e.type==='overdrive'){
  const count=low||reduced?4:8;for(let i=0;i<count;i++){const a=i*TAU/count;leaf(c,Math.cos(a)*e.radius,Math.sin(a)*e.radius,a,6,color)}
 }
 c.restore();return true;
}
function buffs(c,p,state,time,{low=false,reduced=false}={}){
 const active=[['barrier','守护 · 减伤42%'],['overdrive','超载']].filter(([key])=>state[key]>time);if(!active.length)return 0;
 c.save();c.translate(p.x,p.y);let line=0;
 for(const[key,label]of active){const remaining=state[key]-time,color=colors[key];c.globalAlpha=.5+Math.min(.5,remaining*.625);
  if(key==='barrier'){c.strokeStyle=color;c.lineWidth=2.5;c.beginPath();for(let i=0;i<=6;i++){const a=i*TAU/6-Math.PI/2,r=p.r+12;if(i)c.lineTo(Math.cos(a)*r,Math.sin(a)*r);else c.moveTo(Math.cos(a)*r,Math.sin(a)*r)}c.stroke();if(!low&&!reduced)ring(c,p.r+16,color,.7)}
  else{ring(c,p.r+21,color,2);if(!low&&!reduced)for(let i=0;i<6;i++){const a=i*TAU/6+time*.8;leaf(c,Math.cos(a)*(p.r+23),Math.sin(a)*(p.r+23),a,4,color)}}
  c.globalAlpha=1;c.font='600 11px system-ui';c.textAlign='center';c.lineWidth=3;c.strokeStyle='#254431';c.fillStyle=color;const text=label+' '+remaining.toFixed(1)+'s',y=p.r+34+line++*15;c.strokeText(text,0,y);c.fillText(text,0,y);
 }
 c.restore();return active.length;
}
function projectile(c,s){c.save();c.translate(s.x,s.y);c.rotate(Math.atan2(s.vy,s.vx));c.fillStyle=colors.volley;c.strokeStyle='#ebf2d5';c.lineWidth=1.3;c.beginPath();c.moveTo(s.radius+1,0);c.lineTo(-s.radius,-s.radius*.65);c.lineTo(-s.radius*.5,0);c.lineTo(-s.radius,s.radius*.65);c.closePath();c.fill();c.stroke();c.restore()}
globalThis.PetalEffects=Object.freeze({draw,buffs,projectile,beacon});
})();
