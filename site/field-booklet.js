(function(g){
'use strict';
const keyOf=(source,id)=>source+':'+id;
const themes=Object.freeze({
 coast:Object.freeze({label:'潮线回忆',goal:Object.freeze(['arrival','observation'])}),
 craft:Object.freeze({label:'物与路线',goal:Object.freeze(['arrival','reward'])}),
 record:Object.freeze({label:'观察与收获',goal:Object.freeze(['observation','reward'])})
});
function collect(field,report){
 const rows=[],seen=new Set();
 const put=(type,source,id,label,tick)=>{
  if(typeof id!=='string'||!id||id.length>100||typeof label!=='string'||!label||seen.has(keyOf(source,id)))return;
  seen.add(keyOf(source,id));rows.push(Object.freeze({key:keyOf(source,id),type,source,id,label,tick:Number.isSafeInteger(tick)?tick:null}));
 };
 for(const x of field)if(x?.id&&x?.arrived===true)put('arrival','field',x.id,x.label,x.tick);
 for(const x of field)if(x?.id&&x?.claimed===true)put('reward','claim',x.id,x.label,x.tick);
 for(const x of report)if(x?.id&&x?.observed===true)put('observation','practice',x.id,x.label,x.tick);
 return Object.freeze(rows);
}
function build(evidence,theme,keys){
 const plan=themes[theme];if(!plan||!Array.isArray(keys)||keys.length>6)return null;
 const chosen=[...new Set(keys)].map(k=>evidence.find(e=>e.key===k)).filter(Boolean);
 const missing=plan.goal.filter(t=>!chosen.some(x=>x.type===t));
 return Object.freeze({theme,label:plan.label,evidence:Object.freeze(chosen),missing:Object.freeze(missing),complete:missing.length===0});
}
g.PetalFieldBooklet=Object.freeze({collect,build,themes});
})(globalThis);
