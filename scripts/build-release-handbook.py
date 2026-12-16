"""Rebuild the current handbook from source and the retained 354 historical pages.
Requires PyMuPDF and Playwright Chromium; CJK fonts are verified by SHA-256, never substituted.
The historical page-copy PDF deliberately carries no prior whole-document credentials.
"""
import argparse,hashlib,html,json,re,subprocess
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
import fitz
ROOT=Path(__file__).resolve().parents[1]
VERSION=json.loads((ROOT/'package.json').read_text())['version']
RELEASE=json.loads((ROOT/'site/release.json').read_text())
RELEASE_TIME=RELEASE['updatedAt']
DATE=datetime.fromisoformat(RELEASE_TIME.replace('Z','+00:00')).astimezone(ZoneInfo('Asia/Shanghai')).date().isoformat()
EXPECTED_BASE='d46fafd9d5067d1999bf4cd077797d06ff7c530c2da3169b6321ece1e085a8b4'
FONT_HASHES={'NotoSansCJKsc-Regular.otf':'2c76254f6fc379fddfce0a7e84fb5385bb135d3e399294f6eeb6680d0365b74b','NotoSerifCJKsc-Regular.otf':'2a2eae2628df83556c54018c41e20fa532c1b862c5256ae8b3f23feb918d12ca'}
COLLECTION_HASHES={'NotoSansCJK-Regular.ttc':'b76b0433203017ca80401b2ee0dd69350349871c4b19d504c34dbdd80541690a','NotoSerifCJK-Regular.ttc':'5d9c31a059600193c9d7968a998bde886ccdc77e934006ad243b41794c496a7d'}
sha=lambda b:hashlib.sha256(b).hexdigest()
def tx(value):
 return ''.join('<span class="latin">'+html.escape(s)+'</span>' if s.isascii() else html.escape(s) for s in re.split(r'([\x20-\x7e]+)',str(value)) if s)
def para(s,cls=''):return '<p class="'+cls+'">'+tx(s)+'</p>'
def heading(s):return '<h2>'+tx(s)+'</h2>'
def table(headers,rows):
 return '<table><thead><tr>'+''.join('<th>'+tx(h)+'</th>' for h in headers)+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+tx(c)+'</td>' for c in row)+'</tr>' for row in rows)+'</tbody></table>'
def section(title,*parts):return '<section'+(' style="page-break-before:always"' if title.startswith(('03 花瓣目录 2','10 边境','S7-01','11 回声','S8-01')) else '')+'>'+heading(title)+''.join(parts)+'</section>'
def load_source():
 js="""const fs=require('fs'),vm=require('vm'),h=fs.readFileSync('site/index.html','utf8'),c={};vm.runInNewContext(h.slice(h.indexOf('const rarity='),h.indexOf('const SHRINE_TYPES='))+h.match(/^const SLOT_MILESTONES=[^\\n]+/m)[0]+h.match(/^function xpNeed\\([^\\n]+/m)[0]+'\\nglobalThis.data={rarity,pets,mobs,zones,TALENTS,slots:SLOT_MILESTONES,progression:[1,5,12,20,30,60,61,120,999].map(level=>({level,xp:xpNeed(level),talents:talentEarned(level)}))};',c);process.stdout.write(JSON.stringify(c.data));"""
 d=json.loads(subprocess.check_output(['node','-e',js],cwd=ROOT,text=True));assert (len(d['pets']),len(d['mobs']),len(d['zones']))==(29,43,8);return d

def fonts():
 paths={}
 for family,name in [('Noto Sans CJK SC','NotoSansCJKsc-Regular.otf'),('Noto Serif CJK SC','NotoSerifCJKsc-Regular.otf')]:
  match=subprocess.check_output(['fc-match','-f','%{file}:%{index}',family],text=True)
  file,index=match.rsplit(':',1);p=Path(file);digest=sha(p.read_bytes())
  assert digest==FONT_HASHES[name] or index=='2' and digest==COLLECTION_HASHES.get(p.name),family+' must use a pinned Simplified Chinese face'
  paths[name]=p
 latin=Path(subprocess.check_output(['fc-match','-f','%{file}','DejaVu Sans'],text=True));assert latin.name=='DejaVuSans.ttf'
 return paths,latin

def render(body,label):
 # Page typography uses the pinned fonts checked by fonts() before printing.
 import os
 from playwright.sync_api import sync_playwright
 css="""
 @page {
  size: A4; margin: 21mm 16mm 19mm;
  @top-left { content: "PETAL REALMS / VERSION_TAG / DATE_TAG"; font: 8pt "DejaVu Sans"; color: #383838; }
  @bottom-left { content: "LABEL_TAG-" counter(page) "  |  Source-bound handbook"; font: 8pt "DejaVu Sans"; color: #383838; }
 }
 * {box-sizing:border-box}
 html {font: 10.5pt/1.52 "Noto Serif CJK SC"; color:#1c1c1c;}
 body {margin:0}
 h1,h2,th {font-family:"Noto Sans CJK SC"; font-weight:normal;}
 h1 {font-size:22pt;line-height:1.28;margin:0 0 4mm;padding:0 0 3mm;border-bottom:1.3pt solid #222;break-after:avoid;}
 h2 {font-size:14pt;line-height:1.3;margin:5mm 0 2mm;break-after:avoid;}
 h2+p, h1+p {break-before:avoid;}
 p {margin:0 0 2.5mm;orphans:2;widows:2;overflow-wrap:anywhere;}
 .latin {font-family:"DejaVu Sans"; overflow-wrap:anywhere;}
 .notice {border-left:2pt solid #444;padding:1.4mm 0 1.4mm 4mm;background:#f4f4f4;}
 .small,.hash {font-size:9pt;}
 .hash {overflow-wrap:anywhere;line-height:1.5;}
 table {border-collapse:collapse;width:100%;table-layout:fixed;font-size:9pt;line-height:1.36;margin:0 0 3mm;}
 thead {display:table-header-group;}
 tr {break-inside:avoid;}
 th,td {vertical-align:top;overflow-wrap:anywhere;text-align:left;padding:1.45mm 2.2mm;border-bottom:.35pt solid #999;}
 th {border-top:1pt solid #222;border-bottom:.85pt solid #333;background:#efefef;}
 table:has(th:nth-child(2):last-child) th:first-child {width:25%;}
 table:has(th:nth-child(3):last-child) th:first-child {width:20%;}
 table:has(th:nth-child(4):last-child) th:first-child {width:17%;}
 table:has(th:nth-child(5):last-child) th:nth-child(1) {width:22%;}
 table:has(th:nth-child(5):last-child) th:nth-child(2),
 table:has(th:nth-child(5):last-child) th:nth-child(3),
 table:has(th:nth-child(5):last-child) th:nth-child(4) {width:9%;}
 """.replace('LABEL_TAG',label).replace('VERSION_TAG',VERSION).replace('DATE_TAG',DATE)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('PETAL_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
  try:
   page=browser.new_page()
   page.set_content('<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><style>'+css+'</style><body>'+body+'</body></html>')
   page.evaluate('document.fonts.ready')
   pdf=page.pdf(prefer_css_page_size=True,print_background=True)
  finally:browser.close()
 return fitz.open(stream=pdf,filetype='pdf')

def write(d,path,title):
 stamp='D:'+DATE.replace('-','')+'000000Z'
 d.set_metadata({'title':title,'author':'Petal Realms','subject':'V'+VERSION+' source-bound rules, player operations and release boundaries','producer':'Petal Realms Handbook Builder','creationDate':stamp,'modDate':stamp});d.save(path,garbage=2,deflate=True,no_new_id=True)

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--baseline',default='docs/history/Petal_Realms_Manual_V5.19_Pages.pdf');ap.add_argument('--output-dir',default='site');args=ap.parse_args();out=ROOT/args.output_dir;out.mkdir(parents=True,exist_ok=True)
 baseline=ROOT/args.baseline;assert sha(baseline.read_bytes())==EXPECTED_BASE;old=fitz.open(baseline);assert len(old)==354 and old.embfile_count()==0
 d=load_source();pets=d['pets'];zones=d['zones'];mobs=d['mobs'];rarity=d['rarity'];fontpaths,latin=fonts()
 subprocess.run(['node','scripts/build-runtime-catalog.cjs','--check'],cwd=ROOT,check=True)
 catalog_path=ROOT/'docs/manual/RUNTIME_CATALOG.json';catalog=json.loads(catalog_path.read_text())
 assert catalog['version']==VERSION
 source_hashes={row['path']:row['sha256'] for row in catalog['files']}
 bundle=sha(json.dumps(source_hashes,sort_keys=True,separators=(',',':')).encode())
 guide='<h1>'+tx('花瓣之境 · 玩家手册')+'</h1>'+para('V'+VERSION+' / '+DATE+'。本文说明当前实现，不把同类游戏的社区机制当作本游戏规则。数值均来自当前源代码；历史手册中的旧封面、候选状态与源码计数属于相应历史版本。','notice')
 guide+=section('01 上手与操作',para('登录云端角色可跨设备续玩，也可直接游客试玩。游客退出或刷新后会清空本次进度。建议第一次进入先使用键盘移动或手机摇杆，在花园中心熟悉攻击、防御和闪避。世界地图的连线代表传送门关系，不代表点击后直接传送。'),table(['设备 / 操作','方法'],[['电脑移动','WASD / 方向键；设置中可切换鼠标跟随或仅键盘'],['攻击 / 防御','左键或空格攻击；右键或 Shift 防御。鼠标两键并按时防御优先；先松右键，左键继续攻击。'],['手机','左侧摇杆移动；按住攻击 / 防御，点击闪避与技能'],['主要面板','B 背包，C 合成，M 地图，J 图鉴，T 任务，X 天赋'],['战斗快捷键','Q 闪避；H 反转环绕；R 切换构筑；Z / V / F / E / G 主动技能'],['暂停与返回','Esc 暂停 / 返回；手机使用暂停按钮；弹窗内先阅读确认内容']]),para('精简 HUD 下部分按钮放在“更多”和“技能”菜单中。屏幕较矮时可滚动面板，横向导航也可滑动。操作按钮被菜单隐藏，不代表对应功能不可用。'))
 guide+=section('02 攻防、技能与状态',para('花瓣同时承担输出与耐久消耗。攻击时轨道外扩，防御时收拢；破损花瓣等待自己的装填倒计时后恢复。防御姿态下，本体和该花瓣连续 1.2 秒未受伤后，完整花瓣每秒修复 6% 耐久；已经破损的花瓣不会因此跳过装填。'),table(['技能 / 按键','冷却','当前基础行为'],[['花瓣风暴 Z','14 秒','半径 170；伤害 (35 + 3×等级)；普通目标眩晕 0.75 秒，守卫 0.25 秒'],['螺旋散射 V','12 秒','10 枚弹体；单枚基础伤害 17 + 1.7×等级；射程 430'],['守护屏障 F','20 秒','基础持续 4.5 秒；受到的伤害乘以 0.58'],['生长治愈 E','25 秒','基础回复至多最大生命的 13%；满血不消耗冷却'],['花瓣超载 G','28 秒','持续 7 秒；接触花瓣伤害乘以 1.17']]),para('天赋与套装可以改变上述伤害、范围、治疗或持续时间，技能面板显示当前构筑数值。闪避持续 0.20 秒，基础无敌时间 0.27 秒，冷却 5.2 秒。'),para('本次修正：眩晕会停止正在执行的冲锋，取消特殊攻击前摇；恢复行动后，特殊攻击需要重新预警。已经离手的弹体和实体碰撞仍然存在，不能把眩晕理解为敌人消失或玩家完全无敌。冰霜花瓣提供减速，不等同于风暴的眩晕。'))
 entries=list(pets.items())
 for part,rows in enumerate([entries[:15],entries[15:]],1):
  guide+=section('03 花瓣目录 '+str(part)+' / 2',para('下表为普通品质的基础单次伤害、耐久与破损装填秒数，不是实际 DPS。属性随品质缩放，实战还受耐久比例、护甲、暴击、天赋、套装和命中次数影响。'),table(['花瓣 / 标识','伤害','耐久','装填秒','基础定位'],[[v['name']+' / '+k,v['dmg'],v['hp'],v['cd'],v['desc']] for k,v in rows]))
 rate_rows=[]
 for r,v in enumerate(rarity):
  chance='终点，不可再合' if r==9 else f"{100*v['chance']:.3f}%"
  rate_rows.append([r,v['name']+' / '+v['en'],chance,f"{v['scale']:.3f}"])
 guide+=section('04 品质与合成',table(['阶','品质','升级单次成功率','属性缩放'],rate_rows),para('每次至少需要 5 张同类同品质材料。成功消耗 5 张并产生 1 张下一品质；失败等概率消耗 1、2、3 或 4 张，不产生新花瓣。每次独立，没有隐藏保底。超凡到独一必成；独一到永恒仍是低概率步骤。'),table(['方式','停止条件','确认范围'],[['单合','最多 1 次尝试','当前材料组；成功与失败成本在按钮旁显示'],['批量合','最多 5 次；不足 5 张或产物满仓立即停止','先确认当前种类、品质、库存与损失规则'],['全合','当前组剩余不足 5 张或产物达到 99999 张','只消耗选中组，不处理其他组，不把新产物连续升级']]),para('例如库存 12 张：第一次成功后余 7 张，第二次失败损失 3 张后余 4 张，操作停止；合计尝试 2 次、产出 1 张、消耗 8 张。全合的实际尝试次数取决于每次损耗，不是简单把初始库存除以五。'),para('左侧搜索或按品质筛选，右侧查看选中材料、配方、概率与按钮。已经装备的花瓣不在可消耗背包中；材料保护同时阻止单合、批量和全合。产物满仓时不会继续扣料。概率详情里的图表示“最多五次”的分布，不是全合的总体分布。'))
 guide+=section('05 构筑与成长',para('背包先选当前 / 备用构筑和槽位，再选择花瓣比较属性。替换后旧花瓣返还背包；拖拽需使用卡片上的拖动柄。切换 A/B 构筑有 2.6 秒冷却，当前花瓣重新装填至少 2.5 秒。材料锁保护合成材料，不等于锁定装备槽。'),table(['达到等级','槽位数量'],[[x['level'],x['slots']] for x in d['slots']]),table(['天赋','每级收益','最高等级'],[[v['name'],v['desc'],v['max']] for v in d['TALENTS'].values()]),para('升级需要经验 XP(L)=35+floor(18L+0.9L²)，等级上限 999。每两个等级增加一个天赋点，准确式为 floor((L-1)/2)，所以首点在 LV3。当前六项天赋合计最多投入 30 点；LV61 后继续升级可能产生暂时无法投入的点，这是后期成长内容缺口，不应解释成已经完成的突破系统。'),para('同系列 2 / 4 片会激活一阶 / 二阶套装。伤害、耐久、回复和移动各有代价，图鉴与技能面板用于核对当前构筑，工作台评分不代表绝对最优装备。'))
 guardians={'garden':'guardianGarden','ocean':'guardianOcean','desert':'guardianDesert','jungle':'guardianJungle','hel':'guardianHel','ant':'guardianAnt','sewer':'guardianSewer','factory':'guardianFactory'}
 guide+=section('06 区域与探索',table(['区域','可连接区域','守卫'],[[v['name'],'、'.join(zones[x[0]]['name'] for x in v['ports']),mobs[guardians[k]]['name']] for k,v in zones.items()]),para('本节为经典八区。新边境与扩图区见第 10 节。传统地图从中心到边缘划分七档危险带。中心相对安全，边缘的等级、品质和精英压力更大；实际敌人等级由区域、危险带及生成随机量共同决定。图鉴记录已发现物种、击败数量和最高遭遇等级。当前共有 43 种生物定义，其中包含区域守卫。'),para('花园、海洋、沙漠、丛林、地狱、蚁穴、下水道与工厂构成探索网络。选择目标后应到游戏中的对应传送门；任务、掉落、收集目标和构筑升级共同形成循环。世界事件包含群落入侵、稀有花瓣雨、危险狂潮、复苏季风和落星预警。事件持续时间不同，选择概率不等于游玩时间占比。'),para('区域守卫低生命时会狂暴。先观察攻击预警，再决定输出、防御或撤退。死亡后从当前区域安全点重新生长，装备与背包保留；仍需以存档状态确认最近进度是否已保存。'))
 guide+=section('07 存档、备份与恢复',table(['角色类型','存储与恢复','边界'],[['Cloudflare 云端角色','邮箱作为登录标识；密码登录；恢复码找回；本机副本和云端版本同步','邮箱不用于发验证或找回邮件；云端写入需要有效会话和正确版本'],['游客试玩','免登录，不创建本机账号','退出或刷新后结束本次进度']]),para('本机写入成功不等于云端同步成功。以“云端已同步”等明确状态为准；离线时保留待同步副本。云端版本冲突会停止自动覆盖，摘要分别显示等级、库存、区域、版本与时间，不能只看等级或片数决定哪份更好。'),para('正常本机保存会保留上一份有效副本；相同的自动保存不会挤掉恢复点。当前存档损坏时，先读取有效副本；两份都不可用时停止载入，不能静默创建一级角色覆盖原进度。旧账号的登录、恢复和账号迁移通道已关闭。当前邮箱云账号可导出或导入兼容的进度文件。'),para('合成先结算到独立库存副本，再写入本机。写入失败会撤销本次材料和产物变化；已经成功写入后，即使云端排队失败，也不会错误撤销结果。导出直接读取当前页面进度，避免存储失败时导出旧磁盘副本。'),para('冲突时可点“继续云端进度”。云端进度读回后，本机待同步副本会先留档，进入角色后可在账号与存档导出。选择本机版本时，请先比较两份进度。不会自动把两份库存相加。恢复码文件、待同步文件和角色进度文件用途不同，不能互相冒充导入。不要分享密码、Cookie、恢复码或私有进度。'))
 guide+=section('08 战术训练与常见问题',table(['模式','目标与资源','边界'],[['四面楚歌','每波识别并穿过金色突破区，再清理敌群；方向随三波轮换','侧翼冲锋、前排牵制和远程压制迫使选择突破方向'],['背水一战','以 35% 生命进入，三波共用 3 次主动技能；花瓣治疗仍可用','需要在恢复、防守和爆发之间分配有限次数']]),para('训练有 1.5 秒方向预警、180 秒总时限和最多 24 个训练敌人的上界。训练复制当前构筑到独立场景，不写主线，不发永久奖励；退出会恢复主线现场与随机状态。刷新会结束训练，并从已保存的主线进度继续。'),table(['现象','处理'],[['合成按钮不可用','检查是否选中材料、至少五张、材料未保护、非最高品质、产物未满仓'],['提示本机保存失败','保留当前页面，立即导出当前进度；检查浏览器存储权限和容量'],['云端版本冲突','选择“继续云端进度”可保留本机副本并进入；选择本机进度前先核对差异'],['账号入口不同','使用正式站的新版邮箱云账号，或直接进入游客模式'],['手机掉帧或耗电','使用省电画质、减少动画或关闭装饰粒子；这不应隐藏攻击预警与实际冷却'],['找不到某按钮','精简 HUD 中展开“更多”或“技能”；也可用对应快捷键']]),para('当前房间功能属于实验性位置预览，不是已经完成的服务器权威多人战斗。物理 iPhone Safari、Android 和低性能设备的长时间体验，需要真机验收；模拟触控通过不等于这些平台已经验收。'))
 expected_rows=[[r,rarity[r]['name'],f"{5+2.5*(1-rarity[r]['chance'])/rarity[r]['chance']:.3f}"] for r in range(9)]
 guide+=section('09 远征、合成与构筑对照',
  para('远征日志显示当前任务、各区进度和下一花瓣槽所需等级。点击未抵达的区域追踪，查看地图中的完整门序；高亮的下一座门在局部地图和战场中都有标记。必须走到门旁，路径不等于最短步行距离。'),
  para('两张任务花瓣必须有完整空位。达到 999 级仍可领取花瓣。保存失败时领取不生效；装备和天赋提交也遵守这个规则。捡拾已满的同类同品质花瓣不会报成功，掉落会按原时限消失。'),
  para('合成按钮给出本次最多可以尝试多少次、最多可以消耗多少张，展开的概率仍只分析批量。若无产物，演出只显示实际损耗。'),
  para('甲虫类的锁向冲锋先显示方向。横向绕开，在出现“可反击”时接近；挤碰仍可伤人。凋零页显示最后实际扣血来源。'),
  para('构筑工作台可以比较两套最大生命与套装。选择对照试装，先用一套完成或结束试炼，再用另一套重复同一配置，比较波次、时间、承伤、剩余生命与实际技能次数。两轮只用于练习，成绩与奖励不写入主线。'))
 eng='<h1>'+tx('S4–S8 现行机制与工程补编')+'</h1>'+para('S4 对应 V5.20 的结算演出、技能反馈和独立训练；S5 对应 V5.21 的存档恢复和合成事务；S6 对应 V5.22 的远征、可读战斗和构筑对照。本补编仅覆盖明确更新的条款，其余历史数学说明按原有适用条件阅读。')
 eng+=section('S-01 概率与数值契约',para('合成成功概率为 p；成功消耗 5，失败损耗 C_f 均匀分布于 {1,2,3,4}。在持续补充同阶材料、独立固定概率且目标有产物空位的条件下，首次成功的期望材料成本为 E[C]=5+2.5(1-p)/p。它不是有限库存的成功保证。'),table(['来源阶','品质','持续补料的平均首次成功成本'],expected_rows),para('固定最多五次的有限库存分布必须逐步检查剩余材料；独立 Bernoulli 的 1-(1-p)^5 仅在五次尝试都能进行时才适用。全合终止条件不同，不使用五次分布冒充全合统计。'),para('伤害预测区分名义伤害、扣护甲后的实际伤害与剩余生命截断后的有效伤害。耐久、暴击、套装、护盾和无敌窗口须按真实调用顺序计算。单次期望伤害不能直接当作稳定 DPS；工作台效用权重也不是概率。'),para('等级上限、槽位里程碑和天赋预算保持现有规则；本轮没有调整掉落、经验、合成成功率或装备强度。后期天赋点闲置、部分构筑在护甲下落入最低伤害等问题属于已识别的后续平衡议题。'))
 eng+=section('S-02 状态、提交与动画',table(['路径','不变量'],[['合成','单个界面操作只接受一次；材料及产物在同一库存副本结算；本机提交成功后才呈现结果'],['写入失败','恢复原库存；不展示已获得产物；已消耗的会话随机抽样不会回退'],['云端排队失败','不能把已成功的本机提交改判失败；队列持有脱离游戏可变对象的快照'],['演出取消','跳过、关闭、降低动画或切到后台都不能再次结算、抽样或撤销已保存结果'],['眩晕','中断当前冲锋并取消特殊前摇；眩晕期间不能派发特殊攻击；恢复后需要新的特殊预警'],['版本冲突','以账号、界面、角色对象与版本共同绑定确认；不自动合并库存，不借用另一份待同步版本']]),para('Cloudflare API 使用 expectedRevision 条件写入。版本不符返回冲突，客户端保留待同步记录。服务器的 updatedAt 为 Unix 秒，本机记录为 ISO 时间；摘要分别按对应格式解析，避免有效时间显示为未知。健康接口返回完整应用版本，供部署验收与页面版本比较。'),para('服务端负责身份、会话、输入范围、版本和写入约束；当前客户端战斗没有被服务端重演，不把这套单机存档结构称作防作弊竞技经济。'))
 eng+=section('S-03 代码与验证边界',table(['模块','职责'],[['site/index.html','主循环、实体、输入、角色、各面板、账号与同步编排'],['site/rules.js / docs/standard','概率模型、条件预测、固定步长换算与可追溯契约'],['site/save-store.js','本机有效副本、损坏检测及原记录保留'],['site/interface.js / workshop.js','确认对话框、公告、构筑规划与库存守恒'],['site/art.js / effects.js / feedback.*','共享矢量美术、技能图形与已结算回执的演出'],['site/trials.js','无永久奖励的训练模式和确定性波次布局'],['functions/api/[[path]].js','Cloudflare 账号、Cookie 会话、限流、条件存档及显式迁移'],['database / wrangler.jsonc','既有存储结构与环境绑定；数据库名不等于环境身份']]),table(['验证层','能证明什么','不能代替什么'],[['Node + 内存 SQLite 适配器','API 状态、校验、并发条件与身份逻辑','不是 workerd，也不证明线上 CPU 和 D1 行为'],['Wrangler 编译 / 本地 runtime','可构建与对应运行时可执行性','不是线上真实部署和绑定'],['浏览器 fixture 回归','实际渲染、输入、布局、状态转换','不是跨设备服务或物理手机长稳测试'],['隔离预览站','真实 Workers/D1、会话、跨上下文保存与冲突','不能代替真实旧用户数据迁移验收'],['生产只读检查','提交、版本、函数、绑定、匿名健康、公开资源字节','不应为了测试而写入真实玩家账号']]),para('完整审核按文件角色记录：现行程序和高风险路径深查；测试与配置执行对应门禁；历史 HTML、ZIP、旧 QA 和旧手册保留归档身份。第三方依赖使用锁文件和漏洞扫描，不声称逐行审完全部依赖源码。'))
 eng+=section('S-04 发布、回滚与复现',para('当前正式入口 https://petal-realms.pages.dev/ 。发布前先核对 PR 的当前 head、CI 和预览部署；完成隔离账号验收后才合并。部署成功还需检查新提交、uses_functions、数据库绑定、/api/health、匿名会话与页面资源的实际字节。'),table(['环境','PETAL_DB ID','用途'],[['生产','92c62437-5604-46c2-821c-8999cf739d90','既有玩家库，历史名称带 preview；不可因名称交换库'],['预览','9ec11aae-8c72-4e78-a32e-79b9525e7d1d','隔离验收账号与测试存档']]),para('本轮保持角色 version 5 和既有数据库结构，不重建、清空或批量迁移生产存档。页面代码回退不会回退数据库；出现问题优先保留数据与导出，再修复或回退页面。旧页面和新数据之间的兼容性必须单独判断。'),para('开发验证入口：npm ci；npm test；node scripts/build-rules.cjs --check；npm run build:worker；GitHub 完整浏览器工作流。真实站 smoke 使用 tests/browser_live.mjs，并比较手册、保存模块和页面资源；不创建生产云账号。'),para('文档复现：python3 scripts/build-release-handbook.py。需要 PyMuPDF、Playwright Chromium、Node、fc-match 及经哈希校验的 Noto CJK 衬线 / 无衬线字体。构建不缩小正文掩盖溢出；新增内容连续分页，历史 354 页的文本和绘制内容流必须保持。'),para('发布回执写明实际提交、部署和检查结果。手册中的版本声明描述软件目标，不预先替代真实发布回执。'))
 eng+=section('S-05 来源与一致性',para('本次运行时文件集指纹 SHA-256：','small'),para(bundle[:32]+'\n'+bundle[32:],'hash'),para('指纹由以下文件的 SHA-256 映射按路径排序后计算，不包含 PDF 自身或会变化的发布回执，避免自引用。文件和完整摘要存于 docs/manual/V5.23_MANUAL_MANIFEST.json。','small'),table(['来源文件','SHA-256（前 24 位）'],[[p,h[:24]] for p,h in source_hashes.items()]),para('历史正文来源：354 页 V5.19 手册页副本。原 Library 文档 SHA-256 为 d2a34c075c4c213c950953a2e1af067691d6afaf53ff1a1f2c2ef25a21ae3732。仓库页副本只用于可复现补编，不携带原整体文档的 Content Credentials；新组合文件不冒用旧文件的签署或生成凭据。','small'),para('官方 Florr 入口与社区研究属于参考，不构成本游戏公式的来源保证。尚未建立完整 Florr 战斗试玩会话，不声称服务器机制一致，不复制其代码、图片、声音或独特资产。','small'))
 eng+=section('S6-01 远征与成长',
  para('以有向边表示可走到的传送门。广度优先搜索按通行次数分层，第一次找到终点的路径具有最少门数。同长路径按地图定义顺序消歧。读取实际区域任务与掉落，不用危险等级推断物种掉率。'),
  para('任务经验为 60 + 35 × 区域掉落系数；需求为 35 + floor(18L + 0.9L²)。等级每次进阶扣掉该级需求，最多到 999。任务升 k 级回至多 30k 生命，同步增加双构筑槽位。已满级仍可领卡，但经验不再累加。存档提交包含领取标记、奖励、等级、生命与双构筑；失败全部不应用。'))
 eng+=section('S6-02 合成的有限库存上界',
  para('设 n 为合规材料数，c 为产物空位，K 为模式上限（1、5、无穷），p 为单次成功概率。n < 5、c = 0 或配方不可用时不尝试。'),
  table(['量','条件与公式'],[
   ['最多尝试 a','必成：min(K, floor(n/5), c)；随机：min(K, n−4)，可由每次损失一张的失败路径达到。'],
   ['最多产物 w','min(a,c,floor(n/5))；多余材料不会自动投入下一品质。'],
   ['最多消耗 s','min(n,4a+w)。失败最多消耗四张，成功多计一张。先排失败可避免提前填满产物仓。']]),
  para('三个最大数各自成立，未必由同一次结果达到。条件期望和风险可用有限库存状态递推：成功从 (n,w) 到 (n−5,w+1)，概率 p；失败到 (n−j,w)，概率 (1−p)/4。任一停止条件形成吸收态。批量图以 K≤5 给出产物分布。'),
  para('单次尝试的消耗均值为 5p+2.5(1−p)，独立、材料可无限补充且有产物空位时，至首次成功的平均耗材为 5+2.5(1−p)/p。后一式不是有限库存的完成预算，也不代表保底。数学推导与参数见仓库的 PROBABILITY_FOUNDATIONS.md 与版本对应的运行目录。'))
 eng+=section('S6-03 冲锋、损伤与构筑试验',
  para('冲锋开始前锁定单位方向，预警 0.95 秒、冲锋名义 0.52 秒、完成后暂停自主移动 0.55 秒。冻结速度系数时，名义距离等于速度 × 3 × 0.52 × 狂暴系数 × 霜冻系数。碰撞、状态变化和固定步进可改变位移，预警不是额外碰撞器。狙击和毒弹仍在发射前更新指向。'),
  para('实际扣血等于减伤后数值与受击前剩余生命的较小值。花瓣挡住的弹体、闪避或伤害宽限拦下的事件不生成伤害结算；致命毒素记录最后一次持续扣血并计入训练承伤。'),
  para('同场对照固定关卡、首波等级、品质、波次配置、种子和初始生命比例。两套构筑都有自己的最大生命。玩家操作不同会改变实际命中与随机流消耗，因此分数可用于复盘，不能据一次样本宣称构筑最优。'))
 eng+=section('S6-04 当前源文件与执行证据',
  para('RUNTIME_CATALOG.json 枚举 '+str(catalog['fileCount'])+' 个现行来源、'+str(len(catalog['namedFunctionAnchors']))+' 个具名声明，并包含品质、花瓣、怪物、区域、天赋、任务、槽位、伤害配置与训练边界。词法声明不是完整调用图。V5.21 的概率审计目录保持历史身份。'),
  para('复查命令：node scripts/build-runtime-catalog.cjs --check；npm test；node tests/browser_journey.mjs。完整源文件、生成器和历史版通过 Git 区分。实验性位置房间不提供共享战斗；真实手机手感与平衡仍须试玩。'))
 frontier=catalog['frontier']
 guide+=section('10 边境远征：开启、探索和撤退',
  para('打开边境页，先选黑潮独立演练。标准模式以 LV619 试装；黑潮的两场战斗、构筑、装备、击败和死亡不会改变主线。老角色需在同一页主动选用扩图和新经验，两项可分别验证。'),
  table(['区域','可重复战斗等级','守卫等级','放行条件'],
   [[z['name'],f"{z['range'][0]}–{z['range'][1]}",z['boss'],' 或 '.join((frontier['regions'].get(k) or zones[k])['name'] for k in z['requires'])]
    for z in frontier['regions'].values()]),
  para('黑潮守卫在生命达到 70% 时进入 1.8 秒换相预警，随后展开护罩。按住防御踏入两个圆形节点，打开 4 秒攻坚窗口。生命达到 35% 时有 2 秒换相预警。走出潮汐着色区域即可躲避锁定攻击。'),
  table(['新增花瓣','作用'],[[v['name'],v['desc']] for v in frontier['petals'].values()]),
  para('三类灾害有明确倒计时，其他奇遇可用守势参与。设置可切换经典或 2.5D；只改变画面投影。独一、永恒的直掉属于试算，主线仍最高直掉超凡。'))
 eng+=section('S7-01 地图、伤害与奖励边界',
  para('花园、沙漠扩至 9,600 × 7,200，海洋、丛林扩至 11,520 × 8,640，蚁穴、下水道、工厂和地狱扩至 8,400 × 6,200。每次装入邻近 3 × 3 个区块，每图缓存上限 18。经典营地、传送门和任务站点坐标保持原位。'),
  table(['样本','生命','接触 / 法术','护甲 / 法抗'],
   [[f"LV{d['level']} {d['kind']}",f"{d['stats']['hp']:,}",f"{d['stats']['contact']:,} / {d['stats']['arcane']:,}",
    f"{d['stats']['armor']} / {d['stats']['ward']}"] for d in frontier['samples']]),
  para('实际半径、锁定位置和命中数据使用世界坐标。黑潮守卫按 70% 和 35% 两个阈值换相。其他边境守卫沿用既有阈值。表为未减伤样本。'),
  para('战斗直掉的尾概率依等级、类别和特性而变；超过上限的尾概率强制为 0。试算的 R8/R9 不接进真实库存。客户端未拥有可由服务器复核的胜利凭证，高阶直掉保持关闭。'))
 eng+=section('S7-02 成长、存档与验收',
  table(['角色级','下一级经验','专精总点'],[[d['level'],d['need'],d['points']] for d in frontier['progression']]),
  para('需求是 ceil((55+18P+0.93P²) × (1+0.45u250,750+0.65u750,999))；u 是分段线性进度。用整数分数计算阈值。保留等级、按比例迁移一次；999 后荣誉不加战力。历史章节的 35 + floor(18P+0.9P²) 仍供未迁移角色使用。'),
  para('保存仍采用 v5 框架。追加可选 frontier-1：安全落点、专精、荣誉、事件槽和守卫冷却。服务器用原子比较和修订号阻止旧结构覆盖；本机写入先成功，才结算守卫和奇遇。未进行生产写入和自动回滚。'),
  para('把浏览器演练、SQLite 与 Worker 的集成结果、已验证的预览，以及实体移动设备验收分开记录。边境规则见 docs/standard/V5.23_FRONTIER.md。当前文件哈希见 V1.1_MANUAL_MANIFEST.json。'))
 chronicle=catalog['chronicle']
 guide+=section('11 回声纪事：主线与支线交错',
  para(f"任务 → 打开剧情任务簿。{len(chronicle['zones'])} 个区域，共 {chronicle['tasks']} 项：{chronicle['main']} 项主线和 {chronicle['side']} 项支线。每章六个命名站点。区域锁沿用边境既有条件，经典区域开篇可独立进行。"),
  table(['行动','如何完成'],[['实地交谈、调查或选择','接取并追踪。到金色信标时按 Y 或点击触屏按钮；观察怪物要求附近有存活目标。主线的撤护与固守必须到营地后选择。'],['相邻站点与驻守','踏入范围完成抵达。守势时留在金圈内并保持右键、Shift 或触屏防御。'],['采料与传令','拾取的是实际落地的花瓣。合成记录只在材料结算保存后写入；交标记能替代合成。传令必须经过对应传送门。'],['实地互认','调查、援护或邻区来信可替代对应主线步骤，不必重做。可同时接六项，世界只显示一条追踪。']]),
  para('完成后返回任务簿归档并领取经验。UTC 跨日时，已打开的任务簿会刷新支线额度和可领经验。日额度用尽或到 999 级仍可归档，花瓣奖励在远征日志领取。'),
  para('可使用新版 Cloudflare 邮箱角色同步，或在游客模式体验任务簿。备份、云端冲突和训练规则与“存档”章一致。'))
 expansion=catalog['expansion']
 guide+=section('12 岔路、生态事件与构筑挑战',
  para('花园营地的「花粉寻径」可以独立练习。保持守势点亮两盏信标或击败事件生物，完成后回营。练习结束恢复主线，实战可沿地图标记前往密蕊花丛。场地周边约为 Lv67–70，返营后可查看承伤、耐久、技能次数、确认拾取和实际奖励。'),
  para('已接取花园纪事线索的角色，可用任一条实战走法补齐实地证据。路线复盘可以下载为 JSON，内含观察与交战秒数、确认拾取、事件奖励及构建标识。'),
  para('信标点亮与回营会出现花瓣环，连锁伤害会形成短暂电弧。降低动效时保留信标状态、方向、对比色和电弧轮廓。'),
  para('沙漠营地可选择背风脊短线或沙幕峡谷实战。短线沿陶井的背风弯辨路，到脊线后回营。实战可守势点亮两个信标或清场。遇到沙幕过境时，避开两次横向风砂伤害带，沿带外或在风停时通行。'),
  para('海洋疏散与固守各能完成当地回音。到漂灯埠接应，或在蓝盐滩守势后回营。带信任务独立归档，实际从海洋东南门到丛林，并在树皮台确认接应。'),
  para('从「边境远征」打开扩区后，在本区地图选择路线。花园和沙漠各有主道、风险支路、守卫场与撤退点。进入标记内可点亮信标或迎战事件敌人，同一个八分钟结算槽只兑付一次。满仓时发放经验并保留原库存数量。'),
  para('无需开启扩区，八张经典地图均有 Lv100–199、Lv200–299、Lv300–399 三档高危区。在地图选择带等级的地点，先到撤退路标，再进标出的高危边界。低等级角色可以沿营地、任务站和旧门之间的通路避开高危区。退出边界后，该区居民的接触、弹体与毒素停止威胁角色。'),
  para('「概率与战术」显示地面掉落和直发机会。「单击预计扣血」涵盖物理接触、花瓣风暴和单枚散射。黑潮直发需留库存，间隔四分钟。莲镜抵挡一次法术后装填，法术场地冲击也可触发。'),
  para('其余六个经典区和三个边境区各有支路。地图从入口指到场地，中途标出撤退方向。实线或虚线边界与倒计时对应本区机制。海洋和下水道可走中央通道，工厂和云脊沿箭头识别推力方向，蚁穴、丛林和星蚀在指定节点保持守势，地狱和黑潮可退入圆形避险区。'),
  para('均衡画质在持续慢帧时逐级降低装饰、远处细节、阴影和画布像素密度。帧间隔稳定后逐级恢复。伤害、碰撞、支路预警和装备结算依照同一套模拟规则。'),
  table(['稀有及以上变体','用途与代价'],[[v['name'],v['detail']] for v in expansion['variants'].values()]),
  para('花径种子 1100，初始生命 78%，120 秒内用最多 4 次技能击败 8 个敌人。赤砂演练面对 Lv52 蝎王，冲锋前侧闪，再用外环接敌。侧撤记录取实际离带与碰撞结果。黑潮战报另列分波初末生命、可用花瓣与破罩窗口实扣。'))
 eng+=section('S8-01 剧情图、日经验与存档不变量',
  para('可执行内容表是 site/chronicle-content.js。稳定编号分为 m.区域.阶段 和 s.区域.站点.支线.段。必做依赖和可选互认边合在一起检查无环。每一步从可用目标中任选一个；既有证据可直接推进，但不会触发同一个任务两次领奖。'),
  para('N 是当前等级升一级的完整经验需求，B 是当天已经发放的支线经验。主线基数是 18 / 28 / 30 / 54 + 19T，T 为区域风险号。实际经验取基数、2,500 和 max(1, floor(0.12N)) 三者最小值。'),
  para('支线第 j 段基数为 8 + 4T + 6j。实发为基数、120、max(1, floor(N / 50)) 与 max(0, min(2000, floor(0.30N)) - B) 四者的最小值。N 为 0 时一律不发经验。B 按 UTC 日累计；时钟回拨不重置日额度。'),
  table(['测试输入 N','星蚀章尾上限','星蚀守望单项样本','支线当天总上限'],[[d['need'],d['main'],d['side'],min(2000,d['need']*30//100)] for d in chronicle['awardExamples']]),
  para('归档、XP 与角色升级在同一份持久化快照中提交。新版读旧 v5；旧端覆盖已经归档的新版章节、分支和已用日额度会被拒绝。独立训练不触及任务簿。'),
  para('V1.0.0：云角色依据 Worker 时间和本地单调计时计算日经验、边境事件与守卫冷却。备份导入和恢复先核对兼容性并保存，才更换当前角色；旧备份不可撤销已归档任务或推进过的边境计时。可在独立本机角色查看旧备份。'),
  para('导航保持最少传送门路线。固定地图拓扑下，每个出发点只做一次 BFS；界面按页渲染，世界循环不扫描 1,034 项目录。复现见 docs/standard/V5.24_CHRONICLE.md。'))
 guide+=section('13 '+RELEASE['title'],*[para(line) for line in RELEASE['highlights']],
  table(['东部远征','扩区尺寸','战斗等级'],[[v['name'],f"{v['geometry']['width']} × {v['geometry']['height']}",'–'.join(map(str,v['range']))] for v in expansion['auroraWings'].values()]),
  para('棱光环的内环半径为 48，外环半径为 168。法术在两秒预警结束时结算，敌人受交战区约束。持有同种花瓣多片时共鸣仍只触发一次。'))
 guide+=section('14 在花潮手记里辨路与听声',
  para('花园找蓝边碎瓷，海洋找附着藤壶的瓷片。极光花境看斜生的晶叶，镜潮礁域看珊瑚。地表装饰不改变通路或地图碰撞。棱光环只伤害交战区内距中心 48 至 168 的位置，两个边界均危险。'),
  para('在世界地图下翻看十三则沿途手记。打开图鉴里的花瓣标本册，可查外形、用途和掉落来源。设置中可切换地景、模型、魔法纹样和手记界面。需要少动效时，请选择装饰动画中的减少动画。关闭装饰也可辨认攻击预警。'),
  para('登录页可单独试听《翻开第一页》。游戏中打开音乐与环境声，拖动五个滑块调节音量。原有战斗音效单独开关。用全部静音可以暂时关闭所有声音，保留原来的分轨设置。五个滑块和手记偏好仅存放在本机。'),
  para('左手操作会把摇杆移到右边，攻击、防御与闪避移到左边。四个分卷提供行装、旅程、研究、系统快捷入口，窄屏可横滑标签。世界地图顶部可用区域按钮，也可以点下方网络图的地标。选点只标记路线。'),
  para('拖放后先核对目标槽位，选择确认才会装备。取消可保留原有花瓣。试装时同时比较基础伤害、花瓣耐久和破损后的装填时间。装填时间增加表示破损后要等更久。更换当前套的花瓣会让全套重装 2.5 秒。若新上限低于当前生命，请留意确认前的生命损失提示。'))
 landscapes=[line.strip('| ').split(' | ') for line in (ROOT/'docs/RELEASE_V1.5.0.md').read_text().splitlines() if line.startswith('| ')][2:]
 assert len(landscapes)==13 and all(len(row)==3 for row in landscapes)
 guide+=section('15 十三处地景与声音索引',
  para('不看地名时，先找一件能指路的物件，再听织体和节奏的变化。两处东部扩区仍属于各自的主地图。'),
  table(['地区','辨认地标','声音线索'],landscapes),
  para('听不见声音时以界面倒数和地面斜纹为准。打开世界地图翻阅手记不会自动追踪或传送。想要设定路线，请直接点地图图标或区域按钮。'),
  para('半途选中目的地时，导航会从当前位置接到可达的前方地标。若无法直接接入，移近沿途标记，或在地图选择「从路线起点重走」。海洋西门须连续留驻 0.9 秒；离圈会清零，重选目标不会清空计时。归途试炼抵达花园后另需在接应点确认，主线不需要。'))
 guide+=section('16 潮路手帖与北潮路签',
  para('从世界地图、远征日志、暂停或 L 打开旅途手帖。它集中显示当前追踪、收集进度、纪事与本次潮痕回执。进入手帖不改变任务条件。'),
  para('在海洋漂灯埠选择「沿浅潮巡看」或「临西门守望」。走进浅潮带的方形标记即可观察；守望须在西门外缘持续守势 2 秒。松开最后一个防御、离圈、暂停或切出游戏后重计；另一个防御输入仍按住时不清零。回到花园后主动走或闪避才确认，被怪推开不算。'),
  para('路签限时 10 分钟，暂停停表。凋零、缺拓印、走其他门、超时和主动结束各自留回执。实际拾取和承伤按当前会话记录。路签没有永久奖品，不增加任务经验、不写进存档，练习独立暂停主线。'))
 guide_doc=render(guide,'G');eng_doc=render(eng,'S')
 cover='<h1>'+tx('Petal Realms 现行手册')+'</h1>'+para('V'+VERSION+' / S4 + S5 + S6 + S7 + S8 / '+DATE,'notice')+para('本卷保留历史 354 页，并增加现行玩家操作和工程补编。先阅读文末的中文玩家手册，再按需要查阅历史数学推导和当前工程规则。旧封面的“候选”“阻断”和生产版本是当时记录，不代表今天的上线状态。')+table(['内容','本文件物理页码'],[['当前版本与阅读说明','1'],['历史规则正文，原编号保留','2-355'],['现行玩家手册','356-'+str(355+len(guide_doc))],['S4–S8 机制与工程补编',str(356+len(guide_doc))+'-'+str(355+len(guide_doc)+len(eng_doc))]])+para('当前补充重点：存档损坏停止静默重建、有效副本与备份恢复；单合 / 批量 / 此组全合；保存后短演出；风暴眩晕中断冲锋；版本与存档时间一致；远征导航、任务事务、锁向冲锋和对照试装；回声纪事任务网、经验额度与云存档保护。')+para('软件入口：https://petal-realms.pages.dev/ 。源代码：https://github.com/liuzhide666/Petal-Realms 。帮助面板提供玩家版与完整手册下载。实际发布以 GitHub、Cloudflare 部署和健康接口的相互核对为准。')+para('运行时文件集指纹：','small')+para(bundle[:32]+'\n'+bundle[32:],'hash')+para('历史 354 页不重新冒充当前源码的逐行计数。当前机制目录有 '+str(len(catalog['mechanismContracts']['records']))+' 个稳定标识；已实现、设计提案和待验证内容的身份按目录及补编说明区分。物理手机长时间运行、全面多人战斗和后期经济平衡不在此文档中虚报为完成。','small')
 cover_doc=render(cover,'CURRENT');assert len(cover_doc)==1
 full=fitz.open();full.insert_pdf(cover_doc);full.insert_pdf(old);full.insert_pdf(guide_doc);full.insert_pdf(eng_doc)
 full.set_toc([[1,'当前版本说明',1],[1,'历史正文（354 页）',2],[1,'现行玩家手册',356],[1,'S4–S8 现行机制与工程补编',356+len(guide_doc)]])
 fullpath=out/'Petal_Realms_Handbook.pdf';guidepath=out/'Petal_Realms_Player_Guide.pdf';write(full,fullpath,'Petal Realms V'+VERSION+' - Historical foundations and current rules');write(guide_doc,guidepath,'Petal Realms V'+VERSION+' - Player Guide')
 check=fitz.open(fullpath);assert len(check)==355+len(guide_doc)+len(eng_doc)
 for i,p in enumerate(old):
  q=check[i+1];assert p.rect==q.rect and p.get_text()==q.get_text(),f'historical text page {i+1}'
  assert b''.join(old.xref_stream(x) for x in p.get_contents())==b''.join(check.xref_stream(x) for x in q.get_contents()),f'historical drawing stream page {i+1}'
 for doc in [check,fitz.open(guidepath)]:
  assert doc.embfile_count()==0
  for i,p in enumerate(doc):
   if doc is check and 1<=i<=354:continue
   text=p.get_text();assert len(text.strip())>50 and '\ufffd' not in text
   assert not any(0xF600<=ord(c)<=0xF8FF for c in text),'private-use digit mapping in new pages'
   for block in p.get_text('blocks'):
    assert block[0]>=35 and block[2]<=560 and block[1]>=20 and block[3]<=825,(i,block[:4])
 manifest={'version':VERSION,'date':DATE,'historicalPages':354,'guidePages':len(guide_doc),'engineeringPages':len(eng_doc),'completePages':len(check),'retainedHistoricalTextAndDrawingStreams':True,'baselineSha256':EXPECTED_BASE,'catalogSha256':sha(catalog_path.read_bytes()),'runtimeBundleSha256':bundle,'runtimeFiles':source_hashes,'fonts':{n:{'file':p.name,'sha256':sha(p.read_bytes()),'index':2 if p.suffix=='.ttc' else 0} for n,p in fontpaths.items()},'latinFontSha256':sha(latin.read_bytes()),'pdfs':{p.name:{'bytes':p.stat().st_size,'sha256':sha(p.read_bytes())} for p in [fullpath,guidepath]}}
 manifest_dir=ROOT/'docs/manual' if out==ROOT/'site' else out
 manifest_dir.mkdir(parents=True,exist_ok=True);(manifest_dir/('V'+'.'.join(VERSION.split('.')[:2])+'_MANUAL_MANIFEST.json')).write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n');print(json.dumps({k:manifest[k] for k in ['version','guidePages','engineeringPages','completePages','runtimeBundleSha256','pdfs']},ensure_ascii=False))
if __name__=='__main__':main()
