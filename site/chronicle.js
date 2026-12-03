/* Chronicle rules and compiled task graph. No DOM, RNG or storage side effects. */
(() => {
 'use strict';
 const source=globalThis.PetalChronicleContent;
 const FORMAT=1, LIMIT=6, SIDE_CAP=2000, DAY_MS=86400000;
 const offsets=[[0,0],[290,-280],[630,-245],[880,75],[590,385],[220,380]];
 const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const signals=Object.freeze({listen:'交谈',study:'读标记',trace:'核对地形',aid:'接应',seal:'检查封条',sample:'交观测样本',
  pack:'登记材料',route:'核对通行信号',reply:'交回信',report:'交实地记录',shelter:'疏散',stand:'固守',finish:'回复主线'});
 const verbs=Object.freeze({
  signal:'叙事交互',scan:'观察物种',visit:'抵达地点',hold:'区域守势',kill:'击败目标',gather:'拾取材料',forge:'合成结算',
  travel:'跨区传送',choose:'剧情选择',guardian:'击败守卫',credit:'互认记录'
 });
 let index;
 function immutable(value){
  if(object(value)||Array.isArray(value)){Object.values(value).forEach(immutable);Object.freeze(value)}
  return value;
 }
 function compile(){
  const regions={},list=[],byId=new Map(),replies={};
  const add=(q)=>{
   if(byId.has(q.id))throw Error('Duplicated task '+q.id);
   immutable(q);list.push(q);byId.set(q.id,q);
  };
  Object.entries(source.regions).forEach(([region,row])=>{
   const [name,character,neighbor,tier,hook,shelter,stand,sites]=row;
   regions[region]=immutable({id:region,name,character,neighbor,tier,hook,shelter,stand,sites:sites.map(([label,detail,actor],i)=>
    ({id:String.fromCharCode(97+i),label,detail,actor,offset:offsets[i].slice()}))});
  });
  const m=(zone,part)=>'m.'+zone+'.'+part;
  const sid=(zone,site,arc,n)=>'s.'+zone+'.'+site+'.'+arc+'.'+n;
  const o=(type,zone,data={})=>({type,zone,count:1,...data});
  const sig=(zone,site,action,when)=>o('signal',zone,{site,action,...(when?{when}:{})});
  const hold=(zone,site,count,when)=>o('hold',zone,{site,count,...(when?{when}:{})});
  const visit=(zone,site)=>o('visit',zone,{site});
  const credit=(task)=>({type:'credit',task,count:1});
  for(const z of Object.values(regions)){
   const zone=z.id,n=z.neighbor,title=(s)=>z.name+' · '+s,pilot=source.pilotChapters[zone];
   const main=(part,name,text,prerequisite,stages,xp)=>add({id:m(zone,part),kind:'story',region:zone,site:'a',
    arc:part,title:title(pilot?.[part][0]||name),text:pilot?.[part][1]||text,requires:prerequisite?[m(zone,prerequisite)]:[],stages,baseXP:xp+z.tier*19});
   main('arrival','访信人',z.hook+'到营地和'+z.character+'谈一谈。',null,[[sig(zone,'a','listen')]],18);
   main('clue','寻找确证',z.character+'要用另一条实地证据核对传闻。可以观察物种、去第三站读标记，或交已有查勘记录。','arrival',
    [[o('scan',zone,{actor:z.sites[1].actor}),sig(zone,'c','trace'),credit(sid(zone,'b','survey',2))]],28);
   main('decision','留守或撤护','你和'+z.character+'核对风险。可以保住观察线，或先撤护队员。选择只改变这一章的收束路径，不关闭其他支线。','clue',
    [[o('choose',zone,{site:'a',choice:'shelter'}),o('choose',zone,{site:'a',choice:'stand'})]],30);
   main('reply','写下回音','把决定变成行动，再把报告送回营地。外地的入营记录也可作为联络回执。','decision',
    [[sig(zone,'a','aid','shelter'),hold(zone,'d',4,'stand'),credit(sid(zone,'a','relief',3)),credit(sid(zone,'d','watch',3))],
     [sig(zone,'a','finish'),credit(m(n,'arrival'))]],54);
   replies[zone]={shelter:pilot?.shelter||z.shelter,stand:pilot?.stand||z.stand};
   for(let i=0;i<z.sites.length;i++){
    const b=z.sites[i],next=z.sites[(i+1)%z.sites.length],far=z.sites[(i+3)%z.sites.length],site=b.id;
    const stage=(arc,n,label,text,objectives)=>add({id:sid(zone,site,arc,n),kind:'side',region:zone,site,arc,
     title:title(b.label+' · '+source.arcs[arc][0]+'：'+label),text:b.detail+text,
     requires:n>1?[sid(zone,site,arc,n-1)]:[],stages:objectives,baseXP:8+4*z.tier+n*6});
    stage('survey',1,'读路标','先在现场确认物证。纸上的站点名可用于追踪。',[[sig(zone,site,'study')]]);
    stage('survey',2,'核对证人','调查该物种并与旁站对照。若没遇到目标，仍可在此复核地形。',[[o('scan',zone,{actor:b.actor}),sig(zone,site,'trace')]]);
    stage('survey',3,'绘成两点图','抵达相邻站，再回来交记录。调查本身就能为主线提供证据。',[[visit(zone,next.id)],[sig(zone,site,'report')]]);
    stage('relief',1,'问候在外队员','营地需要确定这一站是否还有人可以联络。',[[sig(zone,site,'aid')]]);
    stage('relief',2,'照看安全线','在标记范围内保持守势。已有本站查勘也能指出安全路线。',[[hold(zone,site,3+i%3),credit(sid(zone,site,'survey',2))]]);
    stage('relief',3,'报告归队','去另一站看回路，再报告归队。主线可引用这份援护回执。',[[visit(zone,far.id)],[sig(zone,site,'reply')]]);
    stage('watch',1,'识别威胁','对付本区域的指定怪物，或只守住现场，不必为报告追遍地图。',[[o('kill',zone,{actor:b.actor,count:2+i%3}),hold(zone,site,4+i%2)]]);
    stage('watch',2,'校验回撤通路','离开本站确认近邻安全，然后返回检查封条。',[[visit(zone,next.id)],[sig(zone,site,'seal')]]);
    stage('watch',3,'交出警讯','确需出战可击败这一区域的守卫；也可借援护记录或在本站持续驻守。',[[o('guardian',zone),hold(zone,site,6),credit(sid(zone,site,'relief',3))]]);
    stage('atelier',1,'收看落地材料','到本站领样册，再收三片自然掉落；库存不扣材料。',[[visit(zone,site)],[o('gather',zone,{count:3}),sig(zone,site,'sample')]]);
    stage('atelier',2,'复核工序','一次真实合成结算即可记录工序，不要求合成成功。还可在邻站做实地比对。',[[o('forge',zone),sig(zone,next.id,'trace')]]);
    stage('atelier',3,'递交材料条目','把登记的类型留给本站，不轮换高品质奖励。',[[sig(zone,site,'pack')]]);
    stage('relay',1,'辨认通行信号','两处标记分别说明出门方向和安全落点。',[[sig(zone,site,'route')],[visit(zone,next.id)]]);
    stage('relay',2,'带信过门','实际从本区域的传送门去'+regions[n].name+'，再核对对方信站。',[[o('travel',n,{from:zone})],[sig(n,site,'route')]]);
    stage('relay',3,'带回回信','回到原纸签处结算；沿远方联络员留下的背风标记避开战斗亦可。',[[visit(zone,site)],[sig(zone,site,'reply')]]);
   }
  }
  const byRegion={};
  for(const id of Object.keys(regions))byRegion[id]=Object.freeze(list.filter(q=>q.region===id));
  return Object.freeze({list:Object.freeze(list),regions:Object.freeze(regions),replies:immutable(replies),
   byRegion:Object.freeze(byRegion),get:id=>byId.get(id)});
 }
 function catalog(){return index||(index=compile())}
 const fresh=()=>({format:FORMAT,done:[],active:{},branches:{},pin:null,budget:{day:0,xp:0}});
 const copy=(s)=>({format:FORMAT,done:[...s.done],active:Object.fromEntries(Object.entries(s.active).map(([id,r])=>
  [id,{step:r.step,counts:[...r.counts],intent:r.intent}])),branches:{...s.branches},pin:s.pin,budget:{...s.budget}});
 function completed(s,id){
  let a=0,b=s.done.length;
  while(a<b){const i=(a+b)>>1;if(s.done[i]<id)a=i+1;else b=i}
  return s.done[a]===id;
 }
 function canAccept(s,id,access){
  const q=catalog().get(id);
  return Boolean(q&&!completed(s,id)&&!Object.hasOwn(s.active,id)&&access(q.region)&&q.requires.every(x=>completed(s,x)));
 }
 function eligibility(s,q,option){
  return !option.when||s.branches[q.region]===option.when;
 }
 function currentOptions(s,id){
  const q=catalog().get(id),r=s.active[id],set=q?.stages[r?.step];
  if(!set)return [];
  return set.map((o,i)=>({o,progress:r.counts[i]})).filter(x=>eligibility(s,q,x.o));
 }
 function advance(s,q,r){
  r.step++;r.counts=(q.stages[r.step]||[]).map(()=>0);
  while(q.stages[r.step]?.some(o=>o.type==='credit'&&eligibility(s,q,o)&&completed(s,o.task))){
   r.step++;r.counts=(q.stages[r.step]||[]).map(()=>0);
  }
 }
 function refresh(s){
  for(const [id,r]of Object.entries(s.active)){
   const q=catalog().get(id);
   if(q.stages[r.step]?.some(o=>o.type==='credit'&&eligibility(s,q,o)&&completed(s,o.task)))advance(s,q,r);
  }
 }
 function accept(s,id,access){
  if(Object.keys(s.active).length>=LIMIT||!canAccept(s,id,access))return false;
  const q=catalog().get(id);
  s.active[id]={step:0,counts:q.stages[0].map(()=>0),intent:null};
  if(!s.pin)s.pin=id;
  refresh(s);
  return true;
 }
 function focus(s,id){if(id!==null&&!Object.hasOwn(s.active,id))return false;s.pin=id;return true}
 function cancel(s,id){
  if(!Object.hasOwn(s.active,id))return false;
  delete s.active[id];if(s.pin===id)s.pin=null;
  return true;
 }
 function matches(o,e){
  return o.type===e.type&&o.type!=='credit'&&['zone','site','action','actor','from','choice'].every(k=>
   o[k]===undefined||o[k]===e[k]);
 }
 function apply(s,e){
  const ids=[];
  if(!Object.hasOwn(verbs,e?.type)||e.type==='credit')return ids;
  for(const [id,r]of Object.entries(s.active)){
   if(e.target&&e.target!==id)continue;
   const q=catalog().get(id),step=q.stages[r.step];
   if(!step)continue;
   const i=step.findIndex(o=>eligibility(s,q,o)&&matches(o,e));
   if(i<0)continue;
   const add=e.amount===undefined?1:e.amount;
   if(!int(add,1,10000))continue;
   r.counts[i]+=add;ids.push(id);
   if(r.counts[i]>=step[i].count){
    if(e.type==='choose')r.intent=step[i].choice;
    advance(s,q,r);
   }
  }
  return ids;
 }
 function dailyXPBudget(budget,need,day){
  day=Math.max(budget.day,day);const spent=day===budget.day?budget.xp:0;
  const limit=Math.min(SIDE_CAP,Math.max(0,Math.floor(need*30/100)));
  return {day,spent,limit,remain:Math.max(0,limit-spent)};
 }
 function levelXPMaximum(q,need){
  if(need<=0)return 0;
  return q.kind==='story'?Math.min(2500,Math.max(1,Math.floor(need*12/100))):
   Math.min(120,Math.max(1,Math.floor(need/50)));
 }
 function previewXP(q,budget,need,currentDay){
  const {day,spent,remain}=dailyXPBudget(budget,need,currentDay);
  if(need<=0)return {gain:0,day,spent};
  const levelLimit=levelXPMaximum(q,need);
  if(q.kind==='story')return {gain:Math.min(q.baseXP,levelLimit),day,spent};
  const gain=Math.min(q.baseXP,levelLimit,remain);
  return {gain,day,spent:spent+gain};
 }
 function claim(s,id,need,day){
  const q=catalog().get(id),r=s.active[id];
  if(!q||!r||r.step!==q.stages.length||completed(s,id))return null;
  if(q.kind==='story'&&q.arc==='decision'&&!['shelter','stand'].includes(r.intent))return null;
  const next=copy(s),a=previewXP(q,s.budget,need,day);
  next.done.push(id);next.done.sort();cancel(next,id);
  if(q.kind==='story'&&q.arc==='decision')next.branches[q.region]=r.intent;
  next.budget={day:a.day,xp:a.spent};refresh(next);
  return {state:next,gain:a.gain};
 }
 function valid(s,dayCeil=1000000){
  if(!object(s)||s.format!==FORMAT||Object.keys(s).length!==6||!Array.isArray(s.done)||!object(s.active)||!object(s.branches)||
   !object(s.budget)||Object.keys(s.budget).length!==2||!int(s.budget.day,0,dayCeil)||!int(s.budget.xp,0,SIDE_CAP)||
   s.done.length>catalog().list.length||Object.keys(s.active).length>LIMIT)return false;
  const inDone=new Set(s.done);
  if(inDone.size!==s.done.length)return false;
  for(const [i,id]of s.done.entries()){
   const q=catalog().get(id);
   if(!q||(i&&s.done[i-1]>=id)||!q.requires.every(x=>inDone.has(x)))return false;
   if(q.kind==='story'&&q.arc==='decision'&&!['shelter','stand'].includes(s.branches[q.region]))return false;
  }
  for(const [zone,value]of Object.entries(s.branches)){
   if(!inDone.has('m.'+zone+'.decision')||!['shelter','stand'].includes(value))return false;
  }
  for(const [id,r]of Object.entries(s.active)){
   const q=catalog().get(id);
   if(!q||inDone.has(id)||!q.requires.every(x=>inDone.has(x))||!object(r)||Object.keys(r).length!==3||
    !int(r.step,0,q.stages.length)||!Array.isArray(r.counts))return false;
   const set=q.stages[r.step]||[];
   if(set.length!==r.counts.length||r.counts.some((n,i)=>!int(n,0,set[i].count-1)||(n!==0&&!eligibility(s,q,set[i]))))return false;
   const choice=q.kind==='story'&&q.arc==='decision'&&r.step===q.stages.length;
   if(choice?!['shelter','stand'].includes(r.intent):r.intent!==null)return false;
  }
  return s.pin===null||typeof s.pin==='string'&&Object.hasOwn(s.active,s.pin);
 }
 function preserves(before,after){
  if(before===undefined||before===null)return true;
  if(!after||before.format!==after.format||before.budget.day>after.budget.day||
   before.budget.day===after.budget.day&&before.budget.xp>after.budget.xp)return false;
  return before.done.every(id=>completed(after,id))&&Object.entries(before.branches).every(([k,v])=>after.branches[k]===v);
 }
 const day=(now)=>Math.floor(now/DAY_MS);
 function label(o){
  const loc=catalog().regions[o.zone],site=loc?.sites.find(b=>b.id===o.site)?.label;
  const place=site?loc.name+'·'+site:loc?.name;
  if(o.type==='credit')return '互认《'+catalog().get(o.task).title+'》';
  if(o.type==='choose')return '在'+place+'选择'+signals[o.choice];
  if(o.type==='signal')return '到'+place+' · '+signals[o.action];
  if(o.type==='hold')return '在'+place+'累计守势 '+o.count+' 秒';
  if(o.type==='travel')return '从'+catalog().regions[o.from].name+'经传送门到'+place;
  if(o.type==='visit')return '抵达'+place;
  if(o.type==='guardian')return '击败'+place+'守卫';
  if(o.type==='scan')return '在'+place+'观察目标物种';
  if(o.type==='kill')return '在'+place+'击败指定目标 '+o.count+' 只';
  if(o.type==='gather')return '在'+place+'拾取 '+o.count+' 片野外花瓣';
  return '在'+place+'完成一次合成结算（成功或失败均计）';
 }
 globalThis.PetalChronicle=Object.freeze({FORMAT,LIMIT,verbs,signals,catalog,fresh,copy,completed,canAccept,
  accept,focus,cancel,apply,refresh,currentOptions,claim,previewXP,levelXPMaximum,dailyXPBudget,day,valid,preserves,label});
})();
