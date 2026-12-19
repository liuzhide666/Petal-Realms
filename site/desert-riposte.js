/* Optional scorpion read. Player motion and damage are observed, never simulated by this rule. */
(function(g){
'use strict';
const outer=68,inner=9,seeds=Object.freeze([520061,520062,520063,520064,520065,520066]);
function create(){return {chargedContact:0,recoveryTick:null,outsideTick:null,edgeTick:null,hit:null,failure:null};}
function sample(read,{tick,charge,contact,recovering,gap}){
 const r=read.riposte;
 if(!r||r.hit||r.failure||read.launchTick===null)return;
 if(charge){if(contact)r.chargedContact++;return;}
 if(!recovering){if(r.recoveryTick!==null)r.failure='window';return;}
 r.recoveryTick??=tick;
 if(!read.sideExit){r.failure='no-side-exit';return;}
 if(r.chargedContact){r.failure='charge-contact';return;}
 if(contact||gap<inner)return;
 if(gap>outer)r.outsideTick??=tick;
 else if(r.outsideTick!==null)r.edgeTick??=tick;
}
function accept(read,{time,tick,until,gap,contact,amount,orbital}){
 const r=read?.riposte;
 if(!r||r.hit||r.failure||!orbital||!(amount>0)||!(time<until)||r.edgeTick===null||contact||gap<inner||gap>outer)return false;
 r.hit=Object.freeze({tick,amount,gap});return true;
}
function text(read){
 const r=read?.riposte;
 if(!r||r.recoveryTick===null)return '';
 if(r.hit)return '外环实击已确认';
 if(r.failure==='no-side-exit')return '未侧撤，本次不计';
 if(r.failure==='charge-contact')return '冲锋期间被碰，本次不计';
 if(r.failure)return '收招窗已结束';
 if(r.outsideTick===null)return '先让身体远离外环边缘';
 if(r.edgeTick===null)return '现在回到外环标点';
 return '用环绕花瓣实际命中';
}
function receipt(r){return Object.freeze({...r});}
g.PetalDesertRiposte=Object.freeze({create,sample,accept,text,receipt,seeds,outer,inner});
})(globalThis);
