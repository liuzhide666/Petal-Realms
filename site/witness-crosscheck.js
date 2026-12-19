(function(g){
'use strict';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const names=['看潮人','送灯人'],claims=['旧北桩在涨潮时还响。','南侧石台在退潮后能见绳痕。'];
const loci=['北桩','南阶'];
function create(x,y){
 const at=(dx,dy,r=42)=>({x:x+dx,y:y+dy,r});
 return {phase:'heard',tickStart:null,talkers:[at(-130,70),at(140,70)],places:[at(-145,-122),at(143,-113)],desk:at(0,151,48),
  notes:[null,null],chosen:null,samples:[],resolved:null,mistakes:0,done:null,events:[]};
}
function phase(q,t){return q.tickStart===null?'unset':(t-q.tickStart)%240<116?'rise':'ebb';}
function action(q,p,tick,alt){
 if(q.phase==='done')return null;
 const speaker=q.talkers.findIndex(v=>dist(p,v)<=v.r);
 if(!alt&&speaker!==-1&&!q.notes[speaker])return {id:'hear',i:speaker,text:'听 '+names[speaker]+' 的原话'};
 if(alt&&speaker!==-1&&q.notes.every(Boolean))return q.chosen===speaker?null:{id:'choose',i:speaker,text:'跟进 '+loci[speaker]+' 线索'};
 const site=q.places.findIndex(v=>dist(p,v)<=v.r);
 if(!alt&&q.chosen!==null&&site!==-1)return {id:'observe',i:site,text:'观察 '+loci[site]+' 的现场'};
 if(dist(p,q.desk)<=q.desk.r){
  if(!alt&&q.resolved)return {id:'return',text:'出示有效原始目视记录'};
  if(alt)return {id:'abort',text:'撤回 · 还没有可下结论的证据'};
 }
 return null;
}
function act(q,p,tick,alt){
 const a=action(q,p,tick,alt);if(!a)return null;
 if(a.id==='hear'){
  q.notes[a.i]=Object.freeze({i:a.i,speaker:names[a.i],claim:claims[a.i],tick});
  if(q.notes.every(Boolean))q.tickStart=tick;
  q.events.push(Object.freeze({kind:'hear',i:a.i,tick}));return 'hear';
 }
 if(a.id==='choose'){q.chosen=a.i;q.events.push(Object.freeze({kind:'choose',i:a.i,tick}));return 'choose';}
 if(a.id==='observe'){
  const where=a.i,when=phase(q,tick),correct=where===q.chosen&&where===1&&when==='ebb';
  if(q.samples.at(-1)?.where===where&&q.samples.at(-1)?.when===when&&tick-q.samples.at(-1).tick<32)return null;
  const evidence=Object.freeze({where,when,tick,correct,text:correct?'退潮水痕下有实物绳结印':'此处无足够清晰的绳印'});
  if(q.samples.length>=16)q.samples.shift();q.samples.push(evidence);
  if(correct)q.resolved=evidence;else q.mistakes++;
  return correct?'proved':'inconclusive';
 }
 q.phase='done';q.done=tick;q.outcome=a.id==='return'?'verified':'withdrawn';return 'done';
}
function status(q,tick){
 if(q.notes.some(n=>!n))return '两则证词 '+q.notes.filter(Boolean).length+'/2 · 先分别听原话';
 if(q.resolved)return '已取到真实对应证据 · 回桌归档，早前无结论仍保留';
 return (q.chosen===null?'在目击者旁选择要验证的地点':'正在查 '+loci[q.chosen])+' · 当前'+(phase(q,tick)==='rise'?'涨潮':'退潮');
}
function draw(ctx,q,tick){
 ctx.save();
 for(const [p,n,color] of [[q.talkers[0],'言一','#fae4ae'],[q.talkers[1],'言二','#fae4ae'],[q.places[0],'北','#a9dfd5'],[q.places[1],'南','#a9dfd5'],[q.desk,'档','#d2bdf6']]){
  ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.lineWidth=2;ctx.strokeStyle=color;ctx.stroke();ctx.font='bold 16px sans-serif';ctx.fillStyle=color;ctx.textAlign='center';ctx.fillText(n,p.x,p.y+6);
 }
 if(phase(q,tick)==='ebb'){const p=q.places[1];ctx.strokeStyle='#f5dfb2';ctx.setLineDash([2,6]);ctx.beginPath();ctx.moveTo(p.x-13,p.y+14);ctx.quadraticCurveTo(p.x,p.y-11,p.x+13,p.y+14);ctx.stroke();}
 ctx.restore();
}
function report(q){return Object.freeze({notes:Object.freeze(q.notes.slice()),samples:Object.freeze(q.samples.slice()),resolved:q.resolved,mistakes:q.mistakes,outcome:q.outcome,done:q.done,events:Object.freeze(q.events.slice())});}
g.PetalWitnessCrosscheck=Object.freeze({create,phase,action,act,status,draw,report});
})(globalThis);
