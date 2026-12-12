/* Flower Tide · event-driven chamber score. Timing is in eighth notes.
 * All timekeeping, buffers and user preferences live outside the simulation. */
(()=>{'use strict';
if(!globalThis.PetalTide)return;
const {prefs,region}=globalThis.PetalTide;
const ga=[
 [38, 45, 54, 61, 64],
 [35, 42, 50, 57, 62],
 [31, 43, 54, 59, 62],
 [33, 45, 52, 59, 61],
 [42, 49, 57, 62, 64],
 [31, 43, 50, 57, 59],
 [40, 47, 55, 62, 66],
 [33, 45, 52, 59, 62],
 [38, 45, 54, 61, 64],
 [37, 45, 52, 57, 64],
 [35, 42, 50, 57, 61],
 [30, 42, 52, 57, 61],
 [31, 43, 50, 59, 66],
 [40, 47, 55, 59, 62],
 [33, 45, 55, 59, 61],
 [38, 45, 54, 57, 64]];
const gb=[
 [35, 42, 50, 57, 61],
 [31, 43, 50, 54, 59],
 [38, 45, 54, 61, 64],
 [33, 45, 52, 59, 61],
 [35, 42, 50, 57, 62],
 [30, 42, 49, 57, 61],
 [31, 43, 50, 54, 59],
 [33, 40, 52, 59, 62],
 [40, 47, 55, 59, 62],
 [38, 45, 54, 59, 64],
 [31, 43, 54, 59, 62],
 [33, 45, 52, 55, 61],
 [35, 42, 50, 57, 61],
 [31, 43, 50, 59, 62],
 [33, 45, 52, 59, 62],
 [35, 42, 50, 54, 61]];
const ma=[
 [-1, -1, -1, 74, 78, 76],
 [71, -1, -1, -1, -1, 69],
 [67, -1, 71, 74, -1, -1],
 [73, -1, -1, -1, 69, -1],
 [66, -1, 69, 76, -1, 74],
 [71, -1, -1, 69, -1, -1],
 [67, -1, -1, 66, 67, 71],
 [69, -1, -1, -1, -1, -1],
 [-1, 74, -1, 78, -1, 76],
 [73, -1, -1, 76, -1, 81],
 [78, -1, -1, -1, 76, 74],
 [73, -1, 69, -1, -1, -1],
 [71, -1, 74, 81, -1, 78],
 [76, -1, 74, 71, -1, 67],
 [69, -1, 73, 76, -1, -1],
 [74, -1, -1, -1, -1, -1]];
const mb=[
 [74, -1, -1, 78, 76, -1],
 [71, -1, -1, -1, -1, -1],
 [-1, -1, -1, 69, 71, 74],
 [76, -1, -1, 73, -1, -1],
 [71, -1, 66, -1, -1, -1],
 [69, -1, -1, -1, 73, -1],
 [71, -1, 67, 62, -1, -1],
 [64, -1, -1, -1, 66, 69],
 [71, -1, -1, 74, -1, 76],
 [78, -1, 76, 74, -1, -1],
 [71, -1, -1, 69, -1, 66],
 [64, -1, -1, -1, -1, -1],
 [74, -1, -1, 78, -1, 76],
 [71, -1, -1, -1, 69, 67],
 [69, -1, 74, 76, -1, -1],
 [66, -1, -1, -1, -1, -1]];
const tunes={
 page:[ga,[
  [74,-1,78,-1,76,-1],[71,-1,-1,-1,-1,-1],[-1,-1,67,71,74,-1],[73,-1,-1,-1,-1,-1],
  [69,-1,73,-1,74,-1],[71,-1,-1,67,-1,-1],[64,-1,67,-1,71,-1],[69,-1,-1,-1,-1,-1],
  [-1,74,-1,78,76,-1],[71,-1,-1,69,-1,-1],[66,-1,71,74,-1,-1],[73,-1,-1,-1,69,-1],
  [67,-1,71,-1,74,-1],[76,-1,74,-1,-1,-1],[69,-1,73,-1,76,-1],[74,-1,-1,-1,-1,-1]
 ]],
 rain:[ga,ma],
 shoal:[gb,mb],
 leaf:[ga,[ [66,-1,69,71,-1,74],[-1,71,-1,-1,69,-1],[67,-1,-1,71,74,-1],[76,-1,-1,73,-1,-1],
  [69,-1,71,-1,66,-1],[62,-1,-1,59,-1,62],[-1,64,-1,67,-1,71],[69,-1,-1,-1,-1,-1] ]],
 clay:[gb,[ [59,-1,62,-1,-1,66],[-1,-1,64,62,-1,-1],[57,-1,61,-1,64,-1],[62,-1,-1,-1,-1,-1],
  [66,-1,-1,69,-1,71],[73,-1,-1,69,-1,66],[67,-1,66,-1,62,-1],[64,-1,-1,-1,-1,-1] ]],
 dial:[gb,[ [71,-1,-1,66,-1,-1],[-1,62,-1,-1,-1,66],[69,-1,73,-1,74,-1],[-1,-1,-1,64,-1,-1],
  [62,-1,-1,59,-1,61],[61,-1,-1,-1,-1,-1],[66,-1,67,-1,71,-1],[64,-1,-1,-1,-1,-1] ]]
};
function part(theme,bpm,lead,transpose,pulse,filter,airNote){
 return {theme,bpm,lead,transpose,pulse,filter,airNote,bars:48,beats:6};
}
const arrangements={
 title:{...part('page',120,'p',0,[],500,74),bars:16},
 garden:part('rain',168,'p',0,[1,3,5],930,74),
 aurora:part('rain',150,'h',0,[2,4],1530,81),
 ocean:part('shoal',148,'h',0,[1,4],415,66),
 reef:part('shoal',142,'h',0,[1,2,5],670,79),
 blacktide:part('shoal',128,'p',-12,[3],215,47),
 jungle:part('leaf',156,'h',-5,[1,3,4],760,62),
 canopy:part('leaf',160,'p',7,[2,5],1820,81),
 ant:part('clay',170,'p',-5,[1,3],380,57),
 desert:part('clay',144,'h',2,[1,5],1250,64),
 sewer:part('clay',162,'p',-2,[2,5],495,67),
 factory:part('clay',180,'p',-7,[1,2,4],265,50),
 hel:part('dial',146,'p',-7,[3,5],318,45),
 eclipse:part('dial',130,'g',0,[1,4],1080,83)
};
// The title audition is a single voluntary 48-second performance, never a saved preference.
const prelude=document.getElementById?.('tidePrelude');
let listening=false;
function audition(on){
 listening=on;
 if(on&&!enable())listening=false;
 if(prelude){
  prelude.setAttribute('aria-pressed',String(listening));
  prelude.textContent=listening?'Ⅱ 停止试听':'♫ 试听《翻开第一页》';
 }
 if(!listening&&nowZone==='title'){stopAll('music');playing=false;nowZone=''}
 mix()
}
if(prelude){
 prelude.hidden=prefs.silent;
 prelude.onclick=()=>audition(!listening)
}
let ctx,master,bank,loading,nowZone='',step=0,next=0,playing=false,wind,lastPoll=-1,duckUntil=0,battle=0;
const buses={},voices=new Set(),locks={},warned=new WeakSet(),landmarks=new Set();
const maxVoices={music:12,air:3,touch:2,action:6,cues:8};
const roots={p:[36,43,48,55,60,67,72,79,84],h:[55,59,62,65,69,72,76,79],g:[79]};
function mix(){
 if(prelude)prelude.hidden=prefs.silent;
 if(!ctx)return;
 const t=ctx.currentTime,active=(prefs.audio||listening)&&!prefs.silent&&!document.hidden;
 master.gain.setTargetAtTime(active?.76:0,t,.018);
 for(const [k,bus] of Object.entries(buses)){
  const mute=(!playing&&(k==='music'||k==='air'))||(listening&&k!=='music');
  const soft=k==='music'&&t<duckUntil;
  bus.gain.setTargetAtTime((mute?0:prefs[k]/100)*(soft?.26:1),t,k==='music'?.14:.025)
 }
 if(!active)stopAll();
}
function stopAll(group){
 for(const v of voices)if(!group||group===v.group){
  v.g.gain.cancelScheduledValues(ctx.currentTime);
  v.g.gain.setTargetAtTime(0,ctx.currentTime,.018);
  v.s.stop(ctx.currentTime+.09);
 }
}
function enable(){
 if((!prefs.audio&&!listening)||prefs.silent||document.hidden)return false;
 try{
  if(!ctx){
   const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
   if(!Audio)return false;
   ctx=new Audio();master=ctx.createGain();master.gain.value=0;
   const limiter=ctx.createDynamicsCompressor();
   limiter.threshold.value=-12;limiter.ratio.value=5;master.connect(limiter).connect(ctx.destination);
   for(const k of Object.keys(maxVoices)){
    buses[k]=ctx.createGain();buses[k].gain.value=0;buses[k].connect(master)
   }
   mix()
  }
  if(ctx.state!=='running')void ctx.resume().catch(()=>{});
  if(!loading&&!bank){
   loading=fetch('tide-bank.mp3?v=1.5.0').then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()})
    .then(b=>ctx.decodeAudioData(b)).then(b=>{
     if(b.duration<52.95)throw Error();
     bank=b;next=ctx.currentTime+.06;mix()
    }).catch(()=>{loading=null;if(listening){audition(false);prelude.textContent='采样未载入 · 重试'}const n=document.getElementById('tideNotice');if(n)n.textContent='乐器采样暂时不可用。可关闭后重新开启。'});
  }
  return true;
 }catch{return false}
}
function voice(group,offset,dur,gain,rate=1,delay=0,tail=.045,priority=false){
 const t=ctx.currentTime+Math.max(.002,delay),end=t+dur;
 let n=0;
 for(const v of voices)if(v.group===group&&v.end>t)n++;
 // Reserve two simultaneous voices for the warning sample and final bell.
 const cap=group==='cues'&&!priority?maxVoices.cues-2:maxVoices[group];
 if(n>=cap&&!priority)return;
 if(n>=cap){
  const old=[...voices].find(v=>v.group===group&&v.end>t&&!v.priority);
  if(!old)return;
  old.g.gain.cancelScheduledValues(ctx.currentTime);
  old.g.gain.setTargetAtTime(0,ctx.currentTime,.004);old.s.stop(ctx.currentTime+.018);old.end=t;
 }
 const s=ctx.createBufferSource(),g=ctx.createGain();
 s.buffer=bank;s.playbackRate.value=rate;g.gain.value=0;
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(gain,t+.006);
 g.gain.setValueAtTime(gain,Math.max(t+.007,end-tail));
 g.gain.exponentialRampToValueAtTime(.0001,end);
 s.connect(g).connect(buses[group]);s.start(t,offset);s.stop(end+.002);
 const v={s,g,end,group,priority};voices.add(v);
 s.onended=()=>{voices.delete(v);s.disconnect();g.disconnect()}
}
function note(bus,ins,pitch,dur,amp,delay=0){
 const arr=roots[ins],root=arr.reduce((a,b)=>Math.abs(b-pitch)<Math.abs(a-pitch)?b:a);
 const pos=arr.indexOf(root),span=ins==='p'?3:2;
 const correction=ins==='h'?[.09,.14,.14,.01,.12,.11,.09,.04][pos]:ins==='p'?.025:-.08;
 const speed=Math.pow(2,(pitch-root+correction)/12);
 voice(bus,(ins==='p'?0:ins==='h'?27:43)+pos*span,Math.min(dur,(span-.03)/speed),amp,speed,delay,Math.min(.5,dur*.43))
}
function breeze(profile){
 if(!wind){
  const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),vol=ctx.createGain();
  src.buffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
  const data=src.buffer.getChannelData(0);
  let seed=79111;
  for(let i=0;i<data.length;i++){
   seed=Math.imul(seed,1664525)+1013904223|0;
   data[i]=seed/2147483648*Math.sin(Math.PI*i/data.length);
  }
  filter.type='lowpass';vol.gain.value=.084;
  src.loop=true;src.connect(filter).connect(vol).connect(buses.air);src.start();wind={src,filter}
 }
 wind.filter.frequency.setTargetAtTime(profile.filter,ctx.currentTime,.6);
}
function barNote(z,index,dt){
 const a=arrangements[z], [chords,melody]=tunes[a.theme];
 const beat=index%6,bar=Math.floor(index/6),verse=Math.floor(bar/16),line=bar%16;
 const chord=chords[line],phrase=melody[bar%melody.length],pitch=phrase[beat];
 const pluck=(n,gain,dur,ins='h',lag=0)=>note('music',ins,n,dur,gain,dt+lag);
 if(z==='title'){
  if(beat===0)pluck(chord[0],.17,2.52,'p');
  if(beat===2&&bar%4!==3)pluck(chord[2],.095,1.75,'p');
  if(beat===4&&bar%4!==3)pluck(chord[3],.084,1.28,'h');
  if(pitch>0)pluck(pitch,.26,1.9,'p');
  return;
 }
 const short=['factory','ant','reef'].includes(z),bass=chord[0]+(a.transpose%12);
 if(beat===0)pluck(bass,battle?.20:.27,short?.91:2.38,'p');
 if(beat===3&&bar%4===2)pluck(chord[1]+a.transpose,.15,1.67,'p');
 if(a.pulse.includes(beat)&&line!==15){
  const i=(beat+verse+bar)%3+2;
  pluck(chord[i]+a.transpose,.12+beat*.009,short?.39:1.09,z==='blacktide'||z==='hel'?'p':'h',.007*(bar%3));
 }
 if(pitch>0&&!(verse===1&&bar%4===1)&&!(verse===2&&bar%4===2)&&!(line===15&&beat>0)){
  const solo=verse===1&&a.lead!=='g'&&z!=='blacktide'?(a.lead==='h'?'p':'h'):a.lead;
  const n=pitch+a.transpose+(verse===1&&line>=8?-12:0);
  pluck(n,solo==='g'?.135:.31,short?.62:1.56,solo);
  if(z==='sewer')pluck(n,.086,.7,'h',.31);
  if((z==='aurora'||z==='eclipse')&&beat===0&&bar%2===0)pluck(n+12,.086,1.18,'g',.09);
 }
 if(verse===2&&line%4===0&&beat===4)pluck(chord[3]+a.transpose+12,.118,1.45,'h');
 if(battle>0&&(beat===0||beat===3||battle>=3&&beat===5))voice('music',45,.32,.14,beat===0?.69:1.14,dt);
 if(beat===2&&bar%4===1)note('air',z==='canopy'?'g':'h',a.airNote,1,.146,dt);
 if(z==='factory'&&bar%5!==4&&(beat===0||beat===2))voice('air',46,.24,.174,beat===0?.68:1,dt);
 if((z==='sewer'||z==='jungle')&&beat===4&&bar%3===0)voice('air',46.5,.4,.26,z==='sewer'?.66:.9,dt);
 if(['ant','hel','blacktide'].includes(z)&&beat===5&&bar%2===0)voice('air',47,.48,.15,z==='hel'?.63:.48,dt);
 if(['desert','garden','ocean','reef'].includes(z)&&beat===3&&bar%4===2)voice('air',45,.89,.106,.76,dt);
}
function tick(game,active){
 if(listening&&(game.active||document.hidden||prefs.silent))audition(false);
 if(!ctx||(!prefs.audio&&!listening)||prefs.silent||document.hidden||!bank||ctx.state!=='running')return;
 if(listening){
  const t=ctx.currentTime;
  if(nowZone!=='title'){nowZone='title';playing=true;step=0;next=t+.06;mix()}
  if(next<t-.12)next=t+.015;
  if(next<=t+.12){
   if(step>=96){audition(false);return}
   barNote('title',step++,next-t);next+=.5;
  }
  return;
 }
 const t=ctx.currentTime;
 if(active!==playing){
  playing=active;
  if(playing){next=t+.06;lastPoll=-1}else{stopAll('music');stopAll('air');stopAll('action')}
  mix();
 }
 if(!active||t-lastPoll<.034)return;
 lastPoll=t;
 const map=game.mapData[game.zone],z=region(game.zone,game.p.x,map.aurora?.from);
 const a=arrangements[z];if(!a)return;
 if(nowZone!==z){stopAll('music');stopAll('air');nowZone=z;step=0;next=t+.07;breeze(a)}
 if(duckUntil&&t>=duckUntil){duckUntil=0;mix()}
 if(next<t-.12)next=t+.015;
 if(next>t+.12)return;
 const guard=map.living.find(m=>!m.dead&&m.encounter&&Math.hypot(m.x-game.p.x,m.y-game.p.y)<565);
 battle=guard?.encounter.phase||0;
 const near=map.landmarks?.find(l=>Math.hypot(l.x-game.p.x,l.y-game.p.y)<l.r+70);
 if(near&&!landmarks.has(near)){if(landmarks.size>96)landmarks.clear();landmarks.add(near);cue('discover')}
 barNote(z,step,next-t);next+=60/a.bpm;step=(step+1)%(a.bars*6)
}
const samples={
 equip:[48,.42,.49],tap:[46,.21,.24],discover:[47.5,.4,.42],seed:[48.5,.45,.62],arrival:[47,.45,.38],
 storm:[50,1,.57],barrier:[49,1,.58],alarm:[51,.49,.72],final:[47,.45,.72],return:[51.5,1.48,.69],
 volley:[47.5,.43,.47],overdrive:[45,.77,.56],heal:[49,.79,.48],retry:[46.5,.42,.48],
 light:[46,.16,.24],crit:[47,.35,.45],heavy:[46.5,.32,.52],break:[47,.42,.61],interrupt:[48,.35,.49]
};
function cue(kind){
 const sound=samples[kind];
 if(!sound||!ctx||!prefs.audio||prefs.silent||!bank||document.hidden||ctx.state!=='running')return false;
 const group=['alarm','final','return','retry','arrival','seed','discover'].includes(kind)?'cues':
  ['tap','equip'].includes(kind)?'touch':'action';
 const t=ctx.currentTime,key=['light','crit','heavy'].includes(kind)?'hit':kind;
 if((locks[key]||0)>t)return true;
 locks[key]=t+(key==='hit'?.081:kind==='tap'?.07:.16);
 if(group==='cues'){duckUntil=Math.max(duckUntil,t+(kind==='return'?2.2:.94));mix()}
 voice(group,...sound,1,0,.045,kind==='final'||kind==='alarm');
 const phrase={return:[74,78,76,71],seed:[74,78],arrival:[69],retry:[66,62],heal:[71,76],barrier:[74,81],volley:[81,83,86],overdrive:[62,69,74],final:[83]}[kind];
 if(phrase)phrase.forEach((n,i)=>note(group,kind==='final'?'g':kind==='retry'?'p':'h',n,kind==='return'?1.33:.69,.23,.03+i*(kind==='volley'?.08:kind==='return'?.36:.19)));
 return true;
}
function warning(cast){if(!warned.has(cast)){warned.add(cast);cue('final')}}
document.addEventListener('visibilitychange',()=>{if(listening&&document.hidden)audition(false);mix();if(ctx&&!document.hidden&&prefs.audio){next=ctx.currentTime+.06;lastPoll=-1}});
function unlock(){if(prefs.audio&&!prefs.silent&&(!ctx||ctx.state!=='running'))enable()}
document.addEventListener('pointerdown',unlock,{passive:true});document.addEventListener('keydown',unlock);
document.addEventListener('click',e=>{if(e.target.closest?.('button[data-panel],button.close,#mapBtn,#bagBtn'))cue('tap')});
globalThis.PetalScore=Object.freeze({arrangements,enable,mix,tick,cue,warning,
 status:()=>({ready:!!bank,zone:nowZone,step,playing,voices:voices.size,state:ctx?.state||'idle',muted:(!prefs.audio&&!listening)||prefs.silent||document.hidden})});
})();
