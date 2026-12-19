/* Directional projectile guard, enabled only in the optional Tide Lab stance test. */
(()=>{'use strict';
const ARC=Math.PI/3,NEED=2,COS=Math.cos(ARC),MAX_EVENTS=72,TURN=360;
function create(){return {dir:{x:1,y:0},blocks:0,waveBlocks:0,misses:0,counters:0,decisionTick:null,events:[]};}
function face(st,x,y){
 const d=Math.hypot(x,y);if(d<.22||!Number.isFinite(d))return false;
 st.dir={x:x/d,y:y/d};return true;
}
function fronts(st,incoming){
 if(!incoming)return false;
 const d=Math.hypot(incoming.x,incoming.y);
 return d>1e-8&&Number.isFinite(d)&&(-st.dir.x*incoming.x-st.dir.y*incoming.y)/d>=COS-1e-10;
}
function event(st,x){if(st.events.length>=MAX_EVENTS)st.events.shift();st.events.push(x);}
function intercept(st,incoming,{guarding,evading,wave,tick,source}){
 if(!guarding||evading||!fronts(st,incoming))return false;
 st.blocks++;st.waveBlocks++;
 event(st,{id:'blocked',wave,tick,source:source??null});
 if(st.waveBlocks===NEED)st.decisionTick=tick;
 return true;
}
function miss(st,projectile,wave,tick){if(!fronts(st,projectile)){st.misses++;event(st,{id:'flank-hit',wave,tick});}}
function choose(st,wave,tick,choice){
 if(st.decisionTick===null||tick<=st.decisionTick||tick>=st.decisionTick+TURN||st.decisionAccepted||!['counter','retreat'].includes(choice))return false;
 st.decisionAccepted=choice;event(st,{id:choice,wave,tick});if(choice==='counter')st.counters++;
 return true;
}
function expire(st,wave,tick){
 if(st.decisionTick===null||st.decisionAccepted||tick<st.decisionTick+TURN)return false;
 event(st,{id:'window-closed',wave,tick});waveReset(st);return true;
}
function waveReset(st){st.waveBlocks=0;st.decisionTick=null;st.decisionAccepted=null;}
function snapshot(st){return Object.freeze({...st,dir:Object.freeze({...st.dir}),events:Object.freeze(st.events.map(e=>Object.freeze({...e})))});}
function draw(c,st,p,guard,active){
 if(!active)return;
 const a=Math.atan2(st.dir.y,st.dir.x),r=(p.r||18)+22;
 c.save();c.strokeStyle=guard?'#fbf3b3':'#bcf3e858';c.lineWidth=guard?4:2;c.setLineDash(guard?[]:[5,5]);
 c.beginPath();c.arc(p.x,p.y,r,a-ARC,a+ARC);c.stroke();c.setLineDash([]);
 c.translate(p.x,p.y);c.rotate(a);c.beginPath();c.moveTo(r+9,0);c.lineTo(r+2,-5);c.lineTo(r+2,5);c.closePath();c.fillStyle=c.strokeStyle;c.fill();
 c.restore();
}
globalThis.PetalTideFacing=Object.freeze({create,face,fronts,intercept,miss,choose,expire,waveReset,snapshot,draw,constants:Object.freeze({arc:ARC,need:NEED,maxEvents:MAX_EVENTS,turnTicks:TURN})});
})();
