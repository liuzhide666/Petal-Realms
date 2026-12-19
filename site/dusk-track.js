(function(g){
'use strict';
const period=1080;
function cycle(t){const beat=((t%period)+period)%period;return Object.freeze({name:beat<510?'day':beat<840?'dusk':'night',beat,left:beat<510?510-beat:beat<840?840-beat:period-beat});}
function create(t,origin,gateway){
 return {start:t,deadline:t+28800,origin:Object.freeze({...origin}),gateway:Object.freeze({...gateway}),
 shape:null,trail:null,nest:null,completed:null,events:[],left:[]};
}
const at=(p,a)=>Math.hypot(p.x-a.x,p.y-a.y)<a.r;
function option(q,p,zone,t){
 if(!q||q.completed||t>=q.deadline)return null;
 const phase=cycle(t).name;
 if(zone===q.origin.zone&&!q.shape&&at(p,q.origin))return {id:phase==='day'?'shape':'wait-day',text:phase==='day'?'现场记录白昼足迹':'此处须等白昼显出足迹'};
 if(zone===q.gateway.zone&&q.shape&&!q.trail&&at(p,q.gateway))return {id:phase==='dusk'?'dusk':'wait-dusk',text:phase==='dusk'?'现场比对暮色回巢方向':'此处须等暮色出现'};
 if(q.trail&&q.nest&&zone===q.gateway.zone&&at(p,q.nest))return {id:'nest',text:'现场核验正确回巢处'};
 return null;
}
function interact(q,p,zone,t){
 const a=option(q,p,zone,t);if(!a||a.id.startsWith('wait-'))return a?.id??null;
 if(a.id==='shape')q.shape=Object.freeze({x:p.x,y:p.y,t,phase:cycle(t).name});
 else if(a.id==='dusk'){
  const sign=(q.shape.t%2)?1:-1;
  q.trail=Object.freeze({x:p.x,y:p.y,t,phase:cycle(t).name,direction:sign<0?'北':'南'});
  q.nest=Object.freeze({x:q.gateway.x+97,y:q.gateway.y+sign*91,r:44});
 }else q.completed=Object.freeze({id:'complete',x:p.x,y:p.y,t});
 q.events.push(Object.freeze({id:a.id,t,zone}));return a.id;
}
function onTravel(q,from,to,t){if(q&&!q.completed)q.left.push(Object.freeze({from,to,t,phase:cycle(t).name}));}
function status(q,t){if(q&&q.completed)return q.completed.id;if(q&&t>=q.deadline)return 'expired';return q?.trail?'到标示的 '+q.trail.direction+' 侧核对回巢位置':q?.shape?'到海洋指示点等待暮色':'在花园白昼观察足迹';}
function report(q){return Object.freeze({state:q.completed?.id??null,shape:q.shape,trail:q.trail,nest:q.nest,completed:q.completed,events:Object.freeze(q.events.slice()),travel:Object.freeze(q.left.slice())});}
g.PetalDuskTrack=Object.freeze({create,cycle,option,interact,onTravel,status,report});
})(globalThis);
