(function(g){
'use strict';
const near=(p,a)=>Math.hypot(p.x-a.x,p.y-a.y)<=a.r;
function create(x,y){
 const pt=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {camp:pt(-231,0,42),desk:pt(-110,0,47),sites:{leaf:pt(161,-84,46),shell:pt(155,96,46)},
 slot:1,loan:null,trial:null,returned:null,ended:null,events:[]};
}
function can(q,p,alt){
 if(q.ended)return null;
 if(alt&&near(p,q.camp))return {id:'retreat',text:'归还借用品并安全离场'};
 if(!q.loan&&near(p,q.desk))return {id:'loan',kind:alt?'shell':'leaf',text:alt?'借一片贝壳，仅观察守势':'借一片绿叶，仅观察回复'};
 if(alt)return null;
 if(q.loan&&!q.trial&&near(p,q.sites[q.loan.kind]))return {id:'probe',text:q.loan.kind==='leaf'?'在缺血时观察实际回复':'保持守势核对受击差异'};
 if(q.trial&&!q.returned&&near(p,q.desk))return {id:'giveback',text:'实地归还同一件借用品'};
 if(q.returned&&near(p,q.camp))return {id:'finish',text:'把试验见闻登记入本局回执'};
 return null;
}
function borrow(q,p,kind,e,t){
 if(q.loan||q.ended||!near(p,q.desk)||!Object.hasOwn(q.sites,kind)||!e||e.t!==kind)return false;
 q.loan=Object.freeze({kind,t,slot:q.slot});origin.set(q,e);q.events.push(Object.freeze({id:'borrow',t,kind}));return true;
}
const origin=new WeakMap();
function probe(q,p,e,data,t){
 if(q.ended||q.trial||!q.loan||!near(p,q.sites[q.loan.kind])||origin.get(q)!==e||!data)return false;
 const valid=q.loan.kind==='leaf'?data.healing>0&&data.after>data.before:data.defend===true&&data.damage>0&&data.damage<data.nominal;
 if(!valid)return false;
 q.trial=Object.freeze({kind:q.loan.kind,t,...data});q.events.push(Object.freeze({id:'probe',t}));return true;
}
function settle(q,p,e,t,alt){
 const a=can(q,p,alt);if(!a||a.id==='probe'||a.id==='loan')return a?.id??null;
 if(a.id==='giveback'){
  if(origin.get(q)!==e)return null;
  q.returned=Object.freeze({t,slot:q.slot,kind:q.loan.kind});origin.delete(q);
 }else{q.ended=a.id;origin.delete(q);}
 q.events.push(Object.freeze({id:a.id,t}));return a.id;
}
function report(q){return Object.freeze({loan:q.loan,proof:q.trial,returned:q.returned,result:q.ended,events:Object.freeze(q.events.slice())});}
g.PetalSampleLoan=Object.freeze({create,can,borrow,probe,settle,report});
})(globalThis);
