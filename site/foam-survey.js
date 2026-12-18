/* A shore survey identifies a tide-foam source, never the drifting bubble. */
(()=>{'use strict';
const vents=Object.freeze([
 Object.freeze({id:'ring',name:'圆眼旧礁',dx:-246,dy:-145,mark:'◎',pace:330,offset:0}),
 Object.freeze({id:'sill',name:'台阶渗口',dx:30,dy:127,mark:'≋',pace:410,offset:80}),
 Object.freeze({id:'root',name:'根际泉眼',dx:235,dy:-128,mark:'✣',pace:375,offset:170})
]);
const duration=180,halfWidth=420,halfHeight=235,fresh=93;
function locate(rocks,bounds,base,radius){
 for(const [dx,dy] of [[0,485],[210,465],[-450,490],[500,420],[-500,-440],[350,-485]]){
  const x=base.cx+dx,y=base.cy+dy,start={x:x-344,y:y};
  if(x-halfWidth<92||x+halfWidth>bounds.width-92||y-halfHeight<92||y+halfHeight>bounds.height-92)continue;
  const placed=vents.map(e=>({...e,x:x+e.dx,y:y+e.dy}));
  const clear=(a,b,o)=>{
   const vx=b.x-a.x,vy=b.y-a.y;
   const u=Math.max(0,Math.min(1,((o.x-a.x)*vx+(o.y-a.y)*vy)/(vx*vx+vy*vy||1)));
   return Math.hypot(o.x-a.x-vx*u,o.y-a.y-vy*u)>o.r+Math.max(32,radius)+5;
  };
  if([start,...placed].every(p=>rocks.every(o=>Math.hypot(p.x-o.x,p.y-o.y)>o.r+Math.max(32,radius)+5))
      &&placed.every(p=>rocks.every(o=>clear(start,p,o))))return {x,y,start,placed};
 }
 return null;
}
function ready(site,p){return !!site&&Math.hypot(p.x-site.start.x,p.y-site.start.y)<64}
function start(site,p,time){
 if(!ready(site,p))return null;
 return {site,time,observed:[],events:[],ignored:0};
}
function sampleClock(run,vent,time){
 const tick=Math.round(Math.max(0,time-run.time)*60)+vent.offset;
 const age=tick%vent.pace;
 return {age,cycle:Math.floor(tick/vent.pace),fresh:age<fresh,next:vent.pace-age};
}
function drift(vent,phase){
 const age=phase.age/fresh,curve=Math.min(2.6,age);
 return {x:vent.x+148*curve,y:vent.y-45*curve+Math.sin(age*2)*21};
}
function nearestSource(run,p){return run.site.placed.find(x=>Math.hypot(p.x-x.x,p.y-x.y)<50);}
function action(run,p,time){
 const found=nearestSource(run,p);
 if(found&&!run.observed.includes(found.id)){
  const phase=sampleClock(run,found,time);
  return {id:found.id,label:phase.fresh?'采样 '+found.name:'等待 '+found.name+' 起泡',ready:phase.fresh};
 }
 if(run.observed.length===3&&ready(run.site,p))return {id:'close',label:'核对三处来源',ready:true};
 return null;
}
function act(run,p,time){
 const a=action(run,p,time);if(!a)return null;
 const tick=Math.round((time-run.time)*60);
 if(!a.ready){
  const vent=run.site.placed.find(v=>v.id===a.id),cycle=sampleClock(run,vent,time).cycle,key=a.id+':'+cycle;
  if(run.lastIgnored!==key){run.ignored++;run.lastIgnored=key;}
  return {outcome:'too-late'};
 }
 if(a.id==='close'){
  run.events.push({id:a.id,tick});return {outcome:'done'};
 }
 const found=run.site.placed.find(v=>v.id===a.id);
 const phase=sampleClock(run,found,time);
 run.observed.push(a.id);run.events.push({id:a.id,tick,cycle:phase.cycle,age:phase.age});
 return {outcome:'sampled',site:found};
}
function step(run,p,time){
 if(time-run.time>duration)return 'timeout';
 if(Math.abs(p.x-run.site.x)>halfWidth||Math.abs(p.y-run.site.y)>halfHeight)return 'left';
 return null;
}
function status(run,p,time){
 if(run.observed.length===3)return '三处来源均已记录 · 返回西岸核对';
 const v=nearestSource(run,p);
 const clock=v?sampleClock(run,v,time):null;
 return '泡沫调查 '+run.observed.length+'/3 · '+(v&&!run.observed.includes(v.id)?clock.fresh?v.name+' · 现在可采':v.name+' · '+(clock.next/60).toFixed(1)+' 秒后起泡':'找到固定源头，不采随水漂走的泡');
}
function draw(c,run,time,detail){
 c.save();c.textAlign='center';c.font='700 14px system-ui';
 for(const v of run.site.placed){
  const phase=sampleClock(run,v,time),b=drift(v,phase),done=run.observed.includes(v.id);
  c.lineWidth=3;c.strokeStyle=done?'#c7efc1':phase.fresh?'#fff1b4':'#c3e1e1';
  if(!phase.fresh&&!done)c.setLineDash([4,5]);c.beginPath();c.arc(v.x,v.y,42,0,Math.PI*2);c.stroke();c.setLineDash([]);
  c.fillStyle='#1b3c42';c.fillRect(v.x-77,v.y-68,154,22);c.fillStyle='#fff2cc';c.fillText(v.mark+' '+v.name+' · '+(done?'已记':phase.fresh?'可采':'待起泡'),v.x,v.y-53);
  if(detail||phase.age<135){c.strokeStyle='#b6e7ee';c.lineWidth=1.5;c.beginPath();c.arc(b.x,b.y,9,0,Math.PI*2);c.stroke();}
 }
 if(run.observed.length===3){const p=run.site.start;c.beginPath();c.arc(p.x,p.y,40,0,Math.PI*2);c.stroke();c.fillText('返岸对账',p.x,p.y-49)}
 c.restore();
}
function finish(run,time,outcome){
 return Object.freeze({outcome,elapsedTicks:Math.round((time-run.time)*60),observed:Object.freeze([...run.observed]),ignored:run.ignored,events:Object.freeze(run.events.map(v=>Object.freeze({...v})))});
}
const labels=Object.freeze({done:'已核对三处源头',left:'走出调查区，未完成',cancelled:'主动结束调查',timeout:'本次调查已超时',defeated:'途中阵亡，未完成',travelled:'跨区已结束调查'});
globalThis.PetalFoamSurvey=Object.freeze({locate,ready,start,step,draw,status,finish,action,act,sampleClock,drift,labels,halfWidth,halfHeight});
})();
