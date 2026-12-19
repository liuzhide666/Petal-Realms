(function(g){
'use strict';
const times=Object.freeze([85,167,249,331]);
function create(x,y){return {zone:{x,y,r:105},phase:'ready',start:null,slot:0,index:0,blocks:[],misses:[],last:null,end:null,outcome:null};}
function begin(q,t){if(q.phase!=='ready')return false;q.phase='running';q.start=t;return true;}
function select(q,index){
 if(q.phase==='done'||![0,1].includes(index)||q.slot===index)return false;
 q.slot=index;return true;
}
function tick(q,t,p,guard,items,wear){
 if(q.phase!=='running'||t-q.start<times[q.index])return null;
 const e=items[q.slot],inZone=Math.hypot(q.zone.x-p.x,q.zone.y-p.y)<=q.zone.r;
 const reason=!inZone?'outside':!guard?'not-guarding':!e||e.hp<=0||e.cd>0?'unavailable':q.last===q.slot?'repeat-slot':null;
 const action=Object.freeze({impact:q.index+1,t,slot:q.slot,reason,before:e?.hp??0,after:reason?e?.hp??0:Math.max(0,e.hp-11)});
 if(reason)q.misses.push(action);
 else{wear(e,11);q.blocks.push(action);q.last=q.slot;}
 q.index++;
 if(q.index===times.length){q.phase='done';q.end=t;q.outcome=q.blocks.length===times.length?'relayed':'incomplete';}
 return action;
}
function status(q,t){
 if(q.phase==='ready')return '选择护槽 A 或 B · 进入护圈后主动开始';
 if(q.phase==='done')return '成功接冲 '+q.blocks.length+'/4 · '+(q.outcome==='relayed'?'轮换完成':'可重试更稳的节奏');
 return '护槽 '+(q.slot===0?'A':'B')+' · 下一冲 '+(Math.max(0,times[q.index]-(t-q.start))/60).toFixed(1)+' 秒 · 成功 '+q.blocks.length+'/4';
}
function report(q){return Object.freeze({outcome:q.outcome,end:q.end,blocks:Object.freeze(q.blocks.slice()),misses:Object.freeze(q.misses.slice())});}
g.PetalShieldRelay=Object.freeze({create,begin,select,tick,status,report,times});
})(globalThis);
