/* A session pledge keeps one actual slot identity and measures a distinct combat objective. */
(function(g){
'use strict';
const target=3;
function create(slots,oneBased){
 if(!Number.isInteger(oneBased)||oneBased<1||oneBased>slots.length)return null;
 const at=oneBased-1,s=slots[at];
 return {at,t:s.t,r:s.r,target,hits:[],blocked:0,allowed:0};
}
function keeps(run,slots){
 const s=slots[run.at];
 return s?.t===run.t&&s.r===run.r;
}
function swap(run,next){
 if(!run)return true;
 if(!keeps(run,next)){run.blocked++;return false;}
 run.allowed++;return true;
}
function hit(run,slot,wave,tick,enemy,amount){
 if(!run||slot!==run.at||wave!==1||!(amount>0)||run.hits.length>=run.target)return false;
 if(run.hits.some(h=>h.tick===tick&&h.enemy===enemy))return false;
 run.hits.push(Object.freeze({tick,enemy,amount}));return true;
}
function receipt(run){
 return Object.freeze({...run,hits:Object.freeze([...run.hits]),fulfilled:run.hits.length>=run.target});
}
g.PetalSlotOath=Object.freeze({create,keeps,swap,hit,receipt,target});
})(globalThis);
