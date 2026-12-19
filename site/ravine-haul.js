(function(g){
'use strict';
const at=(p,e)=>Math.hypot(p.x-e.x,p.y-e.y)<=e.r;
const routes=Object.freeze({cut:Object.freeze({id:'cut',text:'窄桥 · 每趟只运一件',cap:1}),ramp:Object.freeze({id:'ramp',text:'缓坡 · 每趟最多两件',cap:2})});
function create(x,y){
 const pt=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {depot:pt(-270,0,42),station:pt(260,0,44),paths:[{...pt(-110,0,34),id:'cut'},{...pt(-108,184,44),id:'ramp'},{...pt(122,184,45),id:'rampExit'}],bank:6,load:0,delivered:0,permit:null,phase:'route',result:null,exits:[],events:[]};
}
function can(q,p,alt){
 if(q.phase==='done')return null;
 if(alt&&at(p,q.depot))return q.load?{id:'unload',text:'把这一趟货退回营地'}:{id:'retreat',text:'放弃运输并安全离场'};
 if(alt)return null;
 if(at(p,q.depot)&&!q.load&&q.delivered>=3)return {id:'finish',text:'返营确认实际到站件数'};
 if(at(p,q.depot)&&q.load<2&&q.bank>0)return {id:'pick',text:'从营地装载一件货物'};
 if(!q.load)return null;
 if(at(p,q.station))return q.permit==='cut'||q.permit==='rampExit'?{id:'deliver',text:'交付当前货物到仓'}:{id:'blocked',text:'尚未走完一条合格路线'};
 const a=q.paths.find(e=>at(p,e));
 if(!a)return null;
 if(a.id==='cut'&&q.load>1)return {id:'wide',text:'窄桥只容一件货，请走南坡'};
 if(a.id==='cut'&&q.permit!=='cut')return {id:'cut',text:'穿过窄桥的单件检查点'};
 if(a.id==='ramp'&&q.permit!=='ramp')return {id:'ramp',text:'从缓坡入口进入'};
 if(a.id==='rampExit'&&q.permit==='ramp')return {id:'rampExit',text:'到达缓坡下游出口'};
 return null;
}
function act(q,p,t,alt){
 const a=can(q,p,alt);if(!a||['blocked','wide'].includes(a.id))return a?.id??null;
 if(a.id==='pick'){q.bank--;q.load++;q.permit=null;}
 else if(a.id==='unload'){q.bank+=q.load;q.load=0;q.permit=null;}
 else if(a.id==='deliver'){q.exits.push(Object.freeze({path:q.permit==='cut'?'cut':'ramp',count:q.load,t}));q.delivered+=q.load;q.load=0;q.permit=null;}
 else if(a.id==='finish'||a.id==='retreat'){q.phase='done';q.result=a.id;}
 else q.permit=a.id;
 q.events.push(Object.freeze({id:a.id,t}));return a.id;
}
function report(q){return Object.freeze({delivered:q.delivered,result:q.result,exits:Object.freeze(q.exits.slice()),events:Object.freeze(q.events.slice())});}
g.PetalRavineHaul=Object.freeze({create,can,act,report,routes});
})(globalThis);
