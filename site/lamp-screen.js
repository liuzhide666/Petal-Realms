(function(g){
'use strict';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function create(x,y){
 const p=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {camp:p(-252,12,44),switch:p(-147,15,44),gate:p(192,88,52),beacon:p(109,-132,56),edge:p(66,85,62),
  phase:'choose',choice:null,lockedTick:null,done:null,result:null,firstSight:null,doorEntered:null,
  moths:[{...p(-25,-35,12),id:'amber'},{...p(50,-23,12),id:'pale'}],arrivals:Object.create(null)};
}
function can(q,p,alt){
 if(q.phase==='done')return null;
 if(q.phase==='choose'&&dist(q.switch,p)<=q.switch.r)return alt?{id:'shade',text:'遮住主灯 · 用副灯把趋光虫引离'}:{id:'light',text:'点亮主灯 · 照开南侧门'};
 if(!alt&&dist(q.camp,p)<=q.camp.r)return {id:'retreat',text:'沿原路退回 · 不结算探勘'};
 if(alt||q.phase!=='opened'||dist(q.gate,p)>q.gate.r)return null;
 if(q.choice==='light'&&!q.firstSight)return {id:'waiting',text:'主灯尚未照到门边'};
 if(q.choice==='shade'&&Object.keys(q.arrivals).length<q.moths.length)return {id:'waiting',text:'等两只趋光虫真实飞到副灯'};
 return {id:'gate',text:q.choice==='light'?'确认打开的南门':'趋光虫离开实路 · 从南侧通过'};
}
function act(q,p,tick,alt){
 const a=can(q,p,alt);if(!a||a.id==='waiting')return a?.id||null;
 if(a.id==='light'||a.id==='shade'){q.choice=a.id;q.lockedTick=tick;q.phase='opened';return a.id;}
 q.phase='done';q.done=tick;q.result=a.id;if(a.id==='gate')q.doorEntered=Object.freeze({x:p.x,y:p.y,tick});return a.id;
}
function aim(q,m,tick){
 if(q.phase!=='opened'||!m||!q.moths.some(a=>a.id===m.lampMoth))return null;
 const target=q.choice==='shade'?q.beacon:q.edge,dx=target.x-m.x,dy=target.y-m.y,d=Math.hypot(dx,dy);
 return d>18?{x:dx/d,y:dy/d}:null;
}
function observe(q,actors,tick){
 if(q.phase!=='opened')return;
 if(q.choice==='light'&&!q.firstSight&&tick>=q.lockedTick+36)q.firstSight=Object.freeze({x:q.gate.x,y:q.gate.y,tick});
 for(const a of actors){
  if(a.dead||!q.moths.some(m=>m.id===a.lampMoth))continue;
  if(q.choice==='shade'&&dist(a,q.beacon)<=q.beacon.r&&!q.arrivals[a.lampMoth])
   q.arrivals[a.lampMoth]=Object.freeze({id:a.lampMoth,x:a.x,y:a.y,tick});
 }
}
function opened(q){return q.choice==='light'&&q.firstSight!==null||q.choice==='shade'&&Object.keys(q.arrivals).length===q.moths.length;}
function status(q){
 if(q.phase==='choose')return '南门未照明 · 可亮主灯，也可用遮片保留副灯';
 if(q.choice==='light')return q.firstSight?'主灯已照 · 趋光虫也靠近南门道':'主灯点亮 · 等到南门道的亮区可读';
 if(q.choice==='shade')return '副灯招引 '+Object.keys(q.arrivals).length+'/2 · 让两只确实离开南门路';
 return '回到原营';
}
function draw(ctx,q,reduced){
 ctx.save();ctx.lineWidth=2;ctx.textAlign='center';ctx.font='bold 14px sans-serif';
 const items=[[q.camp,'撤','#d1e8b1'],[q.switch,'开关','#ffdd99'],[q.gate,'南门','#a9e6d3']];
 if(q.choice==='light')items.push([q.edge,'主灯','#ffe399']);else if(q.choice==='shade')items.push([q.beacon,'副灯','#ffe399']);
 for(const [p,t,c] of items){
  ctx.strokeStyle=c;ctx.fillStyle=c;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.stroke();ctx.fillText(t,p.x,p.y+3);
  if(!reduced&&t.endsWith('灯')){ctx.beginPath();ctx.strokeStyle=c+'99';ctx.arc(p.x,p.y,p.r+8,0,Math.PI*2);ctx.stroke();}
 }
 ctx.restore();
}
function report(q){return Object.freeze({choice:q.choice,lockedTick:q.lockedTick,result:q.result,done:q.done,
 firstSight:q.firstSight,doorEntered:q.doorEntered,arrivals:Object.freeze(Object.values(q.arrivals))});}
g.PetalLampScreen=Object.freeze({create,can,act,aim,observe,opened,status,draw,report});
})(globalThis);
