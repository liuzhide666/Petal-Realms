(function(g){
'use strict';
const labels={all:'全部',route:'跑图与撤离',boss:'首领与读招',build:'对阵与构筑',craft:'合成与渡具'};
const groups=[
 ['#startWeeklyWard','boss','每周 约束 涌潮 护盾 同周种子'],
 ['#startWeeklyRing','boss','每周 约束 涌潮 空间 活动圈 同周种子'],
 ['#startLab','build','海洋 漂灯 浅潮 涌潮 格挡 护标 秒钟'],['#startTideAnchorRecall','route','双锚 回收 潮水 水道 浮筏'],
 ['#startTideWorkshop','craft','海洋 配方 拆料 芦苇 合成 试渡'],
 ['#startSandRidge','route','沙漠 重舱 轻架 风旗 负载'],['#startNestRelay','boss','蚁穴 兵蚁 守势 护卵'],
 ['#startTideMirror','boss','海洋 倒影 实扣 掉落 观测'],['#startIceShelf','boss','冰障 海洋 冲锋 撤退'],
 ['#startSpiderLines','route','丛林 蜘蛛 吊索 高架 早剪'],['#startSandRotor','route','沙漠 沙柱 机关 光束 旋转'],
 ['#startFeintReversal','boss','丛林 虚招 实招 假蓄力 侧闪 回击 断势'],
 ['#startNeutralSurvey','route','花园 无战 观察 空挥 实伤 生物 通关'],
 ['#startRoleShifts','movement','前探 补给 换班 集合点 同伴'],
 ['#startGuardDeck','boss','守卫 行动 招式 编辑 实招'],
 ['#startBridgeLure','movement','桥洞 小兽 引诱 外门'],
 ['#startPairExhibit','study','同阶 异相 观察 配对'],
 ['#startSampleLoan','build','借阅 样品 绿叶 贝壳 归还'],
 ['#startCommissionSwap','craft','委托 交换 绳索 芦苇 侧道'],
 ['#startLocalCoopSolo','route','信标 本机 双标签 单人 协作'],
 ['#startTideRelay','route','接力 海洋 落物 交接 取件 过期'],
 ['#startTailPatrol','route','逆巡 侧路 正门 北返 南返 沙漠'],
 ['#startRefugeShelters','route','避难 安置 暖营 休息营 调剂 花园'],
 ['#startPetalFragment','route','落瓣 碎片 耐久 装填 回营 花园'],
 ['#startDelayMark','route','合击 延迟 挂印 引爆 花园'],
 ['#startReplantSlope','route','复植 坡地 草坡 灌木 生根 丛林'],
 ['#startCrackSeal','route','封口 裂缝 临时花瓣 南侧绕行'],
 ['#startSunProjection','route','投影 遮阳 影子 暗门 沙漠'],
 ['#startSporeScreen','route','孢子 浓度 滤网 背风 绕路 丛林'],
 ['#startSnowShelter','route','寒潮 雪地 暖棚 火塘 燃料 海岸'],
 ['#startSeedEscort','route','巡种 护送 失散 会合 前探 花园'],
 ['#startPollenTorches','route','花粉塔 花火 近线 远线 接力 花园'],
 ['#startRavineHaul','route','急涧 窄桥 缓坡 装货 沙漠'],
 ['#startMycelium','route','菌丝 丛林 湿土 润土 回讯 通报'],
 ['#startRouteRest','route','工厂 接续 存点 检修 携箱 续走'],
 ['#resumeRouteRest','route','工厂 本机 接续 恢复'],
 ['#startCommonProvisions','route','粮花 照明 补给 粮食 治疗 营地'],
 ['#startEndgameChoice','combat','残局 保命 低生命 守势 换装 撤离'],
 ['#startCeilingExit','route','蚁穴 顶层 薄层 穿升 地表'],
 ['#startWindVane','route','捕风 风铃 沙谷 挡板 推力 取样'],
 ['#startRainShell','route','雨壳 样本 浸湿 避雨 交付 花园'],
 ['#startShieldRelay','combat','护瓣 接力 护槽 守势 耐久 花园'],
 ['#startRouteEcho','route','昨日 个人 影线 影子 安全线 回放 花园'],
 ['#startDoubleKey','route','工厂 高架 低路 松闩 铜钥 机关 绕行'],
 ['#startLampScreen','route','花园 营灯 遮蔽 副灯 趋光虫 南门'],
 ['#startScentTrail','route','蚁穴 气味 回路 黑暗 返程 地下 逆序'],
 ['#startAirPockets','route','海洋 水下 气袋 气窝 空气 氧气 上岸 标本'],
 ['#startReturnBeacon','route','沙脊 沙漠 返程 折返 信标 退路 北风 风纹'],
 ['#startIceProbe','route','海洋 极地 测冰 厚冰 配重 北岸'],
 ['#startWitnessCrosscheck','route','海洋 证词 原话 潮相 观察 现场 修正'],
 ['#startReflectMirrors','route','海洋 反相 折射 镜瓣 弹体 机关'],
 ['#startSoundMarkers','route','花园 声标 盲区 距离 音码 文字'],
 ['#startActionBudget','route','花园 动作预算 最短解 闪避 拉闸 门'],
 ['#startFallbackContract','route','花园 委托 逾时 补救 止损 灯 旧签'],
 ['#startStrawLure','boss','沙漠 草傀 诱招 原生冲锋 锁向 狙弹 侧撤'],
 ['#startPollenShares','route','花园 花粉 作物 划分 配给 收获 人工授粉'],
 ['#startWeatherLink','route','沙漠 气象 风针 南北 校准 基准 原读数'],
 ['#startSupplyStops','route','蚁穴 三营 三段补给 修补 耐久 资源'],
 ['#startCustomRange','build','工厂 自订 靶场 位置 顺序 冷却 命中'],
 ['#startTimedSalvage','route','花园 限时 救援 鲜度 物资 搬运 回收'],
 ['#startPublicCraft','craft','花园 工坊公开试次 样品 真单合 批合 不写档'],
 ['#startCounterpick','build','海洋 对招备选 预告 莲镜 保留 对比 换一瓣'],
 ['#startHotSlot','build','工厂 热槽调排 冷却 过热 构筑 交换'],
 ['#startTetherEscape','route','海洋 低血脱钩 定身 逃离 减损 短线 东岸'],
 ['#startGearlessScout','route','花园 无装备探索 观察工具 旗 筒 止损'],
 ['#startCampWarning','route','花园 侦察 处置营地警报 未确认 风 铃 生物 撤回'],
 ['#startOrbitRiposte','boss','花园 顺逆 时针 H 轨道换向 反击 一号槽'],
 ['#startThreadIntercept','build','工厂 穿线拦截 编环 干扰实弹 对准 上下弹线'],
 ['#startArcGround','boss','海洋 电弧接地 双方 水母 自己连锁 吸收'],
 ['#startLineSuppression','boss','蚁穴 守线压制 守势 推挤 主动越线 分开 双巡卫'],
 ['#startLilyCrossing','route','花园 莲池 莲叶渡 等叶 上下叶 靠岸'],
 ['#startCurrentKnot','route','海洋 逆流结绳 上下游 长绳 短绳 渡河'],
 ['#startCounterTide','route','海洋 先救 封闸 反潮 调查员 返身封浪 堤背 浅台'],
 ['#startBossRetreat','route','海洋 撤档 短护栏 遮挡 首领 退出'],
 ['#startDewCore','boss','花园 露核 保全 外附 范围 误伤'],
 ['#startMoonBeat','boss','丛林 月影 静音 节拍 双卫'],
 ['#startShoal','route','海洋 浅滩 双岸 潮纹'],['#startDesertRiposte','boss','沙漠 赤砂 蝎王 侧撤 环绕'],
 ['#blacktideMain','boss','黑潮 破罩 守卫 双节点'],['#startBlacktideFork','boss','黑潮 站位 守势 顺序'],
 ['#returnTrialSetup','route','花园 海洋 西门 短路 绕行 低等级 归途 回程']
];
const norm=v=>String(v??'').normalize('NFKC').toLocaleLowerCase('zh-CN').trim();
function parts(v){return norm(v).split(/[\s、,，/]+/u).filter(Boolean);}
function createTag(mark,text){const n=document.createElement(mark);if(text)n.textContent=text;return n;}
const remembered=new WeakMap();
function mount(host,owner=host){
 if(host.querySelector('#trainingShelf'))return;
 const rows=[],keys=new Set();
 function add(anchor,group,terms){
  const node=anchor?.matches('section')?anchor:anchor?.closest('article,section.tide-lab-card');
  if(!node||keys.has(node))return;
  keys.add(node);rows.push({node,group,search:norm((node.querySelector('strong')?.textContent||'')+' '+node.textContent+' '+terms)});
 }
 for(const [sel,group,terms] of groups)add(host.querySelector(sel),group,terms);
 for(const match of host.querySelectorAll('button[data-trial]'))add(match,match.dataset.trial==='desert'?'boss':'build',match.dataset.trial);
 if(!rows.length)return;
 const scope=owner&&typeof owner==='object'?owner:host;
 const preference=remembered.get(scope)||{query:'',category:'all',compact:false,page:0,fields:{}};remembered.set(scope,preference);
 const shell=createTag('section');shell.id='trainingShelf';shell.className='training-shelf';
 const header=createTag('header');header.className='training-shelf-hero';header.append(createTag('small','训练目录 · 不写入主线'),createTag('h2','先选这次想练的事'),createTag('p','找路线、读招、试构筑或验证材料。共用配装设置不会因筛选丢失。'));
 const filter=createTag('nav');filter.setAttribute('aria-label','练习类型');filter.className='training-shelf-filter';
 const lookup=createTag('div');lookup.className='training-shelf-search';
 const label=createTag('label','按名称、地点或机制搜索');label.htmlFor='trainingShelfQuery';
 const input=createTag('input');input.id='trainingShelfQuery';input.type='search';input.placeholder='例如：黑潮、西门、早剪';
 const clear=createTag('button','清除搜索');clear.type='button';clear.id='trainingShelfClear';
 const count=createTag('p');count.id='trainingShelfCount';count.setAttribute('role','status');count.setAttribute('aria-live','polite');
 const feed=createTag('div');feed.className='training-shelf-grid';feed.id='trainingShelfGrid';
 const empty=createTag('p','没有符合条件的训练。换一个关键词，或回到全部。');empty.id='trainingShelfEmpty';
 const buttons=new Map();let category=Object.hasOwn(labels,preference.category)?preference.category:'all';
 input.value=preference.query;
 const paging=createTag('section');paging.className='training-shelf-paging';paging.setAttribute('aria-label','目录显示设置');
 const toggle=createTag('button','切换紧凑分页');toggle.id='trainingShelfCompact';toggle.type='button';
 const prev=createTag('button','上一页');prev.id='trainingShelfPrev';prev.type='button';
 const next=createTag('button','下一页');next.id='trainingShelfNext';next.type='button';
 const readout=createTag('span');readout.id='trainingShelfPage';readout.setAttribute('aria-live','polite');
 paging.append(toggle,prev,readout,next);
 const pageSize=8;
 function refresh(){
  const words=parts(input.value);
  let n=0,shown=0;
  const pages=Math.max(1,Math.ceil(rows.filter(v=>(category==='all'||category===v.group)&&words.every(w=>v.search.includes(w))).length/pageSize));
  preference.page=Math.max(0,Math.min(preference.page,pages-1));const first=preference.page*pageSize;
  for(const {node,group,search} of rows){
   const on=(category==='all'||category===group)&&words.every(v=>search.includes(v));
   const open=on&&(!preference.compact||n>=first&&n<first+pageSize);
   if(on)n++;if(open)shown++;node.hidden=!open;
  }
  preference.category=category;preference.query=input.value;
  count.textContent='显示 '+shown+' / '+(preference.compact?n:rows.length)+' 组练习'+(preference.compact?' · 从全目录 '+rows.length+' 组筛选':'');
  toggle.setAttribute('aria-pressed',String(preference.compact));toggle.textContent=preference.compact?'退出紧凑分页':'每页仅显示 8 项';
  prev.hidden=next.hidden=readout.hidden=!preference.compact||!n;prev.disabled=preference.page===0;next.disabled=preference.page===pages-1;
  readout.textContent='第 '+(preference.page+1)+' / '+pages+' 页';
  empty.hidden=n!==0;clear.disabled=!input.value;
  if((category!=='all'||words.length)&&!common.matches(':focus-within'))common.open=false;
  for(const [id,button] of buttons)button.setAttribute('aria-pressed',String(id===category));
 }
 for(const [id,text] of Object.entries(labels)){
  const b=createTag('button',text+' '+rows.filter(v=>id==='all'||v.group===id).length);
  b.type='button';b.dataset.trainingFilter=id;b.onclick=()=>{category=id;preference.page=0;refresh();};b.setAttribute('aria-controls','trainingShelfGrid');
  filter.append(b);buttons.set(id,b);
 }
 input.addEventListener('input',()=>{preference.page=0;refresh();});
 clear.onclick=()=>{input.value='';preference.page=0;refresh();input.focus({preventScroll:true});};
 toggle.onclick=()=>{preference.compact=!preference.compact;preference.page=0;refresh();};
 prev.onclick=()=>{preference.page--;refresh();if(prev.disabled)readout.tabIndex=-1,readout.focus({preventScroll:true});};
 next.onclick=()=>{preference.page++;refresh();if(next.disabled)readout.tabIndex=-1,readout.focus({preventScroll:true});};
 for(const {node,group} of rows){
  node.classList.add('training-shelf-card');node.dataset.trainingGroup=group;feed.append(node);
 }
 const common=createTag('details');common.className='training-shelf-settings';common.open=true;
 common.append(createTag('summary','共用对照参数（适用关卡使用此处的等级与配装）'));
 const grid=createTag('div');
 for(const id of ['trialLevel','trialRank','trialBuild','trialSamplePair']){
  const control=host.querySelector('#'+id),row=control?.closest('.setting-row');
  if(row){
   if(Object.hasOwn(preference.fields,id))control.value=preference.fields[id];
   control.addEventListener('change',()=>{preference.fields[id]=control.value;});
   grid.append(row);
  }
 }
 common.append(grid);
 lookup.append(label,input,clear);shell.append(header,filter,lookup,count,paging,common,empty,feed);host.prepend(shell);
 for(const grid of host.querySelectorAll(':scope > .inspection-grid'))if(!grid.children.length)grid.remove();
 refresh();
}
g.PetalTrainingShelf=Object.freeze({mount,parts});
})(globalThis);
