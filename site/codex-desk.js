(function(g){
'use strict';
function element(tag,klass,text){
 const node=document.createElement(tag);
 if(klass)node.className=klass;
 if(text!==undefined)node.textContent=String(text);
 return node;
}
const views=[['all','全部'],['seen','已观察'],['missing','待观察']];
function mount(root,config){
 const term=config.term.trim().toLocaleLowerCase(),species=config.species;
 const keys=species.filter(s=>{
  const category=config.filter==='all'||(config.filter==='seen')===s.found;
  return category&&(!term||(s.found&&[s.name,...s.areas,s.behavior,...s.drops.map(d=>d.name)].some(a=>String(a).toLocaleLowerCase().includes(term))));
 });
 const now=keys.find(s=>s.id===config.selected)||keys[0]||null;
 const layout=element('div','creature-desk');root.replaceChildren(layout);
 const head=element('header','creature-banner');
 head.append(element('p','creature-eyebrow','野外观察 · 活体档案'),element('h3','','物种观察台'),element('p','','靠近才会记录物种。基础值看这里，具体这一只的数值看实战。'));
 const metrics=element('div','creature-metrics');
 for(const [caption,value] of [['已观察',species.filter(s=>s.found).length+' / '+species.length],['累计击败',config.kills],['当前筛选',keys.length]]){
  const label=element('div');label.append(element('small','',caption),element('strong','',value));metrics.append(label);
 }
 head.append(metrics);layout.append(head);
 const grid=element('div','creature-layout'),left=element('section','creature-menu'),right=element('section','creature-sheet codex-detail');
 left.setAttribute('aria-label','物种索引');right.setAttribute('aria-label','当前观察档案');
 const label=element('label','creature-search','搜索已发现的名称、区域、掉落或行为');
 const search=element('input');search.id='creatureSearch';search.type='search';search.value=config.term;search.maxLength=80;
 const searchForm=element('form','creature-search-row'),submit=element('button','','筛选'),clear=element('button','','清空');
 submit.type='submit';submit.id='creatureSubmit';clear.id='creatureClear';clear.type='button';clear.onclick=()=>config.onSearch('');
 searchForm.onsubmit=e=>{e.preventDefault();config.onSearch(search.value);};
 label.append(search);searchForm.append(label,submit,clear);left.append(searchForm);
 const nav=element('div','creature-filters');nav.setAttribute('role','group');nav.setAttribute('aria-label','发现状态');
 for(const [id,name] of views){
  const b=element('button','',name);b.type='button';b.dataset.filter=id;b.setAttribute('aria-pressed',String(config.filter===id));b.onclick=()=>config.onFilter(id);nav.append(b);
 }
 left.append(nav);
 const cards=element('div','creature-choices');
 for(const s of keys){
  const b=element('button','creature-choice');b.type='button';b.dataset.creature=s.id;b.setAttribute('aria-pressed',String(s===now));
  b.append(element('strong','',s.found?s.name:'未知物种 #'+s.ordinal),element('small','',s.found?s.behavior:'未在野外观察'));
  b.onclick=()=>config.onChoose(s.id);cards.append(b);
 }
 if(!keys.length)cards.append(element('p','creature-empty','没有符合条件的物种。清空搜索或切回全部。'));
 left.append(cards);grid.append(left,right);layout.append(grid);
 if(!now){right.append(element('h4','','无观察档案'));return null;}
 if(!now.found){right.append(element('h4','','尚未观察'),element('p','','到野外靠近这类生物后，才会解锁档案、栖息地及可能掉落。'));return now.id;}
 const icon=element('canvas','creature-portrait');icon.dataset.creatureIcon=now.id;
 const summary=element('header','creature-portrait-head');summary.append(icon,element('h4','',now.name),element('p','',now.behavior));right.append(summary);
 const facts=element('dl','creature-facts');
 for(const [caption,value] of [['基础生命',now.hp],['基础碰撞攻击',now.dmg],['基础移动速度',now.speed],['最高观察等级',now.level],['已击败',now.kills],['出没地区',now.areas.join(' · ')||'尚无固定区域']]){
  const item=element('div');item.append(element('dt','',caption+'：'),element('dd','',value));facts.append(item);
 }
 right.append(facts,element('p','creature-caution','等级、精英和现场效果会改变实战数值；设置追踪不会增加掉落概率。'));
 const feedback=element('p','creature-collection-status',config.goal&&now.drops.some(x=>x.id===config.goal.t)?'当前正在追踪 '+config.ranks[config.goal.r]+' '+now.drops.find(x=>x.id===config.goal.t).name:'尚未追踪本页掉落');feedback.id='creatureGoalStatus';feedback.setAttribute('role','status');right.append(feedback);
 const rankLabel=element('label','creature-rank','收集目标品质'),rank=element('select');rank.id='codexGoalRank';
 for(let i=0;i<config.ranks.length;i++){const option=element('option','',config.ranks[i]);option.value=i;rank.append(option);}
 rank.value=String(config.rank);rank.onchange=()=>config.onRank(Number(rank.value));rankLabel.append(rank);right.append(rankLabel);
 const drops=element('div','creature-drops');for(const item of now.drops){const b=element('button','','追踪 '+item.name);b.type='button';b.dataset.trackDrop=item.id;b.onclick=()=>config.onTrack(item.id,Number(rank.value));drops.append(b);}
 if(!now.drops.length)drops.append(element('p','','未登记潜在掉落。'));right.append(drops);
 return now.id;
}
g.PetalCodexDesk=Object.freeze({mount});
})(globalThis);
