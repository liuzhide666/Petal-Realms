/* Session-only field specimens; evidence must be heterogeneous and independently grounded. */
(function(g){
'use strict';
const labels=Object.freeze({tide:'双岸潮纹对账',foam:'三处固定源头',shell:'海蟹实收蟹钳'});
const create=()=>Object.create(null);
function accepts(group,key,source,tick){
 if(!group||!Object.hasOwn(labels,key)||group[key]||typeof source!=='string'||!source||!Number.isInteger(tick)||tick<0)return false;
 if(Object.values(group).some(row=>row.source===source))return false;
 group[key]=Object.freeze({key,source,tick});
 return true;
}
function ready(group){return !!group&&Object.keys(labels).every(key=>group[key]);}
function snapshot(group){return Object.freeze({...group});}
g.PetalEcologySpecimen=Object.freeze({create,accepts,ready,snapshot,labels});
})(globalThis);
