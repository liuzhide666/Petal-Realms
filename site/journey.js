/* Journey decisions and hard limits. No DOM, random draws or save writes. */
(() => {
 'use strict';
 const maxLevel=999, stackLimit=99999, batchLimit=5;

 function awardExperience(level,xp,gain,xpNeed) {
  if(level>=maxLevel)return {level,xp};
  xp=Math.min(1e9,xp+gain);
  while(level<maxLevel&&xp>=xpNeed(level)){xp-=xpNeed(level);level++}
  return {level,xp};
 }

 function craftBounds(stock,space,rate,mode) {
  if(stock<5||space<1||rate<=0)return {attempts:0,spent:0,products:0};
  const limit=mode==='all'?Infinity:mode==='batch'?batchLimit:1;
  const attempts=rate===1
   ?Math.min(limit,Math.floor(stock/5),space)
   :Math.min(limit,stock-4);
  const products=Math.min(space,Math.floor(stock/5),attempts);
  const spent=rate===1?5*attempts:Math.min(stock,4*attempts+products);
  return {attempts,spent,products};
 }

 function shortestRoutes(zones,from) {
  if(!Object.hasOwn(zones,from))return ()=>[];
  const parents=new Map([[from,null]]),queue=[from];
  for(let i=0;i<queue.length;i++){
   for(const [next] of zones[queue[i]].ports){
    if(!parents.has(next)&&Object.hasOwn(zones,next)){parents.set(next,queue[i]);queue.push(next)}
   }
  }
  return to=>{
   if(!parents.has(to))return [];
   const path=[];
   for(let node=to;node!==null;node=parents.get(node))path.push(node);
   return path.reverse();
  };
 }
 const shortestRoute=(zones,from,to)=>shortestRoutes(zones,from)(to);

 // Passage rejoining is one navigation operation, independent of physics and persistence.
 const passageRadius=28, passageJoinRadius=165;
 function lineProjection(p,a,b) {
  const dx=b.x-a.x,dy=b.y-a.y,len2=dx*dx+dy*dy;
  const t=len2?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/len2)):0;
  return (p.x-a.x-t*dx)**2+(p.y-a.y-t*dy)**2;
 }
 function passageLineClear(actor,to,{width,height},rocks=[],hazards=[]) {
  const edge=actor.r+27;
  if([actor,to].some(p=>p.x<edge||p.x>width-edge||p.y<edge||p.y>height-edge))return false;
  return rocks.every(o=>lineProjection(o,actor,to)>=(o.r+actor.r+1)**2)
   &&hazards.every(h=>lineProjection(h,actor,to)>(h.radius+actor.r)**2);
 }
 function passageJoin(points,actor,portal,bounds,rocks=[],hazards=[],previous=null) {
  if(!points.length||!portal)return null;
  const end=points.length-1,min=previous??0;
  // The real gate owns its dwell and reports arrival; never replace its counter.
  if(portalProximity([portal],actor).close)return end;
  const clear=i=>passageLineClear(actor,points[i],bounds,rocks,hazards);
  const anchors=points.map((p,i)=>({i,d:Math.hypot(actor.x-p.x,actor.y-p.y)}))
   .filter(x=>x.d<=passageRadius).sort((a,b)=>a.d-b.d||a.i-b.i);
  if(anchors.length){
   const i=Math.min(end,anchors[0].i+1);
   return i>=min&&clear(i)?i:null;
  }
  const legs=points.slice(1).map((b,i)=>({i:i+1,d:Math.sqrt(lineProjection(actor,points[i],b))}))
   .filter(x=>x.i>=min&&x.d<=passageJoinRadius).sort((a,b)=>a.d-b.d||a.i-b.i);
  if(!legs.length)return null;
  // Near a fork, preserve the current leg when it is a comparably good and clear match.
  const near=legs.filter(x=>x.d<=legs[0].d+passageRadius);
  if(previous!==null&&near.some(x=>x.i===previous)&&clear(previous))return previous;
  return near.find(x=>clear(x.i))?.i??null;
 }
 const portalHold=.9;
 const portalRadius=(portal,actor)=>portal.r+actor.r*.42;
 function portalProximity(portals,actor) {
  let near=null,gap=126;
  for(const portal of portals){
   const clearance=Math.hypot(portal.x-actor.x,portal.y-actor.y)-portalRadius(portal,actor);
   if(clearance<0)return { close:portal,near,gap };
   if(clearance<gap){near=portal;gap=clearance}
  }
  return { close:null,near,gap };
 }
 // A deck rotation permutes whole physical arrays. No item is copied or minted.
 function rotateDecks(state,target){
  const sets=[state.slots,state.backupSlots];
  if(state.thirdSlots?.length)sets.push(state.thirdSlots);
  const size=sets.length;
  if(![target,state.deck].every(i=>Number.isInteger(i)&&i>=0&&i<size))return null;
  const index=(target-state.deck+size)%size;
  return {deck:target,slots:sets[index],backupSlots:sets[(index+1)%size],
   thirdSlots:size===3?sets[(index+2)%size]:null};
 }
 function prepareThird(source,items){
  if(!Array.isArray(items)||items.length<6||items.length>10)return null;
  const bag={...source},slots=[];
  for(const {t,r} of items){
   const key=t+'@'+r;
   if(!Number.isInteger(bag[key])||bag[key]<1)return null;
   if(--bag[key]===0)delete bag[key];
   slots.push({t,r});
  }
  return {bag,slots};
 }
 globalThis.PetalJourney=Object.freeze({rotateDecks,prepareThird,maxLevel,stackLimit,batchLimit,awardExperience,craftBounds,shortestRoute,shortestRoutes,
  passageRadius,passageLineClear,passageJoin,portalHold,portalRadius,portalProximity});
})();
