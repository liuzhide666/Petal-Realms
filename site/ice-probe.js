(function(g){
'use strict';
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function create(x,y){
 const at=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {center:{x,y},source:at(0,152,49),returnPad:at(0,-160,51),cross:[
  {...at(-141,0,39),probe:at(-141,79,48),cap:340,id:'ridge'},
  {...at(131,0,39),probe:at(131,58,48),cap:190,id:'clear'}
 ],weight:'heavy',read:[null,null],commit:null,arrived:null,done:null,breaks:0,events:[]};
}
function mass(q){return q.weight==='heavy'?260:145;}
function action(q,p,alt){
 if(q.done!==null)return null;
 if(q.arrived!==null){
  if(!alt&&d(p,q.returnPad)<=q.returnPad.r)return {id:'check',text:'在北岸验明实到'};
  return null;
 }
 if(d(p,q.source)<=q.source.r)return alt?{id:'weight',text:q.weight==='heavy'?'卸试验配重 · 改145':'取回试验配重 · 改260'}:null;
 const i=q.cross.findIndex(a=>d(p,a.probe)<=a.probe.r);
 if(!alt&&i>=0&&!q.read[i])return {id:'probe',i,text:'在这里测出冰层承重'};
 return null;
}
function act(q,p,tick,alt){
 const a=action(q,p,alt);if(!a)return null;
 if(a.id==='weight'){q.weight=q.weight==='heavy'?'light':'heavy';q.events.push(Object.freeze({type:'weight',weight:q.weight,mass:mass(q),tick}));return 'weight';}
 if(a.id==='probe'){q.read[a.i]=Object.freeze({tick,cap:q.cross[a.i].cap,index:a.i});return 'probe';}
 q.done=tick;return 'done';
}
const LIMIT=44;
function move(q,p,oldY,tick){
 if(q.done!==null||q.arrived!==null)return null;
 const y=q.center.y;
 if(p.y>y+LIMIT){
  if(q.commit){q.events.push(Object.freeze({type:'abandon',tick,index:q.commit.i}));q.commit=null;}
  return null;
 }
 const lane=q.cross.findIndex(a=>Math.abs(p.x-a.x)<=a.r);
 if(lane<0||!q.read[lane]){
  p.y=y+LIMIT+2;
  q.commit=null;return 'blocked';
 }
 if(mass(q)>q.cross[lane].cap){
  p.y=y+94;p.x=q.cross[lane].x;q.commit=null;
  const cap=q.cross[lane].cap;q.cross[lane].cap=Math.max(168,cap-22);q.read[lane]=null;
  q.breaks++;q.events.push(Object.freeze({type:'break',lane,tick,mass:mass(q),cap,after:q.cross[lane].cap}));return 'break';
 }
 if(!q.commit)q.commit={i:lane,entryTick:tick,mass:mass(q),readTick:q.read[lane].tick};
 if(lane!==q.commit.i){p.y=y+LIMIT+2;q.commit=null;return 'blocked';}
 if(p.y<y-LIMIT&&oldY>=y-LIMIT){
  q.arrived=Object.freeze({...q.commit,tick,cap:q.cross[lane].cap});q.events.push(Object.freeze({type:'arrival',tick,lane}));return 'landed';
 }
 return null;
}
function status(q){
 return '配重 '+mass(q)+' · 厚脊 '+(q.read[0]?.cap??'未测')+' · 浅冰 '+(q.read[1]?.cap??'未测')+(q.arrived?' · 走到北岸验点':' · 实测之后才准走对应冰线');
}
function draw(ctx,q){
 ctx.save();const lo=q.center.y-LIMIT,hi=q.center.y+LIMIT;
 ctx.fillStyle='#ace0ed35';ctx.fillRect(q.center.x-330,lo,660,hi-lo);ctx.strokeStyle='#b2ddeb';ctx.lineWidth=2;ctx.strokeRect(q.center.x-330,lo,660,hi-lo);
 for(const [i,a] of q.cross.entries()){const measured=q.read[i];ctx.fillStyle=i===0?'#acccb0ad':'#a5dce6ad';ctx.fillRect(a.x-a.r,lo,a.r*2,hi-lo);
  ctx.beginPath();ctx.arc(a.probe.x,a.probe.y,a.probe.r,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#ecf4ed';ctx.font='bold 14px sans-serif';ctx.textAlign='center';ctx.fillText(measured?String(measured.cap):'待测',a.probe.x,a.probe.y+8);}
 for(const [p,label] of [[q.source,'配重'],[q.returnPad,'北岸']]){ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#f7eed3';ctx.fillText(label,p.x,p.y+5);}
 ctx.restore();
}
function report(q){return Object.freeze({read:Object.freeze(q.read.slice()),crossed:q.arrived,breaks:q.breaks,done:q.done,events:Object.freeze(q.events.slice())});}
g.PetalIceProbe=Object.freeze({create,mass,action,act,move,status,draw,report});
})(globalThis);
