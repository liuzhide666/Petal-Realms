(function(g){
'use strict';
const options=Object.freeze([['all','全部合格目标'],['ground','需拾取'],['inventory','直接入库'],['blocked','奖励冷却或目标库存满']]);
function make(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
function mount(root,{training,onBag}){
 const intro=root.querySelector('.atlas-intro'),grid=root.querySelector('.encounter-grid'),cards=[...root.querySelectorAll('.encounter-card')];
 if(!intro||!grid)return;
 root.dataset.probabilityDesk='true';
 const toolbar=make('section','probability-tools');toolbar.setAttribute('aria-label','分析筛选和说明');
 const heading=make('p','probability-use',training?'训练不发掉落。只显示此刻的目标抗性、冷却、判定与单击结果。':'先看掉落是否入库，再展开单击。期望不是保证，伤害不是 DPS。');
 const filter=make('div','probability-filter');filter.setAttribute('role','group');filter.setAttribute('aria-label','掉落到达方式');
 const info=make('p','probability-filter-status');info.id='probabilitySourceStatus';info.setAttribute('role','status');
 const empty=make('p','probability-empty','附近没有符合该条件的目标；换个筛选或回到现场走近一些。');empty.hidden=true;
 const shortcut=make('div','probability-shortcuts');
 const details=make('button','','展开最近目标单击');details.id='probabilityFirstDamage';details.type='button';details.disabled=!cards.some(c=>c.querySelector('.contact-details'));
 details.onclick=()=>{
  const c=cards.find(n=>!n.hidden&&n.querySelector('.contact-details')),d=c?.querySelector('details.contact-details');
  if(d){d.open=true;d.querySelector('summary').focus({preventScroll:true});d.scrollIntoView({block:'nearest'});}
 };
 shortcut.append(details);
 if(!training){const b=make('button','','去背包设置收集目标');b.id='probabilitySetTarget';b.type='button';b.onclick=onBag;shortcut.append(b);}
 const matches=(c,k)=>k==='all'||(k==='blocked'?c.dataset.dropBlocked==='true':c.dataset.delivery===k);
 function select(k){
  let n=0,damage=0;for(const c of cards){const show=matches(c,k);c.hidden=!show;if(show){n++;if(c.querySelector('.contact-details'))damage++;}}
  for(const b of filter.children)b.setAttribute('aria-pressed',String(b.dataset.probabilityFilter===k));
  empty.hidden=n!==0||cards.length===0;
  info.textContent=training?cards.length+' 个现场对手 · 不掉落':'显示 '+n+' / '+cards.length+' 个现场目标';
  details.disabled=!damage;
 }
 if(!training){
  for(const [k,copy] of options){
   const b=make('button','',copy+' '+cards.filter(c=>matches(c,k)).length);b.type='button';b.dataset.probabilityFilter=k;
   b.onclick=()=>select(k);filter.append(b);
  }
 }
 toolbar.append(heading,filter,info,shortcut);intro.after(toolbar);toolbar.after(empty);select('all');
}
g.PetalProbabilityDesk=Object.freeze({mount});
})(globalThis);
