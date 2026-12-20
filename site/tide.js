(() => {
'use strict';
// All coordinates in drawing space. Artwork is procedural; no model can write gameplay state.
const PI=Math.PI,T=PI*2,ink='#3a3b2c',C=Math.cos,S=Math.sin;
function path(c,d,fill,edge,w=1){const p=new Path2D(d);if(fill){c.fillStyle=fill;c.fill(p)}if(edge){c.strokeStyle=edge;c.lineWidth=w;c.stroke(p)}}
function oval(c,x,y,a,b,fill,edge,w=1,t=0){c.beginPath();c.ellipse(x,y,a,b,t,0,T);if(fill){c.fillStyle=fill;c.fill()}if(edge){c.lineWidth=w;c.strokeStyle=edge;c.stroke()}}
function at(c,x,y,angle,k,paint){c.save();c.translate(x,y);c.rotate(angle);c.scale(k,k);c.lineCap='round';c.lineJoin='round';paint();c.restore()}
function blade(c,fill,edge,vein){
 path(c,'M0 2 C-4 -1 -12 -10 -8 -17 Q-5 -22 -1 -20 Q4 -24 8 -18 C12 -11 5 0 0 2Z',fill,edge,1.1);
 path(c,'M0 0Q-3 -8 -2 -16 M1 -2Q2 -9 5 -14 M-2 -4Q-5 -9 -6 -10',null,vein,.85);
}
function mark(c,kind,x,y,k=1,rot=0){
 at(c,x,y,rot,k,()=>{
 if(kind==='rose'){for(let j=0;j<2;j++)for(let i=0;i<5;i++)at(c,0,0,i*T/5+j*.58,j?.56:.86,()=>blade(c,j?'#ffbfac':'#dc817d','#743f40','#b65350'));oval(c,0,0,4.3,4.3,'#ffd280','#9e5140')}
 else if(kind==='leaf'){path(c,'M-13 13 Q-18 -9 -6 -12 Q4 -17 14 -15 Q17 11 -3 14 L-13 13Z','#b6c978','#254b38',1.8);path(c,'M-16 17L11 -12 M-7 7L-8 -6M-1 2L8 2M0 -1L0 -10',null,'#456645',1.5)}
 else if(kind==='stinger'){path(c,'M-14 7L11 -19L8 16L-3 10Z','#f6c66e','#583f32',1.8);path(c,'M10 -17L-3 10L8 16Z','#a2633e');path(c,'M-10 3L8 10 M-6 -1L8 5',null,'#624c34',1.5)}
 else {path(c,'M-13 1C-16 -10 -8 -18 2 -15 C11 -15 16 -7 14 1Q12 13 0 15Q-13 14 -13 1Z','#fff3cf','#6e5535',1.7);path(c,'M-9 -1Q-5 -8 0 -11M-7 5Q2 12 8 4',null,'#d4ae71',1.35);oval(c,1,-1,3,3,'#b37939')}
 })}
function beetle(c,x,y,t,k,a){at(c,x,y,a,k,()=>{
 oval(c,2,6,25,27,'#17302640');for(let i of [-1,1]){
 c.save();c.scale(i,1);for(let j=0;j<3;j++){const q=2*S(4*t+j*3+i);path(c,'M14 '+(j*12-12)+' l10 '+(j*4-5)+' l'+(4+q)+' '+(j*3-1),null,'#3c2f29',2.1)}
 path(c,'M6 -18Q9 -31 16 -32',null,ink,2);oval(c,16,-32,1.9,1.9,ink);c.restore()}
 oval(c,0,-17,13,11,'#31352f');oval(c,0,2,21,24,'#8b4234','#352f29',2.4);
 for(const side of [1,-1]){c.save();c.scale(side,1);
 path(c,'M1 -15C9 -20 20 -11 20 2Q19 22 2 24Z',side<0?'#dd6749':'#c35439','#412e24',1.5);
 for(let [u,v,r] of [[9,-7,3.6],[14,4,3.7],[6,12,3.1]])oval(c,u,v,r,r+.5,'#412c29');
 oval(c,7,-21,2.5,2.7,'#ebd8ab');c.restore()}
 path(c,'M-16 -4Q-15 -11 -9 -13',null,'#f7b47e',2.35);
 })}
function jelly(c,x,y,t,k){at(c,x,y,0,k,()=>{
 oval(c,6,22,31,23,'#092f4359');
 for(let i=-2;i<=2;i++){
 const w=S(t*2+i)*5; c.beginPath();c.moveTo(i*8,5);c.bezierCurveTo(i*9+w,16,i*11-w*2,32+i*3,i*10+w,39-3*Math.abs(i)+w);c.strokeStyle=i%2?'#9bdddc':'#ffd8b7';c.lineWidth=i%2?3.2:2;c.stroke()}
 c.scale(1+.036*S(t*3),1-.054*S(t*3));path(c,'M-30 7C-31 -31 2 -37 21 -20Q32 -10 30 7C22 14 -19 15 -30 7Z','#7dbfc4e0','#15374a',2.2);
 path(c,'M-30 7Q-20 2 -12 9Q-1 2 9 9Q19 1 30 7M-16 6Q-15 -18 0 -26Q14 -21 16 5M-25 -3Q-19 -20 -6 -23',null,'#c6f2e8',2);
 oval(c,-9,-12,4,2,'#f0fbeb',null,1,-.6);oval(c,0,3,6,5,'#fac298');for(const s of [-1,1])oval(c,9*s,-1,2,3,'#15374a')
 })}
function ray(c,x,y,t,k){at(c,x,y,0,k,()=>{
 const b=6*S(t*2);path(c,'M0 6Q-5 30 19 52',null,'#86b5b6',2.4);
 path(c,'M0 -24Q10 -23 22 -11L46 '+(-16+b)+'Q40 10 16 13L0 23L-16 13Q-40 10 -46 '+(-16+b)+'L-22 -11Q-10 -23 0 -24Z','#2c6274','#bedcd7',1.6);
 for(let s of [-1,1]){c.save();c.scale(s,1);path(c,'M9 -16Q22 -1 35 -6M12 -6Q22 4 30 2M15 1L22 6',null,'#84b7b6',1.4);oval(c,7,-11,2.4,2.4,'#ffce93');c.restore()}
 })}
// The particle pack uses black matte sprites. Screen makes the black texels neutral.
function stamp(c,img,x,y,w,h,ang,alpha){if(!img||!img.naturalWidth)return;at(c,x,y,ang,1,()=>{c.globalCompositeOperation='screen';c.globalAlpha*=alpha;c.drawImage(img,-w/2,-h/2,w,h)})}
function burst(c,imgs,x,y,u,reduced){
 at(c,x,y,0,1,()=>{
 const r=170;c.globalAlpha=Math.min(1,(1-u)*2.7);
 oval(c,0,0,r,r,null,'#6a47387a',3.6);oval(c,0,0,r,r,null,'#fff2c6',1.5);
 if(reduced){for(let i=0;i<6;i++)at(c,0,0,i*T/6,1,()=>at(c,0,-145,0,.85,()=>blade(c,'#fbd2be','#ab6645','#c07a54')));return}
 const q=1-(1-u)**2;
 for(let j=0;j<6;j++){
 const a=j*T/6+.63*q;at(c,0,0,a,1,()=>{
 path(c,'M-7 -35C-10 -80 71 -101 28 -151 C88 -111 2 -65 8 -32Z',j%2?'#fff6ddb9':'#ffe3b6c2');
 path(c,'M0 -39C1 -78 79 -115 29 -154 M10 -54Q84 -103 49 -142',null,'#fff9e4',1.7);
 stamp(c,imgs.slash,20,-101,100,112,1.6,.63);
 });
 }
 for(let i=0;i<32;i++){
 const a=i*2.39996+.65*q+Math.sin(i)*.14,d=38+(63+(i*17%67))*(.48+.5*q);
 at(c,d*C(a),d*S(a),a+2.12+S(i+q)*.9,(.43+(i*5%9)*.083)*(1-.28*u),()=>blade(c,['#fff1ce','#f3b69c','#f8cbba','#f9e8ae'][i%4],'#ae7448','#ca8257'));
 if(i%4===0)stamp(c,imgs.star,d*C(a+.25),d*S(a+.25),35,35,a,.88);
 }
 stamp(c,imgs.magic,0,0,292,292,-q,.45)
 })
}
function stone(c,o){
 const {x,y,r}=o;let seed=((x*491+y*7777+r*379)*1024)>>>0;
 function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
 const pick=values=>values[Math.floor(rand()*values.length)];
 const green=['#819449','#697c43','#495c34','#abb561','#929c52'];
 at(c,x,y,0,r/50,()=>{
 const skew=(rand()-.5)*.5;
 oval(c,7,10,54,48,'#26402730',null,1,skew);
 oval(c,4,6,50,48,'#34412758');
 const corners=10+Math.floor(rand()*6),start=rand();
 const pts=Array.from({length:corners},(_,i)=>{
 const a=(i+start)*T/corners+(rand()-.5)*.18;
 const size=46+rand()*4;return [C(a)*size,S(a)*size]
 });
 const poly=arr=>'M'+arr.map(p=>p.join(' ')).join('L')+'Z';
 const top=pts.map(([u,v])=>[u*(.67+rand()*.12)-7,v*(.61+rand()*.18)-8]);
 const colors=['#605e49','#585b46','#66684f','#787454','#77765b'];
 path(c,poly(pts),'#615f4e','#3b4633',3.0);
 for(let i=0;i<corners;i++){
 const a=pts[i],b=pts[(i+1)%corners],p=top[i],q=top[(i+1)%corners];
 const col=(a[0]+a[1])<0?pick(['#9a9c75','#9d996e','#aba57d','#8b8867']):pick(colors);
 path(c,poly([a,b,q,p]),col,col,1);
 if((i%3)===1)path(c,poly([p,b,q]),'#3c453624');
 }
 const face=c.createLinearGradient(-17,-37,25,19);face.addColorStop(0,'#d3c695');face.addColorStop(1,'#8c9473');
 path(c,poly(top),face,'#767353',1.25);
 c.save();c.clip(new Path2D(poly(pts)));
 for(let i=0;i<138;i++){
 const u=rand()*100-50,v=rand()*100-50;
 oval(c,u,v,rand()*3+.2,.35+rand()*.68,pick(['#302f2a3a','#fff4ce61','#76875c42']),null,1,skew-.35)
 }
 const crack=top[Math.floor(rand()*corners)];
 path(c,'M'+crack.join(' ')+'l'+(-crack[0]*.37)+' '+(-crack[1]*.53)+'l-7 2l7 10',null,'#4447359e',1.6);
 for(let k=0;k<3;k++){
 const a=rand()*T,rr=23+rand()*15;
 for(let i=0;i<28;i++){
 const u=rr*C(a)+rand()*28-14,v=rr*S(a)+rand()*22-11;
 const b=1.6+rand()*4;oval(c,u+2,v+2,b,b*.72,'#38442e69');
 oval(c,u,v,b,b*.71,pick(green),null,1,-.22);
 oval(c,u-.7,v-1,b*.6,b*.27,'#dbd88496')
 }}
 c.restore();
 for(const a of [1+rand()*.7,2.36+rand()*.45,4+rand()*.5]){
 const u=47*C(a),v=47*S(a);
 for(let i=0;i<8;i++){
 const bend=rand()*1.55-.9;
 at(c,u+rand()*14-7,v+rand()*12-6,bend,.4+rand()*.78,()=>{
 path(c,'M0 3Q-8 -5 -5 -20Q2 -14 0 3Z',pick(green),'#42552f',.65);
 path(c,'M-1 0Q-5 -11 -5 -16',null,'#e1dc9877',1)
 })
 }}
 })
}
function lowerFlower(c,x,y,k){
 at(c,x,y,0,k,()=>{
 oval(c,2,8,24,14,'#4e5a312c');
 for(let i=0;i<5;i++)at(c,0,0,i*T/5+.52,.83,()=>{
 path(c,'M0 2Q-15 -15 -3 -22Q9 -25 8 -11L0 2','#687a44','#4b603d',1.1);
 path(c,'M0 -2L-1 -19',null,'#bac688',1.35);
 });
 for(const [u,v,size] of [[0,-5,1],[10,4,.55],[-11,6,.71]]){
 for(let i=0;i<5;i++){const a=i*T/5+.5;oval(c,u+5*C(a)*size,v+5*S(a)*size,4.7*size,3*size,'#f7edd0','#91734c',.55,a)}
 oval(c,u,v,3*size,3*size,'#e5b05a','#795939',.7)
 }})
}

// The field book. Independent of v5 saves, run seeds, collisions and unlocks.
const prefs={scene:true,models:true,fx:true,ui:true,left:false,silent:false,audio:false,music:52,air:32,cues:82,action:65,touch:40};
const cacheKey='petal.tide.presentation.1';
try{
 const from=JSON.parse(localStorage.getItem(cacheKey)||'{}');
 for(const k of Object.keys(prefs))if(typeof prefs[k]===typeof from[k]){
  prefs[k]=typeof prefs[k]==='boolean'?from[k]:Math.max(0,Math.min(100,from[k]));
 }
}catch{}
function save(){try{localStorage.setItem(cacheKey,JSON.stringify(prefs));return true}catch{return false}}
document.body.dataset.tide=prefs.ui?'on':'off';document.body.dataset.hand=prefs.left?'left':'right';
const palettes={
 // ground, ink, shadow, material, rim light, accent
 garden:['#99a36c','#39462c','#627448','#95a459','#d6d89c','#ffefd0'],
 ocean:['#458b96','#173747','#245467','#418688','#9bd9c6','#eeaa86'],
 desert:['#d9ba86','#5d3e30','#9e6647','#d3935e','#f9d99c','#fff5c8'],
 jungle:['#427461','#102f2a','#204839','#427e45','#9ab963','#efad7b'],
 hel:['#69474a','#211f2c','#332d3d','#554553','#b49782','#ed8353'],
 ant:['#9f7655','#452e28','#653b2c','#9a5d3e','#d1975b','#f4d295'],
 sewer:['#577874','#21383b','#344f4d','#4a8675','#a5b899','#ce8957'],
 factory:['#647583','#212f3e','#34444e','#77705d','#caa56a','#f1d39b'],
 canopy:['#8ebca7','#324b40','#547356','#79a85b','#e1dd92','#fff4c7'],
 blacktide:['#244561','#0e2035','#142e42','#375671','#6aa6ab','#90ebdc'],
 eclipse:['#504d71','#1e1939','#332e4a','#76667c','#ceaca0','#efda9e'],
 aurora:['#697a85','#272f4a','#394a5b','#6a8295','#8bdfcc','#e7c4fa'],
 reef:['#386685','#152c47','#263c5b','#4c7499','#86cecc','#faa897']
};
const region=(zone,x,from)=>x>=from&&zone==='garden'?'aurora':x>=from&&zone==='ocean'?'reef':zone;
const images={},cache=new Map(),planes=new Map();
function asset(name){
 if(!images[name]&&typeof Image!=='undefined'){
  const im=new Image();im.decoding='async';im.src='tide-'+name+'.webp?v=2.0.2';images[name]=im;
 }
 return images[name];
}
function sheet(w,h,draw){
 const s=document.createElement('canvas');s.width=w;s.height=h;
 const g=s.getContext('2d');g.lineCap='round';g.lineJoin='round';draw(g);return s;
}
function memo(map,n,k,draw){
 if(map.has(k))return map.get(k);
 if(map.size>=n)map.delete(map.keys().next().value);
 const img=draw();map.set(k,img);return img;
}
function mix(x,y){
 let n=(Math.imul(x|0,73856093)^Math.imul(y|0,19349663))>>>0;
 n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
 return (n^(n>>>16))>>>0;
}
function rng(seed){let n=seed;return ()=>mix(++n,seed)/4294967296}
function strip(c,w,h,fill,stroke){c.fillStyle=fill;c.fillRect(-w/2,-h/2,w,h);if(stroke){c.strokeStyle=stroke;c.lineWidth=1.5;c.strokeRect(-w/2,-h/2,w,h)}}
function porcelain(c,moss){
 // The same broken blue rim faces inland in the garden and out to sea on the reef.
 oval(c,4,14,44,27,'#19352746',null,1,-.2);
 path(c,'M-42 2Q-46 -20 -16 -26L-11 -18L-3 -29Q34 -30 41 -8L39 10Q35 31 1 32Q-32 33 -42 2Z','#ccc6a6','#544d3e',2);
 path(c,'M-40 -6Q-35 -19 -17 -23L-10 -15L-3 -26Q29 -27 38 -9C45 12 -28 28 -40 -6Z','#96a19a','#fff0d1',4);
 path(c,'M-39 -6Q-35 -18 -18 -24L-10 -16L-3 -27Q29 -28 40 -10C49 12 -35 29 -39 -6Z',null,'#2b597e',2);
 path(c,'M-36 10Q-8 28 36 6M-28 22Q0 35 31 17',null,'#396184',2);
 for(const x of [-20,-8,5,17,29]){const y=24-x*x*.012;oval(c,x,y-3,4,1.5,'#426487',null,1,-.55);oval(c,x+2,y,3.5,1.2,'#426487',null,1,.44)}
 if(moss)lowerFlower(c,-26,18,1.05);
 else for(const [x,y] of [[-35,13],[-30,21],[-23,16],[27,-6],[35,-2]]){
  oval(c,x,y,5,6,'#eee2bf','#705c4a');oval(c,x,y-1,2,3,'#665245')
 }
}
function fan(c,dark,mid,light,count=6){
 for(let i=0;i<count;i++)at(c,0,0,(i-count*.5)*.53,.7+.28*S(i*23),()=>{
  path(c,'M0 3Q-29 -5 -14 -34L-9 -37L-13 -40Q-13 -47 7 -62Q26 -42 17 -23L9 -18L16 -18Q13 -7 0 3Z',mid,dark,1.5);
  path(c,'M0 0Q-3 -28 7 -59M-1 -13L-11 -24M1 -31L-7 -39M0 -20L14 -34M3 -40L13 -47',null,light,1.5);
 });
}
function coral(c,edge,tip){
 const branch='M0 22Q-7 -2 -1 -33M-3 -9Q-25 -6 -27 -23M-14 -11L-16 -31M-23 -15L-37 -19M-4 4Q23 5 22 -17L26 -24M16 -2L11 -19M20 -7Q35 -3 38 -16';
 path(c,branch,null,edge,8);path(c,branch,null,tip,5);
 for(const [x,y] of [[-1,-33],[-27,-23],[-16,-31],[-37,-19],[26,-24],[11,-19],[38,-16]])oval(c,x-1,y-2,2.6,3,'#ffe2c0');
}
function gear(c,p,cut){
 for(let i=0;i<13;i++)if(!cut||i!==3)at(c,0,0,i*T/13,1,()=>{c.translate(0,-29);strip(c,8.5,11,p[3],p[1])});
 oval(c,0,0,28,28,p[3],p[1],2);oval(c,0,0,24,24,p[2],p[4],2);
 for(let i=0;i<6;i++)at(c,0,0,i*T/6,1,()=>{c.translate(0,-15);strip(c,6,17,p[3]);oval(c,0,-10,1.6,1.6,p[5])});
 oval(c,2,0,10,10,p[3],p[1],2);oval(c,2,0,4,4,p[1],p[4]);
}
function relic(c,z,v){
 const p=palettes[z],[,d,s,m,l,a]=p;
 switch(z){
 case 'garden':
  if(v===3)porcelain(c,true);
  else{fan(c,s,m,l,5);lowerFlower(c,7,2,.82);lowerFlower(c,-20,-16,.6)}break;
 case 'ocean':case 'reef':
  if(v===3)porcelain(c,false);
  else{
   for(let i=-2;i<=2;i++)at(c,i*6,18,i*.37,.72+.23*C(i*2),()=>{
    path(c,'M0 6C-34 -24 14 -32 -6 -69Q16 -56 4 -32Q-3 -15 0 6Z',m,s,1.3);
    path(c,'M-3 -4C-19 -20 5 -33 -3 -57',null,l,1.4)
   });
   at(c,9,8,.22,z==='reef'?.93:.67,()=>coral(c,s,a));
  }break;
 case 'desert':
  path(c,'M-19 -29L-4 -28L1 -20L6 -29L20 -32L17 -21Q42 1 16 26L-14 29Q-41 1 -15 -20Z','#b57143',d,2);
  path(c,'M-26 -6Q-4 2 26 -8M-25 9Q0 18 25 7M-18 -22L17 -24',null,l,3);
  path(c,'M-20 -3L-12 5L-4 -1L4 7L14 -2L21 4M0 -20L-7 -12L-3 -7L-14 7',null,s,1.7);
  path(c,'M-36 19Q-3 10 44 24Q14 39 -36 29Z','#ebc992',l);
  for(let i=0;i<7;i++)oval(c,22*C(i*2),22+6*S(i*8),1+i%3,1.6,a);break;
 case 'jungle':
  path(c,'M-41 23C-12 -40 35 9 28 -35Q21 -46 13 -26',null,d,9);path(c,'M-43 21C-12 -42 32 9 26 -35',null,m,4);
  fan(c,d,m,l,6);at(c,7,2,1.1,1.25,()=>blade(c,a,s,l));oval(c,10,-4,3,2,'#e2fff5');break;
 case 'hel':
  path(c,'M-44 13L-26 -12L-4 -14L11 -36L38 -7L22 28L-7 34Z',s,d,2);
  path(c,'M-42 11L-8 7L10 -31L26 3L-7 30Z',m,d);
  path(c,'M-40 10L-8 5L11 -33M-29 17L3 13L-3 19L17 17',null,a,1.8);
  path(c,'M11 -31L30 -5L23 -1Z',l);break;
 case 'ant':
  for(let i=0;i<4;i++)oval(c,0,i*3,45-i*6,30-i*4,i%2?m:s,d,1.5,-.3);
  for(let i=0;i<7;i++){const x=15*C(i),y=9*S(i)+6;oval(c,x,y,5,9,a,s,1,i);oval(c,x-1,y-3,1.5,4,'#fff5ce',null,1,i)}break;
 case 'sewer':
  for(const [color,w] of [[d,34],[m,30],[l,16],[s,10]])path(c,'M-38 -15H-5Q18 -15 18 12V32',null,color,w);
  for(const x of [-26,-15]){c.fillStyle=s;c.fillRect(x,-35,7,39);c.fillStyle=a;c.fillRect(x,-34,3,22)}
  oval(c,19,31,20,7,d,a,3);for(let i=0;i<6;i++)oval(c,-20+i*7,-12+S(i*33)*14,3,i%3+2,a);
  break;
 case 'factory':gear(c,p,true);break;
 case 'canopy':
  path(c,'M-53 26Q-34 3 -4 2L26 -31L16 -4L49 -9Q28 4 4 12L-32 27Z','#96724c',d,2);
  path(c,'M-38 18L10 3L22 -8M-34 13L-10 5',null,l,2);fan(c,s,m,l,4);
  path(c,'M12 7Q22 31 46 8Q29 20 22 3Z',a,s);break;
 case 'blacktide':
  strip(c,90,23,s,d);path(c,'M-38 -6H43M-28 -1H36M-41 7L29 6',null,m,2);
  for(let i=0;i<4;i++)path(c,'M'+(-14+i*6)+' -14l-5 26',null,l,3);
  path(c,'M-2 12Q4 28 23 19T41 36',null,l,2);
  for(let i=0;i<7;i++)oval(c,16+16*C(i*.48),-15+i*4,1+i%3,2,a);break;
 case 'eclipse':
  oval(c,0,0,35,35,s,d,2);
  for(let j=0;j<3;j++){c.beginPath();c.arc(-4,1,19+7*j,.7,5.7);c.strokeStyle=j===2?l:m;c.lineWidth=3;c.stroke()}
  for(let i=0;i<21;i++)at(c,-4,1,.72+i*.232,1,()=>path(c,'M29 0L33 0',null,a,1.4));
  path(c,'M0 -26L6 -3L17 0L3 4L-3 23L-6 2L-21 -3L-6 -7Z',a,d,1.5);oval(c,-1,-2,4,4,s,l);break;
 case 'aurora':
  for(let i=-3;i<=3;i++)at(c,0,14,i*.34,.6+.31*C(i*7),()=>{
   path(c,'M-5 1Q-22 -42 6 -57L14 -22L1 8Z',m,d,1.6);path(c,'M0 3L4 -46L-11 -24',null,i%2?a:l,2)
  });
  for(let i=0;i<3;i++)at(c,0,0,i*T/3,.82,()=>blade(c,a,d,'#9977ac'));break;
 }
}

const groundFamily={garden:0,jungle:0,canopy:0,aurora:0,ocean:1,reef:1,blacktide:1,desert:2,ant:2,hel:2,sewer:3,factory:3,eclipse:3};
function tile(c,z,grain){
 const [base,d,s,m,l,a]=palettes[z],rand=rng(mix(base.charCodeAt(1),base.charCodeAt(4)));
 c.fillStyle=base;c.fillRect(0,0,640,640);
 // Bake the new, nearly flat grain into the cached repeat; no per-frame overlay or gameplay draws.
 if(grain){
  c.save();c.globalAlpha=.68;
  for(let y=0;y<640;y+=128)for(let x=0;x<640;x+=128)
   c.drawImage(grain,128*groundFamily[z],0,128,128,x,y,128,128);
  c.restore();
 }
 // Repeat the overhanging ink on the opposite edge, including the four corners.
 function scatter(n,margin,fn){
  for(let i=0;i<n;i++){
   const x=640*rand(),y=640*rand(),b=rand(),r=rand();
   const wrap=t=>t<margin?[t,t+640]:t>640-margin?[t,t-640]:[t];
   for(const u of wrap(x))for(const v of wrap(y))fn(u,v,b,r,i);
  }
 }
 scatter(46,150,(x,y,b,r,i)=>{
  const g=c.createRadialGradient(x,y,2,x,y,110*b+32);
  g.addColorStop(0,(i%2?l:d)+'2e');g.addColorStop(1,(i%2?l:d)+'00');
  c.fillStyle=g;c.fillRect(x-145,y-145,290,290)
 });
 if(z==='factory'||z==='sewer'){
  const w=z==='factory'?160:80,h=z==='factory'?128:40;
  for(let y=0;y<640;y+=h)for(let x=(y/h)%2===1?-w/2:0;x<640;x+=w){
   c.strokeStyle=d+'4d';c.lineWidth=2;c.strokeRect(x,y,w,h);
   c.strokeStyle=l+'36';c.lineWidth=1;c.strokeRect(x+2,y+2,w-3,h-3);
   if(z==='factory')for(const dx of [9,w-9])for(const dy of [8,h-8])oval(c,x+dx,y+dy,2,2,d+'86',l+'70');
  }
 }else if(z==='ant'||z==='eclipse'){
  scatter(6,138,(x,y,b,r)=>at(c,x,y,b*PI,.7+.3*r,()=>{
   for(let i=0;i<5;i++)oval(c,0,i*3,76+i*12,(z==='ant'?30:65)+i*4,null,(i%2?d:l)+'30',1.7)
  }));
 }else if(z==='hel'||z==='blacktide'){
  scatter(14,117,(x,y,b,r)=>at(c,x,y,(z==='hel'?b*PI:-.52),.4+r*.6,()=>{
   if(z==='hel'){
    path(c,'M-92 28L-45 -9L-37 -7L0 -29L32 -10L56 -11L83 -34L64 -2L8 18L-5 13L-34 31Z',d+'2e',s+'63',1.4);
    path(c,'M-92 28L-45 -9L-37 -7L0 -29L-13 -28',null,a+'6e',1.4)
   }else path(c,'M-106 0Q-3 16 101 -7M-92 5Q-12 17 92 -2',null,m+'93',2.6)
  }));
 }else{
  const dry=z==='desert',wet=z==='ocean'||z==='reef';
  scatter(dry?17:26,152,(x,y,b,r)=>at(c,x,y,dry?-.12:wet?-.36:b*1.3-.7,.3+r*.7,()=>{
   if(dry){
    path(c,'M-132 9Q-49 -39 35 0T125 4Q62 19 -7 1Q-66 -17 -132 9',s+'35',l+'5e');
    path(c,'M-90 11Q-47 -8 4 9M-70 14Q-40 3 -15 13',null,a+'4a',2)
   }else if(wet)path(c,'M-105 -2Q-37 -33 -8 -8T79 -12M-35 9Q2 45 51 8M-8 -8Q-9 36 17 51',null,l+'57',2.4);
   else path(c,'M-74 35Q-35 -23 56 -44Q11 -8 -74 35Z',d+'1f',l+'2b');
  }));
 }
 // Watercolour details baked into the wrapped terrain, never collision geometry.
 scatter(11,92,(x,y,b,r,i)=>at(c,x,y,(b-.5)*2,.6+r*.47,()=>{
  c.globalAlpha=.59;
  if(z==='garden'||z==='canopy'||z==='jungle'){
   const lobes=z==='canopy'?5:z==='garden'?3:7;
   for(let j=0;j<lobes;j++){
    c.rotate(T/lobes);
    path(c,'M0 0 Q-18 -28 0 -23 Q17 -30 0 0Z',j%2?m:s,d+'80',.9);
    path(c,'M0 0 L0 -18 M0 -8 L-6 -14',null,l+'cb',1.1);
   }
   if(z==='garden'&&i%3===0){
    path(c,'M-28 3 L-16 -21 Q-5 -19 7 -6 L-7 12Z','#f6ebcd',d);
    path(c,'M-19 -16 Q-10 -14 2 -3 M-22 -11 Q-12 -10 -4 0',null,'#325c82',2)
   }
  }else if(z==='ocean'||z==='blacktide'||z==='reef'){
   for(let j=0;j<4;j++)path(c,'M-52 '+(j*6)+' q22 -13 43 -6 t52 -5',null,l+'70',1.4);
   if(z==='reef'||i%3===0){
    path(c,'M-17 -13 Q5 -21 25 -2 L2 17 L-21 5Z','#eee2c9',d);
    path(c,'M-14 -10 Q4 -16 20 -2 M-13 -5 Q4 -10 14 0',null,'#325c82',2);
    for(let j=0;j<4;j++)oval(c,2+j*4,7-j*2,3,3,d,'#ffedc9',1.7)
   }
  }else if(z==='factory'||z==='sewer'){
   path(c,'M-57 0H-12L0 12H52 M-57 5H-15L-3 17H52',null,d+'aa',2);
   for(let k=-1;k<=1;k++)oval(c,k*32,k<0?2:14,4,4,s,l,1)
  }else if(z==='hel'||z==='aurora'||z==='eclipse'){
   for(let j=0;j<3;j++){
    c.rotate(.71);
    path(c,'M-4 4 L-10 -17 L0 -36 L7 -13 L5 3Z',m,d);
    path(c,'M0 -36 L0 -9 L7 -13Z',z==='hel'?a:l);
   }
  }else{
   for(let j=0;j<5;j++)oval(c,j*10-18,j%2?5:-4,z==='ant'?2:3,1.6,s+'a1',l+'88',.8,j%2?.5:-.5);
   path(c,'M-45 14 Q-12 20 40 9',null,l+'85',1.3);
  }
 }));
 scatter(2200,10,(x,y,b,r,i)=>oval(c,x,y,b*5+.35,.35+.7*r,(i%3?d:a)+(i%2?'1c':'35'),null,1,-.45+.34*b));
 if(['garden','jungle','canopy','aurora'].includes(z))scatter(145,22,(x,y,b,r,i)=>{
  at(c,x,y,.07+b*.82,.35+.65*r,()=>{
   path(c,'M-2 3Q-1 -5 -9 -9Q-4 -9 1 0Q3 -14 9 -17L4 -1L14 -8L5 4Z',s+'87');
   path(c,'M-1 3L-6 -5M2 2L7 -12',null,l+'a1',1.15)
  });
  if(i%5===0)oval(c,x,y,1.5,2,a+'ae')
 });
}
function obstacle(c,z,v){
 if(z==='garden'){
  at(c,81,81,(v-2)*.15,1,()=>stone(c,{x:0,y:0,r:48+v*.4}));
  if(v===3)lowerFlower(c,95,56,.81);
  if(v===4)lowerFlower(c,57,80,.75);
  return
 }
 const [,d,s,m,l,a]=palettes[z],rnd=rng(v+7);
 at(c,81,81,0,1,()=>{
  oval(c,6,10,52,47,'#10222d50');
  const sides=z==='factory'?8:13;
  const rim=Array.from({length:sides},(_,i)=>{const k=i*T/sides+.24;return [(45+rnd()*5)*C(k),(46+rnd()*3)*S(k)]});
  const polygon=pts=>'M'+pts.map(p=>p.join(' ')).join('L')+'Z';
  const top=rim.map(([x,y])=>[x*.85-3,y*.77-9]);
  path(c,polygon(rim),s,d,3.2);
  for(let j=0;j<sides;j++){const k=(j+1)%sides;path(c,polygon([rim[j],rim[k],top[k],top[j]]),j%3?d+'38':l+'45',d+'4a')}
  const g=c.createLinearGradient(-26,-36,12,31);
  g.addColorStop(0,l);g.addColorStop(.55,m);g.addColorStop(1,s);
  path(c,polygon(top),g,d+'a8',1.6);
  for(let i=0;i<52;i++)oval(c,66*rnd()-33,rnd()*51-32,rnd()*2.4,.77,i%3?d+'58':a+'aa',null,1,-.42);
  if(v===0||v===3){
   path(c,'M-30 -27L-6 -16L-14 -7L3 6M-6 -16L13 -26',null,d+'ad',2.1);
   for(let i=0;i<7;i++)oval(c,16+8*C(i*4),-12+11*S(i*6),4,3,m,l,1);
  }else at(c,-3,-8,.34*v-.64,.86,()=>relic(c,z,v));
 });
}
function rock(c,o,z,wing){
 if(!prefs.scene||!palettes[z])return false;
 z=region(z,o.x,wing?.from);
 const v=mix(o.x,o.y)%5;
 const img=memo(cache,52,'stone'+z+v,()=>sheet(162,162,t=>obstacle(t,z,v)));
 c.drawImage(img,o.x-1.62*o.r,o.y-1.62*o.r,3.24*o.r,3.24*o.r);
 return true;
}
function vignette(c,key,x,y,w){
 const im=asset(key);if(!im?.naturalWidth)return;
 const patch=memo(cache,52,'plate'+key,()=>sheet(1024,576,g=>{
  g.drawImage(im,0,0,1024,576);g.globalCompositeOperation='destination-in';
  for(const [u,v] of [[1024,0],[0,576]]){
   const grad=g.createLinearGradient(0,0,u,v);
   for(const [f,alpha] of [[0,0],[.05,.26],[.15,.95],[.36,.65],[.5,.41],[.64,.65],[.85,.95],[.95,.26],[1,0]])grad.addColorStop(f,'rgba(0,0,0,'+alpha+')');
   g.fillStyle=grad;g.fillRect(0,0,1024,576);
  }
 }));
 c.drawImage(patch,x-w/2,y-w*.28125,w,w*.5625);
}
// Larger, low-contrast brushwork between the fine ground and the solid silhouettes.
// These forms have no collision border. Small petals and all hazard marks sit above them.
function bank(c,z,k){
 const [,d,s,m,l,a]=palettes[z],r=rng(mix(k+15,z.charCodeAt(1)));
 c.translate(220,150);c.rotate(k===0?-.31:.12);
 const stroke=(line,color,width)=>path(c,line,null,color,width);
 const organic=['garden','jungle','canopy','aurora'].includes(z);
 if(organic||['ocean','reef'].includes(z)){
  for(let i=0;i<7;i++){
   const x=i*43-142,y=S(i*1.24)*20;
   oval(c,x,y,29+r()*33,16+r()*17,i%3?s+'49':d+'40',null,1,-.27);
   for(let n=0;n<4;n++){
    const spin=(r()-.36)*2.68,scale=.52+r()*.86;
    at(c,x+30*r()-15,y+20*r(),spin,scale,()=>{
     if(!organic){
      path(c,'M0 6C-34 -26 11 -38 -9 -68Q20 -49 6 -32Q-8 -8 0 6Z',i%3?m:s,d+'a2');
      stroke('M-2 1C-21 -21 8 -38 -4 -59',l,1.6)
     }else{
      path(c,'M-2 6Q-18 -19 -5 -38L6 -47Q18 -23 -2 6Z',n%3?m:s,d+'91',1);
      stroke('M-2 1Q3 -21 5 -42M0 -14L-6 -20M1 -21L8 -28',l+'db',1);
     }
    })
   }
  }
  if(z==='garden')for(const i of [-3,-1,2,3])lowerFlower(c,41*i,16*S(i),.51+r()*.41);
  if(z==='reef'||z==='ocean')at(c,93,10,.32,1.23,()=>coral(c,s,a));
  if(z==='aurora'||z==='canopy')for(let i=0;i<6;i++)at(c,i*31-96,-8+i*3,.8,.8,()=>blade(c,a,m,l));
 }else if(z==='ant'||z==='desert'){
  for(let i=0;i<9;i++){
   const y=6*i-23;
   stroke('M-178 '+y+'q100 '+(-65+i*4)+' 161 0t191 -3',i%3===1?l+'95':s+'90',i%3===0?3:1.3)
  }
  for(let i=0;i<65;i++)oval(c,r()*296-148,r()*58-24,1+r()*4,.9+r(),i%3?a:s,null,1,-.28);
 }else if(z==='eclipse'){
  const stars=[[-141,45],[-72,-17],[-63,3],[-22,9],[63,-46],[123,-37],[149,-69]];
  stroke('M'+stars.map(p=>p.join(' ')).join('L'),a+'73',1.7);
  for(const [x,y] of stars){
   const b=3+4*r();oval(c,x,y,b,b,l,d);oval(c,x,y,b*.6,b*.6,a);
   stroke('M'+(x-10)+' '+y+'h20M'+x+' '+(y-11)+'v22',l,1.7)
  }
 }else if(z==='hel'){
  const cols=[-142,-83,-15,42,96,139];
  for(const x of cols){
   const y=39*S(x*.012);
   at(c,x,y,r()-.5,.84,()=>relic(c,z,k));
   stroke('M'+x+' '+(y+5)+'l-19 16l9 4l-27 16',a,2)
  }
 }else{
  const deep=z==='blacktide',wet=z==='sewer';
  c.rotate(deep?-.24:.12);
  if(wet){
   for(const [w,color] of [[36,d],[29,m],[21,l],[12,m]])stroke('M-167 -16H-79Q-54 -16 -52 5T-26 24H155',color,w);
   for(const x of [-109,34,118])at(c,x,x<0?-17:24,0,1,()=>strip(c,10,42,s,a))
  }else{
   strip(c,336,41,s,d);
   for(let i=0;i<22;i++)at(c,-151+14*i,0,0,1,()=>strip(c,deep?2:8,32,m));
   for(const dy of [-14,14])stroke('M-139 '+dy+'h303',deep?l:m,3);
   if(deep)stroke('M-169 -29Q-72 64 125 -18Q161 -28 164 11',l,3.4);
   else for(const x of [-137,135])at(c,x,0,0,.76,()=>gear(c,palettes[z],false))
  }
 }
}
const banks=new Map();
function surface(c,z,left,top,w,h,opt,t,from,until){
 const x0=Math.max(left,from),x1=Math.min(left+w,until);if(x1<=x0)return;
 const [,d,,m,l,a]=palettes[z],flow=z==='ocean'||z==='reef'||z==='blacktide',wind=z==='aurora'||z==='canopy';
 c.save();c.beginPath();c.rect(x0,top,x1-x0,h);c.clip();
 const tex=asset('grain'),grain=tex?.naturalWidth===512?tex:null;
 c.fillStyle=memo(planes,3,z+'|'+!!grain,()=>c.createPattern(sheet(640,640,g=>tile(g,z,grain)),'repeat'));
 c.fillRect(x0,top,x1-x0,h);
 if(!opt.low){
  for(let j=Math.floor((top-210)/660);j<=(top+h+210)/660;j++)for(let i=Math.floor((x0-260)/830);i<=(x1+260)/830;i++){
   const code=mix(i+81,j-39),xx=i*830+172+code%490,yy=j*660+170+(code>>>10)%328;
   if(xx<x0-260||xx>x1+260||yy<top-210||yy>top+h+210)continue;
   const k=(code>>>9)%2;
   const brush=memo(banks,4,z+k,()=>sheet(440,300,g=>bank(g,z,k)));
   at(c,xx,yy,((code>>>12)%127-63)*.011,.75+(code%37)/100,()=>{
    c.globalAlpha=z==='hel'?.32:.52;c.drawImage(brush,-220,-150)
   });
  }
  const plates=z==='garden'?[[3400,2500,1330],[995,1530,810],[4928,1980,910],[8600,3600,1180]]:z==='ocean'?[[3400,2500,1310],[1936,2068,930],[10940,4400,1320]]:z==='reef'?[[13150,4400,1320]]:[];
  for(const [x,y,size] of plates)if(x+size/2>x0&&x-size/2<x1&&y+size*.3>top&&y-size*.3<top+h)vignette(c,z==='garden'?'garden':'reef',x,y,size);
 }
 const n=314;
 for(let j=Math.floor((top-170)/n);j<=(top+h+170)/n;j++)for(let i=Math.floor((x0-170)/n);i<=(x1+170)/n;i++){
  const v=mix(i+302,j-219),x=(i+.14+.72*(v%1009)/1009)*n,y=(j+.14+.72*((v>>>10)%991)/991)*n;
  if(x<x0-160||x>x1+160||y<top-160||y>top+h+160)continue;
  const k=(v>>>21)%3;
  if(!opt.low&&((v>>6)&1)){
   const sx=125+v%82;
   c.save();c.translate(x,y);c.rotate(flow?-.38:-.76);c.scale(1,.49);
   const img=memo(cache,52,'wash'+z+k,()=>sheet(160,160,g=>{
    const wash=g.createRadialGradient(80,80,3,80,80,80);
    wash.addColorStop(0,(k?l:d)+'42');wash.addColorStop(1,(k?l:d)+'00');g.fillStyle=wash;g.fillRect(0,0,160,160)
   }));
   c.drawImage(img,-sx,-sx,sx*2,sx*2);c.restore();
  }
  // Pigment clusters are decorative. Keep the original stroke drawing on low and on decode failure.
  const specimen=z==='garden'&&k!==0?13:z==='ocean'&&k!==0?14:entries[z][0];
  let painted=false;
  if(!opt.low&&v%6<2){
   const size=124+v%66;
   at(c,x,y,(k-1)*.24,1,()=>{
    c.globalAlpha=.72;
    painted=illustration(c,specimen,0,0,size);
   })
  }
  if(!painted&&v%6<3){
   const im=memo(cache,52,'relic'+z+k,()=>sheet(174,174,g=>at(g,87,87,(k-1)*.42,1.22,()=>relic(g,z,k))));
   const r=(z==='garden'?41:57)+((v>>13)&31);
   c.globalAlpha=z==='garden'?.82:.61;c.drawImage(im,x-r,y-r,r*2,r*2);c.globalAlpha=1;
  }
  if(opt.low||opt.reduced)continue;
  if(painted){
   const f=(t*.32+(v%43)/43)%1;
   if(z==='sewer'||z==='jungle'){
    oval(c,x+14,y+17+f*22,1.8,3.6,'#d6fff7ac');
    oval(c,x+14,y+40,3+13*f,1+4*f,null,'rgba(202,255,242,'+(.66*(1-f))+')',1.5)
   }else if(z==='desert'||z==='ant'){
    for(let i=0;i<4;i++)oval(c,x-67+f*124,y+36+4*S(i*17+f*8),1+i,1,'#ffe8ae8d',null,1,-.13)
   }else if(z==='factory'){
    at(c,x-53,y+32,Math.floor(t*5)*.071,.56,()=>{c.globalAlpha=.51;gear(c,palettes.factory,true)})
   }
  }
  const phase=(t*.58+v%53),dx=9*S(phase),dy=16*C(phase*.64);
  if((wind&&k===2)||z==='eclipse'){
   at(c,x+dx,y+dy,-.37,.95,()=>{
    if(wind)path(c,'M-145 18Q-37 -31 20 -5T143 -30Q57 18 -7 4Q-61 -12 -145 18Z',a+'2b',l+'4d',1.1);
    else for(let h=0;h<4;h++)oval(c,45*C(phase*.5+h),23*S(phase*.5+h),2,1.4,h%2?a:l)
   })
  }else if(flow){
   for(let p=0;p<3;p++)oval(c,x+dx+p*7,y+dy-p*17,1.8+p,2+p,null,a+'8a',1)
  }else if(z==='hel'||z==='garden'||z==='jungle'){
   oval(c,x+dx,y+dy,4,2,a+'bd',null,1,phase);
  }
 }
 for(const [x,y,k] of z==='garden'?[[3680,2054,1.1],[4860,1988,.78]]:z==='ocean'?[[3312,2462,.95],[2687,2150,.72]]:[]){
  if(x>x0-60&&x<x1+60&&y>top-60&&y<top+h+60)at(c,x,y,z==='garden'?-.28:.24,k,()=>porcelain(c,z==='garden'));
 }
 c.restore();
}
let flat;
function world(c,game,map,h,opt,pressure){
 if(!prefs.scene||!palettes[game.zone])return false;
 const {x,y}=game.camera,w=game.width/game.zoom,from=map.aurora?.from??Infinity;
 // At high pressure, reuse one padded world-aligned painting. Repaint only across its margin.
 if(pressure>=3&&w<=3200&&h<=2300){
  const scale=Math.min(.68,1280/(w+320),910/(h+320)),key=[game.zone,from,w,h,scale,asset('grain')?.naturalWidth===512].join('|');
  if(!flat||key!==flat.key||x<flat.x||x+w>flat.end||y<flat.y||y+h>flat.bottom){
   const left=Math.floor(x)-160,top=Math.floor(y)-160;
   const image=sheet(Math.ceil((w+320)*scale),Math.ceil((h+320)*scale),g=>{
    g.scale(scale,scale);g.translate(-left,-top);
    const paint=(z,start,end)=>surface(g,z,left,top,w+320,h+320,opt,0,start,end);
    paint(game.zone,-Infinity,from);
    if(left+w+320>=from)paint(region(game.zone,from,from),from,Infinity)
   });
   flat={image,key,x:left,y:top,end:left+w+319,bottom:top+h+319}
  }
  c.drawImage(flat.image,(x-flat.x)*scale,(y-flat.y)*scale,w*scale,h*scale,x,y,w,h);
  return true;
 }
 const paint=(z,start,end)=>surface(c,z,x,y,w,h,opt,game.time,start,end);
 paint(game.zone,-Infinity,from);
 if(x+w>=from)paint(region(game.zone,from,from),from,Infinity);
 return true;
}

function crown(c,r,t,mode,b){
 if(!prefs.models)return false;
 at(c,0,0,.07*S(t*.91),r/33,()=>{
  for(let i=0;i<6;i++)at(c,0,0,i*T/6+.115,1,()=>{
   c.scale(mode==='attack'?.89:1,mode==='defend'?.92:1);
   path(c,'M-7 -8C-16 -16 -15 -27 -8 -31Q-4 -34 0 -31Q8 -35 12 -27Q17 -15 7 -7Z',b?(i%2?'#9bdadc':'#d7f6ec'):(i%2?'#ffe7aa':'#fff3d0'),b?'#27465b':'#5c4028',2);
   path(c,'M-5 -14Q-8 -19 -9 -24M-1 -13L-2 -26M4 -16Q7 -20 7 -25',null,b?'#649caa':'#d5a766',1.4)
  })
 });return true;
}
function icon(c,t,size,color){
 if(!prefs.models)return false;
 if(['basic','rose','stinger','leaf'].includes(t)){mark(c,t,0,0,size/(t==='basic'?15.8:19));return true}
 if(t==='prism'||t==='glass'){
  at(c,0,0,t==='prism'?.24:0,size/20,()=>{
   path(c,'M-15 -6L-4 -20L12 -11L15 5L3 20L-11 10Z',color,'#293750',1.8);
   path(c,'M-15 -6L-4 -20L0 -4L-11 10Z','#ffffffa3');
   path(c,'M0 -4L15 5L3 20L-11 10Z','#46307855');
   path(c,'M-4 -20L0 -4L3 19M-15 -6L0 -4L12 -11',null,'#fffcea',1.3);
   if(t==='prism'){path(c,'M-11 9L3 18L12 5',null,'#76ecdb',2);path(c,'M-11 7L2 15L12 3',null,'#fff3af',1.8)}
  });return true
 }
 if(!['windScale','lotusMirror','tideNeedle','starpetal','nectar','lightning'].includes(t))return false;
 at(c,0,0,-.12,size/18,()=>{
  if(t==='starpetal'||t==='lotusMirror'){
   for(let i=0;i<5;i++)at(c,0,0,i*T/5,.82,()=>{
    path(c,t==='lotusMirror'?'M0 0Q-12 -10 0 -22Q12 -10 0 0Z':'M-6 -5L0 -23L6 -5L0 2Z',color,'#42364a',1.7);
    path(c,'M0 -6L0 -17',null,'#fff9d4',1.7)
   });
   oval(c,0,0,6,6,t==='lotusMirror'?'#defdfa':'#ffd085','#715472',1.4)
  }else if(t==='nectar'){
   path(c,'M0 -19C2 -11 14 -5 13 6A13 12 0 0 1 -13 6Q-12 -4 0 -19Z','#f6c464','#6a4121',2);
   path(c,'M-7 5Q-7 0 -3 -4M-7 10Q-4 13 3 13',null,'#fff3bb',2.5)
  }else if(t==='windScale'){
   path(c,'M-16 14Q-16 -15 17 -17L11 -4L6 -3L9 0L1 9Z',color,'#21433d',2);
   path(c,'M-14 13L10 -10M-1 1L0 -7M-5 5L4 4',null,'#43695a',1.5)
  }else{
   path(c,t==='lightning'?'M3 -18L-14 4L-3 4L-8 18L15 -6L4 -5L10 -18Z':'M-15 15L-6 -3L15 -16L4 4Z',color,'#254358',1.9);
   path(c,'M-8 3L7 -7',null,'#fffbde',1.8)
  }
 });return true;
}
function creature(c,m,hit,time,still){
 if(!prefs.models||m.colossus)return false;
 const k=m.t,now=still?0:time+(m.id||0)*.46;
 if(!['ladybug','jelly','coilJelly','trenchRay','windMantis','tidalCrab','canopyWasp','rootBloom'].includes(k))return false;
 c.save();c.scale(hit.rx/30,hit.ry/30);
 if(k==='ladybug')beetle(c,0,-1,now,1.19,0);
 else if(k==='trenchRay'){c.scale(.73,1.14);ray(c,0,0,now,1)}
 else if(k==='jelly'||k==='coilJelly'){
  jelly(c,0,0,now,.99);
  if(k==='coilJelly')for(let j=-2;j<=2;j++)oval(c,j*9,-16+Math.abs(j)*3,2,2,'#fff3c7')
 }else if(k==='windMantis'||k==='canopyWasp'){
  const bee=k==='canopyWasp',edge=bee?'#4d352d':'#233834';
  oval(c,0,5,14,24,bee?'#fcbe57':'#88b970',edge,2.5);
  for(const n of [2,10,19])path(c,'M-11 '+n+'q11 7 22 0',null,bee?edge:'#4a8254',bee?5:2);
  for(const side of [-1,1]){
   c.save();c.scale(side,1);
   path(c,'M3 -22L15 -34L22 -35M9 0L22 7L30 23',null,edge,2.6);
   if(bee)oval(c,18,-2,11,21,'#c1eef5cc','#42616c',1.7,.86+.3*S(now*14));
   else at(c,11,3,m.windup>0?.22:.72+.13*S(now*3),1,()=>{
    path(c,'M2 7Q-2 -10 3 -30Q13 -20 12 -15L8 -17L13 -6Z','#bbe1a3',edge,2);
    path(c,'M3 2L4 -24',null,'#f1f6c1',2)
   });c.restore()
  }
  path(c,'M-20 -21Q0 -35 20 -21L5 -7H-6Z',bee?'#c59342':'#90be68',edge,2);
  for(const s of [-1,1])oval(c,s*13,-20,4,5,edge,'#f0ffb6',1.8)
 }else if(k==='tidalCrab'){
  for(const b of [-1,1])at(c,0,0,0,1,()=>{
   c.scale(b,1);for(let n=0;n<3;n++)path(c,'M17 '+(n*6)+'l12 '+(n*3-3)+'l6 '+(6+2*S(now*5+n)),null,'#642f32',3);
   at(c,25,-14,b*.28,b>0?1.21:.88,()=>path(c,'M-6 7Q-16 -6 -6 -17L-2 -8L7 -17Q17 -4 4 7Z','#e88260','#562f37',2))
  });
  path(c,'M-27 -3L-15 -18L11 -20L28 -6L21 17L-7 23L-25 12Z','#cb6853','#593136',2);
  path(c,'M-24 -4L0 4L23 -7M0 4L-6 20M-12 -16L0 -9L9 -17',null,'#fbb282',2);
  for(const b of [-1,1])oval(c,b*10,-17,3,4,ink,'#fff4cf',2)
 }else{
  for(let i=0;i<7;i++)at(c,0,0,i*T/7+.05*S(now+i),1.32,()=>blade(c,i%2?'#c6dd95':'#ead1c0','#37583e','#849e6c'));
  oval(c,0,0,13,13,'#784f4c','#343e2a',2);
  for(const b of [-1,1])oval(c,b*5,-3,2,4,'#ffefae')
 }
 if(m.hit>0)oval(c,0,0,27,27,'#fffce567');
 c.restore();return true;
}
// Applied after the animated body, in the same local coordinates as its collider.
// Only the real protection/weakness windows move the two shell halves.
const crests={
 guardianGarden:['#733e30','#b3493d','#f5bb68','sprout'],
 guardianOcean:['#563140','#c06166','#ffcf9a','reef'],
 guardianDesert:['#613a23','#c37a30','#ffe7a0','sand'],
 guardianJungle:['#204433','#569863','#cfe891','leaf'],
 guardianHel:['#311e2e','#62404a','#ff9650','lava'],
 guardianAnt:['#532920','#874832','#ffc169','amber'],
 guardianSewer:['#382c4e','#715373','#eac5a3','coil'],
 guardianFactory:['#223846','#467375','#e8bd72','brass'],
 canopyWarden:['#412e27','#865936','#ecc479','bark'],
 tideWarden:['#134151','#398288','#ddf7ca','coral'],
 eclipsePrime:['#342047','#654681','#f6d7a7','orbit']
};
const crestTiles=new Map();
function crest(c,m,shape,t){
 const p=crests[m.t];if(!prefs.models||!p)return;
 const [edge,mid,rim,kind]=p,e=m.encounter;
 const open=e?.phase===2&&e.openUntil>t;
 const sealed=e?.phase===2&&e.index!==0&&!open&&!e.primed&&t>=e.announceUntil;
 // Geometry is fixed for each species and phase. Keep the phase decision live.
 const tile=memo(crestTiles,33,m.t+(open?'o':sealed?'s':'n'),()=>sheet(192,152,g=>{
  g.translate(96,76);g.scale(1.6,1.6);paintCrest(g,edge,mid,rim,kind,open,sealed)
 }));
 c.drawImage(tile,-shape.rx*2,-shape.ry*19/12,shape.rx*4,shape.ry*19/6);
}
function paintCrest(c,edge,mid,rim,kind,open,sealed){
 for(const side of [-1,1]){
  c.save();c.scale(side,1);
  at(c,open?21:sealed?11:16,1,open?.52:-.13,1,()=>{
   if(kind==='leaf'||kind==='sprout'||kind==='sand'||kind==='lava'){
    const shape=kind==='leaf'?'M-7 9Q-13 -13 17 -24Q21 -6 7 9L-1 15Z':
     kind==='sprout'?'M-8 15Q-15 -11 4 -9L14 -23L13 -4Q20 9 -8 15Z':
     kind==='sand'?'M-9 12L-6 -12L9 -17L16 -3L6 15Z':'M-7 14L-12 -5L-4 -19L3 -9L9 -24L14 -2L8 9Z';
    path(c,shape,mid,edge,2);path(c,'M-5 10L1 -3L9 -11M1 -3L0 -8M-2 5L7 1',null,rim,1.7);
   }else if(kind==='reef'||kind==='coral'){
    for(let i=0;i<4;i++)at(c,0,6,i*.43-.46,1,()=>{
     path(c,'M-4 2Q-9 -20 0 -25Q8 -20 4 2Z',mid,edge,1.4);
     path(c,'M0 -19V-3',null,rim,1.4)
    });
    if(side===1)for(const [x,y,r] of [[6,-9,6],[1,-4,4],[11,-2,4],[-4,-12,3]]){
     oval(c,x,y,r,r*.85,rim,edge,1);oval(c,x+1,y,r*.44,r*.35,edge)
    }
   }else if(kind==='brass'||kind==='orbit'){
    if(kind==='brass')at(c,0,0,0,.43,()=>gear(c,palettes.factory,false));
    else{oval(c,0,0,9,17,mid,edge,2,.36);oval(c,0,0,15,7,null,rim,2,-.54);oval(c,0,-3,4,4,rim)}
   }else{
    oval(c,0,0,12,15,mid,edge,2,-.3);
    if(kind==='amber')path(c,'M-7 -3L2 -12L8 -4L4 9L-6 5Z',rim,edge,1.4);
    else for(let j=1;j<=3;j++)oval(c,2-j,2,2.9*j,4*j,null,j===2?edge:rim,1.25,-.3);
    if(kind==='bark')at(c,-5,-9,-.39,.68,()=>blade(c,'#a4bc63',edge,'#fff1b5'));
    if(kind==='coil')path(c,'M-7 10Q17 18 13 -8L10 -16',null,rim,2)
   }
  });c.restore()
 }
 if(sealed)path(c,'M-10 -9H10V1L0 12L-10 1Z',edge,rim,2);
 if(open)path(c,'M0 -12L4 -4L12 0L4 4L0 12L-4 4L-12 0L-4 -4Z','#ffecad',edge,2);
}
function hatching(c,cast){
 if(!prefs.fx)return;
 c.save();c.setLineDash([]);c.beginPath();
 for(const r of [cast.r,cast.inner]){c.moveTo(r,0);c.arc(0,0,r,0,T)}
 c.strokeStyle='#291e35';c.lineWidth=5.5;c.stroke();c.strokeStyle='#ffedab';c.lineWidth=2.6;c.stroke();
 c.clip('evenodd');const r=cast.r;
 c.fillStyle='#862e534a';c.fillRect(-r,-r,r*2,r*2);
 c.beginPath();
 for(let i=-2*r;i<=2*r;i+=17){c.moveTo(i-r,r);c.lineTo(i+r,-r)}
 c.strokeStyle='#2f193f82';c.lineWidth=4;c.stroke();c.strokeStyle='#ffcc9eac';c.lineWidth=1.6;c.stroke();c.restore()
}
function adorn(c,e,q,{low,reduced}){
 if(!prefs.fx||low)return;
 const type=e.type,r=e.radius;
 if(e.resonant&&r>0&&type!=='lightning'){
  for(let j=0;j<4;j++)at(c,0,0,j*PI/2+(reduced?.5:.5+.68*q),r/110,()=>{
   path(c,'M-12 -83Q-6 -101 0 -102Q6 -101 12 -83L0 -89Z','#ffe7a9','#544266',1.4);
   path(c,'M-18 -84Q-32 -73 -39 -76M18 -84Q32 -73 39 -76',null,'#b5f8ec',2)
  })
 }
 if(type==='storm'){
  if(reduced)return;
  const sprites={slash:asset('slash'),star:asset('star'),magic:asset('magic')};
  at(c,0,0,0,r/170,()=>burst(c,sprites,0,0,q,false));
 }else if(type==='lightning'){
  if(!reduced)stamp(c,asset('spark'),e.endX-e.x,e.endY-e.y,60,60,.4,1-q);
 }else if(['portal','volley','heal','barrier','overdrive'].includes(type)){
  const heal=type==='heal',shield=type==='barrier',drive=type==='overdrive';
  for(let j=0;j<6;j++)at(c,0,0,j*T/6+(reduced?0:(drive?-1:1)*q*.77),r/72,()=>{
   if(shield)path(c,'M-28 -58L0 -72L28 -58L20 -42L0 -51L-20 -42Z','#9deafa44','#ebfffd',2);
   else if(heal)at(c,0,-(reduced?48:61-26*q),PI,.87,()=>blade(c,'#eaf6aa','#366f58','#97bc86'));
   else if(drive)path(c,'M-13 -43L0 -70L13 -43L0 -52Z','#ffc0a9','#fff4c0',1.8);
   else path(c,'M-4 -32L0 -68L4 -32L0 -39Z','#aef3ef','#fffce4',1.4)
  });
  if(!reduced)stamp(c,asset(heal?'star':'magic'),0,0,r*1.65,r*1.65,q*.42,.53);
 }
}
function settings(root,refresh,notify){
 const group=document.createElement('section');group.className='tide-settings';
 const labels={silent:'全部静音',scene:'地景与材质',models:'花冠、装备与生物',fx:'魔法纹样',ui:'手记界面',left:'左手操作 · 摇杆在右',audio:'音乐与环境声'};
 const buses={music:'配乐',air:'环境',action:'动作',cues:'预警与归途',touch:'界面'};
 group.innerHTML='<h3>潮汐远征</h3><p>仅保存在这台设备上。「操作与战斗提示」中的战斗音效开关单独控制攻击声和技能声。</p>'+
  Object.entries(labels).map(([k,label])=>'<div class="setting-row"><label for="tide-'+k+'">'+label+'</label><button id="tide-'+k+'" type="button"></button></div>').join('')+
  '<div class="tide-mix">'+Object.entries(buses).map(([k,l])=>'<label>'+l+'<input type="range" min="0" max="100" id="tide-'+k+'" value="'+prefs[k]+'"><output>'+prefs[k]+'</output></label>').join('')+'</div><p id="tideNotice" role="status"></p>';
 root.prepend(group);
 const report=()=>{if(!save())group.querySelector('#tideNotice').textContent='仅本次生效，设备存储不可用。'};
 for(const key of Object.keys(labels)){
  const btn=group.querySelector('#tide-'+key);
  const sync=()=>{btn.textContent=prefs[key]?'开启':'关闭';btn.setAttribute('aria-pressed',String(prefs[key]))};
  sync();btn.onclick=()=>{
   prefs[key]=!prefs[key];
   if((key==='audio'||key==='silent')&&prefs.audio&&!prefs.silent&&!globalThis.PetalScore?.enable()){prefs.audio=false;notify('此浏览器无法播放配乐')}
   document.body.dataset.tide=prefs.ui?'on':'off';document.body.dataset.hand=prefs.left?'left':'right';sync();report();refresh();globalThis.PetalScore?.mix();
  };
 }
 for(const key of Object.keys(buses)){
  const input=group.querySelector('#tide-'+key);
  input.oninput=()=>{prefs[key]=Number(input.value);input.nextElementSibling.value=input.value;report();globalThis.PetalScore?.mix()}
 }
}
function navigation(nav,modal){
 let tabs=document.querySelector('#tideSections');
 if(!prefs.ui||nav.hidden){tabs?.remove();return}
 const groups=[['行装','bag',['bag','workshop','craft','skills','talents','stats']],
  ['旅途','fieldJournal',['fieldJournal','quests','chronicle','map','expedition']],
  ['研究','codex',['codex','probability']],['系统','settings',['settings','help','pause']]];
 if(!tabs){
  tabs=document.createElement('div');tabs.id='tideSections';
  tabs.setAttribute('aria-label','手记分卷');tabs.setAttribute('role','group');
  for(const [name,id] of groups){
   const b=document.createElement('button');b.type='button';b.textContent=name;
   b.onclick=()=>nav.querySelector('[data-panel="'+id+'"]')?.click();tabs.append(b)
  }
  document.querySelector('.panel-head').insertBefore(tabs,document.querySelector('#panelClose'))
 }
 const all=[...nav.querySelectorAll('button')],index=all.findIndex(b=>b.dataset.panel===modal);
 const active=groups.findIndex(g=>g[2].includes(modal));
 [...tabs.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===active)));
 const item=all[index];
 if(item)nav.scrollLeft=Math.max(0,item.offsetLeft-nav.offsetLeft-nav.clientWidth*.4);
}
// Index in the 4x4 gouache atlas, region, object, field note, musical cue.
// The notebook only changes its own page. It cannot grant travel or discovery.
const entries=Object.freeze({
 garden:[0,'花园','一角春天','瓷沿的蓝花缺了一瓣。雨停时，酢浆草把一片叶子搭在了缺口上。','露铃初晴 · 钢琴'],
 ocean:[1,'海洋','潮水的回信','白瓷上也有那朵蓝花。藤壶在旧缺口里搭了家，浪来时，花就完整了一瞬。','礁石回声 · 竖琴'],
 desert:[2,'沙漠','朝西的罐口','半只陶罐接住了整夜的风。罐口迎风的一边磨成了白色，背风处留着一捧细沙。','埋在土里的钟 · 拨弦'],
 jungle:[3,'丛林','叶间小雨','林外早已放晴。雨珠从一层叶尖跳到下一层，最后落进姜花的红盏。','叶脉之上 · 木音'],
 hel:[4,'地狱','慢慢冷下来的山','琉璃般的岩面映着一点橙光。细小的脆响过去，裂口又暗了一寸。','缺了一角的星盘 · 低音'],
 ant:[5,'蚁穴','种壳摇篮','蚁群在空种壳里铺了细沙。睡得最熟的那几粒，明天就要长出脚了。','埋在土里的钟 · 短奏'],
 sewer:[6,'下水道','水位退到这里','弯管的铜绿下留着一圈白盐。蕨叶刚好长到上次水涨的位置。','埋在土里的钟 · 滴水回声'],
 factory:[7,'工厂','空了一拍','传动带经过缺齿处，车间有一瞬安静。听久了，才知道每一次停顿都在同一个地方。','埋在土里的钟 · 偏拍'],
 canopy:[8,'云脊冠层','一封没有地址的信','风把丝带缠在断枝上，白羽倒一直没飞走。从这里往下看，云影在叶子背面。','叶脉之上 · 远钟'],
 blacktide:[9,'黑潮深域','船肋上的花','缆绳还拴得很紧。木梁早已沉入深水，绳结上却开出一小簇蓝绿的海葵。','礁石回声 · 低八度'],
 eclipse:[10,'星蚀裂境','最后一颗星','黄铜环上缺了一角。透过缺口，恰好能看见紫晶深处倒映的星星。','缺了一角的星盘 · 钟琴'],
 aurora:[11,'极光花境','逆风的一朵','晶叶都倒向一边，只有一朵淡紫的小花朝着风来的方向张开。','露铃初晴 · 长音'],
 reef:[12,'镜潮礁域','珊瑚的年轮','珊瑚扇下压着一枚螺壳。把目光沿着壳纹绕回去，就到了潮水最安静的地方。','礁石回声 · 断奏']
});
function illustration(c,id,x,y,w){
 const im=asset('folio');
 if(!im?.naturalWidth)return false;
 const side=im.naturalWidth/4;
 c.drawImage(im,id%4*side+1,Math.floor(id/4)*side+1,side-2,side-2,x-w/2,y-w/2,w,w);
 return true;
}
function fieldNotes(svg,here){
 const data=Object.values(entries),box=document.createElement('section');
 box.className='tide-folio';box.setAttribute('aria-label','沿途手记');
 box.innerHTML='<button type="button" aria-label="上一篇">‹</button><div class="tide-plate" aria-hidden="true"></div><div aria-live="polite"><small></small><h3></h3><p></p></div><button type="button" aria-label="下一篇">›</button>';
 let n=entries[here]?.[0]??0;
 const paint=()=>{
  const [id,zone,title,copy,music]=data[n];
  const style=box.children[1].style;
  style.backgroundPosition=(id%4*100/3)+'% '+(Math.floor(id/4)*100/3)+'%';
  box.querySelector('small').textContent=String(n+1).padStart(2,'0')+' / 13　'+zone+'　·　'+music;
  box.querySelector('h3').textContent=title;
  box.querySelector('p').textContent=copy;
 };
 box.firstElementChild.onclick=()=>{n=(n+data.length-1)%data.length;paint()};
 box.lastElementChild.onclick=()=>{n=(n+1)%data.length;paint()};
 paint();svg.after(box);
}
// An optional specimen page uses the same family and quality-zero icon as combat.
function specimens(root,pets,mobs){
 if(!prefs.ui)return;
 const fold=document.createElement('details');fold.className='tide-specimens';
 fold.innerHTML='<summary>花瓣标本册 · '+Object.keys(pets).length+' 种</summary><label>查看标本 <select aria-label="选择花瓣标本"></select></label><article class="tide-folio"><canvas width="288" height="288" aria-hidden="true"></canvas><div aria-live="polite"><small></small><h3></h3><p></p><p></p></div></article>';
 const select=fold.querySelector('select'),canvas=fold.querySelector('canvas'),c=canvas.getContext('2d');
 for(const [key,d] of Object.entries(pets))select.add(new Option(d.name,key));
 function paint(){
  const key=select.value,d=pets[key];
  c.clearRect(0,0,288,288);
  at(c,144,144,0,1,()=>{if(!icon(c,key,101,d.color))globalThis.PetalArt.fieldPetal(c,key,101,d.color,ink)});
  fold.querySelector('small').textContent='花瓣标本　/　'+String(select.selectedIndex+1).padStart(2,'0');
  fold.querySelector('h3').textContent=d.name;
  fold.querySelector('p').textContent=d.desc;
  const names=Object.values(mobs).filter(m=>m.drop?.includes(key)).map(m=>m.name);
  fold.querySelector('p:last-child').textContent=names.length?'掉落目录 · '+names.join('、'):'请查阅配方与奖励。';
 }
 select.onchange=paint;fold.ontoggle=()=>{if(fold.open)paint()};root.prepend(fold);
}
function atlas(root,zones,here){
 if(!prefs.ui)return;
 const svg=root.querySelector('.world-map');if(!svg)return;
 fieldNotes(svg,here);
 for(const [z] of zones){
  const node=svg.querySelector('[data-map-region="'+z+'"]');
  const label=node?.querySelector('text'),circle=node?.querySelector('.map-node-disc');
  if(!circle||!label)continue;
  const cx=Number(circle.getAttribute('cx')),cy=Number(circle.getAttribute('cy'));
  const ns='http://www.w3.org/2000/svg',plate=document.createElementNS(ns,'image');
  const img=memo(cache,52,'map'+z,()=>sheet(128,128,g=>at(g,64,68,0,1,()=>relic(g,z,z==='garden'?3:1))));
  plate.setAttribute('href',img.toDataURL());plate.setAttribute('x',cx-27);plate.setAttribute('y',cy-27);
  plate.setAttribute('width','54');plate.setAttribute('height','54');plate.style.pointerEvents='none';
  circle.setAttribute('fill',palettes[z][0]);circle.after(plate);
  label.setAttribute('font-size','15');label.setAttribute('stroke','#193333');label.setAttribute('stroke-width','4');
  label.style.paintOrder='stroke';label.style.fontFamily='var(--serif)';
 }
}
globalThis.PetalTide=Object.freeze({atlas,entries,specimens,crest,navigation,prefs,palettes,world,region,rock,crown,icon,creature,hatching,adorn,settings});
})();
