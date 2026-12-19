import {DurableObject} from 'cloudflare:workers';
const fail=(status,error)=>Response.json({error},{status,headers:{'Cache-Control':'no-store'}});
const ACTOR=/^[a-f0-9]{32}$/;
export class ProtectedRoom extends DurableObject {
 sockets(){return this.ctx.getWebSockets();}
 async prune(){
   const now=Date.now();let next=Infinity;
   for(const ws of this.sockets()){
     const s=ws.deserializeAttachment();if(!s)continue;
     if(s.until<=now){ws.serializeAttachment(null);try{ws.close(4001,'Seat expired');}catch{}this.notify(s.id);}
     else next=Math.min(next,s.until);
   }
   if(Number.isFinite(next))await this.ctx.storage.setAlarm(next);
   else await this.ctx.storage.deleteAlarm();
 }
 notify(id){for(const sock of this.sockets())if(sock.readyState===1&&sock.deserializeAttachment())sock.send(JSON.stringify({event:'peer-left',id}));}
 async alarm(){await this.prune();}
 async fetch(req){
   const actor=req.headers.get('x-room-actor');
   if(!actor||!ACTOR.test(actor)||req.headers.get('Upgrade')?.toLowerCase()!=='websocket')return fail(403,'Not authorized');
   return this.ctx.blockConcurrencyWhile(async()=>{
    await this.prune();
    const peers=this.sockets().map(w=>w.deserializeAttachment()).filter(Boolean);
    if(peers.some(p=>p.actor===actor)||peers.length>=2)return fail(409,'Seat unavailable');
    const sockets=new WebSocketPair();
    const ws=sockets[1];this.ctx.acceptWebSocket(ws);
    const ttl=this.env.TEST_TTL_MS?Number(this.env.TEST_TTL_MS):900000;
    const ticket={actor,id:crypto.randomUUID(),seq:-1,site:null,stamp:0,until:Date.now()+ttl};
    ws.serializeAttachment(ticket);
    await this.prune();
    ws.send(JSON.stringify({event:'ready'}));
    return new Response(null,{status:101,headers:{'Sec-WebSocket-Protocol':'petal-v1'},webSocket:sockets[0]});
   });
 }
 webSocketMessage(ws,data){
   const a=ws.deserializeAttachment(),t=Date.now();
   if(!a||a.until<=t){ws.close(4001,'Seat expired');return;}
   if(typeof data!=='string'||data.length>160){ws.close(1009,'Frame too large');return;}
   let x;try{x=JSON.parse(data);}catch{return;}
   if(!x||x.v!==1||!Number.isSafeInteger(x.seq)||x.seq<0||x.seq<=a.seq||![null,'left','right'].includes(x.site)||t-a.stamp<100)return;
   ws.serializeAttachment({...a,seq:x.seq,site:x.site,stamp:t});
   for(const peer of this.sockets()){
    const info=peer.deserializeAttachment();if(peer===ws||!info||info.until<=t||peer.readyState!==1)continue;
    peer.send(JSON.stringify({v:1,id:a.id,seq:x.seq,site:x.site}));
   }
 }
 webSocketClose(ws){const t=ws.deserializeAttachment();ws.serializeAttachment(null);if(t)this.notify(t.id);try{ws.close(1000);}catch{}}
 webSocketError(ws){this.webSocketClose(ws);try{ws.close(1011,'Use solo or reconnect');}catch{}}
}
// Accessible only through the Pages Durable Object binding.
export default {fetch(){return new Response('Not found',{status:404})}};
