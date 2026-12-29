/* Present settled receipts only. This module never owns inventory or randomness. */
(()=>{'use strict';
function renderCraft(host,receipt,{color,motion='auto'}={}){
 if(!host||!receipt)return;
 const root=document.createElement('section');root.id='craftReceipt';root.className='craft-receipt';root.tabIndex=-1;root.dataset.motion=motion;root.dataset.outcome=receipt.success?(receipt.failed?'mixed':'success'):'failure';root.dataset.phase='settled';root.style.setProperty('--craft-color',color);
 const label=document.createElement('p');label.className='craft-eyebrow';label.textContent=(receipt.mode==='all'?'此组全合':receipt.mode==='batch'?'批量合成':'单次合成')+' · '+(receipt.rank===7?'花瓣锻造':'花瓣合成');
 const stage=document.createElement('div');stage.className='craft-stage';stage.setAttribute('aria-hidden','true');
 for(let i=0;i<5;i++){const part=document.createElement('span');part.className='craft-material';const angle=i*Math.PI*2/5-Math.PI/2;part.style.setProperty('--dx',Math.cos(angle)*62+'px');part.style.setProperty('--dy',Math.sin(angle)*62+'px');part.style.setProperty('--turn',i*72+'deg');const icon=document.createElement('canvas');icon.dataset.petalIcon=receipt.key;part.append(icon);stage.append(part)}
 const center=document.createElement('span');center.className='craft-product';
 if(receipt.success){
  const icon=document.createElement('canvas');icon.dataset.petalIcon=receipt.type+'@'+(receipt.rank+1);center.append(icon);
 }else center.classList.add('craft-no-product');
 const badge=document.createElement('b');badge.className='craft-outcome-count';
 badge.textContent=receipt.success?'× '+receipt.success:'−'+receipt.spent;
 center.append(badge);stage.append(center);
 const title=document.createElement('h3');title.textContent=receipt.success?(receipt.failed?'合成完成 · 部分成功':'合成成功'):'合成未成功';
 const summary=document.createElement('p');summary.className='craft-receipt-summary';summary.setAttribute('role','status');summary.textContent='尝试 '+receipt.attempts+' 次 · 成功 '+receipt.success+' · 失败 '+receipt.failed+' · 消耗 '+receipt.spent+' 片 · 材料剩余 '+receipt.remaining+' 片';
 const output=document.createElement('p');output.textContent=receipt.success?'获得 '+receipt.success+' 片 '+receipt.rarity+' '+receipt.name:'未生成新花瓣；保留未消耗的材料。';
 const persistence=document.createElement('small');persistence.textContent=receipt.localSaved===true?'结算已保存到本机；云端同步以存档状态为准。':receipt.localSaved===null?'游客进度不会保存。':'本机保存失败：本次结果仅在当前页面，请立即导出角色进度。';
 const skip=document.createElement('button');skip.id='craftSkip';skip.type='button';skip.className='small-primary';skip.textContent='跳过动画 · 查看结果';skip.hidden=true;
 if(receipt.mode==='oracle')title.textContent='神谕兑换成功';
 if(receipt.mode==='sweep'){
  label.textContent='全背包 · '+receipt.rows.length+' 组';
  summary.textContent='成功 '+receipt.success+' 次 · 失败 '+receipt.failed+' 次 · 消耗 '+receipt.spent+' 片';
  output.textContent='';
  for(const r of receipt.rows){
   const line=document.createElement('span');
   line.style.display='block';line.textContent=r.label+'　−'+r.spent+' → '+r.product+' +'+r.success+'　失败 '+r.failed+' 次 · 返料 '+r.returned+' · 结算时剩 '+r.remaining+'（预留 '+r.reserved+'）';
   output.append(line);
  }
 }
 root.append(label,stage,title,summary,output,persistence,skip);host.replaceChildren(root);
}
function animateCraft(root,{reduced=false}={}){
 let resolve,done=false,timer;const finished=new Promise(r=>resolve=r);
 const skip=root?.querySelector('#craftSkip');
 function finish(){if(done)return;done=true;clearTimeout(timer);document.removeEventListener('visibilitychange',onVisibility);if(root){root.classList.remove('craft-running');root.dataset.phase='settled';if(skip){if(document.activeElement===skip&&root.isConnected)root.focus({preventScroll:true});skip.hidden=true;skip.onclick=null}}resolve()}
 function onVisibility(){if(document.hidden)finish()}
 if(!root){finish();return{finished,finish}}
 root.dataset.motion=reduced?'reduced':'auto';root.dataset.phase='animating';root.classList.add('craft-running');if(skip){skip.hidden=false;skip.onclick=finish}
 document.addEventListener('visibilitychange',onVisibility);timer=setTimeout(finish,reduced?180:950);if(document.hidden)finish();
 return{finished,finish};
}
const sources={ground:'战斗拾取',treasure:'花瓣雨拾取',guardian:'守卫直发',ecology:'生态事件',quest:'地区任务',exchange:'商人交换'};
const missedLabels={expired:'到期',left:'切图清理',respawn:'复活时清理'};
function element(tag,text='',className=''){
 const node=document.createElement(tag);
 node.textContent=text;
 if(className)node.className=className;
 return node;
}
function slotSpan(first,last){return first===last?'第 '+first+' 格':'第 '+first+'–'+last+' 格'}
function renderEncounterInventory(host,record,itemName,find,available){
 if(!record)return;
 const equipment=element('div','','encounter-equipment');
 equipment.id='encounterEquipment';
 const growth=record.growth;
 if(growth?.source==='restore'){
  const [active,reserve]=growth.restored;
  equipment.append(element('p','旧档已恢复可用槽位。'+
   [active.length?'当前 '+growth.deck+' 第 '+active.join('、')+' 格':'',reserve.length?'备用第 '+reserve.join('、')+' 格':''].filter(Boolean).join(' · ')+
   ' · 已补基础花瓣，背包未扣除。'));
 }else if(growth){
  equipment.append(element('p','升到 '+growth.level+' 级 · 双构筑各新增'+slotSpan(growth.first,growth.last)+
   '，已放入基础花瓣，背包未扣除。当前原槽已重建，恢复 '+growth.restored+' 格磨损或装填中的花瓣。'));
 }
 const edit=record.equipment;
 if(edit){
  let text;
  if(edit.action==='swap'){
   text='切到 '+edit.deck+' 构筑 · 切换时首格 '+edit.first.toFixed(1)+' 秒，最慢 '+edit.last.toFixed(1)+
    ' 秒 · 再切等待 '+edit.cooldown.toFixed(1)+' 秒。';
  }else if(edit.action==='edit'){
   text=edit.deck+' 第 '+edit.slot+' 格装备 '+itemName(edit.key)+' · '+itemName(edit.previousKey)+' 已返还背包。'+
    (edit.activeChanged?'当前套已重新装填 2.5 秒。':'当前套照常运转。');
  }else text=edit.deck+' 构筑已按工坊预览更换，当前套重新装填 2.5 秒。';
  if(edit.clipped>0)text+='上限变化减少当前生命 '+Math.round(edit.clipped*10)/10+' HP。';
  if(edit.persistence==='pending')text+='切换时本机写入失败，请查看当前存档状态。';
  equipment.append(element('p',text));
 }
 if(equipment.childElementCount)host.prepend(equipment);

 const details=element('details','','encounter-details');details.id='encounterHarvest';
 const {ground,harvest,missed}=record;
 const count=harvest.reduce((n,row)=>n+row.count,0);
 details.append(element('summary',count?'本段收获 · 已入库 '+count+' 片':'本段收获'));
 if(record.incomplete)details.append(element('p','部分记录不可用，请以背包实际库存为准。','notice'));
 if(ground.generated)details.append(element('p','地面拾取 '+ground.picked+' · 曾满仓 '+ground.full+' · 腾位后收取 '+
  ground.recovered+' · 仍在地面 '+ground.active+'。','notice'));
 const byKey=new Map();
 for(const row of harvest){
  if(!byKey.has(row.key))byKey.set(row.key,[]);
  byKey.get(row.key).push(row);
 }
 if(!byKey.size)details.append(element('p','本段尚无入库记录。','notice'));
 const list=element('ul','','encounter-list');
 for(const [key,rows] of byKey){
  const row=element('li');
  row.append(element('strong',itemName(key)+' × '+rows.reduce((n,r)=>n+r.count,0)),
   element('small',rows.map(r=>(sources[r.source]||'入库')+' '+r.count).join(' · ')));
  if(available(key)){
   const button=element('button','查找');button.type='button';
   button.setAttribute('aria-label','在背包查找 '+itemName(key));button.onclick=()=>find(key);row.append(button);
  }
  list.append(row);
 }
 for(const {key,outcome,count:lost} of missed){
  list.append(element('li','◇ '+itemName(key)+' × '+lost+' · '+missedLabels[outcome]+'，未入库','encounter-missed'));
 }
 details.append(list);
 equipment.after(details);
 if(!details.isConnected)host.prepend(details);
}
function renderDeathReview(host,report,headline=''){
 if(host.id==='deathReview')host.replaceChildren();
 if(!report)return;
 const hp=value=>value>0&&value<.05?'＜0.05':Number(value.toFixed(1));
 const details=element('details','','encounter-details');
 details.append(element('summary',headline?'最近一次凋零':'查看阵亡前八秒'));
 if(headline)details.append(element('p',headline),element('p',report.cause));
 details.append(element('p','本次生命累计失血 '+hp(report.damage)+' HP · 技能、花瓣与场地恢复 '+hp(report.healing)+' HP · 阵亡时 '+report.ready+' 格就绪'));
 const entries=report.events.filter(event=>['damage','heal','growth-health','equipment','left-danger'].includes(event.kind));
 if(report.incomplete||report.truncated){
  details.append(element('p','显示最近保留的记录。累计失血和恢复以本次生命为范围。','notice'));
 }
 const list=element('ol','','encounter-timeline death-timeline');
 if(entries.length>12)list.tabIndex=0;
 for(const event of entries){
  const start=((report.tick-event.tick)/60).toFixed(2);
  const elapsed=event.endTick>event.tick?start+'–'+((report.tick-event.endTick)/60).toFixed(2):start;
  const text=event.kind==='damage'?event.source+' · −'+hp(event.amount)+' HP · '+event.ready+' 格就绪':
   event.kind==='heal'?event.source+' · +'+hp(event.amount)+' HP':
   event.kind==='growth-health'?'升级增加 '+hp(event.amount)+' HP':
   event.kind==='left-danger'?'离开高危场地':(event.action==='swap'?'切至':'调整')+' '+event.deck+' 构筑 · '+event.ready+' 格就绪';
  list.append(element('li',elapsed+' 秒前 · '+text));
 }
 details.append(list);
 if(entries.some(event=>event.kind==='equipment'&&event.action==='swap'&&event.ready===0)){
  details.append(element('p','复盘建议：交战前可先拉开距离，等需要的花瓣就绪再回身。','notice'));
 }
 host.append(details);
}
function renderCombatReview(host,report,skillName,zoneName,title='技能与门程记录'){
 if(!host||!report||!(report.actions.length||report.route||report.rejected.length))return;
 const review=element('details','','encounter-details');
 review.classList.add('combat-review');
 review.append(element('summary',title));
 if(report.actionHistoryTruncated||report.incomplete)review.append(element('p','只显示最近保留的施放。','notice'));
 const numbers=value=>Number(value.toFixed(1));
 const rejected={budget:'训练次数用尽',cooldown:'仍在冷却','full-health':'生命已满'};
 if(report.rejected.length)review.append(element('p',report.rejected.map(r=>
  skillName(r.name)+' · '+rejected[r.reason]+' '+r.count+' 次').join('；')));
 for(const a of [...report.actions].reverse()){
  const box=element('article','','combat-review-action');
  box.dataset.action=String(a.id);
  box.append(element('strong',(a.title||skillName(a.name))+' · '+(a.tick/60).toFixed(1)+' 秒受理'+(a.trialStage?' · '+a.trialStage:'')));
  let text='冷却 '+numbers(a.cooldown)+' 秒'+(a.budget===null||a.budget===undefined?'':' · 剩余 '+a.budget+' 次');
  if(a.name==='heal')text+=' · 缺血 '+numbers(a.missing)+' HP · 治疗上限 '+a.limit+' HP · 实际恢复 '+numbers(a.healing)+' HP';
  else if(a.name==='barrier')text+=' · 已生效 '+numbers(a.activeSeconds)+' 秒 · 有效受击 '+a.contacts+' 次 · 实际承伤 '+numbers(a.damage)+' HP';
  else{
   text+=' · '+(a.name==='overdrive'?'接触击次':'接触')+' '+a.contacts+' · 受伤目标 '+a.targets+' · 实扣 '+numbers(a.damage)+' HP';
   if(a.shield||a.zero)text+=' · 受限 '+a.shield+' · 零输出 '+a.zero;
   if(a.name==='storm')text+=' · 新增控制 '+numbers(a.control)+' 目标秒';
   if(a.name==='overdrive')text+=' · 已生效 '+numbers(a.activeSeconds)+' 秒';
  }
  box.append(element('p',text));
  if(a.name==='volley'){
   const p=a.projectiles;
   box.append(element('p','发射 '+p.fired+' · 有效命中 '+p.hit+' · 护罩或相位受限 '+p.blocked+
     ' · 零输出 '+p.zero+' · 落空 '+p.missed+' · 清理 '+p.cleared+' · 未结算 '+p.pending+'。'));
  }
  const hits=report.impacts.filter(impact=>impact.actionId===a.id);
  if(hits.length){
   const detail=element('details','','combat-review-impacts');
   const list=element('ol','','encounter-timeline');
   detail.append(element('summary','查看逐击记录 · '+hits.length+' 条'));
   if(report.detailTruncated&&hits.length<a.contacts)detail.append(element('p','早期明细已归并到总数。'));
   for(const hit of hits){
    const result=hit.amount>0?numbers(hit.amount)+' HP':({shield:'护罩免伤',announcement:'相变免伤','phase-limit':'阶段限制',field:'不在允许场地'})[hit.reason]||'零输出';
    list.append(element('li',(hit.tick/60).toFixed(2)+' 秒 · '+(hit.projectile?'弹体 '+hit.projectile+' · ':'')+result+
     (hit.control?' · 新增控制 '+numbers(hit.control)+' 秒':'')));
   }
   detail.append(list);box.append(detail);
  }
  review.append(box);
 }
 const route=report.route;
 if(route){
  const section=element('section','','combat-review-action');
  const label={start:'开始追踪',marker:'路标进入视野',inside:'进入实测门圈',hold:'开始留驻',arrived:'确认抵达',recovered:'恢复操控'};
  const endings={active:'进行中',arrived:'已抵达',defeated:'途中阵亡',cancelled:'已取消追踪','different-gate':'从另一座门离开'};
  section.append(element('strong',zoneName(route.from)+' → '+zoneName(route.to)+' · '+endings[route.outcome]));
  const stages=element('ol','','encounter-timeline');
  for(const [id,title] of Object.entries(label)){
   const tick=route.steps[id];
   stages.append(element('li',title+(tick===undefined?' · 未达成':' · '+((tick-route.steps.start)/60).toFixed(2)+' 秒')+
    (id==='marker'&&route.marker?' · '+route.marker:'')+
    (id==='hold'&&route.alreadyHeld?' · 启动追踪时已留驻 '+route.alreadyHeld.toFixed(2)+' 秒':'')));
  }
  section.append(stages,element('p','留驻 '+route.holds+' 次 · 离圈 '+route.left+' 次（原因未定） · 权限拒绝 '+
   route.locked+' 次 · 传送未成功 '+route.rejected+' 次。'));
  if(route.steps.arrived!==undefined)section.append(element('p','落点五秒窗口'+(route.windowComplete?'':'（观察中）')+
   ' · 实际承伤 '+numbers(route.landingDamage)+' HP · '+route.landingHits+' 次有效受击。'));
  review.append(section);
 }
 host.append(review);
}
globalThis.PetalFeedback=Object.freeze({renderCraft,animateCraft,renderEncounterInventory,renderDeathReview,renderCombatReview});
})();
