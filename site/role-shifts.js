(function(g){
'use strict';
const near=(p,a)=>Math.hypot(p.x-a.x,p.y-a.y)<=a.r;
const other=x=>x==='scout'?'supply':'scout';
function create(x,y){
 const pt=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {camp:pt(-249,0,47),shifts:[pt(-95,13,44),pt(97,-2,44)],finish:pt(207,0,44),scouts:[pt(-54,-109,40),pt(157,-118,40)],supplies:[pt(-47,115,43),pt(155,119,44)],
 partner:{x:x-240,y:y-40,offline:false,r:12},playerRole:null,stage:0,work:{scout:false,supply:false},proofs:[],handoffs:[],fallback:false,done:null,events:[]};
}
function can(q,p,alt){
 if(q.done)return null;
 if(!q.playerRole&&near(p,q.camp))return {id:alt?'startSupply':'startScout',text:alt?'选择守补给':'选择前探'};
 if(alt&&q.link&&q.stage===0&&q.playerRole&&!q.work[q.playerRole]&&near(p,q.camp))return {id:'rotateStart',text:'在营地换成另一岗位'};
 if(alt&&near(p,q.camp))return {id:'retreat',text:'安全离开分工练习'};
 if(alt&&!q.fallback&&q.playerRole&&!q.partner.offline&&q.stage<2&&near(p,q.shifts[q.stage])&&(!q.link||!g.PetalRoleLink.fresh(q)))return {id:'solo',text:'演练同伴失联 · 独自补位'};
 if(alt||!q.playerRole)return null;
 if(q.stage===2&&near(p,q.finish))return {id:'finish',text:'实地收束两轮分工'};
 if(q.stage>=2)return null;
 const rs=q.stage,r=q.playerRole;
 if(r==='scout'&&!q.work.scout&&near(p,q.scouts[rs]))return {id:'scout',text:'在前探点标出实地路况'};
 if(r==='supply'&&!q.work.supply&&near(p,q.supplies[rs]))return {id:'supply',text:'到补给点完成接装准备'};
 if(near(p,q.shifts[rs])){
  if(q.work.scout&&q.work.supply&&(q.fallback||(q.link?g.PetalRoleLink.atMeet(q):near(q.partner,q.shifts[rs]))))return {id:'handoff',text:'在集合点确认换班'};
  if(q.fallback&&q.work[r]&&!q.work[other(r)])return {id:'cover',text:'独自切换岗位，亲自补上缺项'};
 }
 return null;
}
function act(q,p,t,alt){
 const a=can(q,p,alt);if(!a)return null;
 const id=a.id;
 if(id==='startScout'||id==='startSupply')q.playerRole=id==='startScout'?'scout':'supply';
 else if(id==='rotateStart')q.playerRole=other(q.playerRole);
 else if(id==='retreat'||id==='finish')q.done=id;
 else if(id==='solo'){q.fallback=true;q.partner.offline=true;if(q.link)g.PetalRoleLink.close(q);}
 else if(id==='cover')q.playerRole=other(q.playerRole);
 else if(id==='scout'||id==='supply'){q.work[id]=true;q.proofs.push(Object.freeze({id,t,stage:q.stage,who:'player',x:p.x,y:p.y}));}
 else if(id==='handoff'){if(q.link&&!q.fallback)g.PetalRoleLink.beforeHandoff(q,p);q.handoffs.push(Object.freeze({stage:q.stage,t,role:q.playerRole,mode:q.fallback?'solo':q.link?'local-peer':'simulation-partner',x:p.x,y:p.y}));q.stage++;q.playerRole=other(q.playerRole);q.work={scout:false,supply:false};}
 q.events.push(Object.freeze({id,t,stage:q.stage}));return id;
}
function step(q,t,dt,p){
 if(q.link){if(!q.fallback)g.PetalRoleLink.sync(q,p,t);return false;}
 if(!q.playerRole||q.partner.offline||q.done||q.stage>=2)return false;
 const r=other(q.playerRole),a=q.partner,target=q.work[r]?q.shifts[q.stage]:(r==='scout'?q.scouts[q.stage]:q.supplies[q.stage]);
 const dx=target.x-a.x,dy=target.y-a.y,d=Math.hypot(dx,dy);
 if(d>3){const move=Math.min(d,112*dt);a.x+=dx/d*move;a.y+=dy/d*move;}
 if(q.work[r]||!near(a,target))return false;
 q.work[r]=true;q.proofs.push(Object.freeze({id:r,t,stage:q.stage,who:'simulation-partner',x:a.x,y:a.y}));return true;
}
function report(q){return Object.freeze({done:q.done,stage:q.stage,fallback:q.fallback,handoffs:Object.freeze(q.handoffs.slice()),proofs:Object.freeze(q.proofs.slice())});}
g.PetalRoleShifts=Object.freeze({create,act,can,step,report});
})(globalThis);
