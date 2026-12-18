/* Rolling 5-second replay from actual 60 Hz training state, never writes a saved role. */
(()=>{'use strict';
const STEP=3,LENGTH=300,CAP=1+LENGTH/STEP;
const advice=Object.freeze({
 side:'先横移避开正前方',
 guard:'提早收拢防御，等招式过去',
 retreat:'后撤拉开，找安全点再接敌'
});
const point=(p)=>({x:Math.round(p.x*10)/10,y:Math.round(p.y*10)/10});
function create(){return {frames:new Array(CAP),write:0,size:0,lastTick:-1,lastHit:null};}
function frame(tick,p,foe){return Object.freeze({tick,actor:Object.freeze(point(p)),foe:foe?Object.freeze({...point(foe),name:foe.name}):null});}
function observe(b,tick,p,foe){
 if(tick%STEP!==0||b.lastTick===tick)return false;
 b.frames[b.write]=frame(tick,p,foe);b.write=(b.write+1)%CAP;b.size=Math.min(CAP,b.size+1);b.lastTick=tick;
 return true;
}
function hit(b,tick,p,foe,reason,loss){
 if(!Number.isFinite(loss)||loss<=0)return;
 const buf=Array.from({length:b.size},(_,i)=>b.frames[(b.write-b.size+i+CAP)%CAP])
  .filter(x=>x.tick>=tick-LENGTH&&x.tick<tick).concat(frame(tick,p,foe));
 b.lastHit=Object.freeze({tick,reason,loss,duration:tick-buf[0].tick,frames:Object.freeze(buf)});
}
function compare(drill,repeat,elapsedTicks,slowTicks){
 if(!drill)return null;
 return Object.freeze({result:slowTicks||drill.baselinePace==='tempo-practice'?'unknown-pace':
  repeat?'repeated':elapsedTicks<drill.sourceTick?'unknown-short':'not-seen-by-reference',
  comparisonTick:drill.sourceTick,repeatedAt:repeat?.tick??null,repeatedDamage:repeat?.loss??null});
}
function plot(c,clip,index,w,h){
 c.clearRect(0,0,w,h);c.fillStyle='#17343c';c.fillRect(0,0,w,h);
 const xs=clip.frames.flatMap(n=>[n.actor.x,...(n.foe?[n.foe.x]:[])]);
 const ys=clip.frames.flatMap(n=>[n.actor.y,...(n.foe?[n.foe.y]:[])]);
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 const scale=Math.min((w-46)/Math.max(90,maxX-minX),(h-42)/Math.max(90,maxY-minY));
 const project=n=>[w/2+(n.x-(minX+maxX)/2)*scale,h/2+(n.y-(minY+maxY)/2)*scale];
 c.strokeStyle='#315461';c.lineWidth=1;
 for(let x=11;x<w;x+=22){c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke();}
 for(let y=11;y<h;y+=22){c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke();}
 const tail=clip.frames.slice(0,index+1);
 for(const field of ['actor','foe']){
  c.strokeStyle=field==='actor'?'#e8f8af':'#f1ae8d';c.lineWidth=field==='actor'?3:2;
  if(field==='foe')c.setLineDash([5,5]);
  c.beginPath();let started=false;
  for(const f of tail){if(!f[field]){started=false;continue}const p=project(f[field]);if(!started)c.moveTo(...p);else c.lineTo(...p);started=true;}
  c.stroke();c.setLineDash([]);
  const now=tail.at(-1)?.[field];if(!now)continue;
  const [x,y]=project(now);c.fillStyle=c.strokeStyle;c.beginPath();
  if(field==='actor')c.arc(x,y,5,0,Math.PI*2);else{c.moveTo(x,y-7);c.lineTo(x+6,y+5);c.lineTo(x-6,y+5);c.closePath();}
  c.fill();
 }
 const [x,y]=project(clip.frames.at(-1).actor);c.strokeStyle='#ffbea6';c.lineWidth=2.5;c.beginPath();c.moveTo(x-8,y-8);c.lineTo(x+8,y+8);c.moveTo(x+8,y-8);c.lineTo(x-8,y+8);c.stroke();
}
function mount(parent,clip,{onDrill,resumeNormal}={}){
 if(!clip||!parent||typeof document==='undefined')return;
 const el=(tag,cls,t)=>{const d=document.createElement(tag);if(cls)d.className=cls;if(t)d.textContent=t;return d};
 const box=el('details','atlas-trial-trajectory'),summary=el('summary','','查看最近直伤前的轨迹');
 const note=el('p','',clip.reason+' · 实扣 '+clip.loss.toFixed(1)+' HP。虚线是附近敌影，不一定是这次伤害来源；红叉是实际受击位置。'+(clip.duration<60?'本局记录不足一秒，不能推断完整来招。':''));
 const canvas=el('canvas','atlas-trajectory-canvas');canvas.width=560;canvas.height=212;canvas.setAttribute('aria-hidden','true');
 const control=el('label','atlas-trajectory-control','定位到受击前');
 const slider=el('input');slider.type='range';slider.min='0';slider.max=String(clip.frames.length-1);slider.value='0';slider.disabled=clip.frames.length<2;
 control.append(slider);
 const output=el('output','atlas-trajectory-time');output.setAttribute('aria-live','polite');
 const choice=el('label','atlas-trajectory-fix','下次想改什么');
 const select=el('select');
 select.append(el('option','','选一个走法'));
 select.options[0].value='';
 for(const [k,text] of Object.entries(advice)){const opt=el('option','',text);opt.value=k;select.append(opt);}
 choice.append(select);
 const drill=el('button','small-primary','带着这个改法重练同场');drill.type='button';drill.disabled=true;
 const doPlot=()=>{
  const i=Number(slider.value),f=clip.frames[i],c=canvas.getContext('2d');
  if(c)plot(c,clip,i,canvas.width,canvas.height);
  output.textContent='受击前 '+((clip.tick-f.tick)/60).toFixed(2)+' 秒 · '+(f.foe?'附近敌影 '+f.foe.name:'附近没有敌影');
 };
 box.append(summary,note,canvas,control,output);
 if(onDrill){box.append(choice,drill);select.onchange=()=>{drill.disabled=!Object.hasOwn(advice,select.value)};drill.onclick=()=>{if(Object.hasOwn(advice,select.value))onDrill(select.value)}}
 if(resumeNormal)box.append(el('small','','重练总是从原速开始。'));
 slider.oninput=doPlot;box.addEventListener('toggle',()=>{if(box.open)doPlot()});parent.append(box);
}
globalThis.PetalTrialTrajectory=Object.freeze({create,observe,hit,compare,plot,mount,advice,limits:Object.freeze({stride:STEP,ticks:LENGTH,frames:CAP})});
})();
