import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, writeFileSync, rmSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {loadReuseCatalog} from '../lib/reuse.mjs';
import {discoverCapabilities} from '../lib/discovery/index.mjs';

const catalog = JSON.parse(readFileSync(new URL('../../contracts/examples/catalog.json',import.meta.url)));
test('R1 identity, bilingual discovery, empty results and feedback injection', async()=>{
  const result = await discoverCapabilities('调查证据 鱼群 排队 音乐',{catalog});
  assert.equal(result.catalogRevision,catalog.revision);
  assert.deepEqual(new Set(result.candidates.map(x=>x.kind)),new Set(['game','generator','system']));
  assert.equal((await discoverCapabilities('zzzzxyz',{catalog})).status,'empty');
  await assert.rejects(discoverCapabilities('fish',{catalog:{...catalog,modules:[]}}),/revision/);
  await assert.rejects(discoverCapabilities('fish',{catalog:{...catalog,schemaVersion:2}}),/version/);
});
test('offline never fetches, default cache corruption degrades visibly',async t=>{
  const cacheDir=mkdtempSync(path.join(os.tmpdir(),'ga-cache-'));
  t.after(()=>rmSync(cacheDir,{recursive:true}));
  const siteFile=path.join(cacheDir,'site.json');
  const url='https://example.invalid/index.json';
  writeFileSync(siteFile,JSON.stringify({reuseCatalogUrl:url}));
  let calls=0;
  const opts={siteFile,cacheDir,env:{},fetch:async()=>{calls++;return Response.json(catalog)}};
  await loadReuseCatalog(undefined,opts);
  opts.offline=true;
  assert.equal((await loadReuseCatalog(undefined,opts)).cached,true);
  await assert.rejects(loadReuseCatalog(url,opts),/Offline/);
  const {sha256}=await import('../lib/reuse-files.mjs');
  writeFileSync(path.join(cacheDir,sha256(url)+'.json'),'{');
  assert.match((await loadReuseCatalog(undefined,opts)).unavailable,/cache/);
  assert.equal(calls,1);
});

import {fileURLToPath} from 'node:url';
import {adoptCapability,deriveCapability,inspectSource,compose,adapt} from '../lib/discovery/index.mjs';
import {inspectReuse} from '../lib/reuse.mjs';
test('real queue source changes capacity, keeps its licence and detects unrequested edits',async t=>{
  const project=mkdtempSync(path.join(os.tmpdir(),'ga-derive-'));
  t.after(()=>rmSync(project,{recursive:true}));
  writeFileSync(path.join(project,'ga.json'),'{"id":"roads"}');
  const r=catalog.capabilities.find(x=>x.id==='traffic-queues');
  const root=fileURLToPath(new URL('../../../',import.meta.url));
  const info=await inspectSource(r,{root});
  assert.deepEqual(info.previews,[]);
  const installed=await adoptCapability(project,r,{catalog,root:path.join(root,'harness/reuse')});
  const file=path.join(project,installed.installedEntry);
  const text=readFileSync(file,'utf8');
  const derived=await deriveCapability(project,installed,{id:'slow-queues',changes:{'index.mjs':text.replace('SAT = 1800','SAT = 900')}});
  const sample=async file=>(await import(file)).create().approach({cycle:60,junctions:[{queues:[0]}]},0,0,500,30).cap;
  assert.equal(await sample(file),1800);
  assert.equal(await sample(path.join(project,derived.source.entry)),900);
  assert.equal(derived.lineage.at(-1).revision,r.source.revision);
  assert.equal(inspectReuse(project).modules[0].installed,true);
  writeFileSync(file,text+' ');
  assert.equal(inspectReuse(project).modules[0].installed,false);
  await assert.rejects(deriveCapability(project,installed,{id:'other'}),/changed/);
});
test('parameter bounds and lifecycle of borrowed clock',async()=>{
  const resource={parameters:[{name:'speed',type:'number',min:1,max:3}]};
  assert.throws(()=>adapt(resource,{other:1}),/Unsupported/);
  assert.throws(()=>adapt(resource,{speed:0}),/Invalid/);
  const clock={tick:0};
  const disposed=[];
  const group=await compose({clock},[1,3].map(speed=>({resource,values:{speed},create(ctx,p){
    return {update(){ctx.clock.tick+=p.speed},dispose(){disposed.push(p.speed)}};
  }})));
  group.update(0,1);
  assert.equal(clock.tick,4);
  group.dispose(); group.dispose();
  assert.deepEqual(disposed,[3,1]);
});

test('standalone R1 source without a reviewed row, shared archive and rollback',async t=>{
  const {execFileSync}=await import('node:child_process');
  const {mkdirSync}=await import('node:fs');
  const {moduleTree,sha256}=await import('../lib/reuse-files.mjs');
  const {revisionOf}=await import('../lib/discovery/cache.mjs');
  const {installReuse}=await import('../lib/reuse.mjs');
  const root=mkdtempSync(path.join(os.tmpdir(),'ga-r1-'));
  t.after(()=>rmSync(root,{recursive:true}));
  writeFileSync(path.join(root,'ga.json'),'{"id":"project"}');
  const dir=path.join(root,'src');
  mkdirSync(dir);
  writeFileSync(path.join(dir,'LICENSE'),'MIT License');
  for (const name of ['x','y']) writeFileSync(path.join(dir,name+'.mjs'),'export const value=1;');
  const zip=path.join(root,'src.zip');
  execFileSync('zip',['-q',zip,'LICENSE','x.mjs','y.mjs'],{cwd:dir});
  const bytes=readFileSync(zip);
  const archive={url:'src.zip',bytes:bytes.length,sha256:sha256(bytes)};
  const capabilities=['x','y'].map(id=>({schemaVersion:1,id,kind:'algorithm',title:id,domain:'math',capabilities:['value'],
    source:{entry:id+'.mjs',game:'test',author:null,revision:moduleTree(dir),editable:true},
    license:{code:'MIT',file:'LICENSE'},lineage:[],archive}));
  const index={schemaVersion:1,version:1,modules:[],starters:[],capabilities};
  const select=()=>({index:{...index,revision:revisionOf(index)},root});
  capabilities[1].source.entry='missing.mjs';
  await assert.rejects(installReuse(root,['x','y'],select()),/missing/);
  assert.equal(inspectReuse(root).modules.length,0);
  capabilities[1].source.entry='y.mjs';
  archive.bytes++;
  await assert.rejects(installReuse(root,['x'],select()),/checksum/);
  archive.bytes--;
  const installed=await adoptCapability(root,capabilities[0],{catalog:select()});
  assert.equal(inspectReuse(root).modules[0].reviewed,false);
  const copy=await deriveCapability(root,installed,{changes:{'x.mjs':'export const value=2;'},id:'copy'});
  assert.equal(copy.archive,undefined);
  assert.equal((await import(path.join(root,copy.source.entry))).value,2);
});

test('present preview files resolve under the source root, with dependency and feedback reasons',async()=>{
  const {compatibility}=await import('../lib/discovery/index.mjs');
  const root=fileURLToPath(new URL('../../../',import.meta.url));
  const r={...catalog.capabilities[1],previews:['games/hanzi/game/assets/style-ink-and-paper/cart.png',
    'games/hanzi/game/assets/style-ink-and-paper/contact.ogg']};
  const {previews}=await inspectSource(r,{root});
  assert.equal(previews.length,2);
  assert.equal(readFileSync(previews[1].file).subarray(0,4).toString(),'OggS');
  assert.equal(readFileSync(previews[0].file).subarray(1,4).toString(),'PNG');
  await assert.rejects(inspectSource({...r,previews:['../outside']},{root}),/Invalid/);
  const runtime={dependencies:{renderer:'1.1'}};
  assert.equal(compatibility({runtime},{renderer:'1.0'}).compatibility,'incompatible');
  assert.equal(compatibility({runtime}).compatibility,'unknown');
  assert.equal(compatibility({runtime},{renderer:'1.1'}).compatibility,'compatible');
  const result=await discoverCapabilities('fish',{catalog,feedback:{uses:[]},
    rankWithFeedback:rows=>rows.map(row=>({...row,reason:'Test adapter'}))});
  assert.equal(result.candidates[0].reason,'Test adapter');
});
