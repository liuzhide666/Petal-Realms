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
 globalThis.PetalJourney=Object.freeze({maxLevel,stackLimit,batchLimit,awardExperience,craftBounds,shortestRoute,shortestRoutes,
  portalHold,portalRadius,portalProximity});
})();
