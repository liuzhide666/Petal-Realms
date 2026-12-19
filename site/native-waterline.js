(function(g){
'use strict';
const norm=(n,f)=>Number.isFinite(n)?n:f;
function create(owner,run,at){return {owner,run,start:at,deadline:at+480,closed:null,passages:[],lastBlock:null};}
function usable(s,owner,zone,time){return Boolean(s&&!s.closed&&s.owner===owner&&zone==='ocean'&&time<s.deadline);}
function clear(s,reason,time){if(!s||s.closed)return null;s.closed=Object.freeze({reason,time});return s.closed;}
function step(s,p,from,t,workshop){
 const w=s.run,newSide=p.x<w.cx?-1:1,oldSide=from.x<w.cx?-1:1;
 workshop.step(w,t);
 // This test only constrains a finite, explicitly drawn new annex edge.
 if(newSide===oldSide)return false;
 const y=from.y+(p.y-from.y)*(w.cx-from.x)/(p.x-from.x);
 if(Math.abs(y-w.cy)>251)return false;
 const limit=workshop.half(w)-Math.max(7,norm(p.r,24)*.27);
 if(w.lane===null||!workshop.open(w)||Math.abs(y-w.cy-w.lane)>=limit){
  p.x=w.cx+oldSide;p.y=from.y;s.lastBlock=Object.freeze({time:t,y});return false;
 }
 if(oldSide!==w.side){
  // Coming from outside the annex is never equivalent to crossing its one active lane.
  p.x=w.cx+oldSide;p.y=from.y;s.lastBlock=Object.freeze({time:t,y});return false;
 }
 w.side=newSide;s.passages.push(Object.freeze({from:oldSide,to:newSide,tick:Math.round(t*60),lane:w.lane,y}));
 return true;
}
function snapshot(s,t,workshop){
 return Object.freeze({start:s.start,end:t,closed:s.closed,tool:s.run.tool,lane:s.run.lane,sample:s.run.sample,stock:Object.freeze({...s.run.stock}),pins:workshop.pinReceipt(s.run),passages:Object.freeze(s.passages.slice())});
}
g.PetalNativeWaterline=Object.freeze({create,step,usable,clear,snapshot});
})(globalThis);
