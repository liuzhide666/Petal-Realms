/* Optional shore walk in the real Ocean. No save writes or resource credits. */
(()=>{'use strict';
const points=Object.freeze([[-535,590],[-430,700],[-265,700],[0,730],[230,650],[450,650],[-760,505],[-650,790],[670,660]]);
const west=-330,east=285,north=-112,south=112;
const halfWidth=440,halfHeight=230,duration=150;
const radius=64;
function separ(o,a,b){
 const vx=b.x-a.x,vy=b.y-a.y,l=vx*vx+vy*vy;
 const d=l?Math.max(0,Math.min(1,((o.x-a.x)*vx+(o.y-a.y)*vy)/l)):0;
 return Math.hypot(o.x-(a.x+vx*d),o.y-(a.y+vy*d));
}
function locate(rocks,bounds,camp,body){
 const width=bounds.width,height=bounds.height;
 for(const [dx,dy] of points){
  const x=camp.x+dx,y=camp.y+dy;
  if(x-halfWidth<120||x+halfWidth>width-120||y-halfHeight<120||y+halfHeight>height-120)continue;
  const at=(dx,dy)=>({x:x+dx,y:y+dy});
  const segments=[[camp,at(west,0)],[at(west,0),at(west,north)],[at(west,north),at(east,north)],[at(east,north),at(east,0)],[at(west,0),at(west,south)],[at(west,south),at(east,south)],[at(east,south),at(east,0)]];
  if(segments.every(([a,b])=>rocks.every(o=>separ(o,a,b)>o.r+Math.max(26,body)+5)))return Object.freeze({cx:x,cy:y,start:at(west,0)});
 }
 return null;
}
function ready(site,p){return site&&Math.hypot(p.x-site.start.x,p.y-site.start.y)<=radius;}
function begin(site,p,time,seed=620){
 if(!ready(site,p))return null;
 return {site,start:time,active:globalThis.PetalShoalTrial.create(site.cx,site.cy,seed)};
}
function clock(run,time){return Math.max(0,time-run.start);}
function step(run,p,time){
 const {cx,cy}=run.site,elapsed=clock(run,time);
 if(elapsed>duration)return 'timeout';
 if(Math.abs(p.x-cx)>halfWidth||Math.abs(p.y-cy)>halfHeight)return 'left';
 globalThis.PetalShoalTrial.bound(run.active,p,elapsed);
 return null;
}
function act(run,p,time){return globalThis.PetalShoalTrial.act(run.active,p,clock(run,time))}
function can(run,p,time){return globalThis.PetalShoalTrial.can(run.active,p,clock(run,time))}
function draw(c,run,time,decor){globalThis.PetalShoalTrial.draw(c,run.active,clock(run,time),decor,halfHeight)}
function status(run,time){return globalThis.PetalShoalTrial.status(run.active,clock(run,time))}
function finish(run,time,outcome){return Object.freeze({outcome,elapsedTicks:Math.round(clock(run,time)*60),sample:globalThis.PetalShoalTrial.receipt(run.active)})}
const labels=Object.freeze({done:'已在两岸对账',left:'走出支路，已安全中止',cancelled:'主动结束支路',timeout:'超过本次 150 秒限时',defeated:'途中阵亡，未完成',travelled:'跨区已结束支路'});
globalThis.PetalOpenShoal=Object.freeze({locate,ready,begin,step,act,can,draw,status,finish,labels,halfWidth,halfHeight});
})();
