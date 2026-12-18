(function(g){
'use strict';
const near=(p,a)=>Math.hypot(p.x-a.x,p.y-a.y)<=a.r;
const rules=Object.freeze({
 quick:Object.freeze({span:146,name:'近线'}),
 safe:Object.freeze({span:230,name:'远线'})
});
function create(x,y){
 const pt=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {camp:pt(-252,0,43),finish:pt(246,0,43),lanes:[
 {id:'quick',nodes:[pt(-146,-38,34),pt(10,-40,34),pt(160,-34,34)]},
 {id:'safe',nodes:[pt(-174,150,39),pt(8,206,41),pt(172,137,39)]}
 ],route:null,phase:'route',next:0,last:null,expires:null,failed:0,intervals:[],events:[],result:null};
}
function update(q,t){
 if(q.phase!=='route'||q.route===null||q.expires===null||t<=q.expires)return false;
 q.events.push(Object.freeze({id:'expired',route:q.route,t:q.expires+1}));
 q.route=null;q.next=0;q.last=null;q.expires=null;q.intervals=[];q.failed++;return true;
}
function can(q,p,alt){
 if(q.phase==='done')return null;
 if(alt&&near(p,q.camp))return {id:'retreat',text:'熄灭引火，安全回营'};
 if(alt)return null;
 if(q.phase==='return'&&near(p,q.finish))return {id:'finish',text:'核验三座塔均已真正点亮'};
 if(q.phase!=='route')return null;
 if(!q.route){
  const l=q.lanes.find(x=>near(p,x.nodes[0]));
  return l?{id:'start',lane:l.id,text:'为'+rules[l.id].name+'点第一座火粉塔'}:null;
 }
 const l=q.lanes.find(x=>x.id===q.route);
 return near(p,l.nodes[q.next])?{id:'light',lane:q.route,text:'接力点亮第 '+(q.next+1)+' 座塔'}:null;
}
function act(q,p,t,alt){
 update(q,t);const a=can(q,p,alt);if(!a)return null;
 if(a.id==='start'){q.route=a.lane;q.next=1;q.last=t;q.expires=t+rules[a.lane].span;}
 else if(a.id==='light'){
  q.intervals.push(t-q.last);q.last=t;q.next++;
  if(q.next===3){q.phase='return';q.expires=null;}
  else q.expires=t+rules[a.lane].span;
 }else{q.phase='done';q.result=a.id;}
 q.events.push(Object.freeze({id:a.id,route:q.route,t}));return a.id;
}
function report(q){return Object.freeze({route:q.route,failed:q.failed,lit:q.next,result:q.result,intervals:Object.freeze(q.intervals.slice()),events:Object.freeze(q.events.slice())});}
g.PetalPollenTorches=Object.freeze({create,update,can,act,report,rules});
})(globalThis);
