/* Expedition encounters and projected ground art. Collision always uses world units. */
(() => {
 'use strict';
 const F=globalThis.PetalFrontier;
 const enemies=Object.freeze({
  windMantis:{name:'剪风螳螂',ai:'rush',style:'kite',color:'#a1de80',art:'mantis',size:31,speed:121,drop:['windScale','leaf','claw']},
  rootBloom:{name:'根网花精',ai:'ranged',style:'snare',color:'#d6dfa1',art:'healerBloom',size:35,speed:68,drop:['lotusMirror','root','iris']},
  canopyWasp:{name:'云脊巡风者',ai:'ranged',style:'kite',color:'#efcb87',art:'wasp',size:38,speed:112,drop:['windScale','stinger','rose']},
  canopyWarden:{name:'树冠守望',ai:'chase',style:'snare',color:'#f1d597',art:'mantis',size:54,speed:80,guardian:true,drop:['windScale','lotusMirror','root']},
  tidalCrab:{name:'玄壳裂潮蟹',ai:'chase',style:'guard',color:'#d99d92',art:'crab',size:33,speed:78,drop:['lotusMirror','shell','claw']},
  coilJelly:{name:'渊灯水母',ai:'ranged',style:'pulse',color:'#9ad7f6',art:'jelly',size:33,speed:68,drop:['tideNeedle','lightning','bubble']},
  trenchRay:{name:'潜潮猎手',ai:'rush',style:'pulse',color:'#83e1d3',art:'jelly',size:40,speed:111,drop:['tideNeedle','windScale','starpetal']},
  tideWarden:{name:'黑潮守卫',ai:'chase',style:'guard',color:'#a9edee',art:'crab',size:59,speed:84,guardian:true,drop:['tideNeedle','lotusMirror','shell']},
  riftStalker:{name:'星蚀猎行者',ai:'rush',style:'kite',color:'#c6a1f0',art:'spider',size:35,speed:123,drop:['windScale','glass','poison']},
  orbitDrone:{name:'裂境卫星',ai:'ranged',style:'pulse',color:'#e8afdf',art:'drone',size:41,speed:96,drop:['tideNeedle','prism','gear']},
  eclipseBloom:{name:'暗星花罅',ai:'ranged',style:'snare',color:'#edbbac',art:'sporeBloom',size:37,speed:56,drop:['lotusMirror','bloom','magma']},
  eclipsePrime:{name:'原初守卫',ai:'chase',style:'guard',color:'#e6c4f6',art:'mechaSpider',size:66,speed:90,guardian:true,drop:['tideNeedle','lotusMirror','windScale']}
 });
 for(const data of Object.values(enemies)){Object.freeze(data.drop);Object.freeze(data)}
 const lotusMirror=Object.freeze({incoming:.68,reload:3.8});
 const petals=Object.freeze({
  tideNeedle:Object.freeze({name:'潮针',glyph:'➷',color:'#8ee1ed',hp:28,dmg:22,cd:2.9,size:16,desc:'周期发射潮针，法术伤害；交战距离越远，越需要保持视野。'}),
  lotusMirror:Object.freeze({name:'莲镜',glyph:'◈',color:'#b7bdf4',hp:44,dmg:8,cd:lotusMirror.reload,size:18,desc:'完整时抵挡一次成功命中的法术伤害，承伤乘 '+lotusMirror.incoming+'，随后装填。法术属性的场地冲击也能触发。'}),
  windScale:Object.freeze({name:'风鳞',glyph:'❧',color:'#c0ecab',hp:26,dmg:11,cd:2.5,size:15,desc:'每片完整风鳞提高 3% 移速，最多 9%；破损时暂时失去加成。'})
 });
 const oldArt=Object.freeze({canopy:'jungle',blacktide:'ocean',eclipse:'hel'});
 function actor(id,t,level,kind,affix,x,y,at,uid){
  const d=enemies[t],s=F.monsterStats(level,kind,affix);
  const isColossus=t==='tideWarden';
  const V=globalThis.PetalVisuals;
  const bodyR=V?Math.round(V.bodyRadius({r0:isColossus?enemies.tidalCrab.size:d.size,L0:F.regions[id]?.range?.[0]||180,L:Math.max(1,level),tier:isColossus?'colossus':kind==='apex'?'guardian':kind,Q:isColossus?V.relativeThreat({ehp:s.hp,dps:s.arcane,refEhp:26000,refDps:450}):1})):d.size;
  return {id:uid,t,art:d.art,x,y,r:bodyR,colossus:isColossus,level,rank:Math.min(7,Math.floor(level/135)),band:Math.min(6,Math.floor(level/145)),
   hp:s.hp,max:s.hp,dmg:s.contact,speed:d.speed,facing:0,a:0,turn:1.7,shoot:2.3,hit:0,calmed:0,home:{x,y},
   poisonTime:0,poison:0,stunUntil:0,chargeFor:0,specialAt:at+4+(uid%5)*.5,tier:kind==='ordinary'?0:1,
   frontier:{zone:id,kind,affix,stats:s,style:d.style},encounter:d.guardian?F.encounter(kind==='apex'?2:1,x,y,isColossus?globalThis.PetalExpansion?.BOSS_PHASES:null):null};
 }
 function portalPlan(id,enabled) {
  if(!enabled)return [];
  const {width:w,height:h,x,y}=F.geometry(id,true);
  if(id==='ocean') return [['blacktide',9130,3300]];
  if(id==='jungle')return [['canopy',9130,3330]];
  if(id==='canopy')return [['jungle',x-330,y],['blacktide',w-460,h*.76]];
  if(id==='blacktide')return [['ocean',x-330,y],['canopy',x-330,y+275],['jungle',x-330,y-275],['eclipse',w-480,h*.76]];
  if(id==='eclipse')return [['blacktide',x-330,y]];
  return [];
 }
 function siteBoss(id) {
  const d=F.regions[id], w=F.geometry(id,true);
  return d?{t:d.mob[3],x:w.width*.82,y:w.height*.52,level:d.boss,kind:id==='eclipse'?'apex':'guardian',
   affix:id==='eclipse'?1:id==='blacktide'?.7:.52}:null;
 }
 function block(ctx,o,zone,reduced) {
  const palette=zone==='eclipse'?['#3b304f','#826594','#af88b7']:zone==='blacktide'||zone==='ocean'
   ?['#215467','#4d8c92','#9ad3ba']:['#294637','#678b60','#b5cc83'];
  const height=o.r*(.65+.25*(o.kind%3)),s=o.r;
  ctx.save();ctx.translate(o.x,o.y);
  ctx.beginPath();ctx.ellipse(s*.18,s*.32,s*1.15,s*.71,0,0,Math.PI*2);ctx.fillStyle='#111b293e';ctx.fill();
  ctx.beginPath();ctx.moveTo(-s,-height*.8);ctx.lineTo(-s,0);ctx.lineTo(-s*.48,s*.66);
  ctx.lineTo(s*.64,s*.58);ctx.lineTo(s,0);ctx.lineTo(s,-height*.8);ctx.closePath();ctx.fillStyle=palette[0];ctx.fill();
  ctx.beginPath();ctx.moveTo(-s,-height*.8);ctx.lineTo(-s*.58,-height*1.22);ctx.lineTo(s*.5,-height*1.22);
  ctx.lineTo(s,-height*.8);ctx.lineTo(s*.64,s*.58-height*.8);ctx.lineTo(-s*.48,s*.66-height*.8);ctx.closePath();
  ctx.fillStyle=palette[1];ctx.strokeStyle=palette[2]+'a0';ctx.lineWidth=1.5;ctx.fill();ctx.stroke();
  if(!reduced){ctx.beginPath();ctx.moveTo(-s*.43,-height*.98);ctx.lineTo(s*.48,-height*.98);ctx.strokeStyle=palette[2];ctx.stroke()}
  ctx.restore();
 }
 function ground(ctx,cast,time,label) {
  const d=F.anomalies[cast.id],remain=cast.impact-time;
  ctx.save();ctx.translate(cast.x,cast.y);
  ctx.lineWidth=3;ctx.strokeStyle=d.color;ctx.fillStyle=d.color+(remain>0?'2a':'4a');ctx.setLineDash(remain>0?[10,8]:[]);
  ctx.beginPath();
  if(d.shape==='band')ctx.rect(-cast.width,-cast.r,cast.width*2,cast.r*2);
  else{
   ctx.arc(0,0,cast.r,0,Math.PI*2);
   if(d.shape==='annulus'){ctx.moveTo(cast.inner,0);ctx.arc(0,0,cast.inner,0,Math.PI*2)}
  }
  ctx.fill('evenodd');ctx.stroke();ctx.setLineDash([]);
  if(d.shape==='annulus')globalThis.PetalTide?.hatching(ctx,cast);
  ctx.fillStyle='#fcfff6';ctx.strokeStyle='#122332';ctx.lineWidth=4;ctx.textAlign='center';ctx.font='700 16px system-ui';
  const caption=(label||d.name)+(remain>0?' · '+remain.toFixed(1)+' 秒':'');
  const labelY=d.shape==='annulus'?-cast.r-10:5;
  ctx.strokeText(caption,0,labelY);ctx.fillText(caption,0,labelY);
  if(d.shape==='annulus'){
   ctx.font='600 12px system-ui';ctx.fillStyle='#cff5dc';
   const hintY=globalThis.PetalTide?.prefs.fx?-cast.inner-8:4;
   const hint=globalThis.PetalTide?.prefs.fx?'↓ 安全内环 ↓':'安全内环';
   ctx.strokeText(hint,0,hintY);ctx.fillText(hint,0,hintY);
  }
  ctx.restore();
 }
 function markNode(ctx,n) {
  ctx.save();ctx.translate(n.x,n.y);ctx.strokeStyle=n.done?'#94dea8':'#fcdb8c';ctx.fillStyle=n.done?'#6098714b':'#cfac4945';ctx.lineWidth=4;
  ctx.beginPath();ctx.arc(0,0,37,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle='#fcfff4';ctx.textAlign='center';ctx.font='700 15px system-ui';ctx.fillText(n.done?'已压制':'守势压制',0,5);ctx.restore();
 }
 function creature(ctx,m,shape,time,reduced,low) {
  if(globalThis.PetalVisuals&&globalThis.PetalVisuals.drawFamilyCreature(ctx,m,shape,time,reduced,low))return;
  const def=enemies[m.t],r=m.r,wing=def.style==='kite',shell=def.style==='guard',big=def.guardian;
  const color=def.color,pulse=reduced?0:Math.sin(time*3+(m.id||0));
  ctx.save();
  if(big){
   ctx.strokeStyle=color+'8c';ctx.lineWidth=2;
   ctx.setLineDash([8,6]);ctx.beginPath();ctx.arc(0,0,r*1.11,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
  }
  for(const side of [-1,1]){
   ctx.beginPath();ctx.moveTo(side*r*.34,-r*.23);
   ctx.quadraticCurveTo(side*r*(wing?1.36:1.12),-r*.86+pulse*r*.07,side*r*(wing?1.32:1.02),-r*.15);
   ctx.quadraticCurveTo(side*r*.98,r*.59,side*r*.38,r*.5);ctx.closePath();
   ctx.fillStyle=color+'59';ctx.strokeStyle=color+'b0';ctx.lineWidth=2;ctx.fill();ctx.stroke();
  }
  ctx.beginPath();ctx.ellipse(0,0,shape.rx,shape.ry,0,0,Math.PI*2);
  if(low)ctx.fillStyle=color;
  else{
   const g=ctx.createRadialGradient(-r*.27,-r*.32,0,0,0,r);
   g.addColorStop(0,'#fbffe4');g.addColorStop(.34,color);g.addColorStop(1,'#234758');ctx.fillStyle=g;
  }
  ctx.strokeStyle='#1a394b';ctx.lineWidth=2.6;ctx.fill();ctx.stroke();
  if(shell||big){
   ctx.strokeStyle='#effedea0';ctx.lineWidth=2.1;
   for(const x of [-.44,-.13,.22,.49]){
    ctx.beginPath();ctx.moveTo(x*r,-r*.58);ctx.quadraticCurveTo(x*r*.87,r*.03,x*r*.68,r*.58);ctx.stroke();
   }
  }
  ctx.fillStyle='#142938';
  for(const x of [-.20,.20]){ctx.beginPath();ctx.arc(x*r,-r*.30,r*.082,0,Math.PI*2);ctx.fill()}
  ctx.fillStyle='#ffedbb';
  ctx.beginPath();ctx.arc(0,r*.17,r*(big?.17:.085),0,Math.PI*2);ctx.fill();
  ctx.restore();
 }
 function camp(ctx,x,y,label) {
  ctx.save();ctx.translate(x,y);ctx.lineWidth=2;
  ctx.fillStyle='#a0f0ce0f';ctx.strokeStyle='#a0f0ce84';ctx.setLineDash([10,9]);
  ctx.beginPath();ctx.arc(0,0,265,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.setLineDash([]);ctx.strokeStyle='#121f31';ctx.fillStyle='#d4f2d7';
  ctx.textAlign='center';ctx.font='700 20px system-ui';ctx.lineWidth=4;ctx.strokeText(label,0,-218);ctx.fillText(label,0,-218);
  ctx.restore();
 }
 globalThis.PetalFrontierWorld=Object.freeze({enemies,petals,lotusMirror,oldArt,actor,portalPlan,siteBoss,block,ground,markNode,creature,camp});
})();
