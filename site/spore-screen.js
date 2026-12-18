(function(g){
'use strict';
const d=(p,a)=>Math.hypot(p.x-a.x,p.y-a.y),near=(p,a)=>d(p,a)<=a.r;
function create(x,y){
 const pt=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {camp:pt(-246,4,42),pole:pt(-112,0,37),bypass:pt(0,178,52),end:pt(243,-1,42),mist:{...pt(0,0,126),anchorY:y},screens:1,filteredUntil:null,stage:'out',route:null,sample:false,level:0,dose:0,peak:0,events:[],result:null};
}
function update(q,p,t,dt){
 if(q.stage==='done')return;
 // Oscillation is a seeded-scene sawtooth expressed in simulation time, not the render clock.
 const phase=((t%540)+540)%540;
 q.mist.y=q.mist.anchorY+(phase<=270?phase/270:(540-phase)/270)*85-38;
 const x=d(p,q.mist);
 const density=x<=63?3:x<=q.mist.r?1:0;
 const screened=q.filteredUntil!==null&&t<=q.filteredUntil&&Math.abs(p.y-q.pole.y)<60&&p.x>=q.pole.x-15;
 q.level=Math.max(0,density-(screened?2:0));
 q.peak=Math.max(q.peak,q.level);q.dose+=q.level*dt;
}
function can(q,p,alt){
 if(q.stage==='done')return null;
 if(alt&&near(p,q.camp))return {id:'retreat',text:'安全撤回，不消耗正式道具'};
 if(alt&&q.screens>0&&!q.route&&near(p,q.pole))return {id:'install',text:'放置唯一滤网，遮住中央窄路'};
 if(alt)return null;
 if(!q.route&&near(p,q.bypass))return {id:'around',text:'实走背风侧，保留滤网'};
 if(!q.sample&&near(p,q.end))return q.route?{id:'sample',text:'抵达背风监测桩取样'}:{id:'refuse',text:'先确认滤网或背风侧路线'};
 if(q.sample&&near(p,q.camp))return {id:'finish',text:'确认回营及实际暴露'};
 return null;
}
function act(q,p,t,alt){
 const a=can(q,p,alt);if(!a||a.id==='refuse')return a?.id??null;
 if(a.id==='install'){q.screens--;q.route='screen';q.filteredUntil=t+480;}
 else if(a.id==='around')q.route='bypass';
 else if(a.id==='sample'){q.sample=true;q.stage='return';}
 else{q.result=a.id;q.stage='done';}
 q.events.push(Object.freeze({id:a.id,t,level:q.level,dose:Number(q.dose.toFixed(3))}));return a.id;
}
function report(q){return Object.freeze({route:q.route,sample:q.sample,peak:q.peak,dose:Number(q.dose.toFixed(3)),screens:q.screens,result:q.result,events:Object.freeze(q.events.slice())});}
g.PetalSporeScreen=Object.freeze({create,update,can,act,report});
})(globalThis);
