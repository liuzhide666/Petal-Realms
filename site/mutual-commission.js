(function(g){
'use strict';
const offers=Object.freeze({
 route:Object.freeze({label:'捷径委托',kind:'reed',cost:2,benefit:'开放南侧路标'}),
 raft:Object.freeze({label:'备用桨委托',kind:'cord',cost:1,benefit:'开放北侧路标'})
});
const d=(p,a)=>Math.hypot(p.x-a.x,p.y-a.y),near=(p,a)=>d(p,a)<=a.r;
function create(x,y){
 const pt=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {camp:pt(-234,0,45),desk:pt(-105,0,46),views:{route:pt(-15,142,45),raft:pt(-20,-134,45)},end:pt(232,0,46),
 axis:x+52,passed:null,stock:{reed:3,cord:2},rev:0,issued:0,granted:null,arrival:null,events:[],ended:null};
}
function quote(q,key,p){
 if(!near(p,q.desk)||q.ended||q.granted||!Object.hasOwn(offers,key))return null;
 const a=offers[key];if(q.stock[a.kind]<a.cost)return null;
 return Object.freeze({id:++q.issued,rev:q.rev,key,kind:a.kind,cost:a.cost,before:q.stock[a.kind],after:q.stock[a.kind]-a.cost,benefit:a.benefit});
}
function accept(q,ticket,p,t){
 if(!ticket||!near(p,q.desk)||q.ended||q.granted||ticket.rev!==q.rev||!Object.hasOwn(offers,ticket.key))return false;
 const a=offers[ticket.key];if(ticket.kind!==a.kind||ticket.cost!==a.cost||ticket.before!==q.stock[a.kind]||q.stock[a.kind]<a.cost)return false;
 const pre=q.stock[a.kind];q.stock[a.kind]-=a.cost;q.rev++;
 q.granted=Object.freeze({id:ticket.id,key:ticket.key,t,rev:q.rev,kind:a.kind,delta:-a.cost,before:pre,after:q.stock[a.kind],benefit:a.benefit});
 q.events.push(Object.freeze({id:'grant',t,key:ticket.key,rev:q.rev}));return true;
}
function constrain(q,from,p,t){
 const old=from.x<q.axis?-1:1,next=p.x<q.axis?-1:1;if(old===next||q.ended)return;
 const y=from.y+(p.y-from.y)*(q.axis-from.x)/(p.x-from.x);
 const aperture=q.granted&&q.arrival?q.views[q.granted.key]:null;
 if(!aperture||Math.abs(y-aperture.y)>aperture.r){p.x=q.axis+old;p.y=from.y;return;}
 if(old<0&&q.passed===null){q.passed=Object.freeze({t,y,key:q.granted.key});q.events.push(Object.freeze({id:'cross',t,key:q.granted.key}));}
}
function choice(q,p,alt){
 if(q.ended)return null;
 if(alt&&near(p,q.camp))return {id:'retreat',text:'安全退回 · 不动正式背包'};
 if(near(p,q.desk)&&!q.granted)return {id:'quote',key:alt?'raft':'route',text:alt?'备用桨委托 · 交绳 1，取北通道':'捷径委托 · 交苇 2，取南通道'};
 if(alt)return null;
 if(q.granted&&!q.arrival&&near(p,q.views[q.granted.key]))return {id:'visit',text:'实到本委托的新路标'};
 if(q.arrival&&q.passed&&near(p,q.end))return {id:'finish',text:'登记委托、净支出与实地抵达'};
 return null;
}
function act(q,p,t,alt){
 const a=choice(q,p,alt);if(!a||a.id==='quote')return a??null;
 if(a.id==='visit')q.arrival=Object.freeze({key:q.granted.key,t,x:p.x,y:p.y});
 else q.ended=a.id;
 q.events.push(Object.freeze({id:a.id,t}));return a;
}
function report(q){return Object.freeze({grant:q.granted,arrived:q.arrival,passed:q.passed,stock:Object.freeze({...q.stock}),revision:q.rev,ended:q.ended,events:Object.freeze(q.events.slice())});}
g.PetalMutualCommission=Object.freeze({create,quote,accept,constrain,choice,act,report,offers});
})(globalThis);
