(function(g){
'use strict';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const tags=Object.freeze({
  won:['完成','已满足本局条件'],recorded:['已封存','只留下独立试次账目'],
  left:['撤回','未完成主目标'],failed:['未完成','本次以失败结束']
});
function state(r){
 if(r.outcome==='sample-only')return 'recorded';
 if(r.result==='won')return 'won';
 if(r.result==='interrupted')return 'left';
 return 'failed';
}
function time(v){return Number.isFinite(v)?(Math.max(0,v)/60).toFixed(1)+' 秒':'无记录';}
function terminal(body,r){
 const meta=body.querySelector('.atlas-result-summary');if(!meta)return;
 const tone=state(r),label=tags[tone];
 meta.classList.add('training-desk-terminal');meta.dataset.deskOutcome=tone;
 const heading=meta.querySelector(':scope > strong');
 if(heading&&tone==='recorded')heading.textContent='已封存试次 · 独立样品不带回';
 else if(heading)heading.setAttribute('data-review-kind',tone);
 const banner=el('small','training-desk-tag','复盘手记 / '+label[0]);meta.prepend(banner);
 const list=meta.querySelector('dl');
 if(list){
  if(r.publicCraft){
   const focus=list.firstElementChild;
   if(focus){focus.querySelector('dt').textContent='合规试次';focus.querySelector('dd').textContent=r.publicCraft.attempts+' 次';}
  }
  const elapsed=el('div');elapsed.append(el('dt','','总用时（模拟）'),el('dd','',time(r.elapsedTicks)));
  list.insertBefore(elapsed,list.children[1]??null);
 }
 const detail=el('p','training-desk-return','返回主线会先停在暂停页。不带回练习装备、损耗或奖励。');
 meta.append(detail);
}
function history(body,rows){
 const original=Array.from(body.querySelectorAll(':scope > article.inspect-box'));
 original.forEach((card,i)=>{
  const s=rows[i]&&state(rows[i]);if(!s)return;
  card.classList.add('training-desk-history-card');card.dataset.deskOutcome=s;
  const data=rows[i],badge=el('div','training-desk-history-meta',tags[s][0]+' · '+time(data.elapsedTicks)+' · 本次会话');
  if(s==='recorded'){const title=card.querySelector(':scope > strong');if(title)title.textContent=data.name+' · 已封存试次';}
  card.prepend(badge);
 });
 const shelf=el('header','training-desk-history-head');
 shelf.append(el('small','training-desk-tag','独立训练 / 本机会话'),el('h3','','最近最多三局'),el('p','','不是云端进度。筛选只改变显示，不会抹掉或重新结算任何记录。'));
 const filter=el('nav','training-desk-filter');filter.setAttribute('aria-label','筛选最近战报');
 const stateLine=el('p','training-desk-count');stateLine.id='trainingDeskHistoryCount';stateLine.setAttribute('role','status');
 const push=body.querySelector('#trialHistoryBack');if(push)shelf.append(push);
 const selection=new Map(),titles=Object.freeze({all:'全部',won:'已完成',recorded:'已封存',left:'已撤回',failed:'未完成'});
 function pick(key){
  let n=0;
  for(const card of original){const keep=key==='all'||key===card.dataset.deskOutcome;card.hidden=!keep;if(keep)n++;}
  for(const [id,button]of selection)button.setAttribute('aria-pressed',String(key===id));
  stateLine.textContent=n?'显示 '+n+' / '+rows.length+' 局':'这类没有记录';
 }
 for(const [id,word]of Object.entries(titles)){const b=el('button','',word);b.type='button';b.dataset.deskFilter=id;b.onclick=()=>pick(id);filter.append(b);selection.set(id,b);}
 shelf.append(filter,stateLine);body.prepend(shelf);pick('all');
}
g.PetalTrainingDesk=Object.freeze({state,terminal,history,time});
})(globalThis);
