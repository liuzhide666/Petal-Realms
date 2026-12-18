/* Original Tide Workshop training. All resources are session-only; no save/economy hooks. */
(()=>{'use strict';
const tools=Object.freeze({
 rope:Object.freeze({name:'救援绳',fiber:3,reeds:1,delay:0}),
 raft:Object.freeze({name:'双锚浮筏',fiber:1,reeds:3,delay:1.25})
});
const pinsFixed=['west','east'];
function makePins(){return {stock:2,pins:{west:null,east:null},events:[]};}
function placePin(k,s,t){
 if(!k||!pinsFixed.includes(s)||k.stock<1||k.pins[s]!==null||(s==='east'&&k.pins.west===null))return false;
 k.stock--;k.pins[s]=t;k.events.push(Object.freeze({id:'pin',side:s,t,stock:k.stock}));return true;
}
function anchorQuote(run,p){
 if(!run.pins||run.side!==-1||run.availableLane===null||!near(p,ring(run,'first',run.availableLane),51)||p.x>run.cx-43-Math.max(1,Number(p.r)||0))return null;
 const pins=run.pins.pins;
 const which=pins.east!==null?'east':pins.west!==null?'west':null;
 return which?{which,text:which==='east'?'在西岸收东锚 · 立刻闭桥':'收西锚 · 归还锚钉并复位水路'}:null;
}
function recoverAnchor(run,p,t){
 const a=anchorQuote(run,p);if(!a)return false;
 const k=run.pins,which=a.which;k.pins[which]=null;k.stock++;
 k.events.push(Object.freeze({id:'unpin',side:which,t:Math.round(t*60),stock:k.stock}));
 run.sample=null;run.readyAt=null;run.lane=null;
 if(which==='east'){run.phase='first';run.feedback='东锚已实收，桥现在关闭。可重新展开，也可收西锚。';}
 else{run.divertedTo=null;run.availableLane=null;run.phase='divert';run.feedback='西锚已实收，两槽复位，可选择相反方向。';}
 return true;
}
function pinReceipt(run){
 if(!run.pins)return null;const k=run.pins;
 return Object.freeze({stock:k.stock,west:k.pins.west,east:k.pins.east,events:Object.freeze(k.events.slice())});
}
const labels={build:'制作已选工具',divert:'改水道',first:'固定西岸锚',second:'锁定东岸锚',sample:'核查潮位标本',repair:'补好工具，走较宽返程',return:'在岸灯归还'};
function create(tool,cx,cy,options={}){
 const k=Object.hasOwn(tools,tool)?tool:'rope';
 return {tool:k,cx,cy,...(options.anchors?{pins:makePins()}:{}),stock:{fiber:options.alternate?7:3,reeds:options.substitute?0:3},...(options.substitute?{substitute:{rare:1,acquired:null}}:{}),...(options.repair?{repair:{kit:1,integrity:'whole',choice:null}}:{}),...(options.alternate?{split:{rate:Math.max(0,Math.min(1,Number(options.rate)||0)),attempt:null,braided:0,usedBraided:false}}:{}),steps:[],phase:'build',availableLane:null,divertedTo:null,lane:null,sample:null,side:-1,readyAt:null,feedback:''};
}
const near=(a,b,r=66)=>Math.hypot(a.x-b.x,a.y-b.y)<r;
function ring(run,key,lane=run.lane){
 const {cx,cy}=run;
 return {x:cx+(run.anchorLayout?.[key]??{build:-340,divert:-235,first:-110,second:116,sample:315,repair:315,harvest:-465,return:-340}[key]),y:cy+(key==='harvest'?-118:lane??0)};
}
function can(run,p,time){
 const key=run.phase;
 if(key==='done'||key==='settle')return null;
 if(key==='build'&&run.substitute&&!run.substitute.acquired){
  const amount=tools[run.tool].reeds;
  return near(p,ring(run,'harvest',0),50)?{key:'harvest',text:'采回普通芦苇 × '+amount}:null;
 }
 if(key==='divert'){
  for(const lane of [-130,130])if(near(p,ring(run,key,lane),52))return {key,lane,text:lane<0?'引水入北槽，走南线':'引水入南槽，走北线'};
  return null;
 }
 if(key==='first'){
  const lane=run.availableLane;
  if(near(p,ring(run,key,lane),54))return {key,lane,text:((run.anchorLayout&&run.tool==='raft')?'从西岸浅滩坡放出短命浮筏':(run.anchorLayout&&run.tool==='rope')?'把牵引绳扣在西侧岸柱':labels[key])+(lane<0?' · 北线':' · 南线')};
  return null;
 }
 if(key==='second'&&run.side!==1)return null;
 if((key==='sample'||key==='repair')&&run.side!==1)return null;
 if(key==='return'&&run.side!==-1)return null;
 const point=ring(run,key,key==='build'||key==='return'?0:run.lane);
 return near(p,point)?{key,text:key==='second'&&run.anchorLayout?(run.tool==='raft'?'锁住东侧靠坡浮筏锚':'扣紧东侧牵引柱'):labels[key]}:null;
}
function splitQuote(run,p){
 if(!run.split||!near(p,ring(run,'build',0),66)||run.phase!=='build')return null;
 const tool=tools[run.tool],braid=run.split.braided>0,costFiber=braid?0:tool.fiber;
 return {canRefine:!run.split.attempt&&run.stock.fiber>=5&&run.split.rate>0,
  canAssemble:run.stock.fiber>=costFiber&&run.stock.reeds>=tool.reeds,actualRate:run.split.rate,
  fiberCost:costFiber,reedsCost:tool.reeds,braidCost:braid?1:0,improvement:run.tool==='raft'?'沉定从1.25秒降至0.85秒':'通道半宽从58放宽到70'};
}
function refine(run,p,time,random){
 const q=splitQuote(run,p);
 if(!q?.canRefine||typeof random!=='function')return false;
 const success=random()<q.actualRate,spent=success?5:1+Math.min(3,Math.max(0,Math.floor(random()*4)));
 run.stock.fiber-=spent;run.split.braided=success?1:0;
 run.split.attempt={tick:Math.round(time*60),success,spent};
 run.feedback=success?'升阶成功，制成强化编芯；现在可将它用于组装。':'未制成编芯，实扣 '+spent+' 份纤维；仍可以使用剩余材料组装。';
 return true;
}
function borrowQuote(run,p){
 if(!run.substitute||run.phase!=='build'||run.substitute.acquired||run.substitute.rare!==1||!near(p,ring(run,'build',0),66))return null;
 const reeds=tools[run.tool].reeds;
 return {rare:1,reeds,deltaRare:-1,deltaReeds:reeds};
}
function substitute(run,p,time){
 const quote=borrowQuote(run,p);
 if(!quote)return false;
 run.substitute.rare-=quote.rare;
 run.stock.reeds+=quote.reeds;
 run.substitute.acquired=Object.freeze({method:'rare',rareUsed:quote.rare,reeds:quote.reeds,tick:Math.round(time*60)});
 run.feedback='已抵扣 1 份稀有水苇，取得 '+quote.reeds+' 份配方芦苇。';
 return true;
}
function repairQuote(run,p){
 if(!run.repair||run.phase!=='repair'||run.side!==1||!near(p,ring(run,'repair'),66)||run.repair.kit!==1)return null;
 return {patchedHalf:wholeHalf(run),salvageHalf:wornHalf(run),salvageFiber:1,salvageReed:1};
}
function service(run,p,time,mode){
 const quote=repairQuote(run,p);
 if(!quote||!['repair','salvage'].includes(mode))return false;
 run.repair.kit=0;run.repair.choice=mode;run.repair.integrity=mode==='repair'?'whole':'worn';
 if(mode==='salvage'){run.stock.fiber+=quote.salvageFiber;run.stock.reeds+=quote.salvageReed;}
 run.phase='return';
 run.feedback=mode==='repair'?'已经补好，返程恢复原通道。':'已拆回一纤维、一芦苇。工具未补，返程请贴中线。';
 run.steps.push({key:mode,tick:Math.round(time*60),side:run.side,lane:run.lane,half:half(run)});
 return true;
}
function act(run,p,time){
 const a=can(run,p,time);
 if(!a)return false;
 if(a.key==='harvest'){
  const reeds=tools[run.tool].reeds;
  if(run.substitute.acquired)return false;
  run.stock.reeds+=reeds;run.substitute.acquired=Object.freeze({method:'field',rareUsed:0,reeds,tick:Math.round(time*60)});
  run.feedback='采回 '+reeds+' 份普通芦苇，保留稀有水苇。返回西岸工坊组装。';
 }else if(a.key==='build'){
  const k=tools[run.tool];
  const q=splitQuote(run,p),take=q?.fiberCost??k.fiber;
  if(run.stock.fiber<take||run.stock.reeds<k.reeds)return false;
  if(q?.braidCost){run.split.braided-=q.braidCost;run.split.usedBraided=true;}
  run.stock.fiber-=take;run.stock.reeds-=k.reeds;run.phase='divert';
  run.feedback=k.name+'制成。先在西岸选一条引水道。';
 }else if(a.key==='divert'){
  run.divertedTo=a.lane;
  run.availableLane=-a.lane;run.phase='first';
  run.feedback=a.lane<0?'北槽引流，南岸锚可用。':'南槽引流，北岸锚可用。';
 }else if(a.key==='first'){
  if(run.pins&&run.pins.pins.west===null&&!placePin(run.pins,'west',Math.round(time*60)))return false;
  run.lane=a.lane;run.readyAt=time+settleDelay(run);
  run.phase=(tools[run.tool].delay>0)?'settle':'second';
  run.feedback=run.tool==='raft'?'浮筏沉定后开放试渡，须到东岸真实锁住第二锚。':'绳索展开。沿选定通道去锁东岸锚。';
 }else if(a.key==='second'){
  if(run.pins&&!placePin(run.pins,'east',Math.round(time*60)))return false;
  run.phase='sample';run.feedback='双锚已锁。去核查东岸标本。';
 }else if(a.key==='sample'){
  run.phase=run.repair?'repair':'return';
  run.sample=run.tool==='raft'?'原湿水样':'干岸潮痕';
  run.feedback='已查实'+run.sample+(run.repair?'。先决定修补或拆料，再回西岸灯。':'。沿同一通道回到西岸灯。');
 }else if(a.key==='repair'){return service(run,p,time,'repair');
 }else if(a.key==='return'){
  if(run.pins&&run.pins.stock!==2){
   const k=run.pins;
   for(const s of ['east','west'])if(k.pins[s]!==null){k.pins[s]=null;k.stock++;k.events.push(Object.freeze({id:'return-pin',side:s,t:Math.round(time*60),stock:k.stock}));}
  }
  run.phase='done';run.feedback='成功归还，试场材料不入主线。';
 }else return false;
 run.steps.push({key:a.key,tick:Math.round(time*60),side:run.side,lane:run.lane,...(a.key==='divert'?{divertedTo:run.divertedTo}:{}),...(a.key==='sample'?{sample:run.sample}:{})});
 return true;
}
function step(run,time){
 if(run.phase==='settle'&&time>=run.readyAt){
  run.phase='second';run.feedback='浮筏已沉定，过水时沿窄桥中心走。';
 }
}
function open(run){return ['second','sample','repair','return','done'].includes(run.phase);}
function settleDelay(run){return run.tool==='raft'&&run.split?.usedBraided ? .85:tools[run.tool].delay}
function wholeHalf(run){return run.tool==='raft'?40:run.split?.usedBraided?70:58}
function wornHalf(run){return wholeHalf(run)-16}
function half(run){return run.repair?.integrity==='worn'?wornHalf(run):wholeHalf(run)}
function bound(run,p){
 const span=30+Math.max(Number(p.r)||0,1);
 const inside=run.lane!==null&&Math.abs(p.y-run.cy-run.lane)<half(run);
 if(!open(run)||!inside){
  if(run.side<0)p.x=Math.min(p.x,run.cx-span);
  else p.x=Math.max(p.x,run.cx+span);
 }else if(p.x>=run.cx+span){
  if(run.side===-1&&run.repair&&run.phase==='second')run.repair.integrity='worn';
  run.side=1;
 }
 else if(p.x<=run.cx-span)run.side=-1;
}
function status(run,time){
 if(run.phase==='build'&&run.substitute&&!run.substitute.acquired)return '可在工坊抵扣 1 份稀有水苇，或去西北苇丛采普通材料';
 if(run.phase==='settle')return '浮筏沉定 '+Math.max(0,run.readyAt-time).toFixed(1)+' 秒';
 if(run.phase==='divert')return '西岸开一闸：引水方向与开路线相反';
 if(run.phase==='first')return (run.availableLane<0?'北岸锚':'南岸锚')+'已可固定';
 return labels[run.phase]||run.feedback;
}
function draw(c,run,decor){
 const {cx,cy}=run;c.save();
 c.fillStyle='#145767db';c.fillRect(cx-30,cy-625,60,1250);
 for(const y of [-130,130]){
  const on=run.lane===y&&open(run);
  c.strokeStyle=on?'#f3e4ae':'#a4ced185';c.lineWidth=2;
  if(!on)c.setLineDash(run.divertedTo===y?[3,4]:[5,7]);c.strokeRect(cx-31,cy+y-half(run),62,2*half(run));c.setLineDash([]);
  if(on){c.fillStyle=run.tool==='raft'?'#9eaa71':'#cfc88e';c.fillRect(cx-30,cy+y-half(run)*.67,60,half(run)*1.34);}
  if(on&&decor){c.strokeStyle='#12424a';c.beginPath();for(let i=-2;i<=2;i++){c.moveTo(cx+i*10,cy+y-half(run)*.64);c.lineTo(cx+i*10,cy+y+half(run)*.64)}c.stroke();}
 }
 const phase=run.phase;
 const marks=phase==='build'&&run.substitute&&!run.substitute.acquired?[ring(run,'harvest',0),ring(run,'build',0)]:phase==='divert'?[-130,130].map(y=>ring(run,'divert',y)):phase==='first'?[ring(run,'first',run.availableLane)]:phase==='settle'?[ring(run,'first')]:Object.hasOwn(labels,phase)?[ring(run,phase,phase==='return'||phase==='build'?0:run.lane)]:[];
 c.font='600 13px system-ui';c.textAlign='center';
 for(const a of marks){
  c.strokeStyle='#fff0b4';c.lineWidth=3;c.beginPath();c.arc(a.x,a.y,40,0,Math.PI*2);c.stroke();
  c.fillStyle='#f6fde9';c.fillText(phase==='build'&&run.substitute&&!run.substitute.acquired?(a.x<cx-400?'西北 · 普通苇丛':'工坊 · 可借质'):phase==='settle'?'沉定中':run.anchorLayout&&phase==='first'?(run.tool==='raft'?'西浅滩坡 · 放筏':'西岸绳柱 · 扣绳'):run.anchorLayout&&phase==='second'?(run.tool==='raft'?'东浅滩坡 · 锁筏':'东岸牵引柱 · 扣绳'):labels[phase],a.x,a.y-52);
 }
 c.restore();
}
globalThis.PetalTideWorkshop=Object.freeze({tools,create,ring,can,act,anchorQuote,recoverAnchor,pinReceipt,repairQuote,service,borrowQuote,substitute,splitQuote,refine,settleDelay,step,open,half,bound,status,draw});
})();
