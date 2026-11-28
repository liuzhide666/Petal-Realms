/* Export the playable graph for narrative review; no duplicate source of task rules. */
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx=vm.createContext({});
for(const f of ['chronicle-content','chronicle'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../site',f+'.js'),'utf8'),ctx);
const runtime=require('../docs/manual/RUNTIME_CATALOG.json'),C=ctx.PetalChronicle,arcs=ctx.PetalChronicleContent.arcs,{list,regions}=C.catalog();
const actor=id=>runtime.definitions.mobs[id]?.name||runtime.frontier.monsters[id]?.name||id;
const row=items=>items.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',');
const header=row(['编号','区域','风险标号','分类','线索标题','情节','前置编号','可互认任务','步骤（任选其一）','配置经验（实发还受上限）']);
const data=list.map(q=>row([q.id,regions[q.region].name,regions[q.region].tier,q.kind==='story'?'主线':arcs[q.arc][0],q.title,q.text,
 q.requires.join(' | '),q.stages.flat().filter(o=>o.type==='credit').map(o=>o.task).join(' | '),
 q.stages.map((opts,i)=>(i+1)+'. '+opts.map(o=>C.label(o)
  .replace('目标物种',o.actor?actor(o.actor):'目标物种').replace('指定目标',o.actor?actor(o.actor):'指定目标')+
  (o.when?'〔'+C.signals[o.when]+'〕':'')).join('；或 ')).join(' → '),q.baseXP]));
if(!process.argv[2])throw Error('Usage: node scripts/export-chronicle.cjs <output.csv>');
fs.writeFileSync(process.argv[2],'\uFEFF'+[header,...data].join('\r\n')+'\r\n');
console.log('Exported '+list.length+' verified quest IDs');
