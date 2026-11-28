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

 function shortestRoute(zones,from,to) {
  if(!Object.hasOwn(zones,from)||!Object.hasOwn(zones,to))return [];
  const parents=new Map([[from,null]]),queue=[from];
  for(let i=0;i<queue.length&&!parents.has(to);i++){
   for(const [next] of zones[queue[i]].ports){
    if(!parents.has(next)&&Object.hasOwn(zones,next)){parents.set(next,queue[i]);queue.push(next)}
   }
  }
  if(!parents.has(to))return [];
  const path=[];
  for(let node=to;node!==null;node=parents.get(node))path.push(node);
  return path.reverse();
 }
 globalThis.PetalJourney=Object.freeze({maxLevel,stackLimit,batchLimit,awardExperience,craftBounds,shortestRoute});
})();
