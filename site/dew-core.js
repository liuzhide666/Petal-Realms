(function(g){
'use strict';
function create(cx,cy){
 return {center:{x:cx,y:cy},arms:[{x:cx-295,y:cy-55},{x:cx+295,y:cy-55},{x:cx+4,y:cy-314}],
  down:[false,false,false],hitCore:false,coreDamage:0,slots:[-1,-1,-1],events:[],result:null};
}
function note(q,key,tick,damage,channel,dead=false){
 if(!Number.isFinite(damage)||damage<=0||q.result)return false;
 if(key==='core'){
  q.coreDamage+=damage;
  q.hitCore=true;q.events.push({type:'core-damage',tick,damage,channel});
  return true;
 }
 if(!Number.isInteger(key)||key<0||key>=q.down.length||q.down[key])return false;
 q.events.push({type:'arm-damage',id:key,tick,damage,channel});
 if(dead){q.down[key]=true;q.events.push({type:'arm-down',id:key,tick});}
 return true;
}
function resolve(q,tick){
 if(q.result)return q.result;
 if(q.hitCore)q.result={verdict:'failed',tick};
 else if(q.down.every(Boolean))q.result={verdict:'preserved',tick};
 return q.result;
}
function beat(q,i,p,tick){
 const o=q.arms[i],a=tick+i*37,k=Math.floor(a/143),age=a%143;
 if(q.down[i]||age>8||q.slots[i]===k||Math.hypot(p.x-o.x,p.y-o.y)>113+(p.r||0))return false;
 q.slots[i]=k;return true;
}
function status(q){
 if(q.result)return q.result.verdict==='preserved'?'露核无损，外附敌均已清除':'训练失败 · 实际误伤露核';
 return '露核 '+(q.hitCore?'已误伤':'完好')+' · 外侧 '+q.down.filter(Boolean).length+'/3 · 避免在露核附近放范围技能';
}
function draw(ctx,q,tick,reduced){
 ctx.save();
 const p=q.center;ctx.strokeStyle='#e8edd2';ctx.fillStyle=q.hitCore?'#fb8ba15f':'#e4ffe948';ctx.lineWidth=2.5;
 ctx.setLineDash([6,4]);ctx.beginPath();ctx.arc(p.x,p.y,70,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.setLineDash([]);
 if(!q.hitCore){
  ctx.strokeStyle='#d9ffe4';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(p.x,p.y-47);ctx.quadraticCurveTo(p.x+57,p.y+28,p.x,p.y+35);ctx.quadraticCurveTo(p.x-52,p.y+28,p.x,p.y-47);ctx.closePath();ctx.stroke();
 }
 ctx.fillStyle='#efffe3';ctx.textAlign='center';ctx.font='600 14px system-ui';ctx.fillText(q.hitCore?'露核已受损':'露核 · 不可击中',p.x,p.y+89);
 for(const [i,o] of q.arms.entries()){
  if(q.down[i])continue;
  const a=(tick+i*37)%143;
  if(a<=8||a>=123){
   ctx.fillStyle=a<=8?'#f49d6d38':'#e9bb7b16';ctx.strokeStyle='#ffd1a0';ctx.lineWidth=reduced?2:3;ctx.setLineDash(a>8?[8,6]:[]);
   ctx.beginPath();ctx.arc(o.x,o.y,113,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.setLineDash([]);
  }
  ctx.fillStyle='#f8efc0';ctx.fillText('外附 '+(i+1),o.x,o.y-63);
 }
 ctx.restore();
}
function report(q){return Object.freeze({down:Object.freeze([...q.down]),hitCore:q.hitCore,coreDamage:q.coreDamage,result:q.result?Object.freeze({...q.result}):null,events:Object.freeze(q.events.map(e=>Object.freeze({...e})))});}
g.PetalDewCore=Object.freeze({create,note,resolve,beat,status,draw,report});
})(globalThis);
