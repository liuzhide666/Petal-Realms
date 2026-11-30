import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES
 ?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');

const probe=`window.__actionBounds=()=>{
 const dt=1/60,checks={};
 const eq=(name,actual,expected)=>{checks[name]={actual,expected}};
 const setup=()=>{
  game.guest=true;game.user='qa-action';
  initGame(null);game.paused=false;game.time=4;game.settings.movement='keyboard';
  game.nextSpawn=Infinity;game.nextEventAt=Infinity;game.portalCool=100;
  const map=game.mapData[game.zone],enemy=map.living.find(m=>!mobs[m.t].guardian&&!m.classicField);
  map.rocks=[];map.shrines=[];map.portals=[];map.living=[];
  game.slots=Array.from({length:6},()=>({t:'basic',r:0}));resetEquip();
  return {map,p:game.p,enemy};
 };
 // P0 — movement, collision, death and respawn.
 let {map,p,enemy}=setup(),x=p.x;
 keys.add('d');update(dt);keys.clear();
 eq('P0 normal movement per fixed tick',Math.round((p.x-x)*1000)/1000,4.2);
 ({map,p,enemy}=setup());p.x=p.r+27;
 keys.add('a');update(dt);keys.clear();
 eq('P0 boundary world clearance',p.x,p.r+27);
 ({map,p,enemy}=setup());x=p.x;
 Object.assign(enemy,{x,y:p.y,stunUntil:Infinity,chargeFor:0,dmg:0,hp:1e5,max:1e5});
 map.living=[enemy];update(dt);
 eq('P0 coincident center deterministic separation',p.x<x&&enemy.x>x,true);
 ({map,p,enemy}=setup());const oldStock=game.bags['basic@0'];
 game.drops=[{x:p.x,y:p.y,t:'basic',r:0,life:1,ang:0}];
 p.hp=.01;p.venomUntil=10;update(dt);
 eq('P0 fatal tick rejects simultaneous reward',[game.dead,p.hp,game.bags['basic@0']],[true,0,oldStock]);
 document.querySelector('#respawnBtn').click();
 eq('P0 combination respawn invariants',[game.dead,p.hp,p.x,p.y,game.drops.length],[false,maxHP(),cx,cy,0]);

 // P2 — collection and sustained combat resource budget.
 ({map,p,enemy}=setup());const stock=game.bags['basic@0'];
 const drop=life=>({x:p.x,y:p.y,t:'basic',r:0,life,ang:0});
 game.drops=[drop(1)];update(dt);update(dt);
 eq('P2 normal loot grants once',[game.bags['basic@0'],game.drops.length],[stock+1,0]);
 game.drops=[drop(dt)];update(dt);
 eq('P2 collection at exact expiry grants zero',[game.bags['basic@0'],game.drops.length],[stock+1,0]);
 const marks=game.equipped[0].lastHits;
 for(let i=0;i<80;i++){const id=10000+i;marks.set(id,game.time);map.living.push({id,dead:true});}
 update(dt);eq('P2 departed identities release hit state',[marks.size,map.living.length],[0,0]);
 game.bags['basic@0']=99999;
 game.drops=[drop(1),drop(dt)];for(let i=0;i<100;i++)pulse(p.x,p.y,'#ffffff',8);
 update(dt);
 eq('P2 full stock and particle burst stay bounded',[game.bags['basic@0'],game.drops.length,game.particles.length],[99999,1,220]);
 return checks;
};`;
const source=fs.readFileSync('site/index.html','utf8')
 .replaceAll('requestAnimationFrame(loop);','')
 .replace('})();</script>',probe+'\n})();</script>');
const server=http.createServer((req,res)=>{
 const {pathname}=new URL(req.url,'http://localhost');
 if(pathname.startsWith('/api/'))return res.writeHead(200,{'Content-Type':'application/json'}).end('{"account":null}');
 if(pathname==='/')return res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'}).end(source);
 const format=pathname.split('.').at(-1);
 const mime={js:'text/javascript',css:'text/css',json:'application/json'}[format];
 if(!mime||!/^\/[\w.-]+$/.test(pathname)||!fs.existsSync('site'+pathname))return res.writeHead(404).end();
 res.writeHead(200,{'Content-Type':mime}).end(fs.readFileSync('site'+pathname));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.locator('#welcomeContinue').click();
 await page.waitForFunction(()=>!document.querySelector('#authSubmit').disabled);
 const checks=await page.evaluate(()=>window.__actionBounds());
 for(const [label,{actual,expected}] of Object.entries(checks))assert.deepEqual(actual,expected,label);
 console.log(JSON.stringify(checks));
}finally{
 await browser.close();server.close();
}
