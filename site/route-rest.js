(function(g){
'use strict';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const close=(p,a)=>dist(p,a)<=a.r;
function create(x,y,rest=null){
 const at=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {origin:at(-250,40,45),load:at(-119,-104,40),dock:[{...at(-45,101,45),id:'shelter'},{...at(82,-85,45),id:'lookout'}],
  endpoint:at(242,17,45),phase:'out',carried:Boolean(rest?.carried),landed:null,start:rest?.site??null,saved:null,completed:null,history:[]};
}
function start(q){return q.dock.find(p=>p.id===q.start)??q.origin;}
function can(q,p,alt){
 if(q.phase==='done')return null;
 if(alt){
  if(q.phase!=='out')return null;
  const loc=q.dock.find(e=>close(p,e));
  return loc&&!q.saved?{id:'rest',site:loc.id,text:'把此实地接续点写入本机试场'}:null;
 }
 if(q.phase==='out'&&!q.carried&&close(p,q.load))return {id:'load',text:'取现场检修箱 · 只能拿一次'};
 if(q.phase==='out'&&q.carried&&close(p,q.endpoint))return {id:'inspect',text:'实地交检修箱 · 返回后验收'};
 if(q.phase==='return'&&close(p,q.origin))return {id:'finish',text:'完成归营'};
 if(q.phase==='out'&&!q.carried&&close(p,q.origin))return {id:'retreat',text:'从起点安全撤出'};
 return null;
}
function act(q,p,t,alt){
 const a=can(q,p,alt);if(!a)return null;
 if(a.id==='rest'){q.saved=Object.freeze({site:a.site,carried:q.carried&&q.phase==='out',t});return 'rest';}
 if(a.id==='load')q.carried=true;
 else if(a.id==='inspect'){q.carried=false;q.phase='return';q.landed=t;}
 else{q.phase='done';q.completed=t;}
 q.history.push(Object.freeze({id:a.id,t,x:p.x,y:p.y}));
 return a.id;
}
function read(raw){
 if(typeof raw!=='string'||raw.length>640)return null;
 let state;try{state=JSON.parse(raw);}catch{return null;}
 if(state?.v!==1||state.used===true||!['shelter','lookout'].includes(state.site)||typeof state.carried!=='boolean'||!Number.isSafeInteger(state.t)||state.t<0)return null;
 return Object.freeze({site:state.site,carried:state.carried,t:state.t});
}
function save(q){
 if(!q.saved)return null;
 return JSON.stringify({v:1,site:q.saved.site,carried:q.saved.carried,t:q.saved.t});
}
function consume(raw){const current=read(raw);return current?JSON.stringify({v:1,...current,used:true}):null;}
function report(q){
 return Object.freeze({start:q.start,rest:q.saved,landed:q.landed,completed:q.completed,history:Object.freeze(q.history.slice())});
}
g.PetalRouteRest=Object.freeze({create,start,can,act,read,save,consume,report});
})(globalThis);
