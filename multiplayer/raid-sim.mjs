// One simulation step = 50 ms. World coordinates are relative to the boss.
import '../site/v3-core.js';
const V=globalThis.PetalV3;
export function createRaid(id){
  const b=V.raidBosses.find(b=>b.id===id);
  const hp=Math.round(b.baseHp*.22);
  return {id,epoch:crypto.randomUUID(),tick:0,base:b.baseHp,maxHp:b.baseHp,hp:b.baseHp,
    players:{},retired:{},peak:1,phaseIndex:0,phases:b.phases,stagger:0,staggerMax:b.staggerMax,
    brokenUntil:0,parts:b.parts.map((name,idx)=>({name,idx,hp,maxHp:hp,broken:false})),
    hazards:[],nextAttack:44,enrage:b.enrageSec*20};
}
// A seat has a timeout. Earned credit belongs to the encounter, not the seat.
export const SEAT_MS=90000;
export function contributions(r){
  return {...r.retired,...r.players};
}
export function join(r,id,name,now,tideShield=false){
  r.retired??={};
  for(const [key,p] of Object.entries(r.players)){
    p.share??=p.damage/r.maxHp; // 3.0.1 snapshot, before rescaling
    if(!p.live && now-p.left>SEAT_MS){
      if(p.damage>0)r.retired[key]={damage:p.damage,share:p.share,hp:p.hp,mana:p.mana,cd:p.cd,tideShield:p.tideShield,tideCharges:p.tideCharges};
      delete r.players[key];
    }
  }
  const old=r.players[id];
  if(old){old.live=true;old.seq=-1;old.cmd=null;old.cast=null;return old}
  const n=Object.keys(r.players).length+1;
  if(n>16)return null;
  if(n>r.peak){
    const max=Math.min(50000000,V.raidScaledHp(r.base,n));
    r.hp=Math.round(r.hp*max/r.maxHp);
    r.maxHp=max;r.peak=n;
  }
  const previous=r.retired[id];
  delete r.retired[id];
  return r.players[id]={name,slot:crypto.randomUUID().slice(0,12),live:true,seq:-1,x:0,y:214,
    hp:220,shield:0,tideShield,tideCharges:0,mana:100,damage:0,share:0,angle:0,orbitR:64,posture:0,cd:{},next:0,...previous};
}
export function input(p,m){
  if(!m||!Number.isSafeInteger(m.seq)||m.seq<=p.seq||![m.x,m.y].every(v=>Number.isFinite(v)&&Math.abs(v)<=1)
      ||![0,1,2].includes(m.stance)||Object.keys(m).some(k=>!['x','y','seq','stance','spell'].includes(k)))return false;
  if(m.spell!=null&&!V.spells.some(s=>s.id===m.spell))return false;
  p.seq=m.seq;p.cmd={x:m.x,y:m.y,stance:m.stance,ttl:8};
  if(m.spell)p.cast=m.spell;
  return true;
}
function hit(r,p,power,force,idx){
  const stunned=r.tick<r.brokenUntil;
  const damage=Math.min(r.hp,Math.round(power*(stunned?1.65:1)));
  // Only newly depleted health gives credit. Preserve the low-water mark across heals.
  const floor=r.lowest??(r.hp/r.maxHp);
  p.share??=p.damage/r.maxHp;
  r.hp-=damage;p.damage+=damage;
  const next=r.hp/r.maxHp;
  p.share+=Math.max(0,Math.min(damage,Math.round(floor*r.maxHp)-r.hp))/r.maxHp;
  r.lowest=Math.min(floor,next);
  const part=r.parts[idx];
  if(part&&!part.broken){
    part.hp=Math.max(0,part.hp-damage);
    if(!part.hp){part.broken=true;r.stagger=r.staggerMax}
  }
  if(!stunned&&(r.stagger+=force)>=r.staggerMax){r.stagger=0;r.brokenUntil=r.tick+110}
  while(r.hp<=r.maxHp*r.phases[r.phaseIndex+1])r.phaseIndex++;
}
export function step(r){
  if(!r.hp)return;
  r.tick++;
  const live=Object.values(r.players).filter(p=>p.live&&p.hp>0);
  for(const p of live){
    const m=p.cmd&&p.cmd.ttl-->0?p.cmd:{x:0,y:0,stance:2};
    const speed=14.5/Math.max(1,Math.hypot(m.x,m.y));
    p.x+=m.x*speed;p.y+=m.y*speed;
    const dist=Math.hypot(p.x,p.y);
    if(dist>300){p.x*=300/dist;p.y*=300/dist}
    if(p.tideShield&&p.tideCharges&&m.stance===1&&dist<=210){
      hit(r,p,9000*p.tideCharges,110*p.tideCharges,null);
      p.tideCharges=0;
      if(!r.hp)return;
    }
    p.posture=m.stance;p.orbitR+=([64,116,36][m.stance]-p.orbitR)*.5;
    p.angle=(p.angle+(m.stance===1?.22:.14))%(2*Math.PI);
    p.mana=Math.min(100,p.mana+.6);
    const spell=p.cast&&V.spells.find(s=>s.id===p.cast);p.cast=null;
    if(spell&&p.mana>=spell.mana&&!(p.cd[spell.id]>r.tick)){
      p.cd[spell.id]=r.tick+Math.ceil(spell.cd*20);p.mana-=spell.mana;
      if(spell.element==='bloom'){
        for(const q of live)if(Math.hypot(q.x-p.x,q.y-p.y)<=230)q.hp=Math.min(220,q.hp+(spell.ultimate?90:58));
      }else if(['barrier','bastion'].includes(spell.id))p.shield=Math.min(160,p.shield+80);
      else{
        const reaction=V.resolveElementalReaction(r.element,spell.element);
        r.element=spell.element;
        hit(r,p,(spell.ultimate?42000:14000)*(reaction?.mult||1),spell.ultimate?480:220,0);
      }
    }
    if(p.next<=r.tick&&p.cmd&&p.cmd.ttl>=0){
      for(let i=0;i<8;i++){
        const a=p.angle+i*Math.PI/4;
        if(Math.hypot(p.x+Math.cos(a)*p.orbitR,p.y+Math.sin(a)*p.orbitR)<74){
          hit(r,p,4100*V.magicClawMultiplier(p.mana/100),28,i%r.parts.length);
          p.next=r.tick+3;break;
        }
      }
    }
    if(!r.hp)return;
  }
  if(r.tick>=r.nextAttack&&r.tick>=r.brokenUntil&&live.length){
    const target=live.reduce((a,b)=>a.damage>b.damage?a:b);
    r.hazards.push({x:target.x,y:target.y,r:92+r.phaseIndex*14,at:r.tick+27});
    r.nextAttack=r.tick+Math.max(36,76-9*r.phaseIndex);
  }
  for(const h of r.hazards)if(h.at===r.tick)for(const p of live){
    if(Math.hypot(p.x-h.x,p.y-h.y)>=h.r)continue;
    const guarding=p.tideShield&&p.posture===2&&p.cmd&&p.cmd.ttl>=0;
    if(guarding)p.tideCharges=Math.min(3,(p.tideCharges||0)+1);
    const d=Math.round((guarding?8:p.posture===2?16:36)*(1+.12*Math.max(0,Math.floor((r.tick-r.enrage)/300))));
    p.hp=Math.max(0,p.hp-Math.max(0,d-p.shield));p.shield=Math.max(0,p.shield-d);
  }
  r.hazards=r.hazards.filter(h=>h.at>r.tick);
}
