/* V2 panel information architecture; rendering only, never owns game state. */
(()=>{'use strict';
const registry=Object.freeze({
 bag:['行装','库存和槽位','workspace'],workshop:['行装','对照构筑','workspace'],craft:['行装','投入材料前先预览','transaction'],skills:['行装','技能与装填','workspace'],talents:['成长','规划点数','workspace'],stats:['成长','核查实时属性','workspace'],
 fieldJournal:['旅途','导航与回执','workspace'],quests:['旅途','目标与领取','workspace'],chronicle:['旅途','分支与地点','workspace'],map:['旅途','选择目的地，不会传送','map'],expedition:['旅途','远征路线危险与回程','map'],pollenRoute:['旅途','观察与返营','workspace'],
 codex:['研究','观察记录与来源','workspace'],probability:['研究','估算不消耗物品','workspace'],settings:['系统','操作与显示','settings'],help:['系统','搜索操作说明','settings'],legacyMigration:['系统','保留旧档并核对操作','transaction'],pause:['营地','保存、练习或继续','hub'],
 trials:['演练','先选目标、再开局','practice'],trialResult:['演练','仅本局结果，可返回主线','result'],trialHistory:['演练','最近三局只读战报','result'],party:['系统','联机状态与离开','settings']
});
const el=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text)a.textContent=text;return a;};
function decorate(layer,view,context={}){
 const p=registry[view];if(!p)return;
 const card=layer.querySelector('.panel'),heading=layer.querySelector('.panel-head');
 card.dataset.layout=context.inTrial&&view==='pause'?'practice':p[2];
 let crumb=heading.querySelector('#panelAtlasCrumb');
 if(!crumb){crumb=el('p','atlas-crumb');crumb.id='panelAtlasCrumb';heading.querySelector('div').prepend(crumb);}
 crumb.textContent=p[0]+' / '+p[1];
 const flags=[context.guest?'游客':null,context.inTrial?'演练不写主线':null].filter(Boolean);
 if(flags.length)crumb.textContent+=' · '+flags.join(' · ');
 card.setAttribute('aria-describedby','panelCaption panelAtlasCrumb');
}
function serviceModel(f){
 return f.guest?{text:'游客 · 不写存档',kind:'quiet'}:
  f.conflict?{text:'冲突 · 先保留本机待同步副本',kind:'blocked'}:
  f.busy?{text:'正在同步',kind:'pending'}:
  f.pending?{text:'本机有待同步',kind:'pending'}:
  f.network===false?{text:'离线 · 保留本机进度',kind:'pending'}:
  f.cloud?{text:f.note||'已连接云端',kind:'ready'}:{text:'本机存档',kind:'quiet'};
}
function pause(body,{zone,level,guest,route,reportCount}){
 const section=el('section','atlas-pause-hero');
 const context=el('div','atlas-pause-context');
 context.append(el('small','atlas-kicker','休整点'),el('strong','',zone+' · Lv'+level),el('small','',route||'尚未追踪路线'));
 const status=el('p','atlas-save-state');status.id='atlasPauseSave';status.setAttribute('role','status');
 context.append(status);section.append(context);
 const next=el('div','atlas-pause-next');
 next.append(el('small','atlas-kicker',guest?'游客 · 练习不会写入角色':'准备好后继续冒险'));
 for(const id of ['resumeBtn','fieldJournalFromPause','trainingFromPause']){const node=body.querySelector('#'+id);if(node)next.append(node);}
 section.append(next);
 const original=body.querySelector('.pause-primary'),guide=body.querySelector('p.notice');
 original?.remove();guide?.remove();body.prepend(section);
 const tools=body.querySelector('.pause-tools');if(!tools)return;
 const utility=el('section','atlas-pause-extra');
 utility.append(el('h3','section-title',reportCount?'管理与回顾 · '+reportCount+' 局':'管理与回顾'),tools);
 body.append(utility);
 const danger=body.querySelector('#leaveBtn');if(danger){const row=el('div','atlas-pause-exit');row.append(danger);body.append(row);}
}
function settings(body,guest){
 const summary=el('section','atlas-preference-summary');
 const badge=el('div');badge.append(el('small','',guest?'本局玩家选项':'随角色保存'),el('strong','','输入、可读性与画质'));
 summary.append(badge,el('p','','防御、危险和技能状态与画质无关。美术和混音开关另存于此设备。'));
 body.prepend(summary);
 const links=el('div','pref-links');
 summary.after(links);
 const groups=[
  ['controls','操作与战斗提示','调整移动方式和战斗信息。',['movementSelect','hudSelect','orbitGuideToggle','telegraphToggle','numberToggle','soundToggle','modalSwap']],
  ['quality','画质与视觉','低档保留玩法边界；减少装饰动画不会修改规则。',['qualitySelect','projectionSelect','visualStyleSelect','motionSelect','particleToggle','gridToggle','hitboxToggle']],
  ['device','本机美术与混音','不会随账号迁到另一台设备。',[]]
 ];
 let device;
 for(const [id,title,copy,ids] of groups){
  const section=el('section','atlas-preference-group');section.dataset.preferenceScope=id;
  const jump=el('button','',({controls:'操作',quality:'画面',device:'音乐与美术'})[id]);
  jump.type='button';jump.onclick=()=>{section.scrollIntoView({block:'start'});h.focus({preventScroll:true})};links.append(jump);
  const h=el('h3','',title);h.tabIndex=-1;h.id='atlasPref-'+id;section.setAttribute('aria-labelledby',h.id);
  section.append(h,el('p','',copy));
  for(const key of ids){
   const input=body.querySelector('#'+key),row=input?.closest('.setting-row');
   if(!row)continue;
   if(row.parentNode?.matches('.advanced-settings'))section.append(row.parentNode);
   else {
    const label=row.querySelector('span');
    if(label&&!row.querySelector('label')){
     const replacement=el('label','',label.textContent);replacement.htmlFor=key;label.replaceWith(replacement);
    }
    section.append(row);
   }
  }
  if(id==='device'){device=el('div');section.append(device)}
  const form=body.querySelector('#changePasswordForm');
  const before=form?.previousElementSibling?.previousElementSibling??null;
  body.insertBefore(section,before);
 }
 body.querySelector(':scope > p.notice')?.remove();
 return {device};
}
function terminal(body,view){
 const variant=view.outcome==='withdrawn'||view.result==='interrupted'?'withdrawn':view.result==='won'?'won':'failed';
 const badge=variant==='withdrawn'?'主动结束／撤离':variant==='won'?(view.timingClass==='tempo-practice'?'调速练习完成':'实际完成'):'未完成';
 const region=el('section','atlas-result-summary');region.dataset.outcome=variant;
 region.append(el('strong','',badge),el('p','',view.reason||'本局没有留下可核验的结论'));
 const list=el('dl','atlas-result-metrics');
 for(const [k,v] of [['目标',view.cleared+' / '+view.waves],['实战',((view.combatTicks??0)/60).toFixed(1)+' 秒'],['本局规则','不写主线']]){
  const g=el('div');g.append(el('dt','',k),el('dd','',v));list.append(g);
 }
 region.append(list);
 if(view.lastDamage)region.append(el('p','atlas-last-damage','最后承伤：'+view.lastDamage));
 const old=body.querySelector('.journey-notice');if(old)old.replaceWith(region);else body.prepend(region);
}
globalThis.PetalPanelAtlas=Object.freeze({registry,decorate,serviceModel,pause,settings,terminal});
})();
