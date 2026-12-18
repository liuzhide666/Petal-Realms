(function(g){
'use strict';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function create(cx,cy){
 return {phase:'setup',heat:0,bench:{x:cx-198,y:cy+55,r:62},enemy:{x:cx+46,y:cy-10},
  hotTicks:0,slowTicks:0,peak:0,samples:0,hotHits:0,exchanged:0,selected:null,roundTick:null,events:[],finish:null};
}
function can(q,p,alt=false){
 if(dist(q.bench,p)>q.bench.r)return null;
 if(q.phase==='setup')return alt?{id:'hot',text:'互换第 1 / 2 槽后用热槽'}:{id:'reserve',text:'保留当前整备方案'};
 if(q.phase==='combat'&&q.hotHits>0&&q.samples>0){
  return alt?{id:'exchange',text:'交换当前两瓣，原冷却不清空'}: {id:'final',text:'完成观察，核对热与冷却'};
 }
 return null;
}
function act(q,p,t,run,alt=false){
 const a=can(q,p,alt);if(!a)return false;
 const tick=Math.round(t*60);
 if(a.id==='hot'||a.id==='exchange'){
  const before=run.cooldowns(),res=run.swap();if(!res)return false;
  const after=run.cooldowns();
  q.exchanged++;q.events.push({type:'slot-exchange',tick,before:[...before],after:[...after],heat:q.heat});
 }
 if(q.phase==='setup'){q.selected=a.id;q.phase='combat';q.roundTick=tick;q.events.push({type:'choose',tick,kind:a.id});}
 if(a.id==='final'){q.phase='done';q.finish=tick;q.events.push({type:'report',tick});}
 return a.id;
}
function contact(q,index,t,amount){
 if(index!==0||amount<=0||q.phase!=='combat'||q.latest===t)return;
 q.latest=t;q.hotHits++;q.heat=clamp(q.heat+39,0,100);q.peak=Math.max(q.peak,q.heat);
 if(q.events.length<110)q.events.push({type:'heat',tick:t,value:q.heat});
}
function multiplier(q,index){
 if(index!==0||q.phase!=='combat')return 1;
 return q.heat>=72?.66:q.heat>=18?1.32:1;
}
function sample(q,index,k){
 if(index!==0)return;
 q.samples++;
 if(k>1)q.hotTicks++;
 if(k<1)q.slowTicks++;
}
function step(q,dt){if(q.phase==='combat')q.heat=clamp(q.heat-dt*9,0,100);}
function status(q,occupied,cd){
 return '热槽调排 · '+Math.ceil(q.heat)+'/100'+(q.heat>=72?' 降速':'')+' · 第1槽 '+occupied+' '+(cd>0?cd.toFixed(2)+'s':'就绪');
}
function report(q){return Object.freeze({...q,events:Object.freeze(q.events.map(e=>Object.freeze({...e})))});}
g.PetalHotSlot=Object.freeze({create,can,act,contact,multiplier,sample,step,status,report});
})(globalThis);
