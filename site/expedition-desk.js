(function(g){
'use strict';
const STATUS=['here','open','locked','off'];
const filters=Object.freeze([
 {id:'all',label:'全部区域'}, {id:'reachable',label:'现在可追踪'}, {id:'blocked',label:'待解锁 / 未启用'}
]);
function view({enabled,current,target,points,spent,active,regions}){
 const routes=regions.map(raw=>{
  const kind=!enabled?'off':raw.current?'here':raw.can?'open':'locked';
  if(!STATUS.includes(kind))throw new TypeError('Bad route state');
  return Object.freeze({...raw,kind,current:!!raw.current,next:raw.current?null:raw.next||null});
 });
 return Object.freeze({current,target,available:Math.max(0,points-spent),points,active:!!active,enabled:!!enabled,routes:Object.freeze(routes)});
}
function matches(kind,id){return id==='all'||id==='reachable'&&['here','open'].includes(kind)||id==='blocked'&&['locked','off'].includes(kind);}
function notice(entry){
 if(entry.kind==='here')return '当前位置 · 可看本区路标';
 if(entry.kind==='off')return '边境未启用 · 先启用世界';
 if(entry.kind==='locked')return '未解锁 · 先击败 '+entry.gates.join(' 或 ')+' 的守卫';
 return entry.next&&entry.next!==entry.name?'可以追踪 · 第一站 '+entry.next:'可以追踪 · 从传送门走';
}
const byRun=new WeakMap();
function bind(root,run){
 const buttons=[...root.querySelectorAll('[data-expedition-filter]')],cards=[...root.querySelectorAll('[data-expedition-state]')];
 const msg=root.querySelector('[data-expedition-count]');
 if(!buttons.length||!msg||!run||typeof run!=='object')return;
 function select(id){
  if(!filters.some(f=>f.id===id))id='all';
  byRun.set(run,id);
  const shown=cards.filter(card=>{
   const yes=matches(card.dataset.expeditionState,id);card.hidden=!yes;return yes;
  }).length;
  for(const x of buttons)x.setAttribute('aria-pressed',String(x.dataset.expeditionFilter===id));
  msg.textContent=shown?('显示 '+shown+' 处 / '+cards.length+' 处'):'这一组暂无可用路线';
 }
 buttons.forEach(b=>{b.onclick=()=>select(b.dataset.expeditionFilter);});
 select(byRun.get(run)||'all');
}
g.PetalExpeditionDesk=Object.freeze({view,notice,matches,filters,bind});
})(globalThis);
