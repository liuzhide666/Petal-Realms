(function(g){
'use strict';
const groups={
 vitality:['生存','生命上限'],power:['输出','花瓣攻击'],reach:['输出','轨道半径'],
 reload:['续航','花瓣装填'],stride:['机动','移动速度'],harvest:['采集','掉落吸附']
};
const stripe={生存:'life',输出:'damage',续航:'reload',机动:'speed',采集:'loot'};
const order=['all','ready','max'];
const label={all:'全部分支',ready:'可投入',max:'已点满'};
function value(key,rule,rank){const sign=key==='reload'?'−':'+';return rank?sign+Math.round(rule.gain*rank*100)+'%':'0%';}
function model(rules,ranks,budget,level,filter='all',health=null){
 if(!order.includes(filter))filter='all';
 const rows=Object.entries(rules).map(([key,rule])=>{
  const rank=Math.min(rule.max,Math.max(0,ranks[key]??0)),[group,metric]=groups[key];
  return {key,name:rule.name,desc:rule.desc,rank,max:rule.max,group,metric,type:stripe[group],current:value(key,rule,rank),
   next:rank<rule.max?value(key,rule,rank+1):null,blocked:rank===rule.max?'达到上限':budget.available===0?'没有可用点数':null};
 });
 const count={all:rows.length,ready:rows.filter(x=>!x.blocked).length,max:rows.filter(x=>x.rank===x.max).length};
 const visible=rows.filter(x=>filter==='all'||(filter==='ready'?!x.blocked:x.rank===x.max));
 const remaining=Math.max(0,budget.earned-budget.spent);
 const next=budget.capacity&&level<999?Math.min(999,2*(budget.earned+1)+1):null;
 return {filter,count,rows:visible,next,remaining,budget,level,health};
}
function card(v){
 const pips=Array.from({length:v.max},(_,i)=>'<span data-rank="'+(i+1)+'" class="'+(i<v.rank?'done':i===v.rank&&!v.blocked?'next':'')+'"></span>').join('');
 return '<section class="talent-card growth-card" data-growth-card="'+v.key+'" data-type="'+v.type+'"><header><small>'+v.group+'</small><strong>'+v.name+'</strong><b>'+v.rank+'/'+v.max+'</b></header>'+
 '<div class="growth-pips" aria-hidden="true">'+pips+'</div><p>'+v.desc+'</p><dl><div><dt>当前'+v.metric+'</dt><dd>'+v.current+'</dd></div><div><dt>投入后</dt><dd>'+(v.next||'已达上限')+'</dd></div></dl>'+
 (v.health?'<p data-growth-maxhp>生命上限 '+v.health.current+(v.health.next===null?'（已满级）':' → '+v.health.next)+'</p>':'')+
 '<button type="button" data-talent="'+v.key+'" '+(v.blocked?'disabled':'')+'>'+(v.blocked||'用 1 点提升')+'</button></section>';
}
function html(v){
 const {budget:b}=v;const empty=v.filter==='ready'?'当前没有可投入分支。':'尚未点满任何分支。';
 const reserve=b.capacity?b.available===0?(v.next===null?'已到等级上限。':'下一点：等级 '+v.next):'挑一个分支，先对照当前值和投入后。':'传统分支达到上限；多出的等级点不再用于本页。';
 return '<section class="growth-brief"><div><small>花朵天赋</small><strong>等级 '+v.level+'</strong><p>'+reserve+'</p></div>'+
 '<dl><div><dt>现在可投入</dt><dd data-growth-stat="ready">'+b.available+'</dd></div><div><dt>已投入</dt><dd data-growth-stat="spent">'+b.spent+'</dd></div>'+
 '<div><dt>累计获得</dt><dd data-growth-stat="earned">'+b.earned+'</dd></div><div><dt>分支余位</dt><dd data-growth-stat="capacity">'+b.capacity+'</dd></div></dl></section>'+
 '<nav class="growth-filter" aria-label="天赋筛选">'+order.map(k=>'<button type="button" data-growth-filter="'+k+'" aria-pressed="'+(v.filter===k)+'">'+label[k]+' '+v.count[k]+'</button>').join('')+'</nav>'+
 (v.rows.length?'<div class="talent-grid growth-grid">'+v.rows.map(row=>card({...row,health:row.key==='vitality'?v.health:null})).join('')+'</div>':'<p class="growth-empty">'+empty+'</p>')+
 '<section class="growth-footer"><p>只修改传统天赋点。重配并不改变装备、掉落或专精，最大生命下降时当前生命不会超过新上限。</p><button id="respecTalents" type="button" '+(b.spent?'':'disabled')+'>确认前查看重配</button></section>';
}
g.PetalGrowthPanel=Object.freeze({model,html});
})(globalThis);
