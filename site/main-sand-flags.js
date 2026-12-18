(function(g){
'use strict';
const steps=Object.freeze({warning:'预警',gust:'风砂扫带',rest:'暂歇'});
const valid=s=>s&&Object.hasOwn(steps,s.phase)&&Number.isFinite(s.remaining);
function points(event,sand){
 if(!event||!valid(sand)||event.kind!=='sandVeil')return [];
 const offset=Math.min(Math.max(event.radius*.25,66),174);
 return Object.freeze([
  Object.freeze({id:'ridge',name:'背风旗',x:sand.x-offset,y:sand.y-sand.halfWidth-64,r:46}),
  Object.freeze({id:'gorge',name:'峡口旗',x:sand.x+offset,y:sand.y+sand.halfWidth+64,r:46})
 ]);
}
function sample(q,event,sand,p,id,tick){
 if(!Number.isSafeInteger(tick)||!valid(sand)||!event||!Number.isSafeInteger(event.slot))return false;
 const found=points(event,sand).find(x=>x.id===id);
 if(!found||Math.hypot(p.x-found.x,p.y-found.y)>found.r)return false;
 const before=q[id];
 const item=Object.freeze({id,slot:event.slot,zone:event.zone,wave:sand.wave,phase:sand.phase,remaining:sand.remaining,
  direction:sand.windX,tick,x:p.x,y:p.y});
 if(before?.slot===item.slot&&before.wave===item.wave&&before.phase===item.phase)return false;
 q[id]=item;
 return item;
}
function advice(sand){
 if(!valid(sand))return '没有可验证的当前沙幕信息，请沿背风脊或退回营地。';
 return sand.phase==='gust'?'峡道正在扫带 · 建议退到背风旗外':sand.phase==='warning'?'即将有沙幕 · 先确认退路再行动':'确实暂歇 · 注意下一波与当前退路';
}
g.PetalMainSandFlags=Object.freeze({points,sample,advice,steps});
})(globalThis);
