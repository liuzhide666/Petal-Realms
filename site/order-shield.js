/* Optional Blacktide order drill. This module never changes the legacy shield or persistent save. */
(()=>{'use strict';
const LABEL=Object.freeze(['左节点','右节点']);
const WARN=72,PERIOD=192,RADIUS=112;
function create(seed,x,y){return {seed:seed>>>0,x,y:y+240,cycle:0,attempts:0,cuts:0,quiet:false,next:null,pulse:null,holds:[],events:[]}}
function order(run){return ((run.seed+run.cycle)&1)?[1,0]:[0,1]}
function target(run,nodes){return order(run).find(i=>!nodes[i]?.done)??null}
function close(run,tick){run.cycle++;run.next=tick+WARN;run.pulse=null;run.events.push({id:'reset',tick,order:order(run)});}
function canCut(run,p){return !run.quiet&&Math.hypot(p.x-run.x,p.y-run.y)<=52;}
function cut(run,p,tick){
 if(!canCut(run,p))return false;
 run.quiet=true;run.pulse=null;run.cuts++;
 run.events.push({id:'cut',tick});return true;
}
function permits(run,nodes,index,tick){
 if(index===target(run,nodes)){
  run.lastRejected=null;return true;
 }
 const key=run.cycle+':'+index+':'+nodes.filter(n=>n.done).length;
 if(run.lastRejected!==key){run.lastRejected=key;run.attempts++;run.events.push({id:'out-of-order',tick,index:index+1});}
 return false;
}
function accept(run,index,tick){
 run.holds.push({cycle:run.cycle,index:index+1,tick});run.events.push({id:'node',tick,index:index+1});
}
function advance(run,p,tick){
 if(run.quiet)return null;
 if(run.next===null)run.next=tick+WARN;
 if(run.pulse&&tick>=run.pulse.impact){
  const hit=Math.hypot(p.x-run.x,p.y-run.y)<=RADIUS;
  run.events.push({id:hit?'pulse-hit-zone':'pulse-evaded',tick});run.pulse=null;
  return {hit};
 }
 if(!run.pulse&&tick>=run.next){
  run.pulse={warnTick:tick,impact:tick+WARN};run.next=tick+PERIOD;
  run.events.push({id:'pulse-warning',tick});
 }
 return null;
}
function status(run,nodes){
 const i=target(run,nodes);
 return (i===null?'护罩已破':('按序守势 · 下一处 '+LABEL[i]))+' · '+(run.quiet?'干扰已截断':'脉冲干扰可绕可截');
}
function draw(c,run,nodes,tick,detail){
 c.save();c.textAlign='center';c.font='600 14px system-ui';
 for(const [i,n] of nodes.entries()){
  const ready=target(run,nodes)===i;
  c.strokeStyle=n.done?'#a8f3c5':ready?'#fff2a9':'#d4cee9';c.lineWidth=ready?4:2;
  if(!ready&&!n.done)c.setLineDash([6,5]);c.beginPath();c.arc(n.x,n.y,72,0,Math.PI*2);c.stroke();c.setLineDash([]);
  c.fillStyle='#182938';c.fillRect(n.x-61,n.y-96,122,22);c.fillStyle='#fff9df';
  c.fillText(LABEL[i]+' · '+(n.done?'已点亮':ready?'下一处':'待其前位'),n.x,n.y-81);
 }
 if(!run.quiet){
  c.translate(run.x,run.y);c.fillStyle='#32485c';c.strokeStyle='#ffd6a0';c.lineWidth=3;
  c.beginPath();c.moveTo(0,-20);c.lineTo(18,-6);c.lineTo(12,17);c.lineTo(-12,17);c.lineTo(-18,-6);c.closePath();c.fill();c.stroke();
  c.fillStyle='#fff3ca';c.fillText('截断干扰',0,37);
  if(run.pulse){c.strokeStyle='#ffcdab';c.lineWidth=4;c.setLineDash([9,6]);c.beginPath();c.arc(0,0,RADIUS,0,Math.PI*2);c.stroke();c.setLineDash([]);
   c.fillStyle='#ffab9270';c.beginPath();c.arc(0,0,RADIUS,0,Math.PI*2);c.fill();c.fillStyle='#fff4d7';
   c.fillText('脉冲 '+((run.pulse.impact-tick)/60).toFixed(1)+' 秒',0,-RADIUS-12);
   if(detail){const r=18+72*Math.max(0,(tick-run.pulse.warnTick)/WARN);c.strokeStyle='#ffe8be';c.lineWidth=2;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();}
  }
 }
 c.restore();
}
function receipt(run){return Object.freeze({cycle:run.cycle,blocked:run.attempts,cuts:run.cuts,holds:Object.freeze(run.holds.map(e=>Object.freeze({...e}))),events:Object.freeze(run.events.map(e=>Object.freeze({...e, ...(e.order?{order:Object.freeze([...e.order])}:{})})))})}
globalThis.PetalOrderShield=Object.freeze({create,order,target,advance,close,canCut,cut,permits,accept,status,draw,receipt});
})();
