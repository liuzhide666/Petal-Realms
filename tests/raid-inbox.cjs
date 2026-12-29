// Real workerd sockets: one contributor disconnects before the kill.
const {Miniflare,convertV4MiniflareOptions}=require('miniflare');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
(async()=>{
  const entry=`export {RaidBossDO} from './raid-room.mjs';
    export default {fetch(req,env){
      return env.RAIDS.get(env.RAIDS.idFromName('test')).fetch(req);
    }}`;
  const mf=new Miniflare(convertV4MiniflareOptions({
    host:'127.0.0.1',port:0,compatibilityDate:'2026-10-18',
    modules:['multiplayer/_raid-test.mjs','multiplayer/raid-room.mjs','multiplayer/raid-sim.mjs','site/v3-core.js']
      .map((path,i)=>({type:'ESModule',path:resolve(path),contents:i?readFileSync(path,'utf8'):entry})),
    durableObjects:{RAIDS:{className:'RaidBossDO',useSQLite:true}}
  }));
  const clients=[];
  const post=async(path,body)=>{
    const res=await mf.dispatchFetch('http://localhost/raid/'+path,{method:'POST',body:JSON.stringify(body)});
    assert.ok(res.ok);return res.json();
  };
  try{
    for(const id of ['alice','bob']){
      const res=await mf.dispatchFetch('http://localhost/raid/public1',{headers:{
        Upgrade:'websocket','Sec-WebSocket-Protocol':'petal-raid-v1','x-raid-boss':'raid.sunlitBeetle','x-player-id':id
      }});
      assert.equal(res.status,101);
      const ws=res.webSocket;ws.accept();
      const c={ws,id,seq:0};
      ws.addEventListener('message',e=>{c.last=JSON.parse(e.data)});
      clients.push(c);
    }
    const [a,b]=clients;
    for(let i=0;i<600&&b.last?.event!=='raid-victory';i++){
      for(const c of clients){
        if(c.left)continue;
        if(c===a&&a.last?.me?.share>=.02){
          c.left=true;c.ws.close(1000,'Disconnect');continue;
        }
        c.ws.send(JSON.stringify({seq:c.seq++,x:0,y:(c.last?.me?.y??214)>108?-1:0,stance:1}));
      }
      await delay(65);
    }
    assert.ok(a.left);assert.equal(b.last?.event,'raid-victory');
    assert.equal(b.last.receipt.playerId,'bob');
    assert.equal(b.last.receipt.rules,'raid.v1');
    const resume=await mf.dispatchFetch('http://localhost/raid/public1',{headers:{
      Upgrade:'websocket','Sec-WebSocket-Protocol':'petal-raid-v1','x-raid-boss':'raid.sunlitBeetle',
      'x-player-id':'alice','x-raid-resume':a.last.epoch
    }});
    const closed=new Promise(resolve=>resume.webSocket.addEventListener('close',e=>resolve(e.code)));
    resume.webSocket.accept();
    assert.equal(await Promise.race([closed,delay(1000).then(()=>0)]),4003);
    const inbox=async playerId=>(await post('pending',{playerId})).receipts;
    const [rc]=await inbox('alice');
    assert.equal(rc.playerId,'alice');assert.ok(rc.share>=.02);
    assert.equal((await post('verify',rc)).receipt.receiptId,rc.receiptId);
    assert.deepEqual(await inbox('other'),[]);
    await post('ack',{playerId:'alice',receiptId:rc.receiptId});
    assert.deepEqual(await inbox('alice'),[]);
    assert.equal((await inbox('bob')).length,1);
    console.log('PASS workerd disconnected contributor, victory, private recovery and acknowledgment');
  }finally{
    for(const {ws} of clients)try{ws.close()}catch{}
    await mf.dispose();
  }
})().catch(e=>{console.error(e);process.exitCode=1});
