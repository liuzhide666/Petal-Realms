(function(g){
'use strict';
const near=(p,a)=>Math.hypot(p.x-a.x,p.y-a.y)<=a.r;
const links=Object.freeze({steam:Object.freeze({duration:90,humidity:'湿'}),root:Object.freeze({duration:156,humidity:'润'})});
function create(x,y){
 const pt=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {camp:pt(-221,27,43),station:pt(204,10,47),nodes:[{...pt(-108,-106,41),id:'steam'}, {...pt(-96,123,42),id:'root'}],
  budget:1,source:null,wet:false,arrival:null,read:null,done:null,phase:'route',result:null,events:[]};
}
function update(q,t){
 if(q.source&&q.arrival===null&&t>=q.source.t+links[q.source.id].duration){
  q.arrival=q.source.t+links[q.source.id].duration;
 }
}
function can(q,p,alt){
 if(q.phase==='done')return null;
 if(alt&&q.budget===1){const a=q.nodes.find(n=>near(p,n));if(a)return {id:'connect',node:a.id,text:'把唯一菌丝接到'+links[a.id].humidity+'土节点'};}
 if(!alt&&!q.read&&near(p,q.station))return {id:q.arrival===null?'wait':'listen',text:q.arrival===null?'传讯尚未到达':'收取营站的真实回讯'};
 if(!alt&&near(p,q.camp))return {id:q.phase==='return'?'finish':'retreat',text:q.phase==='return'?'实地回营定稿':'撤回营地，放弃侦查'};
 return null;
}
function act(q,p,t,alt){
 update(q,t);const a=can(q,p,alt);if(!a)return null;
 if(a.id==='connect'){q.budget=0;q.source=Object.freeze({id:a.node,t,x:p.x,y:p.y});}
 else if(a.id==='wait')return 'wait';
 else if(a.id==='listen'){q.read=Object.freeze({t,x:p.x,y:p.y});q.phase='return';}
 else{q.phase='done';q.done=t;q.result=a.id;}
 q.events.push(Object.freeze({id:a.id,t}));
 return a.id;
}
function report(q){return Object.freeze({source:q.source,arrival:q.arrival,read:q.read,done:q.done,result:q.result,events:Object.freeze(q.events.slice())});}
g.PetalMycelium=Object.freeze({create,update,can,act,report,links});
})(globalThis);
