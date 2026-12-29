/* Original high-contrast field models. Sprite cache and breathing never own simulation state. */
(()=>{'use strict';
const T=Math.PI*2;
const poses=Object.freeze({
  crab:['crab','#ac6558','#f1a282','#fdcf9f','#5b343d'],
  tidalCrab:['crab','#82445b','#d6768c','#ffc6a4','#4f2b44'],
  guardianOcean:['crab','#9a4c63','#d97c91','#ffd8b7','#4e2943'],
  jelly:['bell','#52608a','#c798c9','#fff2e0','#363658'],
  coilJelly:['bell','#416d91','#82bebf','#eff2b2','#263e5b'],
  scorpion:['tail','#925647','#d99c64','#ffdeb1','#4d302f'],
  guardianDesert:['tail','#a35b3c','#deaa67','#ffedad','#4d2e27'],
  urchin:['urchin','#665086','#c0a2d5','#f7d8ee','#36314c'],
  starfish:['star','#ad5d65','#e9908b','#ffe4b3','#613d47'],
  barrel:['machine','#45505c','#97a8ad','#e5cf99','#243443'],
  drone:['flyer','#456572','#86b2b6','#cafff0','#223b4b'],
  mechaSpider:['machine','#485172','#98aab9','#dbdbb1','#24344d'],
  mechaFlower:['flower','#74557a','#cc9cb5','#f7ddab','#423348'],
  queenAnt:['ant','#744c47','#b48361','#e8c697','#402e35'],
  termite:['ant','#9c7451','#c8ae7c','#fff0bb','#554137'],
  soldier:['ant','#734f3c','#a97550','#e7af75','#3f2b25'],
  windMantis:['leafblade','#35564c','#83b976','#ebf2a5','#1a3f39'],
  canopyWarden:['leafblade','#655949','#a3aa67','#ffe1a3','#34483b'],
  rootBloom:['rootcrown','#58613c','#a7bc6b','#f3df91','#374d37'],
  trenchRay:['ray','#447f83','#73bdb8','#d8f9d9','#294651']
});
const cache=new Map(),cap=34,HIGH=104,LOW=64,proportion=.365;
function path(c,v,fill,stroke,width=.055){
 c.beginPath();c.moveTo(v[0],v[1]);for(let j=2;j<v.length;j+=2)c.lineTo(v[j],v[j+1]);c.closePath();
 if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
}
function line(c,v,stroke,width){
 c.beginPath();c.moveTo(v[0],v[1]);for(let j=2;j<v.length;j+=2)c.lineTo(v[j],v[j+1]);c.strokeStyle=stroke;c.lineWidth=width;c.stroke();
}
function oval(c,x,y,a,b,fill,stroke,tilt=0,width=.061){
 c.beginPath();c.ellipse(x,y,a,b,tilt,0,T);
 if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function radial(c,n,r1,r2,angle,fill,stroke){const v=[];for(let i=0;i<n*2;i++){const theta=i*Math.PI/n+angle,r=i%2?r1:r2;v.push(Math.cos(theta)*r,Math.sin(theta)*r)}path(c,v,fill,stroke);}
function ink(c,m,low,t){
 const [kind,deep,body,light,edge]=m;
 c.lineJoin='round';c.lineCap='round';
 if(kind==='crab'){
  for(const d of [-1,1]){
   for(let i=0;i<3;i++){const y=-.02+i*.25;line(c,[d*.67,y,d*1.06,y+.13,d*1.23,y+.31],edge,.13);}
   path(c,[d*.49,-.19,d*.89,-.44,d*1.17,-.91,d*1.32,-.58,d*1.16,-.31,d*.74,-.03],deep,edge);
   path(c,[d*.88,-.48,d*.92,-1.03,d*1.10,-.83,d*1.3,-1.05,d*1.36,-.62,d*1.2,-.46],body,edge);
  }
  path(c,[-.95,.2,-.89,-.39,-.53,-.66,.51,-.66,.89,-.39,.95,.2,.59,.7,-.58,.7],body,edge);
  line(c,[-.78,-.24,-.44,-.39,0,-.30,.42,-.39,.78,-.24],light,.08);
  line(c,[-.64,.42,0,.22,.64,.42],deep,.13);
  if(t==='guardianOcean')line(c,[-.66,.37,-.45,.60,0,.66,.45,.6,.66,.37],light,.085);
  if(t==='tidalCrab')line(c,[-.59,-.28,-.27,-.08,.27,-.08,.59,-.28],light,.065);
 }else if(kind==='bell'){
  for(let i=-2;i<=2;i++){const x=i*.28,depth=Math.abs(i)*.11;line(c,[x,.31,x+.12,.71-depth,x-.05,1.07-depth],i%2?light:deep,.095);}
  c.beginPath();c.moveTo(-.93,.34);c.bezierCurveTo(-1,-1.18,.96,-1.23,.93,.35);c.quadraticCurveTo(0,.65,-.93,.34);
  c.fillStyle=body;c.fill();c.strokeStyle=edge;c.lineWidth=.073;c.stroke();
  line(c,[-.77,.22,-.53,.13,-.21,.24,.14,.12,.49,.22,.77,.13],light,.064);
  if(t==='coilJelly')line(c,[-.39,-.48,-.10,-.32,-.24,-.17,.11,-.18,.25,.04],light,.073);
 }else if(kind==='tail'){
  for(const d of [-1,1]){
   for(let i=0;i<3;i++){const y=i*.25-.04;line(c,[d*.32,y,d*.68,y-.10,d*.87,y+.17],edge,.12);}
   path(c,[d*.31,-.2,d*.72,-.57,d*.84,-.97,d*1.03,-.77,d*.94,-.47,d*.55,-.08],body,edge);
  }
  for(let i=0;i<4;i++){oval(c,.10*i,.17+.19*i,.28-i*.028,.16,deep,edge,-i*.07);}
  line(c,[.23,.76,.54,1.05,.66,.91,.60,.69],edge,.10);
  oval(c,0,-.05,.62,.59,body,edge);line(c,[-.52,-.22,0,-.36,.52,-.22],light,.085);
  line(c,[-.45,.22,0,.28,.45,.22],deep,.12);
  if(t==='guardianDesert')line(c,[-.39,.01,0,-.15,.39,.01],light,.072);
 }else if(kind==='star'||kind==='urchin'){
  radial(c,kind==='star'?5:13,kind==='star'?.46:.75,kind==='star'?1.17:1.25,-Math.PI/2,body,edge);
  oval(c,0,0,.36,.36,deep,edge);
  for(let i=0;i<5;i++){const a=i*T/5;oval(c,.47*Math.cos(a),.47*Math.sin(a),.083,.063,light,null,a);}
 }else if(kind==='machine'||kind==='flyer'||kind==='flower'){
  if(t==='mechaSpider'){
   for(const d of [-1,1])for(let i=0;i<4;i++){const y=i*.23-.36;line(c,[d*.42,y,d*1.12,y+.12,d*1.22,y+.38],edge,.115);}
  }
  if(kind==='flower'){radial(c,7,.58,1.16,-Math.PI/2,body,edge);}
  else for(const d of [-1,1]){
   path(c,[d*.40,-.37,d*1.14,-.67,d*1.24,-.09,d*.90,.62,d*.45,.36],deep,edge);
   line(c,[d*.51,-.14,d*.90,-.37,d*1.05,.11],light,.09);
  }
  path(c,[-.67,-.52,.67,-.52,.81,.2,.49,.70,-.49,.70,-.81,.20],body,edge);
  path(c,[-.47,-.31,.47,-.31,.49,.20,.31,.41,-.31,.41,-.49,.20],deep,edge);
  oval(c,0,.03,.24,.18,light,edge);
  if(t==='barrel'){line(c,[-.58,-.10,-.48,.22,.48,.22,.58,-.10],light,.067);}
  if(t==='drone')line(c,[-.3,-.30,0,-.64,.3,-.30],light,.06);
 }else if(kind==='leafblade'){
  for(const d of [-1,1]){
   path(c,[d*.27,-.37,d*.62,-.50,d*1.13,-1.03,d*.93,-.47,d*.68,-.11,d*.31,-.05],body,edge);
   line(c,[d*.48,-.27,d*.78,-.54,d*1.05,-.87],light,.075);
   for(let i=0;i<3;i++){const y=i*.19;line(c,[d*.24,y,d*.61,y+.10,d*.88,y+.27],edge,.085);}
  }
  path(c,[0,-.58,.42,-.46,.31,.24,.49,.69,.10,1.06,-.23,.91,-.48,.62,-.30,.24,-.42,-.46],deep,edge);
  oval(c,0,-.40,.33,.28,body,edge);
  if(t==='canopyWarden'){
   path(c,[-.38,-.49,-.40,-.81,-.16,-.69,0,-.91,.18,-.66,.40,-.8,.38,-.49],light,edge,.052);
   line(c,[-.42,.42,0,.23,.42,.42],light,.12);
  }else{line(c,[-.36,.49,0,.28,.36,.49],body,.12);line(c,[-.27,-.2,0,.02,.27,-.2],light,.061);}
 }else if(kind==='rootcrown'){
  for(let i=0;i<6;i++){const angle=i*T/6;c.save();c.rotate(angle);
   line(c,[0,.45,.15,.77,-.05,1.14,.21,1.31],edge,.13);
   if(!low)line(c,[.07,.72,.30,.83,.34,1.06],deep,.064);c.restore();}
  radial(c,6,.47,.93,-Math.PI/2,body,edge);
  oval(c,0,0,.34,.29,deep,edge);oval(c,0,0,.20,.16,light,edge,0,.035);
  for(let i=1;i<=4;i++){const a=i*T/5;oval(c,.38*Math.cos(a),.38*Math.sin(a),.058,.052,light);}
 }else if(kind==='ray'){
  path(c,[0,-.71,.44,-.4,1.18,-.15,1.29,.18,.87,.18,.54,.50,.27,.46,.18,.86,.03,1.22,-.06,1.1,-.21,.51,-.54,.48,-.93,.20,-1.28,.17,-1.14,-.18,-.41,-.45],body,edge);
  line(c,[-1.0,.11,-.50,-.03,-.18,-.39,0,-.46,.18,-.39,.50,-.03,1.0,.11],light,.085);
  line(c,[0,.37,.05,.68,.05,1.02],deep,.11);
  if(!low)for(const d of [-1,1])line(c,[d*.15,-.17,d*.44,.12,d*.67,.15],deep,.055);
 }else if(kind==='ant'){
  for(const d of [-1,1]){
   for(let i=0;i<3;i++){const y=-.28+i*.28;line(c,[d*.33,y,d*.67,y-.13,d*.95,y+.21],edge,.105);}
   line(c,[d*.22,-.51,d*.48,-.89,d*.69,-.93],edge,.073);
  }
  oval(c,0,.49,.53,.48,deep,edge);oval(c,0,.01,.33,.39,body,edge);oval(c,0,-.55,.47,.36,body,edge);
  line(c,[-.35,-.71,0,-.79,.35,-.71],light,.067);
  if(t==='queenAnt')path(c,[-.48,-.70,-.22,-.90,0,-.72,.22,-.90,.48,-.70],light,edge);
 }
 if(!['star','urchin','flower','machine','flyer','rootcrown'].includes(kind))for(const x of [-.22,.22]){
  oval(c,x,-.45,.105,.118,edge,light,0,.048);
 }
 if(!low){
  c.globalAlpha=.75;
  for(const [x,y] of [[-.35,-.18],[.38,.04],[-.24,.41],[.15,.47]])oval(c,x,y,.045,.032,light,null,-.6);
  c.globalAlpha=1;
 }
}
const crownPalettes={normal:['#f6c88d','#ffe4ae','#8c6751'],attack:['#f4aa86','#ffe0af','#8c5360'],defend:['#a5d9cf','#edfff0','#4d7980']};
function avatarInk(c,mode,low){
 const [body,light,edge]=crownPalettes[mode]??crownPalettes.normal;
 for(let i=0;i<7;i++){
  c.save();c.rotate(i*T/7);
  c.beginPath();c.moveTo(0,-.36);c.bezierCurveTo(-.81,-.56,-.56,-1.32,0,-1.12);c.bezierCurveTo(.56,-1.32,.81,-.56,0,-.36);
  c.fillStyle=i%2?light:body;c.fill();c.strokeStyle=edge;c.lineWidth=.067;c.stroke();
  if(!low)line(c,[0,-.43,-.07,-.63,0,-.98],edge,.031);
  c.restore();
 }
 oval(c,0,0,.57,.54,'#fff5b5',edge,0,.075);
 for(const x of [-.2,.2])oval(c,x,-.09,.076,.096,'#373b42',null);
 if(mode==='defend')line(c,[-.50,.15,-.46,.46,0,.66,.46,.46,.50,.15],edge,.065);
 if(mode==='attack')line(c,[-.42,-.36,0,-.56,.42,-.36],edge,.071);
 c.beginPath();c.moveTo(-.13,.16);c.quadraticCurveTo(0,.283,.13,.16);c.strokeStyle=edge;c.lineWidth=.048;c.stroke();
}
function sprite(key,low,draw){
 const id=key+'|'+low;
 let a=cache.get(id);
 if(!a){
  if(typeof document==='undefined')return null;
  const s=low?LOW:HIGH;a=document.createElement('canvas');a.width=a.height=s;const c=a.getContext('2d');if(!c)return null;
  c.translate(s/2,s/2);c.scale(s*proportion,s*proportion);draw(c);
  if(cache.size>=cap)cache.delete(cache.keys().next().value);cache.set(id,a);
 }
 return a;
}
// Keep limb motion independent of gameplay and the cached body.
function gait(c,m,shape,time){
 const kind=poses[m.t]?.[0],w=shape.rx,h=shape.ry;
 const step=Math.sin(time*8+(m.id||0)),wind=m.windup>0||m.cast;
 c.save();c.scale(w,h);c.lineCap='round';
 for(const dir of [-1,1]){
  c.save();c.scale(1,dir);
  if(kind==='crab'||kind==='leafblade'||m.t==='mantis'){
   const reach=wind?1.35:1+.14*dir*step;
   line(c,[.18,.46,.52,.96,reach,.78],'#373d38',.16);
   line(c,[.18,.46,.52,.96,reach,.78],kind==='crab'?'#e9997d':'#baca70',.09);
   path(c,[reach-.14,.66,reach+.35,.52,reach,.81,reach+.3,.95,reach-.12,.94],wind?'#ffe0a4':kind==='crab'?'#f2b7a0':'#dfeb9d','#443f34',.045);
  }else if(kind==='bell'||kind==='ray'){
   c.beginPath();c.moveTo(-.28,.6);c.bezierCurveTo(-.76,.9,-1.13,.3+step*.3,-1.48,.74+.15*step);
   c.lineWidth=.076;c.strokeStyle='#d6f6e6';c.stroke();
  }else if(kind==='flyer'||['bee','wasp','dragonfly','mechaWasp','helWasp'].includes(m.t)){
   oval(c,-.17,.87+.15*step,.77,.3,'#e3f9fa99','#f6ffea',-.64-.25*step,.04);
  }else if(kind==='ant'||kind==='machine'||['spider','ant','beetle','helSpider','helBeetle'].includes(m.t)){
   for(let j=0;j<3;j++){
    const x=j*.44-.5,dx=(j%2?1:-1)*step*.16*dir;
    line(c,[x,.42,x+.11,.86,x+dx,1.09],'#433931',.1);
    oval(c,x+.11,.86,.065,.065,'#efd294',null);
   }
  }
  c.restore()
 }
 c.restore()
}
function creature(c,m,shape,{low=false}={}){
 const data=poses[m.t];if(!data||m.colossus)return false;
 const canvas=sprite(m.t,low,c=>ink(c,data,low,m.t));if(!canvas)return false;
 const x=shape.rx/proportion,y=shape.ry/proportion;
 c.drawImage(canvas,-x/2,-y/2,x,y);return true;
}
function avatar(c,s){
 const canvas=sprite('avatar:'+s.mode,s.low,c=>avatarInk(c,s.mode,s.low));if(!canvas)return false;
 const {r,x,y}=s,d=r/proportion,bob=s.reduced?0:Math.sin(s.time*5)*(s.dashing?1.4:1);
 c.save();c.translate(x,y);
 if(s.dashing&&!s.reduced){oval(c,-s.vx*.028,-s.vy*.028,r*1.23,r*.57,'#e8ffdc35',null);}
 if(s.armorLayers>0)oval(c,0,0,r+12,r+12,null,'#b9f5e2',0,2.4);
 c.globalAlpha=s.dead?.5:s.hurt?.72:1;c.drawImage(canvas,-d/2,-d/2+bob,d,d);c.globalAlpha=1;
 const hp=Math.max(0,Math.min(1,s.hpRatio));
 c.fillStyle='#193a3f';c.fillRect(-r,-r-15,r*2,5);c.fillStyle=hp>.35?'#c9f3a7':'#ffd0a2';c.fillRect(-r,-r-15,r*2*hp,5);
 c.fillStyle='#163a3a';c.fillRect(-7,r+4,14,14);c.fillStyle='#fff3ca';c.font='700 11px system-ui';c.textAlign='center';c.fillText('ABC'[s.deck]||'A',0,r+15);
 c.restore();return true;
}
globalThis.PetalNewModels=Object.freeze({gait,creature,avatar,types:Object.freeze(Object.keys(poses)),cacheCount:()=>cache.size,cap,maxDecodedBytes:cap*HIGH*HIGH*4});
})();
