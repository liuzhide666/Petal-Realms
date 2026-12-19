(function(g){
'use strict';
function el(tag,className,content){const node=document.createElement(tag);if(className)node.className=className;if(content!==undefined)node.textContent=String(content);return node;}
function fmt(a,d=0){return Number.isFinite(a)?Number(a.toFixed(d)).toString():'未取得';}
function facts(source,className){
 const d=el('dl',className);
 for(const item of source){const row=el('div','role-stats-fact');row.dataset.roleFact=item.id;row.append(el('dt','',item.label),el('dd','',item.text));d.append(row);}
 return d;
}
function mount(root,m,actions){
 const frame=el('div','role-stats-desk');root.replaceChildren(frame);
 const banner=el('header','role-stats-banner'),metrics=el('div','role-stats-grid');
 banner.append(el('p','role-prelude','公开属性 · 当前角色'),el('h3','',m.location+' · Lv '+m.level),el('p','','当前构筑 '+m.deck+'　/　'+m.mode));
 const health=el('div','role-health');
 health.append(el('strong','',fmt(m.hp)+' / '+fmt(m.hpMax)+' HP'));const meter=el('progress');meter.max=Math.max(1,m.hpMax);meter.value=Math.min(meter.max,Math.max(0,m.hp));meter.setAttribute('aria-label','当前生命');health.append(meter);banner.append(health);
 metrics.append(
  el('section','role-stats-box'),el('section','role-stats-box'),el('section','role-stats-box')
 );
 const data=[
  ['行动和防护',[
   {id:'speed',label:'当前持续移速',text:fmt(m.speed,1)+' 单位/秒'},
   {id:'base',label:'底速（不含效果）',text:fmt(m.base,1)+' 单位/秒'},
   {id:'armor',label:'根须有效护甲',text:m.armor+' 层，每次消耗一层 · 抵挡 '+fmt(m.block,1)},
   {id:'body',label:'本体接触基础伤害',text:fmt(m.contact,2)+' · 未扣敌方防御'},
   {id:'magnet',label:'当前拾取距离',text:fmt(m.magnet,1)+' 世界单位'}]],
  ['成长与配置',[
   {id:'xp',label:'成长',text:m.xp},{id:'slots',label:'已开花瓣槽',text:m.slots.length+'/10'},
   {id:'next',label:'下一个槽位',text:m.next?('Lv '+m.next):'全部解锁'},
   {id:'kills',label:'累计击败',text:m.kills},{id:'radius',label:'当前本体半径',text:fmt(m.radius,1)},{id:'leaves',label:'治疗绿叶',text:m.leaves+' 片'}]],
  ['眼前区域',[
   {id:'band',label:'风险带',text:m.band},{id:'actors',label:'本区仍活动的敌人',text:m.alive},
   {id:'near',label:'当前近敌',text:m.nearest},{id:'view',label:'实际视野',text:m.view},
   {id:'position',label:'当前位置',text:m.position},{id:'size',label:'本区大小',text:m.size}]]
 ];
 data.forEach(([title,n],i)=>metrics.children[i].append(el('h4','',title),facts(n,'role-stats-facts')));
 frame.append(banner,metrics,el('p','role-stats-caveat','下列是本次面板快照：单击原始输出尚未扣目标抗性、护甲或上限；持续移速不含闪避冲刺。'));
 const list=el('section','role-slot-list');list.append(el('h4','','花瓣伤害、耐久与装填'));
 for(const slot of m.slots){
  const tile=el('article','role-slot-card');tile.dataset.roleSlot=slot.i;tile.dataset.ready=String(slot.ready);
  tile.append(el('h5','',slot.i+' · '+slot.name),el('p','role-slot-state',slot.ready?'已就绪':'正在装填 · '+fmt(slot.remain,2)+'s'));
  if(slot.trait)tile.append(el('p','role-slot-trait',slot.trait));
  tile.append(facts([
   {id:'capacity',label:'耐久',text:fmt(slot.hp,1)+' / '+fmt(slot.hpMax,1)},
   {id:'raw',label:'当前原始单击',text:slot.ready?fmt(slot.raw,2):'不可命中'},
   {id:'reload',label:'按当前配置装填',text:fmt(slot.reload,2)+'s'}
  ],'role-slot-facts'));
  const b=el('button','','查看第 '+slot.i+' 格配装');b.type='button';b.onclick=()=>actions.bag(slot.i-1);tile.append(b);list.append(tile);
 }
 const lower=el('footer','role-stats-links');
 for(const [caption,callback] of [['计算实战单击',actions.probability],['查看主动技能',actions.skills]]){
  const b=el('button','',caption);b.type='button';b.onclick=callback;lower.append(b);
 }
 frame.append(list,lower);
}
g.PetalStatsDesk=Object.freeze({mount});
})(globalThis);
