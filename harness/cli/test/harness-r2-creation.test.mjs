import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync,mkdirSync,statSync,symlinkSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {sample,providers} from '../../contracts/r2/fixtures.mjs';
import {understandIntent,discoverCapabilities,exploreCapability,exploreCatalog,composeMechanics,routeOutputs,adoptCapability} from '../lib/discovery/index.mjs';
import {recommendations} from '../lib/flow/index.mjs';
import {newProject} from '../lib/flow.mjs';
import {adoptParts,initGame} from '../lib/init.mjs';
import {loadReuseCatalog,recordAction} from '../lib/reuse.mjs';
import {checkDependencies} from '../lib/discovery/install.mjs';
import {experienceAdvice} from '../lib/flow/next.mjs';
import {playableIdentity} from '../lib/blind.mjs';
import {runtimeDigest} from '../lib/preview-runtime.mjs';
import {sha256,moduleTree} from '../lib/reuse-files.mjs';
import {fileURLToPath} from 'node:url';

const repo=fileURLToPath(new URL('../../../',import.meta.url));
const catalog=await loadReuseCatalog(undefined,{offline:true,env:{}});
const read=file=>JSON.parse(readFileSync(file));
const queue=catalog.index.modules.find(m=>m.id==='traffic-queues');
const resource={root:path.dirname(path.join(catalog.root,queue.entry)),catalogRevision:catalog.index.revision,
  capability:(await import('../lib/capabilities/index.mjs')).legacyCapability(queue)};
function project(t) {
  const root=mkdtempSync(path.join(os.tmpdir(),'r2-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  return root;
}

test('B49–53 explicit facts, sparse bilingual matches and action before incidental art',async()=>{
  const {request}=sample('gameplay-intent');
  const facts=await understandIntent(request);
  assert.equal(facts.request,request);
  assert.deepEqual(facts.resources,[]);
  assert.deepEqual(facts.choices,['先救谁','走哪条路']);
  assert.deepEqual(facts.actions,understandIntent(request.replace('手机','平板').replace('直接玩','下载')).actions);
  assert.ok(facts.basis.every(b=>request.includes(b.split(' ')[1])));
  const results=await discoverCapabilities(request,{catalog});
  assert.ok(results.candidates[0].ranking.coverage.includes('actions'));
  assert.ok(results.candidates.every(c=>!c.ranking.presentationOnly));
  assert.ok(results.limitations.some(s=>s.includes('Partial')));
  for (const q of ['排队拥堵','traffic queue congestion']) {
    const result=await discoverCapabilities(q,{catalog});
    assert.equal(result.candidates[0].id,queue.id);
  }
  assert.deepEqual((await discoverCapabilities('每次完成',{catalog})).candidates,[]);
});

test('B54–56 isolated real source, replay evidence, wrong version and missing provider',async()=>{
  const before=moduleTree(resource.root);
  let temp;
  const options={initial:{seed:5},choices:[['a'],['b']],providers:{...providers,
    previewCapability:async({root},{initial,actions})=>{
      temp=root;
      assert.notEqual(root,resource.root);
      writeFileSync(path.join(root,'scratch'),'private');
      return {steps:[{action:actions[0],before:initial,after:{value:actions[0]}}]};
    }}};
  const trial=await exploreCapability(resource,options);
  assert.equal(trial.comparison.changed,true);
  assert.equal(trial.guide.license.code,'MIT');
  assert.equal(existsSync(temp),false);
  assert.equal(moduleTree(resource.root),before);
  assert.equal((await exploreCapability(resource,{...options,providers})).comparison.code,'NOT_COMPARABLE');
  assert.equal((await exploreCapability(resource,{providers:{}})).preview.code,'MISSING_PROVIDER');
  const wrong=structuredClone(resource);
  wrong.capability.source.fileDigest='1'.repeat(64);
  await assert.rejects(exploreCapability(wrong),{code:'INVALID_SOURCE'});
  wrong.capability.source.entry='../index.mjs';
  await assert.rejects(exploreCapability(wrong),{code:'UNSAFE_PATH'});
});

test('B59–62 existing entry remains intact across guarded adoption, repeat and conflict',async t=>{
  const root=project(t);
  const request='Queue traffic';
  newProject(root,request,{mode:'native',again:true});
  mkdirSync(path.join(root,'game'));
  const main=path.join(root,'game/main.js');
  writeFileSync(main,'// original');
  await assert.rejects(adoptParts(root,[queue.id],catalog),/freeze/);
  writeFileSync(path.join(root,'requirements.json'),JSON.stringify({version:1,frozen:true,userWords:request,
    requirements:[{id:'R1',source:'user',quote:request,text:request,check:{kind:'play'}}]}));
  await adoptParts(root,[queue.id],catalog);
  const receipt=path.join(root,'game/reuse/sources.json');
  const inode=statSync(receipt).ino;
  assert.equal((await adoptParts(root,[queue.id],catalog)).unchanged,true);
  assert.equal(statSync(receipt).ino,inode);
  const c=catalog.index.capabilities.find(x=>x.id==='expedition-dispatch');
  const wrong=structuredClone(c);
  wrong.source.entry='other.mjs';
  await assert.rejects(adoptCapability(root,wrong,{catalog}),{code:'INVALID_SOURCE'});
  const found=await exploreCatalog(catalog,c,{providers:{}});
  assert.equal(found.identity.source.entry,c.source.entry);
  const dep=version=>({capability:{runtime:{dependencies:[{type:'package',name:'lib',version}]}}});
  assert.throws(()=>checkDependencies([dep('1'),dep('2')]),{code:'CONFLICT'});
  writeFileSync(path.join(root,'game/reuse/traffic-queues/index.mjs'),'modified');
  await assert.rejects(adoptParts(root,['garden-transfer',queue.id],catalog),/modified/);
  assert.equal(existsSync(path.join(root,'game/reuse/garden-transfer')),false);
  assert.equal(readFileSync(main,'utf8'),'// original');
});

test('B63 ordered phase mappings, opt-out and plans never credit execution',async t=>{
  const root=project(t);
  const plan=sample('composition');
  plan.resources=[{identity:plan.nodes[0],writes:[{name:'litres',phase:'turn',unit:'litres'}]},sample('mechanic')];
  const checked=await composeMechanics(root,plan,{providers});
  assert.equal(checked.status,'planned');
  assert.equal(routeOutputs(checked,'turn',[{litres:4}])[0].value,16);
  assert.deepEqual(routeOutputs(checked,'other',[{litres:4}]),[]);
  assert.deepEqual(routeOutputs(checked,'turn',[{litres:4}],checked.switches),[]);
  for (const conversion of ['eval(1)','identity','multiply by Infinity']) {
    plan.edges[0].conversion=conversion;
    await assert.rejects(composeMechanics(root,plan,{providers}),{code:'INVALID_SOURCE'});
  }
  assert.equal((await composeMechanics(root,{...plan,edges:[]},{providers})).status,'planned');
});

test('B64–66 project cache, explicit workspace, transfer from C and raw lesson mismatch',async t=>{
  const root=project(t);
  writeFileSync(path.join(root,'ga.json'),'{"id":"host"}');
  const opts={catalog,persist:true,context:{caseId:'other',platform:'desktop'}};
  const first=await recommendations(root,'queue',opts);
  const file=path.join(root,'qa/sessions/flow-discovery.json');
  const key=read(file).key;
  assert.equal((await recommendations(root,'queue',opts)).discovery.candidates[0].id,first.discovery.candidates[0].id);
  assert.equal(readFileSync(path.join(root,'qa/sessions/flow-creation.jsonl'),'utf8').trim().split('\n').length,1);
  mkdirSync(path.join(root,'game'));
  writeFileSync(path.join(root,'game/main.js'),'// queue');
  await recommendations(root,'queue',opts);
  assert.notEqual(read(file).key,key);
  const lesson=sample('lesson');
  assert.equal((await recommendations(root,'queue',{...opts,lessons:[lesson]})).lessons.length,0);
  const transferred=await recommendations(root,'queue',{...opts,env:{GA_LESSON_WORKSPACE:repo},providers:{
    retrieveLessons:async context=>{assert.equal(context.workspace,path.resolve(repo));return [lesson];}
  }});
  assert.equal(transferred.lessons.length,1);
  assert.equal((await recommendations(root,'queue',{catalog,context:{platform:'phone'},providers})).lessons.length,0);
});

test('B66 current observation only, verified issue and regression retest',async t=>{
  const root=path.join(project(t),'project');
  initGame(repo,root,{id:'play',title:'Play'},()=>{});
  const manifest=read(path.join(root,'ga.json'));
  const buildDigest=playableIdentity(root,manifest).digest;
  const observation={schemaVersion:1,buildDigest,runtimeDigest:runtimeDigest(manifest),platform:'desktop',
    scenario:'rush',evidence:[{path:manifest.entry,sha256:sha256(readFileSync(path.join(root,manifest.entry)))}]};
  const improvement=sample('improvement');
  improvement.after.buildDigest=buildDigest;
  improvement.regressions=['audio'];
  const opts={observation,experience:providers,improvement,recommendImprovements:()=>[]};
  const report=await experienceAdvice(root,opts);
  assert.match(report.advice[0].summary,/--observe/);
  assert.match(report.limitations[0],/audio/);
  assert.equal((await experienceAdvice(root,{...opts,context:{caseId:'other'}})).advice.length,0);
  observation.buildDigest='stale';
  assert.equal((await experienceAdvice(root,opts)).advice.length,0);
});

test('B68 event path rejects a linked destination',t=>{
  const root=project(t);
  writeFileSync(path.join(root,'ga.json'),'{}');
  symlinkSync(root,path.join(root,'qa'));
  assert.throws(()=>recordAction(root,'shown',{}),{code:'UNSAFE_PATH'});
});

import {lessonWorkspace} from '../lib/flow/context.mjs';

test('B66 workspace needs both dependency declaration and current package',t=>{
  const parent=project(t),root=path.join(parent,'project');
  mkdirSync(root);
  mkdirSync(path.join(parent,'node_modules'));
  const declaration=path.join(parent,'package.json');
  writeFileSync(declaration,'{"dependencies":{"game-anything":"1"}}');
  assert.equal(lessonWorkspace(root,{}),root);
  symlinkSync(repo,path.join(parent,'node_modules/game-anything'),'dir');
  assert.equal(lessonWorkspace(root,{}),parent);
  writeFileSync(declaration,'{}');
  assert.equal(lessonWorkspace(root,{}),root);
  assert.equal(lessonWorkspace(root,{GA_LESSON_WORKSPACE:repo}),path.resolve(repo));
});
