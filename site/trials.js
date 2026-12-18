/* Original, deterministic training layouts. These rules grant no persistent rewards. */
(()=>{'use strict';const TAU=Math.PI*2;
const limits=Object.freeze({waves:3,warning:1.5,time:180,population:24,radius:620,breachRadius:260,breachHalfAngle:.62});
const modes=Object.freeze({
 surround:Object.freeze({name:'四面楚歌',health:1,skills:null,breach:true,description:'三侧敌群施压；每波先识别并穿过金色突破区，再清理敌群。突破方向每波轮换。'}),
 laststand:Object.freeze({name:'背水一战',health:.35,skills:3,breach:false,description:'以35%生命起步，三波共用3次主动技能。治疗花瓣仍有效；选择恢复、防守或爆发的时机。'})
});
function plan(mode,wave,cx,cy){
 if(mode==='desert')return {opening:0,spawns:[{t:'guardianDesert',role:'guardian',x:cx+265,y:cy}],breachRequired:false};
 const opening=-(wave-1)*Math.PI/2,spawns=[];
 function add(t,role,a,r){spawns.push({t,role,x:cx+Math.cos(a)*r,y:cy+Math.sin(a)*r})}
 for(let i=0;i<wave+1;i++)add('ant','frontline',opening+Math.PI+(i-wave/2)*.24,360+(i%2)*52);
 for(const side of [-1,1])add('beetle','flank',opening+side*Math.PI/2,380);
 if(wave>=2)add('wasp','ranged',opening+Math.PI-.75,455);
 if(wave>=3)add('wasp','ranged',opening+Math.PI+.75,455);
 return{opening,spawns,breachRequired:!!modes[mode]?.breach};
}
function breached(layout,p,cx,cy){const dx=p.x-cx,dy=p.y-cy,angle=Math.atan2(dy,dx)-layout.opening;return Math.hypot(dx,dy)>=limits.breachRadius&&Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)))<=limits.breachHalfAngle}
function alongside(lane,x,y){
 const forward=(x-lane.x)*lane.dx+(y-lane.y)*lane.dy;
 return forward>=-lane.halfWidth&&forward<=lane.reach+lane.halfWidth;
}
function sideways(lane,x,y){
 return Math.abs((y-lane.y)*lane.dx-(x-lane.x)*lane.dy);
}
function chargeLaneContains(lane,x,y){return alongside(lane,x,y)&&sideways(lane,x,y)<=lane.halfWidth}
function sideExit(lane,x,y){return alongside(lane,x,y)&&sideways(lane,x,y)>lane.halfWidth}
function draw(c,state,time,cx,cy){
 c.save();c.translate(cx,cy);c.strokeStyle='#e8d7ab';c.lineWidth=3;c.setLineDash([10,8]);c.beginPath();c.arc(0,0,limits.radius,0,TAU);c.stroke();c.setLineDash([]);
 if(state.plan.breachRequired){const a=state.plan.opening;c.strokeStyle=state.breached?'#b4e3ab':'#f0d998';c.lineWidth=5;c.beginPath();c.arc(0,0,limits.breachRadius,a-limits.breachHalfAngle,a+limits.breachHalfAngle);c.stroke();c.font='600 13px system-ui';c.textAlign='center';c.fillStyle=c.strokeStyle;c.fillText(state.breached?'突破已完成':'穿过此处 · 突破',Math.cos(a)*310,Math.sin(a)*310-12)}
 if(state.phase==='warning')for(const m of state.plan.spawns){c.strokeStyle='#e7ba98';c.lineWidth=2;c.setLineDash([5,6]);c.beginPath();c.arc(m.x-cx,m.y-cy,35,0,TAU);c.stroke();c.setLineDash([]);c.fillStyle='#f1e3be';c.font='11px system-ui';c.textAlign='center';c.fillText({frontline:'牵制',flank:'冲锋',ranged:'远程',guardian:'赤砂蝎王入场',elite:'精英'}[m.role],m.x-cx,m.y-cy-44)}
 c.restore();
}
const beach=Object.freeze({
 calm:Object.freeze({name:'浅潮',counts:[4,6,8],warning:2.8,boost:0,hp:1,dmg:1,pace:1}),
 surge:Object.freeze({name:'涌潮',counts:[8,12,16],warning:2,boost:3,hp:1.2,dmg:1.14,pace:1.08})
});
function labPlan(tier,wave,seed,cx,cy){
 const d=beach[tier];if(!d||wave<1||wave>3)throw Error('invalid tide lab stage');
 const offset=(seed>>>0)%360*Math.PI/180;
 return {spawns:Array.from({length:d.counts[wave-1]},(_,i)=>{
  const a=((i+wave*.7)%d.counts[wave-1])/(d.counts[wave-1]+1)*Math.PI*.96-Math.PI*.48+Math.sin(offset)*.04;
  const ranged=(i+wave)%3===0,elite=tier==='surge'&&(i===1||wave===3&&i===4),r=325+(i%3)*59;
  return {t:ranged?'jelly':'crab',role:elite?'elite':ranged?'ranged':'frontline',elite,phase:i%4,x:cx+Math.cos(a)*r,y:cy+Math.sin(a)*r};
 }),breachRequired:false};
}
function inLabMark(p,cx,cy,extract){return Math.hypot(p.x-cx+(extract?360:180),p.y-cy)<58}
function drawLab(c,state,cx,cy,time,decor){
 const returning=state.phase==='extraction',x=cx-(returning?360:180);
 c.save();c.strokeStyle=returning?'#b6ffc4':'#88e6ed';c.lineWidth=4;
 c.setLineDash(returning?[]:[7,5]);c.beginPath();c.arc(x,cy,58,0,TAU);c.stroke();c.setLineDash([]);
 c.beginPath();c.moveTo(x-12,cy-13);c.lineTo(x+12,cy-13);c.lineTo(x+17,cy+11);c.lineTo(x-17,cy+11);c.closePath();
 c.fillStyle=returning?'#398965':'#225a69';c.fill();c.stroke();
 // Original enamel, porcelain and lamp details. Core hex/radius/text above survive all quality modes.
 c.fillStyle='#ffdba3';c.fillRect(x-5,cy-9,10,15);c.fillStyle='#154a5b';c.fillRect(x-3,cy-7,6,11);
 c.strokeStyle='#e4e6c4';c.beginPath();c.moveTo(x-18,cy+12);c.lineTo(x+18,cy+12);c.moveTo(x-9,cy-16);c.lineTo(x+9,cy-16);c.stroke();
 if(decor&&returning){
  const a=(time*.9)%1;c.beginPath();c.strokeStyle='#bcffe5';c.globalAlpha=(1-a)*.55;
  c.arc(x,cy,62+a*19,0,TAU);c.stroke();c.globalAlpha=1;
 }
 c.font='bold 14px system-ui';c.textAlign='center';c.fillStyle='#fffbee';
 c.fillText(returning?'撤出 · 左岸灯标':state.lab.intent==='guard'?'守护 · 左岸接应圈':'左岸接应圈',x,cy-68);
 if(!returning&&state.lab.ticket===1){c.fillStyle='#fff0aa';c.fillText('脱离敌情后可用 1 张撤离票',x,cy+83);}
 if(state.lab.guard&&!returning){
  c.beginPath();c.strokeStyle='#ffe49a';c.arc(x,cy,64,-Math.PI/2,-Math.PI/2+TAU*Math.min(1,state.lab.guard/120));c.stroke();
 }
 if(state.phase==='warning')for(const v of state.plan.spawns)if(v.elite){
  c.strokeStyle='#ffdbae';c.strokeRect(v.x-26,v.y-26,52,52);c.fillText('精英',v.x,v.y-48);
 }
 c.restore();
}
function drawLabModel(c,m,detail){
 const r=m.r,jelly=m.t==='jelly',elite=!!m.tideLabElite;
 c.save();c.scale(r,r);c.lineWidth=.08;c.strokeStyle='#102c39';c.lineJoin='round';
 // Distinct solid silhouettes, even when palette, portrait motion and texture are unavailable.
 if(jelly){
  c.fillStyle=elite?'#795e9f':'#4c839b';
  c.beginPath();c.moveTo(-1,.25);c.bezierCurveTo(-1.12,-.6,-.65,-1.16,0,-1.12);
  c.bezierCurveTo(.65,-1.16,1.12,-.6,1,.25);c.lineTo(.35,.62);c.lineTo(0,.43);c.lineTo(-.35,.62);c.closePath();c.fill();c.stroke();
  c.strokeStyle='#c1faf0';c.beginPath();for(const x of [-.43,0,.43]){c.moveTo(x,.47);c.quadraticCurveTo(x+.18,.69,x-.05,.88);}c.stroke();
  c.strokeStyle='#d4fbec';c.beginPath();c.moveTo(-.64,.02);c.quadraticCurveTo(0,-.38,.64,.02);c.stroke();
 }else{
  c.fillStyle=elite?'#ac615c':'#b97759';
  c.beginPath();c.moveTo(-1,.48);c.lineTo(-1.05,-.38);c.lineTo(-.57,-.95);c.lineTo(0,-.83);c.lineTo(.57,-.95);c.lineTo(1.05,-.38);c.lineTo(1,.48);c.lineTo(.63,.77);c.lineTo(-.63,.77);c.closePath();c.fill();c.stroke();
  c.strokeStyle='#422937';c.beginPath();for(const side of [-1,1]){c.moveTo(side*.74,-.55);c.lineTo(side*1.02,-.58);c.lineTo(side*1.1,-.28);c.moveTo(side*.5,.64);c.lineTo(side*.74,.81);c.moveTo(side*.28,.72);c.lineTo(side*.38,.93);}c.stroke();
  c.strokeStyle='#ffe8a9';c.beginPath();c.moveTo(-.75,.12);c.lineTo(-.35,-.34);c.lineTo(.35,-.34);c.lineTo(.75,.12);c.stroke();
 }
 if(detail){
  c.strokeStyle=jelly?'#e4ffea88':'#ffe5c292';c.lineWidth=.043;c.beginPath();
  for(let i=-2;i<=2;i++){const x=i*.22;c.moveTo(x,-.15);c.lineTo(x+.15,.29);}
  c.stroke();
 }
 if(elite){
  c.strokeStyle='#ffe49c';c.lineWidth=.09;c.beginPath();c.moveTo(-.52,-.78);c.lineTo(0,-1.18);c.lineTo(.52,-.78);c.stroke();
 }
 c.restore();
}
function drawLabIntent(c,m,time,reduced){
 if(!(m.windup>0))return;
 const r=m.r;c.save();c.strokeStyle='#fff2ac';c.lineWidth=2.5;c.beginPath();
 c.moveTo(0,r+9);c.lineTo(-8,r+20);c.lineTo(8,r+20);c.closePath();c.stroke();
 if(!reduced){c.globalAlpha=.45+Math.sin(time*9)*.2;c.beginPath();c.moveTo(-11,r+24);c.lineTo(11,r+24);c.stroke();}
 c.restore();
}
globalThis.PetalTrials=Object.freeze({limits,modes,plan,beach,labPlan,inLabMark,drawLab,drawLabModel,drawLabIntent,breached,chargeLaneContains,sideExit,draw});
})();
