/* Original Petal Realms landscape materials. Fixed sprite cache, no simulation RNG. */
(()=>{'use strict';
const palettes=Object.freeze({
 garden:['#1d4435','#396c48','#80965a','#b7c577','#e7dfac','#354937'],
 ocean:['#174453','#346e72','#649e8e','#9bc9af','#e6ead1','#3a625c'],
 desert:['#5a4139','#86634a','#bd8c63','#dfba81','#f6dba0','#745644'],
 jungle:['#20372c','#315243','#528555','#91a95c','#c9e29e','#323d35'],
 hel:['#241b2d','#503343','#825461','#ad716d','#efae78','#532e43'],
 ant:['#54352b','#744939','#9e6045','#cf955b','#ebbf81','#825739'],
 sewer:['#253f45','#44605d','#719085','#9bbb98','#d3d3a6','#42594f'],
 factory:['#26333d','#445969','#788c99','#a9bac2','#ecdba0','#4b5761'],
 canopy:['#2d4136','#546d4e','#8d9d5d','#bec776','#e9eab4','#415b43'],
 blacktide:['#17243c','#233957','#475c82','#668fa4','#b6dbdc','#30436a'],
 eclipse:['#282443','#474060','#777294','#aaa4be','#ebdeb6','#464365'],
 aurora:['#2b3549','#44596b','#6a899d','#a9cfca','#f3d9ed','#4e5a7b'],
 reef:['#23394f','#364965','#597a9b','#a0bbc3','#f1b8ae','#3e577b']
});
const SIZE=128,LOW=64,proportion=.435,capacity=12,slots=new Map();
const valid=(zone)=>Object.hasOwn(palettes,zone);
const silhouettes=Object.freeze({
 desert:[-.94,.68,-.77,-.18,-.30,-.70,.10,-.89,.64,-.26,.93,.50,.46,.72,-.43,.82],
 jungle:[-.94,.60,-.86,-.30,-.39,-.85,.09,-.56,.36,-.84,.86,-.25,.93,.41,.45,.79,-.38,.65],
 hel:[-.98,.49,-.82,-.39,-.47,-.84,-.30,-.46,.12,-.92,.72,-.67,.95,-.22,.89,.61,.26,.79,-.49,.83],
 ant:[-.94,.43,-.78,-.21,-.61,-.53,-.18,-.81,.25,-.84,.72,-.51,.95,.39,.62,.72,-.45,.83],
 sewer:[-.96,.46,-.96,-.53,-.57,-.79,.47,-.79,.86,-.53,.95,.25,.70,.68,-.56,.79],
 factory:[-.99,.42,-.99,-.37,-.66,-.77,.43,-.77,.92,-.33,.97,.26,.68,.62,-.46,.76],
 canopy:[-.96,.43,-.64,-.42,-.29,-.83,.25,-.86,.68,-.53,.95,.18,.66,.48,.17,.76,-.47,.67],
 blacktide:[-.98,.48,-.91,-.11,-.59,-.73,-.18,-.87,.04,-.50,.39,-.89,.83,-.38,.95,.24,.61,.60,-.52,.79],
 eclipse:[-.97,.42,-.66,-.39,-.31,-.87,.22,-.93,.70,-.56,.93,-.03,.82,.48,.38,.77,-.50,.71],
 aurora:[-.98,.53,-.71,-.29,-.38,-.69,-.02,-.54,.28,-.91,.73,-.61,.96,.06,.73,.57,.22,.83,-.55,.76],
 reef:[-.97,.63,-.89,.04,-.65,-.19,-.48,-.80,-.12,-.47,.21,-.89,.50,-.68,.69,-.16,.91,.08,.96,.58,.37,.82,-.52,.77]
});
function outline(c,zone,variant){
 const profile=silhouettes[zone];
 if(profile){
  if(variant){
   const modified=profile.map((p,i)=>i%2===0?p:Math.max(-.93,Math.min(.91,p+Math.sin(i*1.27)*.07)));
   trace(c,modified);
  }else trace(c,profile);
  c.closePath();return;
 }
 c.beginPath();c.moveTo(-.91,.08);c.bezierCurveTo(-.90,-.5,-.41,-.91,-.05,-.90);
 c.bezierCurveTo(.29,-.98,.74,-.64,.93,-.20);c.bezierCurveTo(.99,.1,.76,.52,.60,.69);
 c.bezierCurveTo(.31,.87,-.43,.93,-.72,.59);c.bezierCurveTo(-.88,.42,-.92,.24,-.91,.08);c.closePath();
}
function trace(c,a){c.beginPath();c.moveTo(a[0],a[1]);for(let i=2;i<a.length;i+=2)c.lineTo(a[i],a[i+1]);}
function bake(zone,variant,detail){
 const size=detail?SIZE:LOW,span=size*proportion;
 const surface=document.createElement('canvas');surface.width=surface.height=size;
 const c=surface.getContext('2d');if(!c)return null;
 const [outlineInk,dark,base,lit,glint,shade]=palettes[zone];
 c.translate(size/2,size/2);c.scale(span,span);if(variant)c.rotate(Math.PI*.69);
 const g=c.createLinearGradient(-.6,-.7,.7,.7);
 g.addColorStop(0,lit);g.addColorStop(.48,base);g.addColorStop(1,dark);
 outline(c,zone,variant);c.fillStyle=g;c.fill();c.strokeStyle=outlineInk;c.lineWidth=.068;c.stroke();
 c.save();outline(c,zone,variant);c.clip();
 if(zone==='desert'||zone==='ant'){
  c.strokeStyle=shade;c.lineWidth=.078;
  for(let i=0;i<(zone==='ant'?3:1);i++){const d=i*.24;trace(c,[-1,.36-d,-.39,.17-d,.08,.3-d,.79,.12-d,1,.29-d]);c.stroke();}
  c.strokeStyle=glint;c.lineWidth=.043;trace(c,[-.78,-.43,-.33,-.48,.02,-.31,.53,-.38]);c.stroke();
 }else if(zone==='ocean'||zone==='blacktide'||zone==='reef'){
  c.strokeStyle=shade;c.lineWidth=.07;
  for(let j=0;j<5;j++){const r=.26+j*.105;c.beginPath();c.ellipse(-.16,.02,r,zone==='blacktide'?r*.46:r,zone==='reef'?.45:0,Math.PI*.92,Math.PI*2.07);c.stroke();}
  c.strokeStyle=glint;c.lineWidth=.03;c.beginPath();c.arc(-.16,.02,.54,Math.PI*1.13,Math.PI*1.68);c.stroke();
  if(zone==='reef'){for(let i=0;i<5;i++){const x=-.5+i*.26;trace(c,[x,.61,x+.08,.21,x-.04,-.13]);c.stroke();}}
 }else if(zone==='sewer'||zone==='factory'){
  c.strokeStyle=shade;c.lineWidth=.08;
  trace(c,[-1,-.32,1,-.32]);c.stroke();trace(c,[-1,.31,1,.31]);c.stroke();
  for(let i=0;i<4;i++){c.fillStyle=glint;c.fillRect(-.55+i*.37,-.19,.07,zone==='factory'?.45:.22);}
 }else if(zone==='eclipse'||zone==='aurora'||zone==='hel'){
  c.strokeStyle=glint;c.lineWidth=.043;
  trace(c,[-.82,.47,-.34,-.15,-.16,.06,.18,-.54,.29,-.10,.73,-.46]);c.stroke();
  c.strokeStyle=shade;c.lineWidth=.09;trace(c,[-.76,.63,-.2,.36,.12,.57,.48,.18,.90,.42]);c.stroke();
  if(zone==='eclipse'){c.strokeStyle=glint;c.beginPath();c.arc(.16,-.23,.26,-2.2,.9);c.stroke();}
 }else{
  c.strokeStyle=shade;c.lineWidth=.06;trace(c,[-.84,.19,-.34,.10,-.15,-.11,.43,-.27,.72,-.49]);c.stroke();
  c.strokeStyle=glint;c.lineWidth=.06;
  for(let i=0;i<5;i++){const x=-.48+i*.19;c.beginPath();c.moveTo(x,.67);c.quadraticCurveTo(x-.18,.38,x+.05,.24);c.stroke();}
  if(zone==='jungle'||zone==='canopy'){
   for(let i=0;i<3;i++){c.beginPath();const x=-.35+i*.33;c.ellipse(x,-.22,.14,.07,zone==='jungle'?-.78:.51,0,Math.PI*2);c.stroke();}
  }
 }
 if(detail){
  // Decor noise has its own fixed seed and is baked once per material.
  let seed=(zone.charCodeAt(1)*479+(variant+1)*52673)>>>0;
  const rng=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296;};
  c.lineWidth=.013;
  for(let i=0;i<64;i++){
   c.strokeStyle=i%3===0?glint:dark;c.globalAlpha=.12+rng()*.22;
   const x=rng()*1.7-.85,y=rng()*1.7-.85;
   trace(c,[x,y,x+.035+rng()*.06,y+.012-rng()*.024]);c.stroke();
  }
 }
 c.restore();
 return surface;
}
function drawRock(c,o,zone,{low=false,pressure=0}={}){
 if(!valid(zone)||typeof document==='undefined'||!Number.isFinite(o?.r)||o.r<=0)return false;
 const variant=(o.kind>>>0)%2,detail=!low&&pressure<2,key=zone+'/'+variant+'/'+detail;
 let sheet=slots.get(key);
 if(sheet)slots.delete(key);
 else {sheet=bake(zone,variant,detail);if(!sheet)return false;if(slots.size>=capacity)slots.delete(slots.keys().next().value);}
 slots.set(key,sheet);
 const z=o.r/proportion;
 c.drawImage(sheet,o.x-z/2,o.y-z/2,z,z);
 return true;
}
globalThis.PetalFieldRestyle=Object.freeze({drawRock,acceptedRegions:Object.freeze(Object.keys(palettes)),cacheCount:()=>slots.size,limits:Object.freeze({textureEdge:SIZE,lowTextureEdge:LOW,cacheVariants:capacity,maxDecodedBytes:capacity*SIZE*SIZE*4})});
})();
