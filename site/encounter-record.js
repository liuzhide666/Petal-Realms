/* Session observations. Currency, inventory, progression and randomness live in the game. */
(() => {
 'use strict';
 const capacity = 512;
 const lifeWindow = 8 * 60;

 function create({ session, scope, buildId, ruleVersion }) {
  const ring = new Array(capacity);
  const drops = new WeakMap();
  const harvest = new Map();
  const missed = new Map(), ongoing = new Map();
  const ground = { generated:0, active:0, full:0, recovered:0, picked:0, expired:0, left:0, respawn:0 };
  let sequence = 0, head = 0, length = 0, evicted = -Infinity, dropSequence = 0, incomplete = false;
  let life, death = null, equipment = null, growth = null;

  function append(time, kind, fields = {}) {
   const tick = Math.round(time * 60);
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
   life = { first:Math.round(time * 60), firstSeq:sequence + 1, origin, kills:0, damage:0, healing:0 };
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
   healthEvent(time,'damage',{amount,source,ready},periodic);
  }
  function heal(time, amount, source, periodic=false) {
   if (amount <= 0) return;
   life.healing += amount;
   healthEvent(time,'heal',{amount,source},periodic);
  }

  function freezeDeath(time, { totalKills, cause, zone, ready }) {
   const tick = Math.round(time * 60), first = Math.max(life.first, tick - lifeWindow);
   death = Object.freeze({ ...life, tick, totalKills, cause, zone, ready, incomplete,
    truncated:evicted >= first, events:Object.freeze(timeline(first).filter(entry => entry.seq >= life.firstSeq)) });
   return death;
  }

  const operations = { append, beginLife, credit, trackDrop, groundOutcome, growthReceipt, recordEquipment, kill, damage, heal, freezeDeath };
  return Object.freeze({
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
