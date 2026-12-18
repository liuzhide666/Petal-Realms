/* Chronicle journal presentation. All mutations and world access go through the game adapter. */
(() => {
 'use strict';
 const CH=globalThis.PetalChronicle,arcs=globalThis.PetalChronicleContent.arcs,PAGE_SIZE=9;
 const groups={all:'全部类型',story:'主线',...Object.fromEntries(Object.entries(arcs).map(([id,a])=>[id,a[0]]))};
 const statuses={all:'全部状态',available:'可接取',active:'进行中',ready:'可结算',done:'已完成'};
 let filters;
 const reset=()=>{filters={zone:null,kind:'all',status:'all',search:'',page:1}};
 function reveal(id){
  const task=CH.catalog().get(id);
  if(task)filters={zone:task.region,kind:'all',status:'all',search:id,page:1};
 }
 reset();
 const options=rows=>Object.entries(rows).map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('');
 const button=(id,action,text,extra='')=>'<button type="button" data-task="'+id+'" data-action="'+action+'" '+extra+'>'+text+'</button>';
 function describe(o,ctx){
  const text=CH.label(o).replace('目标物种',o.actor?ctx.actor(o.actor):'目标物种').replace('指定目标',o.actor?ctx.actor(o.actor):'指定目标');
  return o.type==='hold'?text+'（按住右键 / Shift / 防御）':text;
 }
 function render(root,ctx){
  const {state,zone}=ctx,{regions,list,byRegion,replies,get}=CH.catalog();
  filters.zone??=state.pin?get(state.pin).region:zone;
  const n=Object.keys(state.active).length;
  const pinned=state.pin?get(state.pin):null;
  const ready=Object.keys(state.active).filter(id=>{const q=get(id);return q&&state.active[id].step===q.stages.length});
  const trackedPoint=pinned?ctx.waypoint(pinned.id):null;
  const daily=CH.dailyXPBudget(state.budget,ctx.currentNeed,ctx.day);
  if(!ctx.enabled){root.innerHTML='<p class="journey-notice">旧邮箱云角色的同步通道暂不支持剧情任务簿。请使用本机角色，或迁移到当前的云端角色。原有远征任务仍可游玩。</p>';return}
  root.innerHTML='<div class="chronicle-book"><section class="chronicle-board" aria-label="任务动态">'+
   '<div class="chronicle-board-main"><small>纪事航标 / FIELD CHRONICLE</small><h3>现在可以做什么</h3><p>'+state.done.length+' / '+list.length+' 项归档 · '+n+' / '+CH.LIMIT+' 项任务栏占用</p></div>'+
   '<aside class="chronicle-board-quota"><strong>支线经验额度</strong><b><span id="chronicleBudget">'+daily.remain+'</span> / '+daily.limit+' XP</b><small>北京时间 08:00 重置</small></aside>'+
   '<div class="chronicle-board-pin"><strong>'+(pinned?pinned.title:'未设追踪')+'</strong><p>'+(!pinned?'在任务卡选择追踪，或查看已有任务。':trackedPoint?'下一地点 · '+(trackedPoint.at?.name||regions[trackedPoint.zone]?.name||regions[pinned.region].name):'查看该任务的当前阶段与条件。')+'</p>'+
   (pinned?'<button id="chroniclePinOpen" type="button">查看所追踪任务</button>':'')+
   '<div class="chronicle-board-actions"><button id="chronicleQuickActive" type="button">全部进行中 · '+(n-ready.length)+'</button>'+
   '<button id="chronicleQuickReady" type="button">全部可结算 · '+ready.length+'</button></div></div></section>'+
   '<div class="chronicle-filters"><label>区域<select id="chronicleZone">'+options({all:'全部区域',...Object.fromEntries(Object.values(regions).map(z=>[z.id,z.name+(ctx.access(z.id)?'':' · 未解锁')]))})+'</select></label>'+
   '<label>类型<select id="chronicleKind">'+options(groups)+'</select></label><label>状态<select id="chronicleStatus">'+options(statuses)+'</select></label>'+
   '<label>搜索<input id="chronicleSearch" type="search" placeholder="地点、剧情、编号" maxlength="60"></label></div>'+
   '<div class="chronicle-pages" aria-label="任务翻页"><button type="button" id="chroniclePrev">上一页</button><span id="chroniclePage" role="status"></span><button type="button" id="chronicleNext">下一页</button></div><div id="chronicleCards"></div></div>';
  const el=id=>root.querySelector('#chronicle'+id),cards=el('Cards');
  const controls={zone:el('Zone'),kind:el('Kind'),status:el('Status'),search:el('Search')};
  for(const [key,control] of Object.entries(controls)){
   control.value=filters[key];control.addEventListener(key==='search'?'input':'change',()=>{filters[key]=control.value;filters.page=1;update()});
  }
  function quick(status,task=null){
   filters.zone=task?.region??'all';filters.kind='all';filters.status=status;filters.search=task?.id??'';filters.page=1;
   for(const [key,control] of Object.entries(controls))control.value=filters[key];
   update();el('Page')?.focus({preventScroll:true});
  }
  el('Page').tabIndex=-1;
  el('QuickActive').onclick=()=>quick('active');el('QuickReady').onclick=()=>quick('ready');
  if(pinned)el('PinOpen').onclick=()=>quick('all',pinned);
  el('Prev').onclick=()=>{filters.page--;update()};el('Next').onclick=()=>{filters.page++;update()};
  cards.onclick=e=>{
   const b=e.target.closest('button[data-task]');if(!b||!cards.contains(b))return;
   const {task,action}=b.dataset;
   if(action==='follow')ctx.follow(task);
   else if(action==='inspect')ctx.inspect(task);
   else ctx.action(task,action);
  };
  function status(q){
   const r=state.active[q.id];
   return r?r.step===q.stages.length?'ready':'active':CH.completed(state,q.id)?'done':CH.canAccept(state,q.id,ctx.access)?'available':'locked';
  }
  function card(q,s){
   const pin=state.pin===q.id,r=state.active[q.id],opts=r?CH.currentOptions(state,q.id):[];
   const type=q.kind==='story'?'主线':arcs[q.arc][0]+' · '+q.id.split('.').at(-1)+'/3';
   const award=s==='done'||s==='locked'?null:CH.previewXP(q,state.budget,ctx.currentNeed,ctx.day);
   const objectives=(r?opts:q.stages[0].map(o=>({o,progress:0}))).map(({o,progress})=>{
    const here=!!r&&ctx.optionHere(o),credit=!!r&&o.type==='credit';
    const label=credit?'互认记录 · ':here?'当前在场 · ':'';
    return '<li'+(here?' data-objective-here':'')+'>'+label+describe(o,ctx)+(o.count>1&&r?' <b>('+progress+'/'+o.count+')</b>':'')+'</li>';
   }).join('');
   let actions='',hint='';
   if(s==='available')actions=button(q.id,'accept','接取'+(n?'':'并追踪'),n>=CH.LIMIT?'disabled':'');
   if(s==='active'){
    actions=button(q.id,'follow','前往目标')+(pin?button(q.id,'pin','已追踪','disabled'):button(q.id,'pin','设为追踪'))+button(q.id,'cancel','放弃本项');
    const choices=opts.filter(({o})=>o.type==='choose');
    if(choices.length)hint='<p>抵达营地再选择。撤护与固守都可继续主线；确认后记入本章。</p>';
    if(choices.length&&q.region==='ocean')hint='<p>疏散后可在漂灯埠接应。固守后可在蓝盐滩守势。两种选择都能继续本章。</p>';
    for(const {o} of choices)actions+=button(q.id,o.choice,'确认'+(q.region==='ocean'&&o.choice==='shelter'?'疏散':CH.signals[o.choice]),ctx.canChoose(o)?'':'disabled');
   }
   if(s==='ready'){
    const {gain}=award;
    actions=button(q.id,'claim',gain?'归档并领取 '+gain+' XP':'归档任务');
    if(!gain)hint='<p>'+(ctx.currentNeed>0?'今日支线经验额度已满。现在仍可归档；也可留待额度重置。':'已达最高等级，任务仍可归档。')+'</p>';
   }
   if(s==='locked')hint='<p>'+(!ctx.access(q.region)?'先在「边境」解锁该区域。':'前置：'+q.requires.filter(id=>!CH.completed(state,id)).map(id=>get(id).title).join('、'))+'</p>';
   if(s==='done'&&q.kind==='story'&&q.arc==='reply')hint='<p class="chronicle-ending">'+replies[q.region][state.branches[q.region]]+'</p>';
   if(q.id==='m.ocean.reply'&&['active','ready','done'].includes(s)){
    const relayStart='s.ocean.a.relay.1',relay='s.ocean.a.relay.2',branch=state.branches.ocean;
    const next=CH.completed(state,relayStart)?relay:relayStart;
    const destination=ctx.waypoint(q.id);
    hint+='<p data-ocean-branch>本章选择 · '+(branch==='stand'?'固守':'疏散')+
     (destination?' · '+(destination.at?.name??regions[destination.zone].name):'')+'</p>'+
     '<p>当地回音与带信各有归档。带信先从海洋过东南门，再到丛林树皮台确认接应。</p>';
    actions+=button(next,'inspect',next===relayStart?'查看带信前置':'查看带信过门');
   }
   if(q.id==='s.ocean.a.relay.2'){
    if(s==='active')hint+='<p data-ocean-relay-step="'+r.step+'">'+(r.step===0?'沿海洋东南门进入丛林。门圈抵达后记录通行。':
     '已记录实际过门。前往丛林树皮台核对接应信号。')+'</p>';
    actions+=button('m.ocean.reply','inspect','查看当地回音');
   }
   return '<article class="chronicle-card" data-quest="'+q.id+'" data-quest-state="'+s+'"><header><div><small>'+type+(pin?' · 正在追踪':'')+'</small><h3>'+q.title+'</h3></div><span class="chronicle-card-state">'+(statuses[s]||'未解锁')+'</span></header><p>'+q.text+'</p>'+
    (award?'<p class="chronicle-step" data-quest-xp="'+award.gain+'">基础奖励 '+q.baseXP+' XP · 等级上限 '+CH.levelXPMaximum(q,ctx.currentNeed)+' XP'+
     (q.kind==='story'?'':' · 今日余额 '+daily.remain+' XP')+' · 当前可领取 '+award.gain+' XP</p>':'')+
    (s==='active'?'<p class="chronicle-step">步骤 '+(r.step+1)+' / '+q.stages.length+' · 以下任选其一</p>':'')+
    (objectives&&!['done','ready'].includes(s)?'<ul>'+objectives+'</ul>':'')+hint+
    (actions?'<div class="chronicle-actions">'+actions+'</div>':'')+'</article>';
  }
  function update(){
   const term=filters.search.trim().toLocaleLowerCase();
   const rows=(filters.zone==='all'?list:byRegion[filters.zone]||[]).filter(q=>
    (filters.kind==='all'||q.kind===filters.kind||q.arc===filters.kind)&&(!term||(q.id+' '+q.title+' '+q.text).toLocaleLowerCase().includes(term)))
    .map(q=>({q,s:status(q)})).filter(({s})=>filters.status==='all'||filters.status===s);
   const order={ready:0,active:1,available:2,locked:3,done:4};
   rows.sort((a,b)=>order[a.s]-order[b.s]||Number(b.q.kind==='story')-Number(a.q.kind==='story'));
   const max=Math.max(1,Math.ceil(rows.length/PAGE_SIZE));
   filters.page=Math.min(max,Math.max(1,filters.page));const offset=(filters.page-1)*PAGE_SIZE;
   el('Page').textContent='第 '+filters.page+' / '+max+' 页 · '+rows.length+' 项';
   el('Prev').disabled=filters.page===1;el('Next').disabled=filters.page===max;
   cards.innerHTML=rows.length?rows.slice(offset,offset+PAGE_SIZE).map(({q,s})=>card(q,s)).join(''):'<p class="journey-notice">没有匹配的任务，试试其他区域、状态或关键词。</p>';
  }
  update();
 }
 globalThis.PetalChronicleUI=Object.freeze({render,reset,reveal});
})();
