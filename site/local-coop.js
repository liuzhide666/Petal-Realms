(function(g){
'use strict';
const tone=Object.freeze(['left','right']),fresh=1500,hold=18,windowTicks=216;
const room=value=>String(value??'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,12);
function create(x,y,{code='',mode='solo',channelFactory=n=>new BroadcastChannel(n),seat=g.crypto?.randomUUID?.()??('entry-'+Date.now()+'-'+Math.random()),now=()=>performance.now()}={}){
 const output={code:room(code),mode:mode==='pair'&&room(code).length>=4?'pair':'solo',
  camp:{x:x-232,y,r:44},left:{x:x-92,y:y-89,r:39},right:{x:x+94,y:y+87,r:39},finish:{x:x+240,y,r:43},
  seat,clock:now,peer:null,link:null,seq:0,channel:null,held:0,heldLocal:null,lastSend:-Infinity,
  solo:0,open:null,close:null,guardDamage:0,everPeer:false,soloReason:null,requireRelease:false,events:[]};
 if(output.mode==='pair'){
  try{
   const conn=channelFactory('petal-v20-local-coop:'+output.code);output.channel=conn;
   conn.onleave=id=>{if(!id||output.peer?.id===id){output.peer=null;output.held=0;}};
   conn.onmessage=ev=>{
    if(output.channel!==conn||output.mode!=='pair'||output.close)return;
    const a=ev.data;if(!a||a.v!==1||typeof a.id!=='string'||a.id===seat||a.id.length>96||!Number.isSafeInteger(a.seq)||a.seq<0||!(a.site===null||tone.includes(a.site)))return;
    expire(output);
    if(output.peer&&output.peer.id!==a.id&&output.clock()-output.peer.received<=fresh)return;
    if(output.peer?.id===a.id&&a.seq<=output.peer.seq)return;
    output.peer=Object.freeze({id:a.id,seq:a.seq,site:a.site,received:output.clock()});output.everPeer=true;
   };
  }catch{output.mode='solo';output.soloReason='unavailable';}
 }
 return output;
}
const at=(p,a)=>Math.hypot(p.x-a.x,p.y-a.y)<=a.r;
function spot(q,p){return tone.find(k=>at(p,q[k]))??null;}
function expire(q){if(q.peer&&q.clock()-q.peer.received>fresh){q.peer=null;q.held=0;}}
function ping(q,p,t,force=false){
 if(!q.channel||q.mode!=='pair'||q.close)return;
 const a=spot(q,p),wall=q.clock();
 if(!force&&a===q.heldLocal&&wall-q.lastSend<260)return;
 q.heldLocal=a;q.lastSend=wall;q.channel.postMessage({v:1,id:q.seat,seq:++q.seq,site:a});
}
function step(q,p,t){
 if(q.close)return;
 if(q.open&&t>q.open.until){q.events.push(Object.freeze({id:'window-expired',t,mode:q.open.mode}));q.open=null;q.guardDamage=0;q.held=0;q.solo=0;q.requireRelease=true;}
 if(q.open)return;
 expire(q);ping(q,p,t);
 if(q.mode!=='pair'){q.held=0;return;}
 const where=spot(q,p),other=q.peer?.site;if(q.requireRelease){if(!where)q.requireRelease=false;return;}
 if(where&&other&&where!==other){
  if(++q.held===hold){
   q.open=Object.freeze({t,until:t+windowTicks,mode:'pair',local:where,other,held:q.held});
   q.events.push(Object.freeze({id:'pair',t}));
  }
 }else q.held=0;
}
function fallback(q,t){
 if(q.close||q.open||q.mode!=='pair')return false;
 expire(q);if(q.peer)return false;
 try{q.channel?.close();}catch{}
 q.channel=null;q.mode='solo';q.held=0;q.soloReason=q.everPeer?'peer-lost':'opt-out';
 q.events.push(Object.freeze({id:'fallback',t,reason:q.soloReason}));return true;
}
function can(q,p,alt){
 if(q.close)return null;
 if(q.requireRelease&&q.mode==='solo'&&!spot(q,p))q.requireRelease=false;
 if(alt&&at(p,q.camp)&&q.mode==='pair'&&!q.peer&&!q.open)return {id:'fallback',text:'未见同伴 · 切为独自开窗'};
 if(alt&&at(p,q.camp))return {id:'retreat',text:'安全撤回'};
 if(alt)return null;
 if(q.open&&at(p,q.finish))return q.guardDamage>0?{id:'finish',text:'抵达已核验的信标出口'}:{id:'need-hit',text:'先利用开窗的空档真正命中守卫'};
 if(!q.open&&q.mode==='solo'&&!q.requireRelease){
  if(q.solo===0&&at(p,q.left))return {id:'left',text:'按顺序先确认左信标'};
  if(q.solo===1&&at(p,q.right))return {id:'right',text:'再确认右信标并打开短窗'};
 }
 return null;
}
function act(q,p,t,alt){
 expire(q);const a=can(q,p,alt);if(!a||a.id==='need-hit')return a?.id??null;
 if(a.id==='fallback')return fallback(q,t)?'fallback':null;
 if(a.id==='left'){q.solo=1;}
 else if(a.id==='right'){q.solo=2;q.open=Object.freeze({t,until:t+windowTicks,mode:'solo',local:'right',other:null,held:0});}
 else{q.close=Object.freeze({id:a.id,t});try{q.channel?.close();}catch{}q.channel=null;}
 q.events.push(Object.freeze({id:a.id,t}));return a.id;
}
function finish(q){try{q?.channel?.close();}catch{}if(q)q.channel=null;}
function report(q){return Object.freeze({mode:q.mode,open:q.open,close:q.close,soloReason:q.soloReason,guardDamage:q.guardDamage,events:Object.freeze(q.events.slice())});}
g.PetalLocalCoop=Object.freeze({create,step,can,act,finish,report,hold});
})(globalThis);
