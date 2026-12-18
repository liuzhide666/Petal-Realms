(function(g){
'use strict';
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const near=(p,a)=>d(p,a)<=a.r;
function create(x,y){
 const pt=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {camp:pt(-237,0,45),shelter:pt(232,0,45),sample:pt(214,11,30),
  hearths:[{...pt(-112,-82,42),id:'west',warmUntil:null},{...pt(96,81,42),id:'east',warmUntil:null}],
  buffer:72,cap:100,fuel:2,last:null,sampled:false,stage:'out',result:null,events:[]};
}
function cold(q){return q.buffer<29;}
function update(q,p,t,dt){
 if(q.stage==='done')return;
 const inside=near(p,q.camp)||near(p,q.shelter),lit=q.hearths.some(h=>h.warmUntil!==null&&t<=h.warmUntil&&near(p,h));
 const speed=inside?31:lit?36:-15;
 q.buffer=Math.max(0,Math.min(q.cap,q.buffer+dt*speed));q.last=t;
}
function speed(q){return cold(q)?(q.buffer<=0?.72:.84):1;}
function can(q,p,alt){
 if(q.stage==='done')return null;
 if(alt&&near(p,q.camp))return {id:'retreat',text:'安全结束，不扣任何正式道具'};
 if(alt&&q.fuel>0){
  const h=q.hearths.find(h=>near(p,h)&&(h.warmUntil===null||q.last>h.warmUntil));
  if(h)return {id:'heat',hearth:h.id,text:'消耗1份试场燃料，预热'+(h.id==='west'?'西':'东')+'火塘'};
 }
 if(alt)return null;
 if(near(p,q.camp)&&q.sampled)return {id:'finish',text:'回到暖棚交验雪脊样本'};
 if(!q.sampled&&near(p,q.sample))return {id:'sample',text:'在雪脊暖棚登记样本，不要求热量'};
 return null;
}
function act(q,p,t,alt){
 const a=can(q,p,alt);if(!a)return null;
 if(a.id==='heat'){q.fuel--;const h=q.hearths.find(h=>h.id===a.hearth);h.warmUntil=t+360;}
 else if(a.id==='sample'){q.sampled=true;q.stage='return';}
 else{q.result=a.id;q.stage='done';}
 q.events.push(Object.freeze({id:a.id,t,...(a.hearth?{hearth:a.hearth}:{}),remaining:q.fuel,actualHeat:Math.round(q.buffer)}));return a.id;
}
function report(q){return Object.freeze({fuel:q.fuel,heat:Math.round(q.buffer),sampled:q.sampled,result:q.result,events:Object.freeze(q.events.slice())});}
g.PetalSnowShelter=Object.freeze({create,update,speed,can,act,report});
})(globalThis);
