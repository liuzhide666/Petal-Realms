/* Catalog and drift guard for the current source, independent from frozen historical receipts. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),catalogPath=path.join(root,'docs/manual/RUNTIME_CATALOG.json');
const read=p=>fs.readFileSync(path.join(root,p),'utf8'),json=p=>JSON.parse(read(p));
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
function listFiles(dir,filter){
 return fs.readdirSync(path.join(root,dir),{recursive:true,withFileTypes:true})
  .filter(f=>f.isFile()&&filter(f.name)).map(f=>path.relative(root,path.join(f.parentPath,f.name)).split(path.sep).join('/'));
}
function buildCatalog(){
 const names=[
  ...listFiles('site',n=>/\.(html|js|css|json)$/.test(n)||n==='_headers'),
  ...listFiles('functions',n=>n.endsWith('.js')),
  'wrangler.jsonc','package.json','package-lock.json',
  'docs/standard/ruleset.json','docs/standard/mechanisms.json','docs/standard/V5.22_JOURNEY.md','docs/standard/V5.23_FRONTIER.md','docs/standard/V5.24_CHRONICLE.md'
 ].sort();
 const files=names.map(file=>{const b=fs.readFileSync(path.join(root,file));return{path:file,bytes:b.length,sha256:hash(b)}});
 const namedFunctionAnchors=[];
 for(const file of names.filter(p=>/^(site|functions)\//.test(p)&&/\.(js|html)$/.test(p))){
  const source=read(file);
  for(const m of source.matchAll(/\b(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g)){
   namedFunctionAnchors.push({path:file,name:m[1],line:source.slice(0,m.index).split('\n').length});
  }
 }
 const html=read('site/index.html'),context={};
 for(const file of ['site/rules.js','site/journey.js','site/trials.js','site/frontier.js','site/frontier-world.js','site/expansion.js','site/chronicle-content.js','site/chronicle.js'])vm.runInNewContext(read(file),context,{filename:file});
 vm.runInNewContext(html.slice(html.indexOf('const rarity='),html.indexOf('const SHRINE_TYPES='))+
  html.match(/^const SLOT_MILESTONES=[^\n]+/m)[0]+html.match(/^function xpNeed\([^\n]+/m)[0]+
  '\nglobalThis.data={rarity,pets,mobs,zones,TALENTS,quests:QUESTS,guardians:GUARDIANS,slots:SLOT_MILESTONES,'+
  'progression:[1,5,12,20,30,60,61,120,998,999].map(level=>({level,xp:xpNeed(level),talents:talentEarned(level)}))};',context);
 const version=json('package.json').version,rules=json('docs/standard/ruleset.json'),mechanismContracts=json('docs/standard/mechanisms.json');
 const f=context.PetalFrontier,world=context.PetalFrontierWorld;
 const frontier=JSON.parse(JSON.stringify({ruleset:f.RULESET,regions:f.regions,wings:f.wings,
  monsters:world.enemies,petals:world.petals,types:f.kinds,specializations:f.lines,events:f.anomalies,
  progression:[1,30,61,120,600,900,999].map(level=>({level,need:f.xpNeed(level),points:f.points(level)})),
  samples:[[620,'champion',.65],[760,'guardian',.7],[999,'apex',1]].map(([level,kind,affix])=>({
   level,kind,stats:f.monsterStats(level,kind,affix),trialTails:f.lootTails(level,kind,affix,true),liveTails:f.lootTails(level,kind,affix,false)
  }))}));
 const e=context.PetalExpansion;
 const expansion=JSON.parse(JSON.stringify({pilots:e.PILOT_ZONES,classicZones:e.STAGE4_CLASSIC_ZONES,
  frontierBranches:e.FRONTIER_BRANCHES,variants:e.VARIANT_PETALS,ecology:e.ECOLOGY_CATALOG,bossPhases:e.BOSS_PHASES,
  classicFieldSpawn:e.CLASSIC_FIELD_SPAWN,classicFieldBands:[100,200,300],
  auroraWings:Object.fromEntries(Object.entries(e.AURORA_WINGS).map(([id,wing])=>[id,{
   ...wing,geometry:e.auroraGeometry(id,f.geometry(id,true))
  }])),auroraRelics:e.AURORA_RELICS,auroraRelicRank:e.AURORA_RELIC_RANK,
  nectarRecovery:e.NECTAR_RECOVERY}));
 const C=context.PetalChronicle,book=C.catalog();
 const chronicle=JSON.parse(JSON.stringify({format:C.FORMAT,activeLimit:C.LIMIT,
  tasks:book.list.length,main:book.list.filter(q=>q.kind==='story').length,side:book.list.filter(q=>q.kind==='side').length,
  zones:Object.keys(book.regions),sites:Object.values(book.regions).reduce((n,z)=>n+z.sites.length,0),objectiveTypes:Object.keys(C.verbs),
  examples:[book.get('m.garden.clue'),book.get('s.garden.a.relay.2')],
  awardExamples:[60,1000,1000000].map(need=>({need,main:C.previewXP(book.get('m.eclipse.reply'),{day:1,xp:0},need,1).gain,
   side:C.previewXP(book.get('s.eclipse.a.watch.3'),{day:1,xp:0},need,1).gain}))}));
 assert.equal(version,rules.version);assert.equal(version,mechanismContracts.ruleset);
 assert.deepEqual(JSON.parse(JSON.stringify(context.PetalRules.config)),rules);
 return {schema:1,version,scope:'Active executable assets, versions, rules and named declarations; lexical anchors omit anonymous callbacks.',
  fileCount:files.length,files,namedFunctionAnchors,
  definitions:JSON.parse(JSON.stringify(context.data)),
  journey:{maxLevel:context.PetalJourney.maxLevel,stackLimit:context.PetalJourney.stackLimit,batchLimit:context.PetalJourney.batchLimit,
   trials:JSON.parse(JSON.stringify({limits:context.PetalTrials.limits,modes:context.PetalTrials.modes}))},
  frontier,expansion,chronicle,rules,mechanismContracts};
}
function assertCatalog(actual,expected=buildCatalog()){
 assert.deepEqual(actual.definitions,expected.definitions,'Catalog definitions differ from executable source');
 assert.deepEqual(actual.namedFunctionAnchors,expected.namedFunctionAnchors,'Catalog function inventory is incomplete or changed');
 assert.deepEqual(actual,expected,'Runtime catalog changed; review source and run node scripts/build-runtime-catalog.cjs');
}
module.exports={buildCatalog,assertCatalog,catalogPath};
if(require.main===module){
 const fresh=buildCatalog();
 if(process.argv.includes('--check'))assertCatalog(JSON.parse(fs.readFileSync(catalogPath,'utf8')),fresh);
 else fs.writeFileSync(catalogPath,JSON.stringify(fresh,null,2)+'\n');
 console.log('Current catalog: '+fresh.fileCount+' source files, '+fresh.namedFunctionAnchors.length+' named declarations');
}
