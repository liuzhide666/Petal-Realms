/* Optional second-wave exercise: first node or defensive position, both grounded in real phase state. */
(function(g){
'use strict';
const profiles=Object.freeze({guardFirst:'守位优先',nodesFirst:'节点优先'});
const hold=36,life=390,factor=.64;
function create(choice){return Object.hasOwn(profiles,choice)?{choice,rows:[]}:null;}
function phase(run,id,tick,spot){
 if(!run||![2,3].includes(id)||run.rows.some(r=>r.id===id))return null;
 const row={id,tick,spot:Object.freeze({...spot}),first:null,nodes:0,held:0,lastHoldTick:null,guardAt:null,used:null,loss:0};
 run.rows.push(row);return row;
}
function current(run,id){const r=run?.rows.at(-1);return r?.id===id?r:null;}
function isAt(r,p){return !!r?.spot&&Math.hypot(p.x-r.spot.x,p.y-r.spot.y)<=r.spot.r;}
function aim(run,r){return r.id===3?'guard':run.choice==='guardFirst'?'guard':'node';}
function node(run,id,tick){
 const r=current(run,id);if(r?.id!==2)return false;
 r.first??='node';r.nodes++;r.firstNodeTick??=tick;return true;
}
function observe(run,id,tick,ready,defend,p){
 const r=current(run,id);
 if(!r||r.guardAt!==null)return false;
 if(!ready||!defend||!isAt(r,p)){r.held=0;r.lastHoldTick=null;return false;}
 if(r.id===2&&run.choice==='nodesFirst'&&r.first!=='node')return false;
 if(r.id===2&&run.choice==='guardFirst'&&r.first==='node')return false;
 if(tick===r.lastHoldTick)return false;
 if(tick!==r.lastHoldTick+1)r.held=0;
 r.lastHoldTick=tick;
 if(++r.held<hold)return false;
 r.first??='guard';r.guardAt=tick;return true;
}
function ward(run,id,tick,p,defend,cast){
 const r=current(run,id);
 return cast==='tide'&&r?.guardAt!=null&&!r.used&&tick-r.guardAt<=life&&defend&&isAt(r,p)?factor:1;
}
function used(run,id,tick,loss,raw){
 const r=current(run,id);
 if(r&&r.guardAt!==null&&tick>=r.guardAt&&tick-r.guardAt<=life&&!r.used&&loss>0){r.used=Object.freeze({tick,loss,raw,factor});return true;}return false;
}
function countLoss(run,amount){
 const r=run?.rows.at(-1);if(r&&amount>0)r.loss+=amount;
}
function text(run,tick){
 const r=run?.rows.at(-1);
 if(!r)return '';
 if(r.used)return '潮汐护位已实际生效';
 if(r.guardAt!==null){const remain=life-(tick-r.guardAt);return remain<0?'护位时效已过':'护位就绪 · 留圈守势 '+(remain/60).toFixed(1)+'s';}
 if(r.id===2&&run.choice==='guardFirst'&&r.first==='node')return '已先触节点，本相护位未激活';
 if(aim(run,r)==='node'&&!r.first)return '先压制一个节点';
 return '守住护位 '+r.held+'/'+hold;
}
function report(run){return Object.freeze({choice:run.choice,rows:Object.freeze(run.rows.map(r=>Object.freeze({...r})))});}
g.PetalTidePhaseChoice=Object.freeze({create,phase,current,observe,node,ward,used,countLoss,text,report,profiles,hold,life});
})(globalThis);
