/* Petal Realms frontier rules. Plain data and deterministic calculations for play and QA. */
(() => {
 'use strict';
 const RULESET='frontier-1', CHUNK=1024, LIMIT=999, SUPER=7;
 const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
 const integer=(n,a,b)=>Number.isSafeInteger(n)?clamp(n,a,b):a;
 const ramp=(n,a,b)=>clamp((n-a)/(b-a));
 const base=Object.freeze({width:6800,height:5000,x:3400,y:2500});
 const sizes={garden:[9600,7200],desert:[9600,7200],ocean:[11520,8640],jungle:[11520,8640],ant:[8400,6200],sewer:[8400,6200],factory:[8400,6200],hel:[8400,6200],canopy:[8120,6160],blacktide:[9600,7200],eclipse:[9600,7200]};
 const kinds=Object.freeze({
  ordinary:Object.freeze([0,1,9,3,.095,.12]),
  elite:Object.freeze([.30,1.48,24,12,.135,.21]),
  champion:Object.freeze([.59,2.25,42,18,.165,.28]),
  guardian:Object.freeze([.80,3.50,100,55,.185,.36]),
  apex:Object.freeze([1,4.60,125,55,.205,.42])
 });
 const regions=Object.freeze({
  canopy:Object.freeze({name:'云脊冠层',en:'CANOPY',anchor:'jungle',requires:Object.freeze(['jungle']), range:Object.freeze([180,430]), boss:430,
   flavor:'读风切过树冠，拉开根网再打断', bg:'#264e42',accent:'#c1e6a6',wall:'#163326',seed:1017, mob:Object.freeze(['windMantis','rootBloom','canopyWasp','canopyWarden'])}),
  blacktide:Object.freeze({name:'黑潮深域',en:'BLACKTIDE',anchor:'ocean',requires:Object.freeze(['ocean','canopy']),range:Object.freeze([430,799]),boss:760,
   flavor:'潮汐预警、双节点破盾与珊瑚撤退线', bg:'#143f4d',accent:'#94e7d0',wall:'#123044',seed:1942,mob:Object.freeze(['tidalCrab','coilJelly','trenchRay','tideWarden'])}),
  eclipse:Object.freeze({name:'星蚀裂境',en:'ECLIPSE',anchor:'hel',requires:Object.freeze(['blacktide']),range:Object.freeze([800,990]),boss:999,
   flavor:'外圈走位、内环共振、原初守卫',bg:'#302c49',accent:'#d9bdfb',wall:'#211d33',seed:2761,mob:Object.freeze(['riftStalker','orbitDrone','eclipseBloom','eclipsePrime'])})
 });
 const wings=Object.freeze({ocean:Object.freeze([95,145]),jungle:Object.freeze([135,195])});
 const lines=Object.freeze({
  ring:Object.freeze(['轮击', '环击伤害', .24]),
  ward:Object.freeze(['甲壁', '守势额外减伤', .10]),
  arcane:Object.freeze(['潮法', '法术伤害', .22]),
  wind:Object.freeze(['疾风', '移速', .08]),
  bloom:Object.freeze(['复苏', '有效治疗', .20]),
  trace:Object.freeze(['觅迹', '勘察距离', .35])
 });
 const legacyLevel=p=>35+Math.floor(18*p+.9*p*p);
 const reference=l=>Math.round(Math.min(l,120+.78*(l-120)));
 const points=l=>Math.max(0,Math.floor((clamp(l,1,LIMIT)-61)/3));
 const gain=n=>-Math.expm1(-clamp(n,0,120)/32)/-Math.expm1(-120/32);
 function xpNeed(p) {
  if(p>=LIMIT)return 0;
  // Exact rational ceiling; floating point can add one at integer thresholds (e.g. level 70).
  const d=10000*500*249, a=5500+1800*p+93*p*p;
  const b=100*500*249+45*249*clamp(p-250,0,500)+65*500*clamp(p-750,0,249);
  return Math.floor((a*b+d-1)/d);
 }
 function xpAward(p,l,kind) {
  if(p>=LIMIT)return 0;
  const e=Math.min(p,806),d=reference(l)-e;
  const factor=d>=0?1+.15*Math.min(1,d/Math.max(25,.2*e)):.18+.82*Math.exp(d/Math.max(18,.21*e));
  return Math.round((24+4*l+.014*l*l)*kinds[kind][1]*factor);
 }
 function migrateXP(level,xp,oldNeed=legacyLevel(level)){
  const next=xpNeed(level);
  return next?Math.min(next-1,Math.floor(clamp((Number.isFinite(xp)?xp:0)/Math.max(1,oldNeed))*next)):0;
 }
 function progress(raw,level) {
  let budget=points(level);
  const ranks={};
  for(const k of Object.keys(lines)){
   ranks[k]=Math.min(budget,integer(raw?.ranks?.[k],0,120));
   budget-=ranks[k];
  }
  const cooldowns={};
  for(const k of Object.keys(regions)) {
   const value=integer(raw?.cooldowns?.[k],0,4102444800000);
   if(value)cooldowns[k]=value;
  }
  return {ruleset:RULESET,growth:raw?.growth===true,ranks,honor:level===LIMIT?integer(raw?.honor,0,999999999):0,
   site:Object.hasOwn(regions,raw?.site)?raw.site:null,
   eventSlot:integer(raw?.eventSlot,0,9000000),cooldowns};
 }
 function enterable(id,guardians) {
  return !Object.hasOwn(regions,id)||regions[id].requires.some(k=>integer(guardians?.[k],0,1e6)>0);
 }
 function resumeSite(saved,meta,guardians,enabled) {
  return enabled&&Object.hasOwn(regions,meta?.site)&&regions[meta.site].anchor===saved&&enterable(meta.site,guardians)?meta.site:saved;
 }
 function anchor(id){return Object.hasOwn(regions,id)?regions[id].anchor:id}
 function validRecord(payload){
  const raw=payload.frontier;
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||raw.ruleset!==RULESET||typeof raw.growth!=='boolean')return false;
  const next=progress(raw,payload.p.level), same=(a,b)=>a&&typeof a==='object'&&!Array.isArray(a)&&
   Object.keys(a).length===Object.keys(b).length&&Object.keys(b).every(k=>Object.hasOwn(a,k)&&a[k]===b[k]);
  const validXP=!raw.growth||(payload.p.level===LIMIT?payload.p.xp===0:
   Number.isSafeInteger(payload.p.xp)&&payload.p.xp>=0&&payload.p.xp<xpNeed(payload.p.level));
  return Object.keys(raw).length===Object.keys(next).length&&raw.site===next.site&&
   raw.honor===next.honor&&raw.eventSlot===next.eventSlot&&same(raw.ranks,next.ranks)&&same(raw.cooldowns,next.cooldowns)&&
   validXP&&
   (raw.site===null||resumeSite(payload.zone,raw,payload.guardians,payload.settings?.expeditions===true)===raw.site);
 }
 function preserves(before,after) {
  if(!before)return true;
  return !!after&&(!before.growth||after.growth===true)&&after.eventSlot>=before.eventSlot&&
   Object.keys(regions).every(id=>(after.cooldowns?.[id]||0)>=(before.cooldowns?.[id]||0));
 }
 function geometry(id,enabled) {
  if(!enabled||!Object.hasOwn(sizes,id))return base;
  const [width,height]=sizes[id];
  return {width,height,x:Object.hasOwn(regions,id)?1200:base.x,y:Object.hasOwn(regions,id)?height/2:base.y};
 }
 function routeLevel(id,fraction) {
  const [a,b]=regions[id]?.range||wings[id]||[1,100];
  return Math.floor(a+(b-a)*ramp(fraction,.16,.91));
 }
 function monsterStats(level,kind,affix=0) {
  const [threat,,baseTTK,late,contact,arcane]=kinds[kind], t=(level-1)/998, a=clamp(affix);
  const r=Math.min(level,120+.78*(level-120)), h=Math.round(100+7*(r-1)), dps=45+1.25*r+.0019*r*r,k=360+.85*r;
  const targetPhysical=Math.min(.55,.06+.41*t+.065*threat+.035*a);
  const targetArcane=Math.min(.55,.025+.35*t+.065*threat+.055*a);
  const armor=Math.round(k*targetPhysical/(1-targetPhysical)),ward=Math.round(k*targetArcane/(1-targetArcane));
  const physical=Math.min(.55,armor/(armor+k)),magic=Math.min(.55,ward/(ward+k)),ttk=baseTTK+late*t;
  return {hp:Math.max(1,Math.round(ttk*dps*(.6*(1-physical)+.4*(1-magic)))),physical,magic,armor,ward,
   contact:Math.round(contact*h),arcane:Math.round(arcane*h),ttk,dps,reference:reference(level)};
 }
 function dropCap(l,kind,eligible) {
  return !eligible||l<760||!['champion','guardian','apex'].includes(kind)?SUPER:(l>=900&&kind==='apex'?9:8);
 }
 function lootTails(l,kind,affix,eligible) {
  const q=.68*(l-1)/998+.22*kinds[kind][0]+.10*clamp(affix),cap=dropCap(l,kind,eligible);
  const raw=[1,.46+.46*q,.16+.50*q**1.24,.042+.39*q**1.64,.009+.26*q**1.95,.001+.151*q**2.35,.0003+.117*q**2.4,
   (.005+.041*q)*ramp(l,150,999)**1.3,
   (.0015+.0095*q)*(.12+.88*ramp(l,759,999)**1.4),
   (.00015+.00185*q)*(.08+.92*ramp(l,899,999)**1.55)];
  let last=1;
  return raw.map((v,i)=>last=i<=cap?Math.min(last,v):0);
 }
 function roll(l,kind,affix,eligible,u){
  const tail=lootTails(l,kind,affix,eligible);
  for(let i=tail.length-1;i>=1;i--)if(u<tail[i])return i;
  return 0;
 }
 // Persistable combat is browser-side. Its call site has no way to promote eligibility.
 const liveDrop=(l,kind,affix,u)=>roll(l,kind,affix,false,u);
 const previewDrop=(l,kind,affix,u)=>roll(l,kind,affix,true,u);
 function activeChunks(x,y,dims) {
  const cells=[],mx=Math.ceil(dims.width/CHUNK),my=Math.ceil(dims.height/CHUNK);
  for(let iy=Math.floor(y/CHUNK)-1;iy<=Math.floor(y/CHUNK)+1;iy++)
   for(let ix=Math.floor(x/CHUNK)-1;ix<=Math.floor(x/CHUNK)+1;ix++)
    if(ix>=0&&iy>=0&&ix<mx&&iy<my) cells.push({ix,iy,id:ix+','+iy});
  return cells;
 }
 function random(seed) {
  let x=seed|0;
  return ()=>{x=(x+0x6d2b79f5)|0;let t=Math.imul(x^(x>>>15),1|x);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296};
 }
 function zoneSeed(id){let value=17;for(const c of id)value=Math.imul(value,31)+c.charCodeAt(0);return value}
 function terrainChunk(id,ix,iy,seedSalt=0,extendedWidth=0) {
  const r=random(zoneSeed(id)+ix*48611+iy*13309+seedSalt),w=geometry(id,true);
  function point(inset){return {x:ix*CHUNK+inset+r()*(CHUNK-2*inset),y:iy*CHUNK+inset+r()*(CHUNK-2*inset)}}
  const inside=p=>p.x>120&&p.y>120&&p.y<w.height-120&&
   (p.x<w.width-120||p.x>=w.width&&p.x<extendedWidth-120);
  const rocks=Array.from({length:5},()=>({...point(100),r:24+r()*32,a:r()*6.28,kind:Math.floor(r()*3)})).filter(inside);
  const decor=Array.from({length:20},()=>({...point(28),s:3+r()*12,a:r()*6.28,type:Math.floor(r()*5)})).filter(inside);
  const spawns=Array.from({length:3},()=>({...point(135),affix:r(),roll:r()})).filter(inside);
  return {rocks,decor,spawns};
 }
 const anomalies=Object.freeze({
  tide:Object.freeze({name:'潮汐逆转',warning:6,shape:'band',damage:.19,color:'#7de0f3'}),
  star:Object.freeze({name:'星落潮',warning:5,shape:'circle',damage:.23,color:'#edb3ff'}),
  rift:Object.freeze({name:'裂隙风暴',warning:6,shape:'band',damage:.20,color:'#f1c6a5'}),
  wounded:Object.freeze({name:'受伤守卫',warning:0,shape:'choice',damage:0,color:'#bbf6c2'}),
  merchant:Object.freeze({name:'巡游花商',warning:0,shape:'choice',damage:0,color:'#f1dc9c'}),
  pollen:Object.freeze({name:'花粉迁徙',warning:0,shape:'trail',damage:0,color:'#d6e6a6'}),
  aurora:Object.freeze({name:'棱光环',warning:2,shape:'annulus',damage:1,color:'#f9d191',inner:48,outer:168})
 });
 function cast(id,p,limit,time) {
  const e=anomalies[id];
  // A marked band always leaves unmarked lanes. Targets cannot follow a player after cast.
  if(e.shape==='annulus')return {id,x:p.x,y:p.y,r:e.outer,inner:e.inner,impact:time+e.warning,
   until:time+e.warning,resolved:false};
  return {id,x:clamp(p.x,130,Math.max(130,limit-130)),y:p.y,r:id==='tide'?126:id==='rift'?104:116,
   width:e.shape==='band'?390:0,impact:time+e.warning,until:time+e.warning+(e.damage?4:22),resolved:false};
 }
 function hazardAt(c,x,y){
  if(anomalies[c.id].shape==='band')return Math.abs(x-c.x)<=c.width&&Math.abs(y-c.y)<=c.r;
  const distance=Math.hypot(x-c.x,y-c.y);
  return distance<=c.r&&(anomalies[c.id].shape!=='annulus'||distance>=c.inner);
 }
 function encounter(index,x,y,phases=null) {
  return {index,x,y,phase:1,phases,announceUntil:0,nodes:[{x:x-175,y:y+115,done:false},{x:x+175,y:y+115,done:false}],openUntil:0,primed:false};
 }
 function advanceEncounter(e,h,time) {
  if(!e.phases){e.phase=h<=.34?3:h<=.76+1e-12?2:1;return false}
  const next=e.phases[e.phase+1];
  if(!next||h>next.threshold+1e-12||time<e.announceUntil)return false;
  e.phase=next.id;e.announceUntil=time+next.telegraph;
  return true;
 }
 function encounterGuard(e,h,time) {
  advanceEncounter(e,h,time);
  if(e.phase!==2||e.index===0)return false;
  if(e.openUntil!==0&&e.openUntil<=time){
   for(const node of e.nodes)node.done=false;
   e.openUntil=0;
  }
  return time>=e.openUntil;
 }
 function openNode(e,p,time) {
  if(e.phase!==2||e.index===0||time<e.openUntil||time<e.announceUntil)return false;
  const node=e.nodes.find(n=>!n.done&&Math.hypot(n.x-p.x,n.y-p.y)<=68);
  if(!node)return false;
  node.done=true;
  if(e.nodes.every(n=>n.done)){e.openUntil=time+4;e.primed=true}
  return true;
 }
 globalThis.PetalFrontier=Object.freeze({RULESET,CHUNK,LIMIT,SUPER,kinds,regions,wings,lines,anomalies,reference,points,gain,
  xpNeed,xpAward,migrateXP,progress,validRecord,enterable,resumeSite,anchor,preserves,geometry,routeLevel,monsterStats,dropCap,lootTails,liveDrop,previewDrop,
  activeChunks,terrainChunk,zoneSeed,random,cast,hazardAt,encounter,advanceEncounter,encounterGuard,openNode});
})();
