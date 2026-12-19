(function(g){
'use strict';
const peers=new Map();
let ws,scope='',retry=0,attempt=0,sent=0,last='',next=0,hello=false,until=0;
let guardian=null;
let hidden=false,state='offline';
try{hidden=localStorage.getItem('petal-hide-world')==='1'}catch{}
const stop=()=>{
 const old=ws;ws=null;scope='';last='';sent=retry=attempt=until=0;hello=false;peers.clear();guardian=null;state='offline';
 if(old)old.close();
};
function tick(owner,zone,x,y){
 const now=performance.now();
 if(!owner||hidden||document.hidden){if(scope)stop();return}
 if(scope!==owner+':'+zone){stop();scope=owner+':'+zone;next=0}
 if(now<next)return;
 next=now+50;
 for(const [k,p] of peers)if(now-p.at>6200)peers.delete(k);
 if(!ws&&now>=retry){
  const u=new URL('/api/world/'+zone,location.href);u.protocol=location.protocol==='https:'?'wss:':'ws:';
  let s;try{s=ws=new WebSocket(u,'petal-world-v1')}catch{state='retry';retry=now+10000;return}
  state='connecting';
  s.onclose=()=>{if(ws!==s)return;ws=null;state='retry';peers.clear();guardian=null;last='';retry=performance.now()+Math.min(30000,1000*2**Math.min(attempt++,5))};
  s.onmessage=e=>{
   if(ws!==s)return;
   let v;try{v=JSON.parse(e.data)}catch{return}
   if(v.event==='guardian'){
    guardian={x:v.x,y:v.y,hp:v.hp,expires:performance.now()+v.remaining,hit:performance.now()};return;
   }
   if(v.event==='ready'){state='online';attempt=0;return}
   if(v.event==='peer-left'){peers.delete(v.id);return}
   if(v.event!=='move'||!Number.isFinite(v.x)||!Number.isFinite(v.y))return;
   const t=performance.now(),prior=peers.get(v.id);
   peers.set(v.id,{x:v.x,y:v.y,zone,at:t,id:v.id,hello:v.hi?t+2600:prior?.hello||0,bloom:v.bloom?t+2000:prior?.bloom||0,
    fromX:prior?.x??v.x,fromY:prior?.y??v.y});
   if(v.bloom)until=t+2000;
  };
 }
 if(state!=='online'||ws.readyState!==1||ws.bufferedAmount>4096)return;
 const px=Math.round(x),py=Math.round(y),key=px+','+py;
 if(now-sent<(key===last&&!hello?2000:200))return;
 ws.send(JSON.stringify({x:px,y:py,hi:hello}));last=key;sent=now;hello=false;
}
function toggle(){hidden=!hidden;stop();try{localStorage.setItem('petal-hide-world',hidden?'1':'0')}catch{}}
function greet(){if(state==='online')hello=true}
addEventListener('pagehide',stop);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
g.PetalWorld=Object.freeze({tick,stop,toggle,greet,peers,
 get guardian(){return guardian?.expires>performance.now()?guardian:null},
 get status(){return hidden?'hidden':state},get blooming(){return performance.now()<until}});
})(globalThis);
