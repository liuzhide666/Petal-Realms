(function(g){
'use strict';
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const between=(x,a,b)=>x>=Math.min(a,b)&&x<=Math.max(a,b);
function swept(a,b,o){
 const vx=b.x-a.x,vy=b.y-a.y,l=vx*vx+vy*vy;
 const t=l?Math.max(0,Math.min(1,((o.x-a.x)*vx+(o.y-a.y)*vy)/l)):0;
 return Math.hypot(o.x-a.x-t*vx,o.y-a.y-t*vy)<=o.r;
}
function create(x,y){
 const at=(dx,dy,r)=>({x:x+dx,y:y+dy,r});
 return {phase:'align',source:at(-250,0,32),mirror:at(0,0,37),switches:[at(0,-180,37),at(0,180,37)],
  camp:at(-150,122,46),harmless:at(0,-88,20),setting:'up',shot:null,events:[],first:null,counts:[0,0],done:null};
}
function can(q,p,alt){
 if(q.phase==='done')return null;
 if(q.phase==='align'){
  if(d(p,q.mirror)<=q.mirror.r+12)return alt?{id:'toggle',text:'转向'+(q.setting==='up'?'南镜':'北镜')}:{id:'fire',text:'发射不伤人的试场法术'};
  if(alt&&d(p,q.camp)<=q.camp.r)return {id:'abort',text:'安全退出 · 未核对两侧'};
 }
 if(q.phase==='return'&&!alt&&d(p,q.camp)<=q.camp.r)return {id:'verify',text:'返回核对两道实触机关'};
 return null;
}
function act(q,p,tick,alt){
 const a=can(q,p,alt);if(!a)return null;
 if(a.id==='toggle'){q.setting=q.setting==='up'?'down':'up';return 'toggle';}
 if(a.id==='fire'){
  q.phase='flying';q.shot={x:q.source.x,y:q.source.y,vx:5.7,vy:0,traveled:0,reflectedAt:null,tick,setting:q.setting};
  q.events.push(Object.freeze({type:'launch',tick,setting:q.setting}));return 'fire';
 }
 q.phase='done';q.done=tick;q.outcome=a.id==='abort'?'withdrawn':'both';return 'done';
}
function step(q,tick){
 const b=q.shot;if(q.phase!=='flying'||!b)return null;
 const prior={x:b.x,y:b.y};b.x+=b.vx;b.y+=b.vy;b.traveled+=Math.hypot(b.vx,b.vy);
 if(b.reflectedAt===null&&swept(prior,b,q.mirror)){
  b.reflectedAt=tick;b.x=q.mirror.x;b.y=q.mirror.y;b.vx=0;b.vy=b.setting==='up'?-5.7:5.7;
  q.events.push(Object.freeze({type:'redirect',setting:b.setting,tick,vector:{x:b.vx,y:b.vy}}));return 'redirect';
 }
 if(b.reflectedAt!==null){
  if(swept(prior,b,q.harmless)&&!b.witness){b.witness=true;q.events.push(Object.freeze({type:'passed-harmless',tick,damage:0}));}
  const which=q.switches.findIndex(s=>swept(prior,b,s));
  if(which!==-1){const original=q.counts[which];q.counts[which]=1;
   q.events.push(Object.freeze({type:original?'repeat':'switch',index:which,tick,from:b.setting,traveled:b.traveled}));
   q.phase=q.counts.every(x=>x===1)?'return':'align';q.shot=null;return original?'duplicate':'switch';
  }
 }
 if(b.traveled>620){q.events.push(Object.freeze({type:'expired',tick}));q.phase='align';q.shot=null;return 'expired';}
 return null;
}
function status(q){
 if(q.phase==='flying')return '法术在真正移动 · 等待镜面或机关命中';
 if(q.phase==='return')return '北、南机关均已被实际折射触发 · 回台核对';
 return '镜向 '+(q.setting==='up'?'北':'南')+' · 北 '+q.counts[0]+'/1，南 '+q.counts[1]+'/1';
}
function draw(ctx,q){
 ctx.save();const marks=[[q.source,'源','#bedaee'],[q.mirror,q.setting==='up'?'↑':'↓','#f6ebaa'],[q.camp,'验','#c0e6b5'],[q.harmless,'○','#acbfdb'],[q.switches[0],q.counts[0]?'✓':'北','#d6d6fb'],[q.switches[1],q.counts[1]?'✓':'南','#d6d6fb']];
 for(const [pos,mark,ink] of marks){ctx.beginPath();ctx.arc(pos.x,pos.y,pos.r,0,Math.PI*2);ctx.lineWidth=2;ctx.strokeStyle=ink;ctx.stroke();ctx.fillStyle=ink;ctx.font='bold 17px sans-serif';ctx.textAlign='center';ctx.fillText(mark,pos.x,pos.y+5);}
 if(q.shot){ctx.beginPath();ctx.arc(q.shot.x,q.shot.y,8,0,Math.PI*2);ctx.fillStyle=q.shot.reflectedAt!==null?'#e2c6ff':'#8fe5eb';ctx.fill();}
 ctx.restore();
}
function report(q){return Object.freeze({counts:Object.freeze(q.counts.slice()),outcome:q.outcome,done:q.done,events:Object.freeze(q.events.slice())});}
g.PetalReflectMirrors=Object.freeze({create,can,act,step,status,draw,report});
})(globalThis);
