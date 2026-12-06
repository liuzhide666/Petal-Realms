/* PR-STD-003: pure probability contracts; no DOM, accounts or mutable game state. */
(() => {
  'use strict';
  const freeze=o=>{Object.values(o).forEach(v=>v&&typeof v==='object'&&freeze(v));return Object.freeze(o)};
  const config=freeze({"version":"1.2.1","critical":{"perCopy":0.15,"cap":0.6,"multiplier":1.6},"frost":{"perCopy":0.12,"cap":0.35,"duration":1.2,"guardianFactor":0.5},"events":{"swarm":28,"treasure":18,"bloodmoon":21,"renewal":18,"meteor":15},"utility":{"progress":0.4,"survival":0.3,"damage":0.2,"mobility":0.1},"special":{"windup":1.1,"chargeWindup":0.95,"chargeDuration":0.52,"chargeRecovery":0.55,"chargeMultiplier":3,"enrageSpeed":1.33,"sniperSpeed":340,"venomSpeed":270,"levelSpeed":1.7,"levelSpeedCap":120,"projectileLife":2.3,"spread":0.18,"novaRadius":210}});
  function finite(x){if(!Number.isFinite(x))throw new RangeError('Finite number required');return x}
  function probability(p){finite(p);if(p<0||p>1)throw new RangeError('Probability outside [0,1]');return p}
  function integer(n,max=99999){if(!Number.isSafeInteger(n)||n<0||n>max)throw new RangeError('Invalid bounded integer');return n}
  function normalize(values){if(!values.length||values.some(x=>!Number.isFinite(x)||x<0))throw new RangeError('Invalid weights');const m=Math.max(...values);if(m<=0)throw new RangeError('Zero total weight');const scaled=values.map(x=>x/m),sum=scaled.reduce((s,x)=>s+x,0);return scaled.map(x=>x/sum)}
  function choose(weights,rng){const p=normalize(weights),u=probability(rng());if(u===1)throw new RangeError('Draw must be <1');let c=0;for(let i=0;i<p.length;i++){c+=p[i];if(u<c)return i}return p.findLastIndex(x=>x>0)}
  function streams(seed){integer(seed,4294967295);const counts={},out={seed};for(const [i,key]of ['world','loot','craft','combat','visual'].entries()){let state=(seed^Math.imul(i+1,0x9e3779b9))>>>0;counts[key]=0;out[key]=()=>{counts[key]++;state=(state+0x6D2B79F5)>>>0;let t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296}}out.snapshot=()=>({version:config.version,seed,counts:{...counts}});return out}
  const DROP_BOOST=.28, BONUS_BASIC=.18;
  const CLASSIC_ROLLS=[[.12,0],[.73,1],[.94,2],[1,3]];
  const CHAMPION_ROLLS=[[.68,6],[.96,5],[1,7]];
  const classicRolls=rank=>rank===7?CHAMPION_ROLLS:CLASSIC_ROLLS.map(([end,loss])=>[end,Math.max(0,rank-loss)]);
  function classicDropRank(rank,draw){
    integer(rank,7);probability(draw);
    if(draw===1)throw new RangeError('Draw must be <1');
    return classicRolls(rank).find(([end])=>draw<end)[1];
  }
  const boostedRank=rank=>Math.min(7,rank+1);
  function dropRanks(rank,treasure=false){
    integer(rank,7);
    const mass=new Map(),add=(r,p)=>mass.set(r,(mass.get(r)||0)+p);
    let last=0;
    for(const [end,r] of classicRolls(rank)){
      const p=end-last;last=end;
      add(r,treasure?(1-DROP_BOOST)*p:p);
      if(treasure)add(boostedRank(r),DROP_BOOST*p);
    }
    return [...mass].map(([rank,p])=>({rank,p}));
  }
  function dropPieces(source,type,rank,bonus){
    const pieces=[{type,rank,slot:'primary'}];
    if(source.delivery==='inventory')return pieces;
    if(source.guardian)pieces.push({type:source.types[1],rank:Math.max(1,rank-1),slot:'guardian'});
    if(bonus)pieces.push({type:'basic',rank:Math.max(0,rank-2),slot:'bonus'});
    return pieces;
  }
  function rollCombatLoot(source,rng){
    const type=source.types[Math.floor(rng()*source.types.length)];
    let rank=source.mode==='frontier'
      ?globalThis.PetalFrontier.liveDrop(source.level,source.kind,source.affix,rng())
      :classicDropRank(source.rank,rng());
    if(source.mode==='classic'&&source.treasure&&rng()<DROP_BOOST)rank=boostedRank(rank);
    return dropPieces(source,type,rank,source.delivery!=='inventory'&&rng()<BONUS_BASIC);
  }
  function describeDrop(source){
    const {mode,delivery,types,queued,accepts}=source;
    if(!['classic','frontier','preview'].includes(mode)||!['ground','inventory','preview'].includes(delivery)||
       !Array.isArray(types)||!types.length||source.guardian&&delivery==='ground'&&types.length<2)throw new RangeError('Drop source required');
    const tails=mode==='classic'?null:globalThis.PetalFrontier.lootTails(source.level,source.kind,source.affix,mode==='preview');
    const rankMass=queued?[{rank:queued.rank,p:1}]:tails
      ?tails.map((mass,rank)=>({rank,p:mass-(tails[rank+1]??0)})).filter(row=>row.p>0)
      :dropRanks(source.rank,source.treasure);
    const families=queued?[queued.type]:types,outcomes=[];
    for(const {rank,p} of rankMass)for(const type of families){
      if(source.eligible===false||delivery==='inventory'&&accepts&&!accepts(type,rank)){
        outcomes.push({p:p/families.length,pieces:[]});continue;
      }
      if(delivery==='ground'){
        outcomes.push({p:p/families.length*(1-BONUS_BASIC),pieces:dropPieces(source,type,rank,false)},
          {p:p/families.length*BONUS_BASIC,pieces:dropPieces(source,type,rank,true)});
      }else outcomes.push({p:p/families.length,pieces:[{type,rank,slot:'primary'}]});
    }
    function target(type,rank){
      integer(rank,9);
      if(typeof type!=='string')throw new RangeError('Drop family required');
      let probAtLeastOne=0,expectedCount=0;
      for(const row of outcomes){
        const count=row.pieces.filter(piece=>piece.type===type&&piece.rank===rank).length;
        if(count)probAtLeastOne+=row.p;
        expectedCount+=row.p*count;
      }
      return {probAtLeastOne:Math.min(1,probAtLeastOne),expectedCount};
    }
    function moments(value){
      const weighted=outcomes.map(({p,pieces})=>({p,value:pieces.reduce((sum,piece)=>sum+finite(value(piece.type,piece.rank)),0)}));
      const mean=weighted.reduce((sum,row)=>sum+row.p*row.value,0);
      return {mean,variance:weighted.reduce((sum,row)=>sum+row.p*(row.value-mean)**2,0),outcomes:weighted};
    }
    return {rankMass,delivery,outcomes,target,moments};
  }
  function rewardStats(types,rank,guardian,treasure,value){
    return describeDrop({mode:'classic',delivery:'ground',types,rank,guardian,treasure}).moments(value);
  }
  function craftCDF(p,n){probability(p);integer(n);const f=new Float64Array(n+1);for(let k=5;k<=n;k++)f[k]=p+(1-p)*(f[k-1]+f[k-2]+f[k-3]+f[k-4])/4;return f}
  function craftAnalysis(p,n,attempts=5,outputCapacity=5){probability(p);integer(n);integer(attempts,5);integer(outputCapacity,5);let states=new Map([[n+',0',1]]);for(let k=0;k<attempts;k++){const next=new Map(),add=(stock,wins,mass)=>{const key=stock+','+wins;next.set(key,(next.get(key)||0)+mass)};for(const [key,mass]of states){const [stock,wins]=key.split(',').map(Number);if(stock<5||wins>=outputCapacity){add(stock,wins,mass);continue}add(stock-5,wins+1,mass*p);for(let loss=1;loss<=4;loss++)add(stock-loss,wins,mass*(1-p)/4)}states=next}const outputMass=Array(attempts+1).fill(0);let success=0,outputs=0,stock=0,mass=0;for(const [key,pr]of states){const [s,w]=key.split(',').map(Number);outputMass[w]+=pr;mass+=pr;stock+=s*pr;outputs+=w*pr;if(w>0)success+=pr}const f=craftCDF(p,99999),q95=p===0?null:f.findIndex(x=>x>=.95);return {success,outputs,stock,mass,outputMass,completion:outputCapacity?f[n]:0,outputCapacity,meanCost:p?5+2.5*(1-p)/p:Infinity,variance:p?1.25*(1-p)/p+6.25*(1-p)/(p*p):Infinity,q95:q95<0?null:q95}}
  function criticalChance(copies){integer(copies,999);return Math.min(config.critical.cap,1-(1-config.critical.perCopy)**copies)}
  function criticalFactor(copies,rng){const p=criticalChance(copies);if(p===0)return 1;const u=probability(rng());if(u===1)throw new RangeError('Draw must be <1');return u<p?config.critical.multiplier:1}
  function slowFactor(copies,guardian=false){integer(copies,999);return 1-Math.min(config.frost.cap,copies*config.frost.perCopy)*(guardian?config.frost.guardianFactor:1)}
  function expectedUtility(outcomes,eta=0){finite(eta);if(eta<0)throw new RangeError('Negative aversion');if(Math.abs(outcomes.reduce((s,x)=>s+probability(x.p),0)-1)>1e-12)throw new RangeError('Mass must sum to one');return outcomes.reduce((s,x)=>s+x.p*(eta===0?finite(x.value):-Math.expm1(-eta*finite(x.value))/eta),0)}
  function weightedValue(features,weights){if(features.length!==weights.length||features.some(x=>!Number.isFinite(x)||x<0||x>1))throw new RangeError('Normalized features required');return normalize(weights).reduce((s,w,i)=>s+w*features[i],0)}
  function evaluatePolicy(outcomes,weights,eta=0){return expectedUtility(outcomes.map(x=>({p:x.p,value:weightedValue(x.features,weights)})),eta)}
  function resolveHitAmount(raw,status){
    const {mode,hp,armor=0,resistance=0,frontal=false,phaseFactor=1,supported=false,rangedShield=false,blocking,stopHp=0}=status;
    if(blocking)return {damage:0,applied:0,blockedReason:blocking};
    let damage=mode==='classic'?Math.max(1,raw-armor):
      raw*(1-resistance)*(frontal?.58:1)*phaseFactor*(supported?.86:1)*(rangedShield?.58:1);
    if(stopHp)damage=Math.min(damage,Math.max(0,hp-stopHp));
    damage=Math.max(0,damage);
    return {damage,applied:Math.min(Math.max(0,hp),damage),blockedReason:!damage&&stopHp?'phase-limit':null};
  }
  function hitMoments(raw,copies,status){
    const p=criticalChance(copies);
    const outcomes=[[1-p,1],[p,config.critical.multiplier]].map(([p,factor])=>{
      const hit=resolveHitAmount(raw*factor,status);
      return {p,value:hit.applied,blockedReason:hit.blockedReason};
    });
    const mean=outcomes.reduce((sum,x)=>sum+x.p*x.value,0);
    const available=outcomes.filter(x=>x.p>0);
    return {mean,variance:outcomes.reduce((sum,x)=>sum+x.p*(x.value-mean)**2,0),
      min:Math.min(...available.map(x=>x.value)),max:Math.max(...available.map(x=>x.value)),
      killChance:status.hp===Infinity?null:outcomes.reduce((sum,x)=>sum+(x.value>=status.hp?x.p:0),0),outcomes};
  }
  function damageMoments(raw,armor,copies,hp=null){
    finite(raw);finite(armor);
    if(raw<0||armor<0||hp!==null&&(!Number.isFinite(hp)||hp<0))throw new RangeError('Nonnegative damage, armor and health required');
    const result=hitMoments(raw,copies,{mode:'classic',armor,hp:hp??Infinity});
    return {...result,outcomes:result.outcomes.map(({p,value})=>({p,value}))};
  }
  function targetDropChance(types,rank,guardian,treasure,target,wanted){
    return describeDrop({mode:'classic',delivery:'ground',types,rank,guardian,treasure}).target(target,wanted).probAtLeastOne;
  }
  function frameAlpha(gain,dt){probability(gain);finite(dt);if(dt<0)throw new RangeError('Negative time');if(dt===0||gain===0)return 0;if(gain===1)return 1;return -Math.expm1(60*dt*Math.log1p(-gain))}
  function specialProfile({type,rank=0,level=1,speed=0,enraged=false,frostFactor=1}){integer(rank,7);integer(level,999);finite(speed);probability(frostFactor);if(speed<0||!['charger','sniper','venom','nova','summon','shield'].includes(type))throw new RangeError('Unknown special');const c=config.special,projectile=type==='sniper'||type==='venom',v=(type==='venom'?c.venomSpeed:c.sniperSpeed)+Math.min(c.levelSpeedCap,level*c.levelSpeed),duration=type==='charger'?c.chargeDuration:c.projectileLife;return {type,windup:type==='charger'?c.chargeWindup:c.windup,duration,speed:projectile?v:speed*c.chargeMultiplier*(enraged?c.enrageSpeed:1)*frostFactor,reach:projectile?v*duration:type==='charger'?speed*c.chargeMultiplier*(enraged?c.enrageSpeed:1)*frostFactor*duration:0,radius:type==='nova'?c.novaRadius:0,offsets:projectile&&rank>=3?[0,-c.spread,c.spread]:[0]}}
  function specialAim(m,p){const dx=finite(p.x)-finite(m.x),dy=finite(p.y)-finite(m.y),d=Math.hypot(dx,dy),lead=m.specialType==='sniper'?Math.min(d/370,.65):0,x=dx+finite(p.vx??0)*lead,y=dy+finite(p.vy??0)*lead,len=Math.hypot(x,y)||1;return {x:x/len,y:y/len}}
  globalThis.PetalRules=Object.freeze({version:config.version,config,normalize,choose,streams,classicDropRank,dropRanks,describeDrop,rollCombatLoot,rewardStats,craftCDF,craftAnalysis,criticalChance,criticalFactor,slowFactor,expectedUtility,weightedValue,evaluatePolicy,resolveHitAmount,hitMoments,damageMoments,targetDropChance,frameAlpha,specialProfile,specialAim});
})();
