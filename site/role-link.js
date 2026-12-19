(function(g){
'use strict';
const roles=['scout','supply'];const near=(p,a)=>Math.hypot(p.x-a.x,p.y-a.y)<=a.r;
const other=r=>r==='scout'?'supply':'scout';
const clean=v=>String(v??'').toUpperCase().trim().slice(0,12);
const safePt=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
function open(q,code,pump=n=>new BroadcastChannel(n),clock=()=>performance.now()){
 if(!/^[A-Z0-9]{4,12}$/.test(clean(code)))return false;
 const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
 let channel;try{channel=pump('petal-v20-role-shifts:'+clean(code));}catch{return false;}
 q.link={id,q,channel,clock,seq:0,last:null,peer:null,sent:-Infinity,ever:false};
 channel.onmessage=e=>{
  const v=e.data,L=q.link;
  if(!L||L.channel!==channel||v?.v!==1||typeof v.id!=='string'||v.id===id||v.id.length!==32||!Number.isSafeInteger(v.seq)||v.seq<0)return;
  if(L.peer&&L.peer.id!==v.id&&clock()-L.peer.at<1400)return;
  if(L.peer?.id===v.id&&v.seq<=L.peer.seq)return;
  const evidence=d=>d&&[0,1].includes(d.stage)&&roles.includes(d.role)&&safePt(d.p)&&(!d.proof||safePt(d.proof));
  if(v.cur!==null&&!evidence(v.cur)||v.last!==null&&!evidence(v.last))return;
  L.peer={id:v.id,seq:v.seq,at:clock(),cur:v.cur,last:v.last};L.ever=true;
 };
 return true;
}
function fresh(q){const L=q.link;return L?.peer&&L.clock()-L.peer.at<1400?L.peer:null;}
function remember(q,p){
 const r=q.playerRole,proof=q.proofs.find(x=>x.stage===q.stage&&x.who==='player'&&x.id===r);
 return q.stage<2&&r?{stage:q.stage,role:r,p:{x:p.x,y:p.y},proof:proof?{x:proof.x,y:proof.y}:null}:null;
}
function send(q,p,force=false){
 const L=q.link;if(!L||!L.channel||q.fallback||q.done)return;
 const t=L.clock();if(!force&&t-L.sent<170)return;
 L.sent=t;L.channel.postMessage({v:1,id:L.id,seq:++L.seq,cur:remember(q,p),last:L.last});
}
function sync(q,p,t){
 const L=q.link;if(!L||q.fallback)return;
 send(q,p);
 const peer=fresh(q);if(!peer||q.stage>=2||!q.playerRole)return;
 const v=[peer.cur,peer.last].find(d=>d?.stage===q.stage&&d.role===other(q.playerRole));if(!v)return;
 const dest=(v.role==='scout'?q.scouts:q.supplies)[q.stage];
 const a=q.partner;a.x=v.p.x;a.y=v.p.y;
 if(!q.work[v.role]&&v.proof&&near(v.proof,dest)){
  q.work[v.role]=true;q.proofs.push(Object.freeze({id:v.role,t,stage:q.stage,who:'local-peer',x:v.proof.x,y:v.proof.y}));
 }
}
function atMeet(q){
 const peer=fresh(q),v=[peer?.cur,peer?.last].find(d=>d?.stage===q.stage&&d.role===other(q.playerRole));
 return !!v&&near(v.p,q.shifts[q.stage]);
}
function beforeHandoff(q,p){
 if(q.link){q.link.last=remember(q,p);send(q,p,true);}
}
function close(q){try{q?.link?.channel?.close();}catch{}if(q?.link)q.link.channel=null;}
g.PetalRoleLink=Object.freeze({open,sync,atMeet,fresh,beforeHandoff,close});
})(globalThis);
