import {DurableObject} from 'cloudflare:workers';
const fail=(status,error)=>Response.json({error},{status,headers:{'Cache-Control':'no-store'}});
const ACTOR=/^[a-f0-9]{32}$/;
export class ProtectedRoom extends DurableObject {
 // Only the map object decides hits. No damage, loot or account fields from clients.
 async strike(x,t,others,hi){
   const prior=this.guardian;
   if(prior&&t-prior.at<(prior.hp?1800:60000))return;
   if(!hi&&(!prior||!prior.hp||t-prior.at>=30000))return;
   const ally=others.find(({p,near})=>near&&t-p.stamp<3200);
   if(!ally)return;
   const g=prior&&prior.hp&&t-prior.at<30000?prior:
     {x:Math.round((x.x+ally.p.x)/2),y:Math.round((x.y+ally.p.y)/2),hp:6};
   if([x,ally.p].some(p=>Math.hypot(p.x-g.x,p.y-g.y)>150))return;
   const hit=this.guardian={...g,hp:g.hp-1,at:t};
   await this.ctx.storage.put('guardian',hit);
   for(const peer of this.sockets()){
     if(peer.readyState===1&&peer.deserializeAttachment()?.until>Date.now())this.report(peer,hit);
   }
 }
 report(ws,g){
   if(!g)return;
   const remaining=g.at+(g.hp?30000:60000)-Date.now();
   if(remaining>0)ws.send(JSON.stringify({event:'guardian',x:g.x,y:g.y,hp:g.hp,remaining}));
 }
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
   const world=new URL(req.url).pathname==="/world";
   const actor=req.headers.get('x-room-actor');
   if(!actor||!ACTOR.test(actor)||req.headers.get('Upgrade')?.toLowerCase()!=='websocket')return fail(403,'Not authorized');
   return this.ctx.blockConcurrencyWhile(async()=>{
    await this.prune();
    const peers=this.sockets().map(w=>w.deserializeAttachment()).filter(Boolean);
    if(peers.some(p=>p.actor===actor)||peers.length>=(world?32:2))return fail(409,'Seat unavailable');
    if(world&&this.guardian===undefined)this.guardian=(await this.ctx.storage.get('guardian'))||null;
    const sockets=new WebSocketPair();
    const ws=sockets[1];this.ctx.acceptWebSocket(ws);
    const ttl=this.env.TEST_TTL_MS?Number(this.env.TEST_TTL_MS):900000;
    const ticket={world,actor,id:crypto.randomUUID(),seq:-1,site:null,stamp:0,until:Date.now()+ttl};
    ws.serializeAttachment(ticket);
    await this.prune();
    ws.send(JSON.stringify({event:'ready'}));
    if(world)this.report(ws,this.guardian);
    return new Response(null,{status:101,headers:{'Sec-WebSocket-Protocol':world?'petal-world-v1':'petal-v1'},webSocket:sockets[0]});
   });
 }
 worldMove(ws,a,x,t){
   if(!x||!Number.isInteger(x.x)||!Number.isInteger(x.y)||Math.min(x.x,x.y)<0||Math.max(x.x,x.y)>65535||t-a.stamp<120)return;
   const hi=x.hi===true&&t-(a.wave||0)>2500;
   const others=[];
   for(const peer of this.sockets()){
     const p=peer.deserializeAttachment();
     if(!p?.world||peer===ws||p.until<=t||peer.readyState!==1)continue;
     const near=t-p.stamp<5500&&Math.hypot(p.x-x.x,p.y-x.y)<120;
     others.push({peer,p,near});
   }
   const bloom=others.some(o=>o.near)&&t-(a.flower||0)>7000;
   ws.serializeAttachment({...a,x:x.x,y:x.y,stamp:t,wave:hi?t:a.wave,flower:bloom?t:a.flower});
   for(const {peer,p,near} of others){
     peer.send(JSON.stringify({event:'move',id:a.id,x:x.x,y:x.y,hi,bloom:bloom&&near}));
     if((!a.stamp||bloom&&near)&&t-p.stamp<5500)
       ws.send(JSON.stringify({event:'move',id:p.id,x:p.x,y:p.y,bloom:bloom&&near}));
   }
   return this.strike(x,t,others,hi);
 }
 webSocketMessage(ws,data){
   const a=ws.deserializeAttachment(),t=Date.now();
   if(!a||a.until<=t){ws.close(4001,'Seat expired');return;}
   if(typeof data!=='string'||data.length>160){ws.close(1009,'Frame too large');return;}
   let x;try{x=JSON.parse(data);}catch{return;}
   if(a.world)return this.worldMove(ws,a,x,t);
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
