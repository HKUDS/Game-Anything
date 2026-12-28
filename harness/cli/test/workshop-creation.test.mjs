import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {projectHost} from '../lib/project/index.mjs';
import {execute as collab} from '../lib/workshop/collab.mjs';

const root=fileURLToPath(new URL('../../../',import.meta.url));
const cli=path.join(root,'harness/cli/ga.mjs');
const zh='增加 NPC 行为树、运营活动、账号后端、协作构建、制作知识库';
const en='knowledge base, NPC behavior trees, liveops, backend and team collaboration';
const names=['knowledge.find','npc.run','liveops.preview','backend.checkpoint','collab.manifest'];
const load=file=>JSON.parse(fs.readFileSync(file));
const run=(...args)=>JSON.parse(execFileSync(process.execPath,[cli,...args,'--json'],
  {encoding:'utf8',maxBuffer:4e6,stdio:['ignore','pipe','pipe']}));
function workspace(t){
  const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'ga-workshop-flow-'));
  t.after(()=>fs.rmSync(scratch,{recursive:true,force:true}));
  return (...parts)=>path.join(scratch,...parts);
}

test('both creation modes actually run the five workshop operations and keep human edits',t=>{
  const p=workspace(t);
  for(const [mode,text] of [['native',zh],['guided',en]]){
    const project=p(mode);
    const kit=run('start',project,text,'--mode',mode,'--again','--offline').creationKit;
    assert.deepEqual(kit.tools,names);
    const bundle=p(mode,kit.directory);
    const get=name=>load(path.join(bundle,name));
    const play=get('npc/session.json');
    assert.deepEqual(play.world,get('knowledge/recipe.json').world);
    assert.ok(play.trace.length&&get('npc/replay.json').verified);
    assert.deepEqual(get('backend/checkpoint.json'),play.state);
    assert.equal(get('liveops/preview.json').after.total,10);
    const build=collab('build',get('collab/manifest.json'),bundle);
    assert.ok(build.rebuilt.includes('backend/checkpoint.json'));
    const next=run('next',project,'--offline').creationKit;
    assert.deepEqual(next,kit);
    fs.writeFileSync(path.join(bundle,'backend/service.json'),'{}');
    assert.equal(run('next',project,'--offline').creationKit.state,'edited');
    assert.deepEqual(get('backend/service.json'),{});
  }
});

test('installed CLI surface, opt-out and explicit trust are independent of recipe data',async t=>{
  const p=workspace(t),host=projectHost();
  const found=run('project','capabilities','--all','--brief',zh);
  assert.deepEqual(found.routes.builders.map(b=>b.tool+'.'+b.operation),names);
  assert.equal(found.creation.filter(r=>r.domain==='workshop').length,5);
  const safe=host.compose('NPC behavior without backend or liveops');
  assert.deepEqual(safe.builds.map(x=>x.tool),['npc']);
  assert.equal(run('start',p('optout'),en,'--again','--offline','--recipe','none').creationKit,undefined);
  assert.throws(()=>host.compose({jobs:[{tool:'backend',operation:'serve'}]}),/Invalid operation/);
  assert.throws(()=>host.compose({jobs:[{tool:'npc',input:{trusted:true}}]}),/Unexpected field/);
  assert.throws(()=>host.compose({jobs:[{tool:'collab',input:{assets:[{path:'../escape'}]}}]}),/Unsafe/);
  await assert.rejects(host.exerciseWorkshop(p('optout'),names),/trusted-package/);
  assert.throws(()=>run('project','compose','--brief',zh,'--trusted-package','--out',p('fail')));
  assert.ok(!fs.existsSync(p('fail')));
});

test('existing game controller, asset inventory, trusted play, save, analytics and release replay',t=>{
  const p=workspace(t),project=p('source');
  fs.cpSync(path.join(root,'games/bridge'),project,{recursive:true});
  assert.throws(()=>projectHost().compose(zh,{dir:project,out:p('source','game','trial')}),/outside game/);
  fs.symlinkSync(p('source','game'),p('alias'),'dir');
  assert.throws(()=>run('project','compose','--dir',project,'--brief',zh,'--trusted-package','--out',p('alias','trial')));
  assert.ok(!fs.existsSync(p('alias','trial')));
  const files=collab('manifest',{},project);
  const original=collab('snapshot',files,project);
  const kit=run('start',project,zh,'--offline').creationKit;
  assert.equal(kit.state,'built');
  assert.ok(!kit.trial);
  const dir=p('source',kit.directory);
  assert.equal(load(path.join(dir,'npc/controller.json')).project,'bridge');
  assert.deepEqual(load(path.join(dir,'collab/manifest.json')),files);
  const trial=run('next',project,'--offline','--trusted-package','--informed').creationKit.trial;
  assert.ok(trial.replay.verified&&trial.restored&&trial.verdict.success);
  assert.equal(trial.build.reused,files.assets.length);
  assert.equal(trial.ingest.origin,'simulation');
  assert.ok(trial.ingest.added>0);
  assert.equal(trial.report.segments[0].funnel.at(-1).count,1);
  assert.deepEqual(collab('snapshot',files,project),original);
  assert.ok(!fs.existsSync(p('source','.ga-workspace')));
  assert.throws(()=>run('project','compose','--input',path.join(dir,'recipe.json')));
  const copy=run('project','compose','--dir',project,'--input',path.join(dir,'recipe.json'),'--out',p('copy'));
  assert.equal(copy.digest,load(path.join(dir,'build.json')).digest);
});

test('only intact local kit files qualify as flow records and remain excluded from release',async t=>{
  const p=workspace(t),project=p('mobile');
  const {localKitFiles}=await import('../../capabilities/creation.mjs');
  const {packageLayoutProblems}=await import('../lib/package-layout.mjs');
  const kit=run('start',project,'mobile touch controls','--offline','--again').creationKit;
  const name=kit.directory+'/web/index.mjs',extra=kit.directory+'/web/extra.mjs';
  assert.ok(localKitFiles(project).has(name));
  assert.ok(packageLayoutProblems(project,load(p('mobile','ga.json'))).includes(name));
  fs.writeFileSync(path.join(project,extra),'untracked');
  assert.ok(!localKitFiles(project).has(extra));
  fs.appendFileSync(path.join(project,name),'// changed');
  assert.ok(!localKitFiles(project).has(name));
  fs.mkdirSync(p('mobile','production','kit-deadbeefdeadbeef'));
  fs.writeFileSync(p('mobile','production','kit-deadbeefdeadbeef','build.json'),'{}');
  assert.equal(localKitFiles(project).size,0);
});

test('binding a real game changes project inputs without invalidating or silently updating the kit',async t=>{
  const p=workspace(t),project=p('garden');
  fs.cpSync(path.join(root,'games/garden'),project,{recursive:true});
  const {localKitFiles}=await import('../../capabilities/creation.mjs');
  const original=fs.readFileSync(p('garden','game/index.html'));
  const kit=run('start',project,zh+'、触控、声音、双语字幕','--offline').creationKit;
  const receipt=kit.directory+'/callbacks.json';
  assert.equal(run('project','bind',project).callbacks.state,'linked');
  const next=run('next',project,'--offline','--trusted-package').creationKit;
  assert.equal(next.callbacks.state,'linked');
  assert.ok(next.trial.replay.verified);
  assert.ok(next.projectInputsChanged.includes('collab'));
  assert.ok(localKitFiles(project).has(receipt));
  assert.equal(run('project','bind',project,'--undo').callbacks.state,'disabled');
  assert.deepEqual(fs.readFileSync(p('garden','game/index.html')),original);
  assert.ok(localKitFiles(project).has(receipt));
  const dir=path.join(project,kit.directory);
  const file=load(path.join(dir,'build.json')).builds.find(b=>b.tool==='collab').files[0];
  fs.appendFileSync(path.join(dir,'collab',file),' ');
  assert.equal(run('next',project,'--offline').creationKit.state,'edited');
  assert.ok(!localKitFiles(project).has(receipt));
});
