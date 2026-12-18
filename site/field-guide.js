(function(g){
'use strict';
const entries=Object.freeze([
 ['move','操作','移动与攻击','摇杆 触屏 左键 空格 wasd 方向键 键盘 鼠标',f=>f.touch?'摇杆移动，按住攻／守，点闪避。主动技能在技能菜单；也能用外接键盘。':'WASD 或方向键移动，左键或空格攻击，右键或 Shift 防御。Q 闪避、Esc 暂停；设置可在鼠标跟随和仅键盘间切换。',[['settings','打开操作设置']]],
 ['guard','战斗','花瓣破损与守势','防御 耐久 修复 装填 反转 h 断招',()=> '攻击把轨道外扩，守势让轨道收拢。破损后按槽倒计时，需要时先退开。H 可反转环绕，触屏可用环绕按钮。',[['trials','找首领读招','读招'],['skills','查看当前技能']]],
 ['travel','探索','过门、绕路和回程','海洋 门圈 西门 门 花园 地图 回程 危险 半径',()=> '地图选目的地只加引导，不传送。到场上确认门去向，停留至真正到达，远离门圈会中断。首次去海洋前先看西门回程。',[['map','打开世界地图'],['trials','练西门回程','西门']]],
 ['claim','探索','任务达成后在哪领','奖励 领取 经验 到账 任务 路线',()=> '部分任务达成并不代表已经领取，从任务卡看「可领取」及实际到账。受到容量或日限额影响时，以提交回执为准。',[['chronicle','查看纪事任务'],['quests','查看区域目标']]],
 ['loadout','装备','A/B 构筑与槽位','背包 装备 r 卡槽 等级 成长 天赋',f=>'R 或界面切换 A/B，切换后有重新装填。解锁进度：'+f.milestones.map(x=>'Lv'+x.level+' → '+x.slots+'槽').join('、')+'。数字 1–9 / 0 选槽。两个构筑都可查看，保护材料避免误用。',[['bag','打开背包'],['talents','查看天赋']]],
 ['craft','装备','合成与组装不是同一件事','合卡 合成 材料 保护 配方 工坊 失败 五张',()=> '合成尝试同类同品质五张，失败消耗1–4张；组装走规定配方。看清可尝试次数、材料保护和产物容量，再决定单次或批量。',[['craft','核对当前配方'],['trials','查看水线工坊练习','水线']]],
 ['safe','系统','凋零、训练与安全回场','死亡 复生 训练 演练 战报 退出 暂停',f=>f.trial?'你现在在独立训练，只保留本局报告。退出回到原主线的暂停层，不会在这个入口继续主线。':'凋零后能查看最后实伤和最近八秒，从本区安全点重生。演练复制主线装备，不发永久奖励；返回后需要主动继续。',[['pause','回暂停与保存']]],
 ['data','系统','云同步与离线副本','账号 手机 云端 同步 冲突 离线 进度 导出',f=>f.guest?'你是游客，本局不会写角色云档。正式账号可在暂停层看同步状态和导出副本。':'先看暂停的保存状态；冲突时保留本机待同步副本，不盲目覆盖。需要换设备，由现有导出、确认和读回流程处理。',[['pause','查看本次存档状态']]],
 ['quality','系统','画质、音效和减少动效','移动端 卡顿 粒子 低画质 无障碍 静音 音乐',()=> '优先留下危险边界，再斟酌装饰。低画质和减少动效不会改伤害或命中边界。音乐和音效可分别调整，部分选项只保存在这台设备。',[['settings','打开显示和音频设置']]]
]);
const categories=['全部','操作','战斗','探索','装备','系统'];
const e=(tag,c,txt)=>{const x=document.createElement(tag);if(c)x.className=c;if(txt)x.textContent=txt;return x;};
const norm=s=>String(s??'').normalize('NFKC').toLocaleLowerCase('zh-CN').trim();
function render(host, info, open){
 const f={...info,milestones:info.milestones||[]};
 host.replaceChildren();
 const h=e('section','field-guide-hero'),title=e('h3','', '遇到哪件事？');
 h.append(e('small','','冒险手册 · 读说明不改存档'),title,e('p','',f.touch?'现在按触屏展示输入提示。':'现在按键盘和鼠标展示输入提示。'));
 const search=e('input','field-guide-query');search.id='fieldGuideQuery';search.type='search';search.placeholder='例如：西门、合成、静音';
 const label=e('label','','搜索操作、地点或问题');label.htmlFor=search.id;
 const clear=e('button','','清空搜索');clear.type='button';clear.id='fieldGuideClear';
 const row=e('div','field-guide-search');row.append(search,clear);
 const nav=e('nav','field-guide-options');nav.setAttribute('aria-label','指南类别');nav.id='fieldGuideGroups';
 const output=e('section','field-guide-results');output.id='fieldGuideResults';
 const infoLine=e('p','field-guide-status');infoLine.id='fieldGuideStatus';infoLine.setAttribute('role','status');infoLine.setAttribute('aria-live','polite');
 const controls=new Map(),docs=e('div','field-guide-docs');
 let group='全部';
 for(const c of categories){const button=e('button','',c);button.type='button';button.dataset.guideGroup=c;button.setAttribute('aria-controls',output.id);button.onclick=()=>{group=c;renderResults();};controls.set(c,button);nav.append(button);}
 if(f.manuals)docs.append(f.manuals.cloneNode(true));
 function renderResults(){
  const needles=norm(search.value).split(/[\s、,，/]+/).filter(Boolean);
  output.replaceChildren();let count=0;
  for(const [id,cat,title,tags,detail,links] of entries){
   const desc=detail(f);if(group!=='全部'&&cat!==group||!needles.every(t=>norm(cat+' '+title+' '+tags+' '+desc).includes(t)))continue;
   count++;
   const article=e('article','field-guide-card');article.dataset.guideCard=id;
   article.append(e('small','',cat),e('h3','',title),e('p','',desc));
   const foot=e('div','field-guide-steps');
   for(const [view,tag,query] of links){if(f.trial&&view!=='pause'&&view!=='skills')continue;const b=e('button','',tag);b.type='button';b.dataset.guideTarget=view;b.onclick=()=>open(view,query);foot.append(b);}
   if(foot.childNodes.length)article.append(foot);
   output.append(article);
  }
  if(!count){const empty=e('p','field-guide-empty','没找到对应说明。清空搜索，或切回「全部」。');empty.id='fieldGuideEmpty';output.append(empty);}
  infoLine.textContent='显示 '+count+' / '+entries.length+' 条说明';
  clear.disabled=!search.value;
  for(const [c,b] of controls)b.setAttribute('aria-pressed',String(group===c));
 }
 search.addEventListener('input',renderResults);
 clear.onclick=()=>{search.value='';renderResults();search.focus({preventScroll:true});};
 host.append(h,label,row,nav,infoLine,output,docs);renderResults();
}
g.PetalFieldGuide=Object.freeze({render});
})(globalThis);
