(function(g){
'use strict';
function dist(p,a){return Math.hypot(p.x-a.x,p.y-a.y);}
const near=(p,a)=>dist(p,a)<=a.r;
function create(x,y){
 const pt=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {camp:pt(-264,0,45),anchor:pt(-95,0,43),crack:pt(0,0,72),detour:pt(-17,161,58),exit:pt(248,0,46),slot:2,sealedAt:null,until:null,clear:null,entry:null,paid:null,detourAt:null,checked:false,side:null,stage:'out',result:null,events:[]};
}
const active=(q,t)=>q.until!==null&&t<=q.until;
function update(q,p,t){
 if(q.stage==='done')return;
 if(!active(q,t)||Math.abs(p.y-q.crack.y)>=44){q.entry=null;return;}
 if(p.x<=q.crack.x-q.crack.r&&p.x>q.crack.x-q.crack.r-45){q.entry=t;}
 if(q.entry!==null&&p.x>=q.crack.x+q.crack.r+4&&q.clear===null){
  q.clear=t;q.events.push(Object.freeze({id:'cross',t,entered:q.entry}));
 }
}
function hazard(q,p,t){return !active(q,t)&&near(p,q.crack);}
function pay(q,p,t,slot){
 if(q.stage!=='out'||q.sealedAt!==null||!near(p,q.anchor)||!slot||slot.index!==q.slot||slot.hp<=0||slot.cd>0)return false;
 q.sealedAt=t;q.until=t+228;q.paid=Object.freeze({index:slot.index,type:slot.type,rank:slot.rank});
 q.events.push(Object.freeze({id:'pay',t,slot:q.paid}));return true;
}
function can(q,p,alt){
 if(q.stage==='done')return null;
 if(alt&&near(p,q.camp))return {id:'retreat',text:'安全回营 · 不记完成'};
 if(alt&&q.sealedAt===null&&near(p,q.anchor))return {id:'pay',text:'确认耗用第3槽的试场花瓣'};
 if(alt)return null;
 if(q.detourAt===null&&near(p,q.detour)&&q.stage==='out')return {id:'detour',text:'确认经过下方绕行界标'};
 if(!q.checked&&near(p,q.exit))return q.clear!==null||q.detourAt!==null?{id:'check',text:'现场核对封口或绕行'}:{id:'unknown',text:'尚未实走任何合格路线'};
 if(q.checked&&near(p,q.camp))return {id:'finish',text:'返营登记封口和槽位损耗'};
 return null;
}
function act(q,p,t,alt){
 const a=can(q,p,alt);if(!a||a.id==='unknown'||a.id==='pay')return a?.id??null;
 if(a.id==='detour')q.detourAt=t;
 else if(a.id==='check'){q.checked=true;q.stage='return';q.side=q.clear!==null?'seal':'detour';}
 else {q.result=a.id;q.stage='done';}
 q.events.push(Object.freeze({id:a.id,t}));return a.id;
}
function report(q){return Object.freeze({paid:q.paid,sealedAt:q.sealedAt,until:q.until,crossed:q.clear,detour:q.detourAt,route:q.side,result:q.result,events:Object.freeze(q.events.slice())});}
g.PetalCrackSeal=Object.freeze({create,update,can,pay,act,report,hazard,active});
})(globalThis);
