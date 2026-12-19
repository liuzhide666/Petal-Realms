(function(g){
'use strict';
const max=6,prefix='petal_local_waymarks_v1.';
const clone=r=>r.slice();
const clean=(keys,all)=>Array.isArray(keys)?[...new Set(keys.filter(k=>all.some(x=>x.id===k)))].slice(0,max):[];
function load(storage,zone,all){
 try{const saved=JSON.parse(storage.getItem(prefix+zone)||'null');return clean(saved?.list,all);}catch{return [];}
}
function save(storage,zone,ordered,all){
 try{
  const list=clean(ordered,all);if(list.length<2)return false;
  storage.setItem(prefix+zone,JSON.stringify({version:1,list}));
  return JSON.parse(storage.getItem(prefix+zone)||'null')?.list?.join('|')===list.join('|');
 }catch{return false;}
}
function create(all,published=[]){return {all:all.map(x=>({...x})),published:clean(published,all),draft:clean(published,all),undo:[]};}
function edit(q,action,id){
 const next=clone(q.draft),i=next.indexOf(id);
 if(action==='undo'){const before=q.undo.pop();if(!before)return false;q.draft=before;return true;}
 if(action==='reset')next.splice(0,next.length,...q.published);
 else if(action==='add'&&i<0&&next.length<max&&q.all.some(x=>x.id===id))next.push(id);
 else if(action==='remove'&&i>=0)next.splice(i,1);
 else if((action==='up'||action==='down')&&i>=0){
  const j=i+(action==='up'?-1:1);if(j<0||j>=next.length)return false;[next[i],next[j]]=[next[j],next[i]];
 }else return false;
 if(next.join('|')===q.draft.join('|'))return false;
 q.undo.push(clone(q.draft));if(q.undo.length>25)q.undo.shift();q.draft=next;
 return true;
}
function publish(q,storage,zone){if(!save(storage,zone,q.draft,q.all))return false;q.published=clone(q.draft);q.undo=[];return true;}
function turns(points){
 let distance=0,backtracks=0;
 for(let i=1;i<points.length;i++){
  const x=points[i].x-points[i-1].x,y=points[i].y-points[i-1].y;distance+=Math.hypot(x,y);
  if(i>=2){const u=points[i-1].x-points[i-2].x,v=points[i-1].y-points[i-2].y;if(u*x+v*y<-.5*Math.hypot(u,v)*Math.hypot(x,y))backtracks++;}
 }
 return {distance,backtracks};
}
function run(q,tick,zone,at){
 const stops=q.published.map(id=>q.all.find(x=>x.id===id));
 if(stops.length<2)return null;
 return {zone,stops,ix:0,tick,done:null,seen:[],last:{x:at.x,y:at.y}};
}
function arrive(r,p,tick,voluntary){
 if(!r||r.done!==null||!voluntary)return false;
 const a=r.stops[r.ix];if(!a)return false;
 if(Math.hypot(p.x-a.x,p.y-a.y)>a.r)return false;
 r.seen.push({id:a.id,tick,x:p.x,y:p.y});r.ix++;
 if(r.ix===r.stops.length)r.done=tick;
 return true;
}
function el(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;}
function draw(ctx,r,p,cheap){
 if(!r||r.done!==null)return;
 const a=r.stops[r.ix];if(!a)return;
 ctx.save();ctx.strokeStyle='#fcdf8e';ctx.lineWidth=3;
 ctx.beginPath();ctx.arc(a.x,a.y,a.r,0,Math.PI*2);ctx.stroke();
 if(!cheap){ctx.setLineDash([6,7]);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(a.x,a.y);ctx.stroke();ctx.setLineDash([]);}
 ctx.fillStyle='#fff3c4';ctx.font='bold 14px sans-serif';ctx.fillText(String(r.ix+1),a.x+7,a.y-7);
 ctx.restore();
}
function render(host,q,{runState,onPublish,onRun,onCancel}){
 let notice='标记来自本区，编辑只影响本机自练路线，不改变世界地图或跨区任务。';
 const section=el('section','','local-waymark-studio');section.id='waymarkStudio';
 function refresh(focus){
  section.replaceChildren();
  const title=el('h3','本机自练路线');
  const status=el('p',notice);status.id='waymarkStatus';status.setAttribute('role','status');
  const stat=el('p',!runState?'未开本机自练':runState.done!==null?'本轮已走完 '+runState.stops.length+' 站':'当前自练 '+runState.ix+'/'+runState.stops.length);
  const choice=el('div','','local-waymark-choices');
  function b(text,action,id,disabled,fn){
   const node=el('button',text);node.type='button';node.dataset.waymarkAction=action;if(id)node.dataset.waymarkId=id;node.disabled=disabled;
   node.onclick=fn;return node;
  }
  function apply(action,id){if(edit(q,action,id)){notice='编辑中 '+q.draft.length+' 站。尚未保存官方或角色状态。';refresh({action,id});}}
  for(const a of q.all)choice.append(b('加 '+a.label,'add',a.id,q.draft.includes(a.id)||q.draft.length>=max,()=>apply('add',a.id)));
  const list=el('ol','','local-waymark-list');list.id='waymarkSequence';
  for(const [i,id] of q.draft.entries()){
   const a=q.all.find(x=>x.id===id),li=el('li');li.dataset.mark=id;li.append(el('strong',a.label));
   li.append(b('向前','up',id,i===0,()=>apply('up',id)),b('向后','down',id,i===q.draft.length-1,()=>apply('down',id)),b('移出','remove',id,false,()=>apply('remove',id)));
   list.append(li);
  }
  const p=q.draft.map(id=>q.all.find(x=>x.id===id)),metrics=turns(p);
  const summary=el('p','站点 '+p.length+' · 站间直线合计 '+Math.round(metrics.distance)+' · 明显折返 '+metrics.backtracks);summary.id='waymarkMetrics';
  const buttons=el('div','','local-waymark-actions');
  buttons.append(b('撤销','undo',null,!q.undo.length,()=>apply('undo')),
    b('还原为已保存','reset',null,q.published.join('|')===q.draft.join('|'),()=>apply('reset')),
    b('保存到此设备','publish',null,q.draft.length<2,()=>{notice=onPublish(q)?'已保存到此设备，没有改变官方路线。':'本机未保存，请保留当前面板并重试。';refresh({action:'publish'});}),
    b('开始实走','run',null,q.published.length<2,()=>onRun(q)),
    b('退出自练','cancel',null,!runState||runState.done!==null,()=>onCancel()));
  section.append(title,status,stat,choice,list,summary,buttons);
  if(focus){const x=[...section.querySelectorAll('button:not(:disabled)')].find(x=>x.dataset.waymarkAction===focus.action&&(!focus.id||x.dataset.waymarkId===focus.id))||section.querySelector('button[data-waymark-action="undo"]:not(:disabled)');x?.focus({preventScroll:true});}
 }
 refresh();host.append(section);
}
g.PetalLocalWaymarks=Object.freeze({load,create,edit,publish,run,arrive,turns,draw,render});
})(globalThis);
