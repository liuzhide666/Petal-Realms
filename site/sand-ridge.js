/* Sand ridge route practice: visible flags, timed window, physical obstacle. */
(()=>{'use strict';
const text={warning:'沙幕即将横切',gust:'风砂封峡',rest:'峡谷通行窗'};
const payloadProfiles=Object.freeze({
 heavy:Object.freeze({name:'重舱',capacity:3,dash:.8}),
 light:Object.freeze({name:'轻架',capacity:1,dash:1.2})
});
function create(cx,cy,seed,load){
 const profile=Object.hasOwn(payloadProfiles,load)?payloadProfiles[load]:null;
 return {cx,cy,seed:seed>>>0,t0:null,flags:[],route:null,side:-1,phase:'read',blockCount:0,events:[],
  ...(profile?{payload:{load,capacity:profile.capacity,dash:profile.dash,cargo:[],confirmed:false}}:{})};
}
function receipt(run){return run.payload?Object.freeze({...run.payload,cargo:Object.freeze([...run.payload.cargo])}):null;}

function wind(run,time){
 const age=Math.max(0,time-(run.t0??0)),cycle=Math.floor(age/8),t=age%8;
 const phase=t<2?'warning':t<4.5?'gust':'rest';
 return {phase,cycle,direction:((run.seed+cycle)%2)?'西向':'东向',remaining:(t<2?2:t<4.5?4.5:8)-t};
}
const marks={north:[-320,-105],south:[-320,105],ridge:[-200,-175],gorge:[-200,0],sample:[320,0],amber:[235,-105],mica:[235,105],seal:[320,0],camp:[-370,0]};
function pin(run,id){const [x,y]=marks[id];return {x:run.cx+x,y:run.cy+y+(['sample','amber','mica','seal'].includes(id)&&run.route==='ridge'?-175:0)}}
function isNear(run,p,id){const q=pin(run,id);return Math.hypot(p.x-q.x,p.y-q.y)<52}
function items(run){
 if(run.phase==='read')return ['north','south'].filter(x=>!run.flags.includes(x));
 if(run.phase==='route')return ['ridge','gorge'];
 if(run.phase==='out')return ['sample'];
 if(run.phase==='load')return [...['amber','mica'].filter(x=>run.payload.cargo.length<run.payload.capacity&&!run.payload.cargo.includes(x)),'seal'];
 if(run.phase==='back')return ['camp'];
 return [];
}
const labels={north:'读北旗',south:'读南旗',ridge:'选背风脊 · 绕行',gorge:'选沙幕峡 · 等风窗',sample:'收录东岸风纹',amber:'装入琥珀风纹',mica:'装入云母风纹',seal:'确认本次载物 · 返程',camp:'返营对账'};
function can(run,p){
 for(const id of items(run))if(isNear(run,p,id)&&(!['sample','amber','mica','seal'].includes(id)||run.side===1)&&(id!=='camp'||run.side===-1))return {id,text:labels[id]};
 return null;
}
function act(run,p,time){
 const a=can(run,p);if(!a)return false;
 const observed=wind(run,time);
 if(run.phase==='read'){
  run.flags.push(a.id);if(run.flags.length===2)run.phase='route';
 }else if(run.phase==='route'){
  run.route=a.id;run.t0=time;run.phase='out';
 }else if(run.phase==='out'){
  if(run.payload){run.payload.cargo.push('sample');run.phase='load';}else run.phase='back';
 }else if(run.phase==='load'){
  if(a.id==='seal'){run.payload.confirmed=true;run.phase='back';}
  else run.payload.cargo.push(a.id);
 }else if(run.phase==='back')run.phase='done';
 run.events.push({id:a.id,wind:observed.direction,phase:observed.phase,tick:Math.round(time*60)});
 return true;
}
function bound(run,p,time){
 const temporal=wind(run,time),a=run.route==='ridge',gate=a?-175:0,w=a?40:58,span=24+(p.r||0);
 const valid=run.route&&Math.abs(p.y-run.cy-gate)<w&&(a||temporal.phase==='rest');
 const attempted=(run.side<0&&p.x>run.cx-span)||(run.side>0&&p.x<run.cx+span);
 if(!valid){
  if(attempted&&run.route==='gorge'&&Math.abs(p.y-run.cy)<w&&run.lastBlockedCycle!==temporal.cycle){run.lastBlockedCycle=temporal.cycle;run.blockCount++;}
  if(run.side<0)p.x=Math.min(p.x,run.cx-span);else p.x=Math.max(p.x,run.cx+span);
 }else if(p.x>=run.cx+span)run.side=1;
 else if(p.x<=run.cx-span)run.side=-1;
}
function status(run,time){
 if(run.phase==='read')return '读两面风旗 '+run.flags.length+'/2；观察当地风向';
 if(run.phase==='route')return '选择背风脊绕行，或依风窗走峡谷';
 const b=wind(run,time);
 if(run.payload&&run.phase==='load')return payloadProfiles[run.payload.load].name+' · '+run.payload.cargo.length+'/'+run.payload.capacity+' 份'+(run.payload.cargo.length>=run.payload.capacity?' · 已满':' · 可在东岸取样')+' · 去样本点确认返程';
 if(run.route==='ridge')return '背风脊 · '+(run.phase==='back'?'沿北线返营':'保持北侧脊线');
 return b.direction+' · '+text[b.phase]+' '+b.remaining.toFixed(1)+' 秒'+(run.phase==='back'?' · 返营':'');
}
function draw(c,run,time,decor){
 const b=wind(run,time),{cx,cy}=run;
 c.save();c.fillStyle='#90603886';c.fillRect(cx-24,cy-625,48,1250);
 for(const dy of [-175,0]){
  const ok=dy===-175||b.phase==='rest';
  c.lineWidth=3;c.strokeStyle=ok?'#edf7b3':'#ffd3a0';
  if(!ok)c.setLineDash([8,5]);
  c.strokeRect(cx-25,cy+dy-38,50,76);c.setLineDash([]);
  if(!ok&&decor){c.fillStyle='#ffe9ac';for(let i=0;i<5;i++)c.fillRect(cx-23+((time*20+i*12)%44),cy+dy-32+i*12,6,2);}
 }
 c.font='600 14px system-ui';c.textAlign='center';
 for(const id of items(run)){
  const p=pin(run,id);c.strokeStyle='#ffe5ab';c.lineWidth=3;c.beginPath();c.arc(p.x,p.y,39,0,Math.PI*2);c.stroke();
  if(id==='north'||id==='south'){
   const d=b.direction==='西向'?-1:1;c.fillStyle='#f3ce91';c.beginPath();c.moveTo(p.x,p.y+10);c.lineTo(p.x,p.y-25);c.lineTo(p.x+d*31,p.y-14);c.lineTo(p.x,p.y-4);c.fill();
  }
  c.fillStyle='#fff0c6';c.fillText(labels[id],p.x,p.y-48);
 }
 c.restore();
}
globalThis.PetalSandRidge=Object.freeze({create,wind,pin,can,act,bound,status,draw,payloadProfiles,receipt});
})();
