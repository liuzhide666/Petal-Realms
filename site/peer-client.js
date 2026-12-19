(function(g){
'use strict';
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const codePattern=/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{26}$/;
function code(){
 const xs=crypto.getRandomValues(new Uint8Array(26));
 return Array.from(xs,x=>alphabet[x&31]).join('');
}
function create(key,fetcher=g.fetch.bind(g)){
 key=String(key||'').trim().toUpperCase();
 if(!codePattern.test(key))throw Error('房间码必须由本机候选生成的 26 个字符组成。');
 const site=scope=>scope===null||['left','right'].includes(scope);
 const c={onmessage:null,onstatus:null,state:'ready'};
 const seat=Array.from(crypto.getRandomValues(new Uint8Array(20)),x=>x.toString(16).padStart(2,'0')).join('');
 let closed=false,sending=false,ack=-1,last=null,busyError=0;
 const state=v=>{if(c.state!==v){c.state=v;c.onstatus?.(v);}};
 c.postMessage=x=>{
  if(closed||!x||x.v!==1||typeof x.id!=='string'||!Number.isSafeInteger(x.seq)||x.seq<0||!site(x.site))return;
  last=x;if(sending)return;
  void push();
 };
 async function push(){
  if(closed||!last||last.seq<=ack)return;
  sending=true;
  const x=last,start=performance.now(),ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),950);
  try{
   const r=await fetcher('/__petal_dev/tide-peer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({room:key,id:seat,seq:x.seq,site:x.site}),signal:ctrl.signal,cache:'no-store'});
   if(!r.ok)throw Error('联机回执不可用');
   const v=await r.json();if(closed)return;
   if(v.ok!==true)throw Error('房间尚未确认');
   ack=x.seq;state('linked');busyError=0;
   if(v.peer&&site(v.peer.site)&&performance.now()-start<1300&&!closed)c.onmessage?.({data:{v:1,...v.peer}});
  }catch{
   if(!closed&&++busyError>=2)state('lost');
   ack=x.seq;
  }finally{clearTimeout(timer);sending=false;if(!closed&&last?.seq>ack)void push();}
 }
 c.close=()=>{
  if(closed)return;
  closed=true;state('closed');
  if(last)void fetcher('/__petal_dev/tide-peer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({room:key,id:seat,close:true}),keepalive:true,cache:'no-store'}).catch(()=>{});
 };
 return c;
}
g.PetalPeerClient=Object.freeze({create,code,isCode:x=>codePattern.test(x)});
})(globalThis);
