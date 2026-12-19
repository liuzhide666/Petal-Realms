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
function rosette(c,r,q,palette,{low,reduced},mode='out'){
 const count=low||reduced?4:12,scale=low||reduced?5:Math.min(20,Math.max(7,r*.09));
 for(let i=0;i<count;i++){
  const a=i*TAU/count+(reduced?0:q*(mode==='in'?-.75:.9)),stagger=i%2*.17;
  const spread=mode==='in'?1-.59*q:.34+.51*q+stagger,d=r*(reduced?.72:spread);
  petal(c,Math.cos(a)*d,Math.sin(a)*d,a+(mode==='in'?-.9:1),scale+i%3*1.8,palette[i%palette.length],'#fff8ea');
 }
}
function auraArcs(c,r,q,palette,{low,reduced}){
 if(low||reduced)return;
 for(let i=0;i<6;i++){
  const a=i*TAU/6+q*.72,color=palette[i%palette.length],radius=r*(.59+i%2*.22);
  c.beginPath();c.arc(0,0,radius,a,a+.74);
  c.lineWidth=11;c.strokeStyle=color+'35';c.stroke();
  c.lineWidth=4;c.strokeStyle=color+'aa';c.stroke();
  c.lineWidth=1.6;c.strokeStyle='#fff5de';c.stroke();
  const x=Math.cos(a+.74)*radius,y=Math.sin(a+.74)*radius;
  c.beginPath();c.moveTo(x-5,y);c.lineTo(x,y-7);c.lineTo(x+5,y);c.lineTo(x,y+7);c.closePath();
  c.fillStyle=color;c.fill();
 }
}
function innerBloom(c,r,q,color,options){
 if(options.low||options.reduced)return;
 const rad=r*(.23+.24*q);
 ring(c,rad,color+'49',12);ring(c,rad,color,1.4);
 for(let i=0;i<6;i++){
  const a=i*TAU/6-q*.8;
  petal(c,Math.cos(a)*rad*.84,Math.sin(a)*rad*.84,a,rad*.36,color+'95','#fdfbe0');
 }
}
function auroraImpact(c,e,q,options){
 const {low,reduced}=options,color='#ffe2ac';
 ring(c,e.inner,'#dbfce8',2);ring(c,e.radius,color,3);
 if(!low&&!reduced){
  ring(c,e.inner+(e.radius-e.inner)*q,'#bb9df5',2);
  ring(c,e.inner+(e.radius-e.inner)*q,'#a187e94c',20);
  rosette(c,e.radius*.9,q,['#e1befb','#b3fbe6',color],options);
  auraArcs(c,e.radius,q,[color,'#a0eddf','#eacbfd'],options);
 }
}
// Time-parametric trails: render the same frame identically on pause.
function flourish(c,type,r,q){
 const count={storm:6,heal:5,barrier:6,volley:10,overdrive:4}[type];
 if(!count)return;
 c.save();
 for(let i=0;i<count;i++){
  c.rotate(TAU/count);
  if(type==='barrier'){
   const a=TAU/12,h=r*(.74+.25*Math.sin(q*Math.PI));
   c.beginPath();c.moveTo(h*Math.cos(a),-h*Math.sin(a));c.lineTo(h*1.06,0);
   c.lineTo(h*Math.cos(a),h*Math.sin(a));c.lineTo(h*.68,0);c.closePath();
   c.fillStyle='#85cdff42';c.fill();c.strokeStyle='#e9ffff';c.lineWidth=1.2;c.stroke();
  }else if(type==='heal'){
   const x=Math.cos(i*2.4)*r*.55,y=r*(.76-1.5*q);
   c.save();c.rotate(-TAU*(i+1)/count);
   petal(c,x,y,-1.1+.34*Math.sin(6*q+i),5+4*q,'#a1e49d','#faffcf');c.restore();
  }else{
   const storm=type==='storm',fire=type==='overdrive';
   const a=(fire?-1:1)*(q*2.5+i*.03),size=r*(storm?.88:fire?1.25:1.55);
   c.save();c.rotate(a);c.beginPath();
   c.moveTo(size*.39,0);c.quadraticCurveTo(size*.7,-size*.42,size,0);
   c.lineWidth=fire?3:1.6;c.strokeStyle=fire?'#ffb68c':storm?'#fff4bd':'#c5f9ff';c.stroke();
   petal(c,size,0,.75,storm?8:5,fire?'#f28a75':storm?'#ffe3ae':'#9fe5ff','#fffbe7');
   c.restore();
  }
 }
 c.restore();
}
function bolt(c,e,q,{low,reduced}){
 const dx=e.endX-e.x,dy=e.endY-e.y,d=Math.hypot(dx,dy);
 if(!Number.isFinite(d)||d<1)return;
 const count=low||reduced?4:7;
 c.rotate(Math.atan2(dy,dx));c.beginPath();c.moveTo(0,0);
 for(let i=1;i<count;i++){
  const width=Math.min(16,d*.18),jitter=(i%2?1:-1)*width*(.45+.55*(i*7%5)/4);
  c.lineTo(d*i/count,jitter*(reduced||low?1:.88+.25*Math.sin(q*10+i)));
 }
 c.lineTo(d,0);
 if(!low&&!reduced){
  c.strokeStyle='#81cbf37a';c.lineWidth=11-5*q;c.stroke();
  c.strokeStyle='#c39df24a';c.lineWidth=18-9*q;c.stroke();
 }
 c.strokeStyle='#b2e4ff';c.lineWidth=4-1.7*q;c.stroke();
 c.strokeStyle='#effbff';c.lineWidth=1.6;c.stroke();
 if(!low&&!reduced){
  c.save();c.translate(d,0);ring(c,3+q*15,'#b9eaff',2-q);
  for(let k=0;k<5;k++){c.rotate(TAU/5);leaf(c,5+14*q,0,0,4,'#f1feff')}
  c.restore();
 }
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
 if(!color&&!['petals','lightning','auroraImpact'].includes(e.type))return false;
 const options={low,reduced};
 const palette=e.resonant?['#d6b0ff','#a7fae9','#ffe2a3']:['#f9e5a3','#d3f6c6','#ffc2e0'];
 c.save();
 if(e.field){
  c.beginPath();c.arc(e.field.x,e.field.y,e.field.radius,0,TAU);c.clip();
 }
 c.translate(e.x,e.y);c.globalAlpha=(1-q)*.90;c.lineCap='round';
 if(!low&&!reduced&&e.radius>0)flourish(c,e.type,e.radius,q);
 globalThis.PetalTide?.adorn(c,e,q,options);
 if(e.type==='petals')petalBurst(c,e.radius,q,{low,reduced});
 else if(e.type==='lightning')bolt(c,e,q,{low,reduced});
 else if(e.type==='auroraImpact')auroraImpact(c,e,q,options);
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
  ring(c,e.radius,color,2.3);
  innerBloom(c,e.radius,q,palette[0],options);
  rosette(c,e.radius,q,palette,options);auraArcs(c,e.radius,q,palette,options);
 }else if(e.type==='heal'){
  ring(c,e.radius*(reduced?.68:.92-.26*q),'#bef8c8',2);
  innerBloom(c,e.radius,q,'#aaf4c2',options);
  rosette(c,e.radius,q,['#c7f4a9','#83ebc0','#e8fabd'],options,'in');
  c.strokeStyle=color;c.lineWidth=3;c.beginPath();c.moveTo(-8,0);c.lineTo(8,0);c.moveTo(0,-8);c.lineTo(0,8);c.stroke();
 }else if(e.type==='volley'){
  const radius=e.radius*(reduced?1:1+q*.35);
  ring(c,radius,color,2);auraArcs(c,radius,-q,['#adf4ef','#c9c2ff','#f4fcda'],options);
 }else if(e.type==='barrier'){
  const radius=e.radius*(reduced?1:.85+q*.15);
  ring(c,radius,color,2);auraArcs(c,radius,q,['#e4f8ff','#9adbfc','#d9c3ff'],options);
 }else if(e.type==='overdrive'){
  ring(c,e.radius,color,2);
  rosette(c,e.radius,q,['#ffc790','#f0a9db','#ffedaf'],options);auraArcs(c,e.radius,-q,palette,options);
 }
 c.restore();return true;
}
function buffs(c,p,state,time,{low=false,reduced=false}={}){
 const reduction=Math.round((1-(state.barrierIncoming??.58))*100);
 const active=[['barrier',(state.barrierResonant?'棱光守护':'守护')+' · 减伤'+reduction+'%'],['overdrive',state.overdriveResonant?'极光超载':'超载']].filter(([key])=>state[key]>time);if(!active.length)return 0;
 c.save();c.translate(p.x,p.y);let line=0;
 for(const[key,label]of active){const remaining=state[key]-time,color=colors[key];c.globalAlpha=.5+Math.min(.5,remaining*.625);
  if(key==='barrier'){c.strokeStyle=color;c.lineWidth=2.5;c.beginPath();for(let i=0;i<=6;i++){const a=i*TAU/6-Math.PI/2,r=p.r+12;if(i)c.lineTo(Math.cos(a)*r,Math.sin(a)*r);else c.moveTo(Math.cos(a)*r,Math.sin(a)*r)}c.stroke();if(!low&&!reduced){ring(c,p.r+17,color,.8);auraArcs(c,p.r+25,time,['#a1dffd','#e4d6ff'],{low,reduced})}}
  else{ring(c,p.r+21,color,2);if(!low&&!reduced)for(let i=0;i<6;i++){const a=i*TAU/6+time*.8;petal(c,Math.cos(a)*(p.r+23),Math.sin(a)*(p.r+23),a+Math.PI/2,5,color,'#fff6cb')}}
  c.globalAlpha=1;c.font='600 11px system-ui';c.textAlign='center';c.lineWidth=3;c.strokeStyle='#254431';c.fillStyle=color;const text=label+' '+remaining.toFixed(1)+'s',y=p.r+34+line++*15;c.strokeText(text,0,y);c.fillText(text,0,y);
 }
 c.restore();return active.length;
}
function projectile(c,s,{low=false,reduced=false}={}){
 c.save();c.translate(s.x,s.y);c.rotate(Math.atan2(s.vy,s.vx));
 if(!low&&!reduced){
  c.fillStyle=s.resonant?'#c5acff88':'#7ae5ec77';c.beginPath();
  c.moveTo(-2,s.radius*.52);c.quadraticCurveTo(-s.radius*2,s.radius*.4,-s.radius*3.6,0);
  c.quadraticCurveTo(-s.radius*2,-s.radius*.4,-2,-s.radius*.52);c.closePath();c.fill();
 }
 c.fillStyle=s.resonant?'#cbbcf8':colors.volley;c.strokeStyle='#ebf2d5';c.lineWidth=1.3;
 c.beginPath();c.moveTo(s.radius+1,0);c.lineTo(-s.radius,-s.radius*.65);
 c.lineTo(-s.radius*.5,0);c.lineTo(-s.radius,s.radius*.65);c.closePath();c.fill();c.stroke();c.restore();
}
globalThis.PetalEffects=Object.freeze({draw,buffs,projectile,beacon});
})();
