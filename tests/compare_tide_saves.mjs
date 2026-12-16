// Run from repository root. Argument is a clean baseline checkout. No account operations.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?
 process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');
assert.ok(process.argv[2],'Pass the baseline checkout path');
const old=path.resolve(process.argv[2]),sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const probe=`
window.restoreQA=({payload,region})=>{
 game.guest=true;game.user='save-fixture';cfAccount=null;cloudSession=null;
 const frontier=region!=='garden',q=CH.fresh();
 if(!CH.accept(q,'m.garden.arrival',()=>true))throw Error('missing chapter');
 if(payload)validateLocalProgress(payload);
 const s=payload||{...baseSave(),zone:F.anchor(region),p:{level:998,xp:3,kills:129,hp:323},
   bag:{'rose@2':5,'soil@3':4,'prism@2':6},protectedPetals:{'soil@3':true},deck:1,
   backupSlots:[{t:'soil',r:3},{t:'prism',r:2}],journal:{garden:{kills:20,claimed:true}},
   guardians:{jungle:1,ocean:1,blacktide:1},codex:{bee:{seen:true,kills:4,maxLevel:12}},
   settings:{...DEFAULT_SETTINGS,expeditions:frontier},chronicle:q,
   ...(frontier?{frontier:{ruleset:F.RULESET,site:region}}:{})};
 const draw=crypto.getRandomValues;
 crypto.getRandomValues=b=>{b[0]=1100;return b};
 try{initGame(s);render()}finally{crypto.getRandomValues=draw}
 const map=game.mapData[game.zone];
 return {save:currentSaveSnapshot(),zone:game.zone,random:game.random.snapshot(),
  rocks:map.rocks.map(o=>[o.x,o.y,o.r]),portals:map.portals.map(p=>[p.x,p.y,p.r]),
  skills:game.skills,mobs:map.living.map(m=>[m.t,m.x,m.y,m.r,m.hp])};
};`;
const browser=await chromium.launch({executablePath:process.env.PETAL_CHROMIUM,args:['--no-sandbox']});
const errors=[];
async function restore(root,region,payload){
 const p=await browser.newPage();
 p.on('pageerror',e=>errors.push(e.message));
 const dir=path.join(root,'site');
 const version=JSON.parse(fs.readFileSync(path.join(dir,'release.json'),'utf8')).version;
 const html=fs.readFileSync(path.join(dir,'index.html'),'utf8')
  .replaceAll('requestAnimationFrame(loop);','').replace('})();</script>',probe+'\n})();</script>');
 await p.route('**/*',r=>{
  const name=new URL(r.request().url()).pathname;
  if(name==='/')return r.fulfill({contentType:'text/html;charset=utf-8',body:html});
  if(name.startsWith('/api/'))return r.fulfill({json:{account:null}});
  const file=path.join(dir,path.basename(name));
  return fs.existsSync(file)?r.fulfill({path:file}):r.abort();
 });
 await p.goto('https://fixture.invalid/');
 await p.locator('#welcomeContinue').click();
 await p.waitForFunction(()=>!document.getElementById('authSubmit').disabled);
 const data=await p.evaluate(x=>restoreQA(x),{region,payload});
 await p.close();
 assert.equal(data.zone,region);assert.equal(data.random.version,version);
 delete data.random.version;
 return data;
}
try{
 for(const region of ['garden','blacktide']){
  const source=await restore(old,region);
  assert.equal(source.save.version,5);assert.ok(source.save.protectedPetals['soil@3']);
  assert.ok(source.save.chronicle.active['m.garden.arrival']);
  const previous=await restore(old,region,source.save);
  const actual=await restore('.',region,source.save);
  const back=await restore(old,region,actual.save);
  const again=await restore('.',region,back.save);
  assert.deepEqual(actual,previous);assert.deepEqual(back,previous);assert.deepEqual(again,previous);
  assert.deepEqual(actual.save,source.save);
  console.log(JSON.stringify({region,format:source.save.version,transition:'base→candidate→base→candidate',
   saveSHA256:sha(source.save),stateSHA256:sha(actual),rocks:actual.rocks.length,
   portals:actual.portals.length,mobs:actual.mobs.length,passed:true}));
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
