import {DurableObject} from 'cloudflare:workers';
import {createRaid,join,input,step,contributions,SEAT_MS} from './raid-sim.mjs';
const json=Response.json.bind(Response);
const encode=new TextEncoder();
export class RaidBossDO extends DurableObject {
  constructor(ctx,env){
    super(ctx,env);
    this.clients=new Map();
    ctx.blockConcurrencyWhile(async()=>{
      this.r=await ctx.storage.get('battle');
      if(this.r)for(const p of Object.values(this.r.players))if(p.live){p.live=false;p.left=this.r.saved}
      this.secret=await ctx.storage.get('key');
      if(!this.secret){
        this.secret=crypto.getRandomValues(new Uint8Array(32));
        await ctx.storage.put('key',this.secret);
      }
    });
  }
  async fetch(req){
    const id=req.headers.get('x-player-id');
    if(req.method==='POST'&&new URL(req.url).pathname==='/raid/verify'){
      const {receiptId,signature,playerId}=await req.json();
      const rc=await this.ctx.storage.get('rc:'+receiptId);
      if(!rc||rc.playerId!==playerId||rc.signature!==signature)return json({ok:false},{status:403});
      return json({ok:true,receipt:rc});
    }
    // Internal calls only. The Pages gateway resolves playerId from the session.
    if(req.method==='POST'&&new URL(req.url).pathname==='/raid/pending'){
      const {playerId}=await req.json();
      if(!playerId)return json({ok:false},{status:403});
      const pending=await this.ctx.storage.list({prefix:'pending:'+playerId+':',limit:10});
      return json({receipts:Array.from(pending.values())});
    }
    if(req.method==='POST'&&new URL(req.url).pathname==='/raid/ack'){
      const {playerId,receiptId}=await req.json();
      await this.ctx.storage.delete('pending:'+playerId+':'+receiptId);
      return json({ok:true});
    }
    const boss=req.headers.get('x-raid-boss');
    if(!id||req.headers.get('Upgrade')!=='websocket'||!globalThis.PetalV3.raidBosses.some(b=>b.id===boss))return new Response(null,{status:403});

    const now=Date.now();
    const resume=req.headers.get('x-raid-resume');
    const expired=!this.r||!this.r.hp||(!this.clients.size&&now-this.r.saved>SEAT_MS);
    if(resume&&(expired||resume!==this.r.epoch||!this.r.players[id]||
       (!this.r.players[id].live&&now-this.r.players[id].left>SEAT_MS))){
      // Do not turn an automatic reconnect into a new encounter.
      const [client,ws]=Object.values(new WebSocketPair());
      ws.accept();ws.close(4003,'Encounter ended');
      return new Response(null,{status:101,webSocket:client,headers:{'Sec-WebSocket-Protocol':'petal-raid-v1'}});
    }
    if(this.clients.has(id)||this.settling)return new Response(null,{status:409});
    if(expired)this.r=createRaid(boss);
    const r=this.r;
    const p=join(r,id,decodeURIComponent(req.headers.get('x-display-name')||'花伴'),now,req.headers.get('x-tide-shield')==='1');
    if(!p)return new Response(null,{status:409});
    const [client,ws]=Object.values(new WebSocketPair());
    ws.accept();
    this.clients.set(id,ws);
    let count=0,start=now,last=now;
    const leave=()=>{
      if(this.clients.get(id)!==ws)return;
      this.clients.delete(id);p.live=false;p.left=Date.now();p.cmd=null;p.cast=null;
      if(!this.clients.size){clearInterval(this.timer);this.timer=null}
      if(!this.settling)this.persist();
    };
    ws.addEventListener('message',e=>{
      const t=Date.now();
      if(t-start>=1000){count=0;start=t}
      if(++count>45||typeof e.data!=='string'||e.data.length>200){ws.close(1008,'Input limit');leave();return}
      let m;try{m=JSON.parse(e.data)}catch{return}
      if(this.clients.get(id)===ws&&input(p,m))last=t;
    });
    ws.addEventListener('close',()=>{try{ws.close()}catch{}leave()});
    ws.addEventListener('error',leave);
    ws.idle=()=>{if(Date.now()-last>15000){ws.close(1001,'Idle');leave()}};
    this.persist();
    if(!this.timer)this.timer=setInterval(()=>this.pulse(),50);
    return new Response(null,{status:101,webSocket:client,headers:{'Sec-WebSocket-Protocol':'petal-raid-v1'}});
  }
  persist(){
    this.r.saved=Date.now();
    this.ctx.waitUntil(this.ctx.storage.put('battle',this.r));
  }
  pulse(){
    const r=this.r;
    for(const ws of this.clients.values())ws.idle();
    if(!this.clients.size||this.settling)return;
    step(r);
    if(r.hp&&Object.values(r.players).every(p=>!p.hp||(!p.live&&Date.now()-p.left>SEAT_MS))){
      clearInterval(this.timer);this.timer=null;
      for(const ws of this.clients.values()){
        try{ws.send(JSON.stringify({event:'raid-wipe'}));ws.close(1000,'Wipe')}catch{}
      }
      this.clients.clear();this.r=null;this.ctx.waitUntil(this.ctx.storage.delete('battle'));
      return;
    }
    if(!r.hp){
      clearInterval(this.timer);this.timer=null;this.settling=true;
      this.ctx.waitUntil(this.finish().finally(()=>{
        for(const ws of this.clients.values())try{ws.close(1000,'Complete')}catch{}
        this.clients.clear();this.settling=false;
      }));
    }else if(r.tick%2===0){
      if(r.tick%40===0)this.persist();
      this.send();
    }
  }
  send(receipts){
    const {tick,hp,maxHp,phaseIndex,stagger,staggerMax,brokenUntil,parts,hazards,players}=this.r;
    const peers=Object.values(players).filter(p=>p.live).map(({slot,name,x,y,hp,damage,posture})=>({slot,name,x:Math.round(x),y:Math.round(y),hp,damage,posture}));
    for(const [id,ws] of this.clients){
      const {slot,x,y,hp:health,damage,share,shield,mana,angle,orbitR,posture,cd,tideShield,tideCharges}=players[id];
      try{ws.send(JSON.stringify({event:hp?'raid-state':'raid-victory',epoch:this.r.epoch,tick,hp,maxHp,phaseIndex,stagger,staggerMax,brokenUntil,parts,hazards,peers,
        me:{slot,x,y,hp:health,damage,share,shield,mana,angle,orbitR,posture,cd,tideShield,tideCharges},receipt:receipts?.[id]}))}catch{}
    }
  }
  async finish(){
    const r=this.r,key=await crypto.subtle.importKey('raw',this.secret,{name:'HMAC',hash:'SHA-256'},false,['sign']);
    const receipts={},writes={battle:r};
    for(const [playerId,p] of Object.entries(contributions(r))){
      const share=Math.min(1,Number((p.share??p.damage/r.maxHp).toFixed(12)));
      if(share<.01)continue;
      const rc={rules:'raid.v1',receiptId:crypto.randomUUID(),roomInstanceId:r.epoch,bossId:r.id,playerId,damage:p.damage,totalHp:r.maxHp,share,qualified:true,issuedAt:Date.now()};
      const sig=await crypto.subtle.sign('HMAC',key,encode.encode(JSON.stringify(rc)));
      rc.signature=Array.from(new Uint8Array(sig),v=>v.toString(16).padStart(2,'0')).join('');
      writes['rc:'+rc.receiptId]=receipts[playerId]=rc;
      writes['pending:'+playerId+':'+rc.receiptId]=rc;
    }
    // More than 64 qualified players can rotate through a long encounter.
    await this.ctx.storage.transaction(async tx=>{
      const entries=Object.entries(writes);
      for(let i=0;i<entries.length;i+=64)await tx.put(Object.fromEntries(entries.slice(i,i+64)));
    });
    this.send(receipts);
  }
}
export default {fetch(){return new Response(null,{status:404})}};
