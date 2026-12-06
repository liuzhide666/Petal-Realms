/* Session observations. Currency, inventory, progression and randomness live in the game. */
(() => {
 'use strict';
 const capacity = 512;
 const lifeWindow = 8 * 60;
 const actionLimit = 64;
 const landingWindow = 5 * 60;

 function create({ session, scope, buildId, ruleVersion }) {
  const ring = new Array(capacity);
  const drops = new WeakMap();
  const harvest = new Map();
  const missed = new Map(), ongoing = new Map();
  const actions = new Map(), projectiles = new WeakMap(), rejections = new Map(), lastCast = new Map();
  const ground = { generated:0, active:0, full:0, recovered:0, picked:0, expired:0, left:0, respawn:0 };
  let sequence = 0, head = 0, length = 0, evicted = -Infinity, dropSequence = 0, incomplete = false;
  let life, death = null, equipment = null, growth = null, route = null, actionId = 0, projectileId = 0;
  const ticks = time => Math.round(time * 60);

  function append(time, kind, fields = {}) {
   const tick = ticks(time);
   if (length === capacity) evicted = ring[head].tick;
   else length++;
   const seq = ++sequence;
   ring[head] = Object.freeze({ buildId, ruleVersion, session, scope, tick, seq, kind, ...fields });
   head = (head + 1) % capacity;
  }

  function timeline(first) {
   const recent = [];
   for (let n = 0; n < length; n++) {
    const entry = ring[(head + capacity - length + n) % capacity];
    if (entry.tick >= first) recent.push(entry);
   }
   return Object.freeze(recent);
  }

  function beginLife(time, origin) {
   ongoing.clear();
   life = { first:ticks(time), firstSeq:sequence + 1, origin, kills:0, damage:0, healing:0 };
  }

  function credit(time, key, count, source) {
   if (count <= 0) return;
   const id = key + '/' + source;
   const prior = harvest.get(id);
   harvest.set(id, { key, source, count:(prior?.count || 0) + count, tick:Math.round(time * 60) });
   append(time, 'credit', { key, count, source });
  }

  function trackDrop(time, drop, zone, key, source) {
   if (drops.has(drop)) return;
   const item = { id:++dropSequence, zone, key, source, full:false, finished:false };
   drops.set(drop, item);
   ground.generated++;
   ground.active++;
   append(time, 'ground-created', { id:item.id, zone, key, source, deadline:Math.round((time + drop.life) * 60) });
  }

  function groundOutcome(time, drop, outcome) {
   const item = drops.get(drop);
   if (!item || item.finished) return;
   if (outcome === 'full') {
    if (item.full) return;
    item.full = true;
   } else {
    item.finished = true;
    ground.active--;
    if (outcome === 'picked') {
     if (item.full) ground.recovered++;
     credit(time, item.key, 1, item.source);
    } else {
     const id = item.key + '/' + outcome;
     const prior = missed.get(id);
     missed.set(id, { key:item.key, outcome, count:(prior?.count || 0) + 1 });
    }
   }
   ground[outcome]++;
   append(time, 'ground-' + outcome, { id:item.id, zone:item.zone, key:item.key, source:item.source, hadFull:item.full });
  }

  function growthReceipt(time, fields) {
   const tick = Math.round(time * 60);
   if (growth?.tick === tick && growth.source === fields.source && fields.first === growth.last + 1) {
    fields = { ...fields, first:growth.first, count:growth.count + fields.count, restored:growth.restored + fields.restored };
   }
   growth = Object.freeze({ tick, ...fields });
   append(time, 'growth', fields);
  }

  function recordEquipment(time, fields) {
   equipment = Object.freeze({ ...fields });
   append(time, 'equipment', fields);
  }

  function kill(time, actor) { life.kills++; append(time, 'kill', { actor }); }
  function healthEvent(time,kind,fields,periodic){
   if(!periodic){append(time,kind,fields);return}
   const tick=Math.round(time*60),period=Math.floor(tick/30);
   const key=kind+'/'+fields.source+'/'+(fields.ready??'');
   const prior=ongoing.get(key),last=prior&&ring[prior.index];
   if(prior?.period===period&&last?.seq===prior.seq){
    ring[prior.index]=Object.freeze({...last,endTick:tick,amount:last.amount+fields.amount});
    return;
   }
   const index=head;
   append(time,kind,{...fields,endTick:tick});
   ongoing.set(key,{index,period,seq:sequence});
  }
  function damage(time, amount, source, ready, periodic=false) {
   if (amount <= 0) return;
   life.damage += amount;
   const landing=route?.steps.arrived, tick=ticks(time);
   if(landing!==undefined&&tick>=landing&&tick<=landing+landingWindow){
    route.landingDamage+=amount;
    route.landingHits++;
   }
   healthEvent(time,'damage',{amount,source,ready},periodic);
  }
  function heal(time, amount, source, periodic=false) {
   if (amount <= 0) return;
   life.healing += amount;
   healthEvent(time,'heal',{amount,source},periodic);
  }

  function cast(time, name, fields) {
   const id=++actionId, tick=ticks(time);
   actions.set(id,{ id,name,tick,...fields,contacts:0,damage:0,shield:0,zero:0,control:0,
    targets:new Set(),projectiles:{ fired:0,hit:0,blocked:0,zero:0,missed:0,pending:0,cleared:0 } });
   lastCast.set(name,id);
   if(actions.size>actionLimit)actions.delete(actions.keys().next().value);
   append(time,'skill-accepted',{actionId:id,name,...fields});
   return id;
  }

  function rejectSkill(time,name,reason){
   const key=name+'/'+reason,tick=ticks(time),prior=rejections.get(key);
   rejections.set(key,{name,reason,tick,count:(prior?.count||0)+1});
   if(!prior||tick-prior.tick>=30)append(time,'skill-rejected',{name,reason});
  }

  function fire(time,id,shot) {
   const action=actions.get(id);
   if(!action||projectiles.has(shot))return;
   const projectile=++projectileId;
   projectiles.set(shot,{id,projectile,hit:false,blocked:false,contact:false});
   action.projectiles.fired++;
   action.projectiles.pending++;
   append(time,'projectile-fired',{actionId:id,projectile});
  }

  function impact(time,id,{target,amount=0,reason,shot,control=0}) {
   const action=actions.get(id), projectile=shot&&projectiles.get(shot);
   if(!action)return;
   action.contacts++;
   action.damage+=amount;
   action.control+=control;
   if(projectile){projectile.contact=true;projectile.hit||=amount>0;projectile.blocked||=!!reason&&reason!=='zero'}
   if(amount>0)action.targets.add(target);
   else if(reason&&reason!=='zero')action.shield++;
   else action.zero++;
   append(time,'skill-impact',{actionId:id,projectile:projectile?.projectile,target,amount,reason,control});
  }

  function endShot(time,shot,reason) {
   const projectile=projectiles.get(shot);
   if(!projectile)return;
   projectiles.delete(shot);
   const action=actions.get(projectile.id);
   if(!action)return;
   const kind=projectile.hit?'hit':projectile.blocked?'blocked':projectile.contact?'zero':
    reason==='cleared'?'cleared':'missed';
   action.projectiles.pending--;
   action.projectiles[kind]++;
   append(time,'projectile-ended',{actionId:projectile.id,projectile:projectile.projectile,reason,kind});
  }

  function stopBuffs(time){
   for(const name of ['barrier','overdrive']){
    const action=actions.get(lastCast.get(name));
    if(!action||action.until<=time)continue;
    action.until=time;
    append(time,'skill-ended',{actionId:action.id,name});
   }
  }

  function trackReturn(time,{from,to}) {
   if(!to||route?.outcome==='active'&&route.from===from&&route.to===to)return false;
   route={from,to,steps:{start:ticks(time)},holds:0,left:0,rejected:0,locked:0,landingDamage:0,landingHits:0,outcome:'active'};
   append(time,'return-start',{from,to});
   return true;
  }

  function returnStep(time,to,stage,fields={}) {
   if(!route||route.to!==to)return;
   if(route.outcome!=='active'&&!(route.outcome==='arrived'&&stage==='recovered'))return;
   if(stage==='hold'){
    route.holds++;
    if(fields.alreadyHeld>0)route.alreadyHeld=fields.alreadyHeld;
   }
   if(stage==='left')route.left++;
   if(stage==='rejected')route.rejected++;
   if(stage==='locked')route.locked++;
   if(['arrived','defeated','cancelled','different-gate'].includes(stage))route.outcome=stage;
   if(!['hold','left','rejected','locked'].includes(stage)&&route.steps[stage]!==undefined)return;
   route.steps[stage]??=ticks(time);
   if(stage==='marker')route.marker=fields.label;
   append(time,'return-'+stage,{to,...fields});
  }

  function combat(time) {
   const impacts=timeline(-Infinity).filter(entry=>entry.kind==='skill-impact');
   return Object.freeze({
    actions:Object.freeze(Array.from(actions.values(), action=>Object.freeze({ ...action, targets:action.targets.size,
     projectiles:Object.freeze({...action.projectiles}),
     activeSeconds:action.until===undefined?null:Math.max(0,Math.min(time,action.until)-action.tick/60) }))),
    rejected:Object.freeze(Array.from(rejections.values(), item=>Object.freeze({...item}))),
    route:route?Object.freeze({...route,steps:Object.freeze({...route.steps}),
     windowComplete:route.steps.arrived!==undefined&&ticks(time)>=route.steps.arrived+landingWindow}):null,
    actionHistoryTruncated:actionId>actionLimit,
    impacts:Object.freeze(impacts),
    detailTruncated:evicted!==-Infinity,
    incomplete,
   });
  }

  function freezeDeath(time, { totalKills, cause, zone, ready }) {
   if(route?.outcome==='active')returnStep(time,route.to,'defeated');
   const tick = ticks(time), first = Math.max(life.first, tick - lifeWindow);
   death = Object.freeze({ ...life, tick, totalKills, cause, zone, ready, incomplete,
    truncated:evicted >= first, events:Object.freeze(timeline(first).filter(entry => entry.seq >= life.firstSeq)),
    combat:combat(time) });
   return death;
  }

  const operations = { append, beginLife, credit, trackDrop, groundOutcome, growthReceipt, recordEquipment,
   kill,damage,heal,freezeDeath,cast,rejectSkill,fire,impact,endShot,stopBuffs,trackReturn,returnStep };
  return Object.freeze({
   combat,
   skillAction:name=>lastCast.get(name),
   returnTarget:()=>route?.to,
   observe(method, ...args) {
    if (incomplete) return;
    try { return operations[method](...args); }
    catch (error) { incomplete = true; console.error('Petal Realms encounter record', error); }
   },
   summary() {
    return { life:{...life}, death, equipment, growth, ground:{...ground}, incomplete,
     harvest:Array.from(harvest.values(), row => ({...row})).sort((a,b) => b.tick - a.tick),
     missed:Array.from(missed.values(), row => ({...row})) };
   },
  });
 }

 globalThis.PetalEncounter = Object.freeze({ create });
})();
