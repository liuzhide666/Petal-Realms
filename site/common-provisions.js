(function(g){
'use strict';
const near=(p,a)=>Math.hypot(p.x-a.x,p.y-a.y)<=a.r;
const cost=Object.freeze({lamp:3,supply:3});
function create(x,y){
 const pt=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {cash:3,phase:'plan',camp:pt(-240,15,45),lamp:pt(-108,-92,43),supply:pt(-110,113,43),
  healthPad:pt(22,138,42),dark:pt(75,-95,70),finish:pt(220,-9,50),chosen:null,healed:0,lit:false,trace:[],end:null};
}
function can(q,p){
 if(q.phase==='done')return null;
 if(q.phase==='plan'&&q.cash===3){
  if(near(p,q.lamp))return {id:'lamp',text:'投入 3 点粮花，点亮近路'};
  if(near(p,q.supply))return {id:'supply',text:'投入 3 点粮花，开启一次补给'};
 }
 if(q.chosen==='supply'&&q.healed===0&&near(p,q.healthPad))return {id:'heal',text:'使用一次实物补给'};
 if(near(p,q.finish)&&q.chosen)return {id:'finish',text:'将路线回执带到标记终点'};
 if(near(p,q.camp))return {id:'retreat',text:'结束营地筹备'};
 return null;
}
function act(q,p,t,applyHeal){
 const a=can(q,p);if(!a)return null;
 if(a.id==='lamp'||a.id==='supply'){q.cash-=cost[a.id];q.chosen=a.id;q.phase='route';q.lit=a.id==='lamp';}
 else if(a.id==='heal'){q.healed=applyHeal();if(q.healed<=0)return 'not-healed';}
 else{q.phase='done';q.end=t;}
 q.trace.push(Object.freeze({id:a.id,t,x:p.x,y:p.y,cash:q.cash,heal:q.healed}));
 return a.id;
}
function keep(q,p,previous){
 const a=q.dark;if(q.lit||near(previous,a)||!near(p,a))return true;
 p.x=previous.x;p.y=previous.y;return false;
}
function report(q){return Object.freeze({selected:q.chosen,budget:q.cash,healed:q.healed,lit:q.lit,end:q.end,trace:Object.freeze(q.trace.slice())});}
g.PetalCommonProvisions=Object.freeze({create,can,act,keep,report});
})(globalThis);
