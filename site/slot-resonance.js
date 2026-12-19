(function(g){
'use strict';
const SOURCE='lightning',TARGET='stinger',MAX_SECONDS=1.5,FLOOR=1/60;
const roleSlots=n=>n>=5?{emitter:1,adjacent:2,separated:4}:null;
function arrange(base,layout){
 const i=roleSlots(base.length);
 if(!i||!['adjacent','separated'].includes(layout))return null;
 // Preserve the same petal multiset and each rank. Selects use the current
 // loan capacity, not a different number of equipped items.
 const slots=base.map(s=>({...s}));
 slots[i.emitter]={t:SOURCE,r:1};
 slots[i.adjacent]={t:TARGET,r:1};
 if(layout==='separated')[slots[i.adjacent],slots[i.separated]]=[slots[i.separated],slots[i.adjacent]];
 return slots;
}
function create(n,layout){
 const i=roleSlots(n);
 if(!i||!['adjacent','separated'].includes(layout))return null;
 return {layout,source:i.emitter,target:i[layout],event:null};
}
function quote(run,slots){
 if(!run)return null;
 const {source,target}=run,cost=slots[source],gets=slots[target];
 if(run.event)return {ready:false,why:'本局已回充'};
 if(cost?.t!==SOURCE||gets?.t!==TARGET)return {ready:false,why:'回充瓣或主动作瓣已移出声明槽'};
 if(Math.abs(source-target)!==1)return {ready:false,why:'仅声明的相邻槽可以回充'};
 if(!Number.isFinite(cost.hp)||!(cost.hp>0)||!Number.isFinite(cost.cd)||cost.cd>0)return {ready:false,why:'回充瓣未就绪'};
 if(!Number.isFinite(gets.cd)||!(gets.cd>FLOOR))return {ready:false,why:'主动作瓣没有可缩短的装填'};
 const next=Math.max(FLOOR,gets.cd-MAX_SECONDS);
 return {ready:true,next,advance:gets.cd-next};
}
function act(run,slots,deck,tick,consume){
 const q=quote(run,slots);
 if(!q?.ready||!consume(slots[run.source]))return false;
 const target=slots[run.target],before=target.cd;
 target.cd=q.next;
 run.event=Object.freeze({tick,deck,source:run.source+1,target:run.target+1,before,after:q.next,advance:q.advance});
 return true;
}
function receipt(run){return run?Object.freeze({...run}):null;}
g.PetalSlotResonance=Object.freeze({arrange,create,quote,act,receipt});
})(globalThis);
