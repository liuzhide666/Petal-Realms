/* Shoal listening loop: presentation derives from the same fixed-step route window. */
(()=>{'use strict';
const WAVE=720,OPEN=270,WARNING=72,SPAN=35;
const lanes=Object.freeze({north:{name:'北侧贝脊',y:-112},south:{name:'南侧芦环',y:112}});
const marks=Object.freeze({listen:{x:-235,y:0,text:'听潮声 / 看潮纹'},arrive:{x:285,y:0,text:'核对东岸实到'},home:{x:-330,y:0,text:'返回西岸对账'}});
function create(cx,cy,seed){return {cx,cy,seed:seed>>>0,phase:'listen',heard:[],side:-1,transit:null,crossings:[],failedWindows:0,blockedAt:null,events:[]}}
function tide(run,time){
 const tick=Math.max(0,Math.round(time*60)),cycle=Math.floor(tick/WAVE),offset=tick%WAVE,h=offset<360?0:1,v=offset%360;
 const active=((h+run.seed)%2)?'south':'north',other=active==='north'?'south':'north';
 return {tick,cycle,active,next:v<OPEN?active:other,contour:v<OPEN?active:other,open:v<OPEN?active:null,until:v<OPEN?OPEN-v:360-v,warning:v>=360-WARNING};
}
function pin(run,id){const m=marks[id];return {x:run.cx+m.x,y:run.cy+m.y}}
function can(run,p,time){
 const id=run.phase==='listen'?'listen':run.phase==='out'&&run.side===1?'arrive':run.phase==='back'&&run.side===-1?'home':null;
 if(!id)return null;
 const at=pin(run,id);if(Math.hypot(p.x-at.x,p.y-at.y)>=58)return null;
 const t=tide(run,time);if(id==='listen'&&run.heard.includes(t.contour))return null;
 return {id,text:marks[id].text};
}
function act(run,p,time){
 const a=can(run,p,time);if(!a)return false;
 const t=tide(run,time);
 if(a.id==='listen'){run.heard.push(t.contour);if(run.heard.length===2)run.phase='out';}
 else if(a.id==='arrive')run.phase='back';
 else run.phase='done';
 run.events.push({id:a.id,lane:t.contour,tick:t.tick});
 return a.id==='listen'?'shoal-'+t.contour:'arrival';
}
function allowedLane(run,p){return Object.keys(lanes).find(id=>Math.abs(p.y-run.cy-lanes[id].y)+.37*(p.r||0)<54)??null}
function bound(run,p,time){
 const t=tide(run,time),reach=SPAN+(p.r||0),origin=run.cx+run.side*reach,dest=run.cx-run.side*reach;
 const attempt=run.side<0?p.x>origin:p.x<origin;
 const lane=allowedLane(run,p),ready=(run.phase==='out'||run.phase==='back')&&lane&&lane===t.open;
 if(!attempt){run.transit=null;return}
 if(!ready||run.transit&&run.transit.lane!==lane){
  // Charge one closed-window entry, or one forced retreat when a committed window closes mid-crossing.
  const key=String(t.cycle)+':'+t.active;
  if((run.transit||run.heard.length===2&&lane)&&run.blockedAt!==key){
   run.failedWindows++;run.blockedAt=key;
   run.events.push({id:'water-retreat',lane:run.transit?.lane??lane,tick:t.tick});
  }
  run.transit=null;p.x=origin;return;
 }
 run.transit??={lane,cycle:t.cycle,entered:t.tick};
 if(run.side<0?p.x>=dest:p.x<=dest){
  run.side=-run.side;
  run.crossings.push({...run.transit,landed:t.tick,to:run.side===1?'east':'west'});
  run.transit=null;
 }
}
function status(run,time){
 const t=tide(run,time), info=t.open?lanes[t.open].name+' 通行 '+(t.until/60).toFixed(1)+' 秒':lanes[t.next].name+' 待退潮 '+(t.until/60).toFixed(1)+' 秒';
 return (run.phase==='listen'?'岔口记录两种潮纹 '+run.heard.length+'/2':run.phase==='back'?'携回凭证 · 返回西岸':'穿过露滩后需在东岸确认')+' · '+info;
}
function draw(c,run,time,decor,halfHeight=625){
 const t=tide(run,time),{cx,cy}=run;
 c.save();c.fillStyle='#1164739b';c.fillRect(cx-SPAN,cy-halfHeight,SPAN*2,halfHeight*2);
 c.textAlign='center';c.font='600 13px system-ui';
 for(const [id,a] of Object.entries(lanes)){
  const y=cy+a.y,dry=id===t.open;
  c.fillStyle=dry?'#d9bd83':'#156170';c.fillRect(cx-SPAN-13,y-48,(SPAN+13)*2,96);
  c.strokeStyle=dry?'#fff4c4':'#c1f1fe';c.lineWidth=3;
  if(!dry)c.setLineDash([5,6]);c.strokeRect(cx-SPAN-13,y-48,(SPAN+13)*2,96);c.setLineDash([]);
  c.strokeStyle=dry?'#5f4429':'#d1f9ff';
  const n=id==='north'?2:3;
  for(let i=0;i<n;i++){c.beginPath();const dy=y+(i-(n-1)/2)*14;c.moveTo(cx-20,dy);c.quadraticCurveTo(cx,dy-12,cx+19,dy);c.stroke()}
  if(decor&&!dry){c.strokeStyle='#c1f1fe60';const wobble=(t.tick%26)/26;c.beginPath();c.ellipse(cx,y,21+12*wobble,8+4*wobble,0,0,Math.PI*2);c.stroke()}
  c.fillStyle='#122e35';c.fillRect(cx-73,y-75,146,21);c.fillStyle='#f8efce';c.fillText(a.name+' · '+(dry?'露滩':'不可过'),cx,y-60);
 }
 const id=run.phase==='listen'?'listen':run.phase==='out'?'arrive':run.phase==='back'?'home':null;
 if(id){const at=pin(run,id);c.strokeStyle='#fff7cf';c.lineWidth=3;c.beginPath();c.arc(at.x,at.y,41,0,Math.PI*2);c.stroke();c.fillStyle='#122e35';c.fillRect(at.x-82,at.y-70,164,21);c.fillStyle='#fff7cf';c.fillText(marks[id].text,at.x,at.y-55)}
 c.restore();
}
function receipt(run){return Object.freeze({heard:Object.freeze([...run.heard]),crossings:Object.freeze(run.crossings.map(r=>Object.freeze({...r}))),failedWindows:run.failedWindows,events:Object.freeze(run.events.map(v=>Object.freeze({...v})))})}
globalThis.PetalShoalTrial=Object.freeze({create,tide,pin,can,act,bound,status,draw,receipt});
})();
