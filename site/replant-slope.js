(function(g){
'use strict';
const d=(p,a)=>Math.hypot(p.x-a.x,p.y-a.y),near=(p,a)=>d(p,a)<=a.r;
function create(x,y){
 const pt=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {camp:pt(-255,0,44),plot:pt(-121,0,42),end:pt(241,0,44),snag:{x,y},lanes:[
  {...pt(0,80,37),id:'grass'},{...pt(0,-100,39),id:'shrub'}
 ],budget:1,pending:null,choice:null,cycle:0,entry:null,crossed:null,proof:null,state:'out',result:null,events:[]};
}
function allowed(q,y){return q.lanes.some(a=>q.choice===a.id&&Math.abs(y-a.y)<=a.r);}
function movement(q,before,p,t){
 if(q.state==='done')return;
 const a=q.snag;const sign=before.x<a.x?-1:1;
 const crossings=(p.x<a.x)!==(before.x<a.x),lineY=crossings?before.y+(p.y-before.y)*((a.x-before.x)/(p.x-before.x)):p.y;
 if(crossings&&!allowed(q,lineY)){
  p.x=a.x+sign*1;p.y=before.y;q.entry=null;
  const last=q.events.at(-1);if(!last||last.id!=='blocked')q.events.push(Object.freeze({id:'blocked',t}));
  return;
 }
 if(q.choice&&allowed(q,lineY)&&before.x<a.x&&p.x>=a.x){
  q.crossed=t;q.events.push(Object.freeze({id:'cross',choice:q.choice,t}));
 }
}
function can(q,p,alt){
 if(q.state==='done')return null;
 if(alt&&near(p,q.camp))return {id:'retreat',text:'安全离场，清除临时植被'};
 if(near(p,q.plot)&&q.state==='out'){
  if(q.pending||q.choice)return {id:alt?'reset':'cycle',text:alt?'撤下植被，归还试场苗':'推进一轮，检查植被生根'};
  if(q.budget===1)return {id:alt?'shrub':'grass',text:alt?'种灌木固上坡':'铺草回固缓坡'};
 }
 if(alt)return null;
 if(near(p,q.end)&&q.state==='out')return q.crossed!==null?{id:'verify',text:'记录真实开放路线'}:{id:'reject',text:'没有实走新开放路段'};
 if(near(p,q.camp)&&q.state==='return')return {id:'finish',text:'回营验收并清除布置'};
 return null;
}
function act(q,p,t,alt){
 const a=can(q,p,alt);if(!a||a.id==='reject')return a?.id??null;
 if(a.id==='grass'||a.id==='shrub'){q.pending=a.id;q.budget=0;}
 else if(a.id==='cycle'&&q.pending){q.choice=q.pending;q.pending=null;q.cycle++;}
 else if(a.id==='cycle')return null;
 else if(a.id==='reset'){q.choice=q.pending=null;q.budget=1;q.crossed=null;}
 else if(a.id==='verify'){q.proof=Object.freeze({kind:q.choice,crossed:q.crossed,t});q.state='return';}
 else{q.result=a.id;q.state='done';q.pending=q.choice=null;q.budget=1;}
 q.events.push(Object.freeze({id:a.id,t}));return a.id;
}
function report(q){return Object.freeze({result:q.result,proof:q.proof,cycle:q.cycle,budget:q.budget,events:Object.freeze(q.events.slice())});}
g.PetalReplantSlope=Object.freeze({create,allowed,movement,can,act,report});
})(globalThis);
