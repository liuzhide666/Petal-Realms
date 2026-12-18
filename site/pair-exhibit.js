(function(g){
'use strict';
const near=(p,a)=>Math.hypot(p.x-a.x,p.y-a.y)<=a.r;
function create(x,y){
 const pt=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {camp:pt(-229,10,44),desk:pt(186,5,49),selected:[],catalog:Object.create(null),ended:null,comparison:null,events:[],
 displays:[
  {...pt(-95,-104,46),id:'moth',rank:2,type:'脉动',behavior:'收翼后加速'},
  {...pt(-89,123,46),id:'beetle',rank:2,type:'硬壳',behavior:'低姿态后护罩'},
  {...pt(89,104,46),id:'bee',rank:1,type:'脉动',behavior:'收翼后加速'}
 ]};
}
function sample(q,p,t){
 const a=q.displays.find(v=>near(p,v));if(!a||q.ended)return null;
 const cycle=t%120,action=a.type==='脉动'?cycle>=69&&cycle<=110:cycle>=36&&cycle<=80;
 return {a,action};
}
function observe(q,p,t){
 const e=sample(q,p,t);if(!e||!e.action||q.catalog[e.a.id])return false;
 const a=e.a;q.catalog[a.id]=Object.freeze({id:a.id,rank:a.rank,type:a.type,behavior:a.behavior,tick:t});q.events.push(Object.freeze({id:'observe',source:a.id,t}));return true;
}
function select(q,id,t){
 const a=q.catalog[id],chosen=q.selected.map(x=>q.catalog[x]);
 if(!a||q.ended||q.comparison||q.selected.includes(id)||chosen.length>=2||chosen.some(b=>b.rank!==a.rank||b.type===a.type))return false;
 q.selected.push(id);q.events.push(Object.freeze({id:'select',source:id,t}));return true;
}
function compare(q,p,t){
 if(q.ended||q.comparison||!near(p,q.desk)||q.selected.length!==2)return false;
 const [a,b]=q.selected.map(id=>q.catalog[id]);
 if(!a||!b||a.id===b.id||a.type===b.type||a.rank!==b.rank)return false;
 q.comparison=Object.freeze({t,first:a,second:b});q.events.push(Object.freeze({id:'compare',t}));return true;
}
function act(q,p,t,alt){
 if(q.ended)return null;
 if(alt&&near(p,q.camp)){q.ended='leave';return {id:'leave'};}
 const e=sample(q,p,t);
 if(e&&!alt)return {id:observe(q,p,t)?'observe':'wait'};
 if(alt&&near(p,q.desk)&&!q.comparison){
  q.selected=[];q.events.push(Object.freeze({id:'clear',t}));return {id:'clear'};
 }
 if(!alt&&near(p,q.desk)&&!q.comparison)return {id:'select-menu'};
 if(!alt&&near(p,q.camp)&&q.comparison){q.ended='complete';q.events.push(Object.freeze({id:'complete',t}));return {id:'complete'};}
 return null;
}
function report(q){return Object.freeze({catalog:Object.freeze({...q.catalog}),comparison:q.comparison,ended:q.ended,events:Object.freeze(q.events.slice())});}
g.PetalPairExhibit=Object.freeze({create,sample,observe,select,compare,act,report});
})(globalThis);
