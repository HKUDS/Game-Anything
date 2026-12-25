import {openGodot} from '../lib/project/native/index.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {installBuild,inventory} from '../lib/runtime/runner.mjs';
import {runtime} from '../lib/runtime/index.mjs';
import {production} from '../lib/production/index.mjs';
import {engineInventory} from '../lib/doctor-engines.mjs';

const native={skip:!engineInventory({godotOnly:true}).godot?.supported && 'Godot required'};
const root=fileURLToPath(new URL('../lib/project/harbor/',import.meta.url));
const scene='res://port.tscn';
const pos={node:'Player',property:'position:x',key:'x'};
const trusted={trusted:true};

function folder(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ga-runtime-test-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function isolate(t) {
  const old=process.env.GA_PROJECT_DATA;
  process.env.GA_PROJECT_DATA=folder(t);
  t.after(()=>{
    if (old===undefined) delete process.env.GA_PROJECT_DATA;
    else process.env.GA_PROJECT_DATA=old;
  });
}
test('runtime stays internal and existing engine commands remain discoverable',async()=>{
  const {commands}=await import('../lib/command-meta.mjs');
  assert.equal(Object.keys(commands).some(name=>name.startsWith('runtime ')),false);
  for (const engine of ['godot','unity','unreal']) assert.ok(commands[engine+' inspect']);
});
test('inspect is static on all source layouts and runtime execution needs trust',t=>{
  const dir=folder(t);
  fs.mkdirSync(path.join(dir,'Assets'));
  fs.mkdirSync(path.join(dir,'ProjectSettings'));
  assert.equal(runtime('inspect',dir).engine,'unity');
  const ue=folder(t);
  fs.writeFileSync(path.join(ue,'Test.uproject'),'{}');
  assert.equal(runtime('inspect',ue).engine,'unreal');
  assert.equal(runtime('inspect',root).engine,'godot');
  assert.throws(()=>runtime('run',dir),{exit:3});
  assert.throws(()=>runtime('stop','../../invalid'),{exit:2});
});
test('Godot adapter input, save, restore, logs and telemetry agree',native,t=>{
  isolate(t);
  const args={...trusted,scene,node:pos.node,property:pos.property};
  const save=runtime('save',root,{...args,frames:3,action:['ui_up']});
  const restore=runtime('restore',root,{...args,save:JSON.parse(fs.readFileSync(save.snapshot)),frames:2,action:['ui_up']});
  assert.deepEqual(restore.observed.loadedSave,save.observed.save);
  assert.ok(Math.abs(restore.observed.events[0].value-(-2+5/15))<.001);
  assert.equal(restore.observed.samples.length,2);
  assert.match(runtime('logs',save.id).logs['player.log'],/Godot/);
  assert.equal(runtime('status',save.id).status,'passed');
  assert.equal(runtime('observe',root,args).observed.events.length,1);
  assert.equal(runtime('input',root,{...args,action:['ui_up']}).observed.consumed,1);
  assert.equal(runtime('telemetry',root,args).observed.samples.length,1);
});
test('cancel only a harness-owned child and confirm exit',native,async t=>{
  isolate(t);
  const start=runtime('start',root,{...trusted,scene,frames:999999,timeout:12000});
  for(let i=0;i<40 && !fs.existsSync(path.join(start.folder,'player.log'));i++)
    await new Promise(r=>setTimeout(r,100));
  assert.ok(fs.existsSync(path.join(start.folder,'player.log')));
  runtime('stop',start.id);
  const state=()=>JSON.parse(fs.readFileSync(path.join(start.folder,'status.json')));
  for(let i=0;i<40 && state().status==='running';i++) await new Promise(r=>setTimeout(r,100));
  assert.equal(state().status,'cancelled');
  assert.equal(JSON.parse(fs.readFileSync(path.join(start.folder,'exit.json'))).reason,'cancelled');
});
test('bounded exploration retains replayable observations and broken invariants',native,()=>{
  const build={root,engine:'godot'};
  const r=production('explore',{build,route:{scene,quality:'headless',stepMs:1000/60},
    observe:[pos],actions:['ui_up','ui_down'],depth:2,limit:6,frames:3,invariants:[{key:'x',max:-1.9}]},trusted);
  assert.ok(r.states>=3 && r.findings.some(f=>f.kind==='range'));
  assert.equal(production('play',{build,route:r.attempts[0].route},trusted).status,'passed');
});
test('nonzero process exit and raw logs survive replay cleanup', t=>{
  const dir=folder(t);
  const build={root:folder(t),command:[process.execPath,'-e','console.error("failure");process.exit(9)']};
  fs.writeFileSync(path.join(build.root,'marker'),'fixture');
  const result=production('repro',{destination:dir,build,route:{scene:'demo',quality:'headless',stepMs:16,
    inputs:['move'],expected:[{key:'ok',value:true}]},report:'crash'},trusted);
  assert.equal(result.failures,2);
  assert.equal(result.runs[0].incident.kind,'exit-9');
  assert.match(fs.readFileSync(path.join(result.folder,'incident-0/player.log'),'utf8'),/failure/);
  assert.ok(fs.existsSync(path.join(result.folder,'replay.json')));
  for(const run of result.runs) fs.rmSync(run.incident.folder,{recursive:true,force:true});
});

test('parameter search enforces intermediate deficits and returns a reversible table',()=>{
  const table={routes:[{route:'A',assumption:'fixed',initial:{coins:0},rows:[
    {time:1,source:'job',sink:'inventory',unit:'coins',amount:1},
    {time:2,source:'inventory',sink:'fee',unit:'coins',amount:3}]}]};
  const r=production('simulate',{table,parameters:[{coordinate:'/routes/0/rows/0/amount',values:[1,3,5,6]}],
    targets:[{route:'A',unit:'coins',min:2,max:3}]});
  assert.equal(r.selected.changes[0].after,5);
  assert.deepEqual(production('balance',{...r.selected.candidate,changes:r.selected.inverse}).candidate,table);
  assert.equal(r.trials[0].gaps.length,1);
});

test('automatic tuning measures real Godot scene edits and leaves the original untouched',native,t=>{
  const dir=folder(t);
  fs.cpSync(root,dir,{recursive:true});
  const gd=path.join(dir,'walk.gd');
  fs.writeFileSync(gd,fs.readFileSync(gd,'utf8').replace('var testing','@export var cost: int = 8\nvar testing')
    .replace('var move :=','OS.delay_msec(cost)\n\tvar move :='));
  const sceneFile=path.join(dir,'port.tscn');
  const original=fs.readFileSync(sceneFile);
  const prior=process.env.GA_PROJECT_DATA;
  process.env.GA_PROJECT_DATA=folder(t);
  t.after(()=>{ if(prior) process.env.GA_PROJECT_DATA=prior; else delete process.env.GA_PROJECT_DATA; });
  const request={baseline:{engine:'godot',root:dir},
    binding:{asset:'port.tscn',node:'Player',property:'cost'},values:[0],
    route:{scene,quality:'headless',stepMs:1000/60,inputs:[{frames:10,zone:'move',actions:['ui_up'],observe:[pos]}],
      expected:[{key:'x',value:-4/3,tolerance:.01}]}};
  const result=production('tune',request,trusted);
  assert.equal(result.selected?.label,'0',JSON.stringify(result.trials.map(t=>[t.rejected,t.report?.oldMs,t.report?.newMs])));
  assert.equal(result.trials[0].report.diagnostics.gpuMs,null);
  assert.deepEqual(result.plan.scope,['port.tscn']);
  assert.deepEqual(fs.readFileSync(sceneFile),original);
  const applied=production('tune',{...request,apply:true},trusted);
  assert.equal(applied.repair?.status,'verified',JSON.stringify(applied.repair));
  assert.notDeepEqual(fs.readFileSync(sceneFile),original);
  t.diagnostic(JSON.stringify(applied.repair));
  const project=openGodot(dir,{trusted:true,dataDir:process.env.GA_PROJECT_DATA});
  project.revert({change:applied.repair.change});
  assert.deepEqual(fs.readFileSync(sceneFile),original);
  t.diagnostic(JSON.stringify([result.trials[0].report.oldMs,result.trials[0].report.newMs]));
});

test('verify replays the same player and stops on a failing continuation',native,t=>{
  isolate(t);
  const route=value=>({scene,stepMs:1000/60,quality:'headless',
    inputs:[{zone:'move',actions:['ui_up'],frames:3,observe:[pos]}],
    expected:[{key:'x',value,tolerance:.001}]});
  const first={...route(-1.8),snapshot:[pos]};
  const verify=value=>runtime('verify',root,{...trusted,source:true,input:{first,continuation:route(value)}});
  const pass=verify(-1.6);
  assert.equal(pass.status,'passed');
  assert.equal(pass.packaged,false);
  assert.deepEqual(pass.steps.map(s=>s.frames),[3,3,3]);
  const fail=verify(-1.8);
  assert.equal(fail.exit,5);
  assert.equal(fail.status,'failed');
  assert.equal(fail.steps.at(-1).action,'restore');
  assert.ok(fail.steps.at(-1).difference);
});

test('packaged receipt cannot substitute a different field or omit frame timing',t=>{
  isolate(t);
  const dir=folder(t);
  const manifest=path.join(dir,'ga-runtime.json');
  function receipt(sample,property) {
    const data={scene:'demo',consumed:1,quality:'headless',events:[],samples:[sample],
      save:{version:1,fields:[{node:'target',key:'speed',property,value:1}]}};
    const command=[process.execPath,'-e','console.log('+JSON.stringify('GA_OBSERVATION '+JSON.stringify(data))+')','--'];
    fs.writeFileSync(manifest,JSON.stringify({schema:'ga.runtime/1',engine:'unreal',command}));
    return runtime('save',dir,{...trusted,scene:'demo',node:'target',property:'speed'});
  }
  assert.match(receipt({},'speed').message,/frame time/);
  assert.match(receipt({ms:1},'other').message,/saved state/);
});

test('CLI carries a discovered invariant through reproduction, repair and regression',native,t=>{
  const dir=folder(t);
  const broken=path.join(dir,'broken');
  fs.cpSync(root,broken,{recursive:true});
  const script=path.join(broken,'walk.gd');
  const source=fs.readFileSync(script,'utf8');
  fs.writeFileSync(script,source.replace('move.y * 4','move.y * 0'));
  const command=(op,input,args,exit)=>{
    const p=spawnSync(process.execPath,[fileURLToPath(new URL('../ga.mjs',import.meta.url)),
      'production',op,input,...args,'--trusted-package','--json'],{encoding:'utf8'});
    assert.equal(p.status,exit,p.stderr+p.stdout.slice(0,400));
    return JSON.parse(p.stdout);
  };
  const request=path.join(dir,'request.json'), trace=path.join(dir,'trace.json'), ref=path.join(dir,'ref.json');
  fs.writeFileSync(request,JSON.stringify({build:{root:broken,engine:'godot'},
    route:{scene,quality:'headless',stepMs:1000/60},actions:['ui_up'],observe:[pos],frames:3,depth:1,
    invariants:[{key:'x',min:-1.9}]}));
  const exploration=command('explore',request,['--out',trace],5);
  assert.equal(exploration.findings[0].kind,'range');
  const args=['--finding','0'];
  const report=command('repro',trace,[...args,'--out',ref,'--destination',dir],5);
  assert.equal(report.failures,2);
  assert.deepEqual(report.route.expected,[{key:'x',min:-1.9}]);
  const repair=[...args,'--reference',ref,'--repair'];
  assert.equal(command('repro',trace,[...repair,root],0).status,'passed');
  assert.equal(command('repro',trace,[...repair,broken],5).failures,2);
  fs.writeFileSync(script,source);
  assert.match(command('repro',trace,args,4).message,/build changed/);
  assert.match(command('repro',path.join(report.folder,'replay.json'),[],4).message,/build changed/);
});

test('range assertions reject ambiguous or empty gameplay checks before running',native,()=>{
  const build={root,engine:'godot'};
  for (const check of [{min:1,max:0},{max:null},{value:1,min:0},{present:true},{min:0,tolerance:1}]) {
    assert.throws(()=>production('play',{build,route:{scene,quality:'headless',stepMs:16,
      inputs:[],expected:[{key:'x',...check}]}},trusted),{exit:2});
  }
});

test('persistent player holds state between calls, restores and closes',native,async t=>{
  isolate(t);
  const {openSession}=await import('../lib/runtime/session.mjs');
  const session=openSession({root,engine:'godot'},{trusted:true,scene});
  try {
    const request={inputs:[{zone:'go',actions:['ui_up'],frames:3,observe:[pos]}],snapshot:[pos]};
    const pending=session.step(request);
    await assert.rejects(session.step(request),/busy/);
    const first=await pending;
    await new Promise(resolve=>setTimeout(resolve,150));
    const second=await session.step(request);
    const again=await session.step({...request,save:first.observed.save});
    assert.equal(first.pid,again.pid);
    assert.equal(second.pid,again.pid);
    assert.deepEqual(again.observed.loadedSave,first.observed.save);
    for (const r of [second,again]) assert.ok(Math.abs(r.observed.events[0].value+1.6)<.001);
  } finally { await session.close(); }
  assert.equal(session.exit.code,0);
  await assert.rejects(session.step({}),/Closed/);
});
test('exploration prioritizes nearer states and reports bounded coverage',native,()=>{
  const request={build:{root,engine:'godot'},route:{scene,quality:'headless',stepMs:1000/60},
    actions:['ui_down','ui_up'],observe:[pos],goals:[{key:'x',min:-1.65}],depth:2,frames:3,limit:4};
  const r=production('explore',request,trusted);
  assert.equal(r.status,'passed');
  assert.deepEqual(r.attempts[r.solution].route.inputs.map(i=>i.actions[0]),['ui_up','ui_up']);
  assert.equal(r.coverage.actions,2);
  assert.equal(r.coverage.transitions,4);
  assert.deepEqual(r.coverage.reachedGoals,[0]);
  assert.equal(production('explore',{...request,limit:1},trusted).status,'partial');
});
test('seed schedule clusters intermittent crashes and rejects weak evidence',t=>{
  const root=folder(t);
  fs.writeFileSync(path.join(root,'fixture'),'v1');
  const script=`const r=JSON.parse(require('fs').readFileSync(process.env.GA_PLAY_REQUEST));
    if(r.seed%2){ console.error('Fatal error: invalid state 0x'+r.seed+'\\n at Engine.Run()');process.exit(9); }
    console.log('GA_OBSERVATION '+JSON.stringify({scene:r.scene,events:[{key:'ok',value:true}],consumed:1}));`;
  const request={build:{root,command:[process.execPath,'-e',script]},report:'sporadic exit',
    seeds:[1,2,3,4],route:{scene:'demo',inputs:['go'],quality:'headless',stepMs:16,expected:[{key:'ok',value:true}]}};
  const reference=production('repro',request,trusted);
  for (const r of reference.runs) if (r.incident) t.after(()=>fs.rmSync(r.incident.folder,{recursive:true,force:true}));
  assert.equal(reference.statistics.rate,.5);
  assert.deepEqual(reference.statistics.groups.map(g=>g.seeds),[[1,3]]);
  assert.deepEqual(reference.runs[0].analysis.stack,['at Engine.Run()']);
  const repaired={...request,reference,build:{root,command:[process.execPath,'-e',script.replace('r.seed%2','false')]}};
  assert.equal(production('repro',repaired,trusted).status,'partial');
  assert.throws(()=>production('repro',{...repaired,seeds:[2,4]},trusted),{exit:4});
});
test('streaming calibration matches exhaustive minimum and retains no trial array',()=>{
  const table={routes:[{route:'A',assumption:'fixed',initial:{coins:0},rows:[
    {time:1,source:'job',sink:'inventory',unit:'coins',amount:1},
    {time:2,source:'inventory',sink:'fee',unit:'coins',amount:3}]}]};
  const request={table,parameters:[0,1].map(i=>({coordinate:'/routes/0/rows/'+i+'/amount',min:0,max:35})),
    targets:[{route:'A',unit:'coins',min:10,max:20}]};
  const full=production('simulate',request);
  const summary=production('simulate',{...request,summary:true});
  assert.deepEqual(summary.selected,full.selected);
  assert.equal(summary.counts.evaluated,1296);
  assert.equal(summary.trials,undefined);
  assert.ok(summary.counts.deficit>0);
});

test('release matrix cannot claim device checks for an unavailable worker',t=>{
  const request={source:{root,engine:'godot'},destination:folder(t),
    matrix:[{id:'other',platform:process.platform,device:'not-local'}]};
  const result=production('release',request,trusted);
  assert.equal(result.status,'partial');
  assert.match(result.rows[0].reason,/matching native worker/);
  assert.throws(()=>production('release',{...request,matrix:[...request.matrix,...request.matrix]},trusted),{exit:2});
});

test('detached release verification pins the key, archive bytes and manifest',async t=>{
  const {generateKeyPairSync,sign}=await import('node:crypto');
  const {verifyArchive}=await import('../lib/production/matrix.mjs');
  const {fileDigest}=await import('../lib/project/core/files.mjs');
  const dir=folder(t),file=n=>path.join(dir,n);
  const keys=generateKeyPairSync('ed25519');
  const pub=file('public.pem');
  const store=key=>fs.writeFileSync(pub,key.export({format:'pem',type:'spki'}));
  store(keys.publicKey);
  fs.writeFileSync(file('build.tar.gz'),'archive');
  const bytes=Buffer.from(JSON.stringify({schema:'ga.distribution/1',archive:fileDigest(file('build.tar.gz'))}));
  fs.writeFileSync(file('manifest.json'),bytes);
  fs.writeFileSync(file('manifest.sig'),sign(null,bytes,keys.privateKey));
  assert.equal(verifyArchive(dir,pub).schema,'ga.distribution/1');
  store(generateKeyPairSync('ed25519').publicKey);
  assert.throws(()=>verifyArchive(dir,pub),/signature/);
  store(keys.publicKey);
  fs.appendFileSync(file('build.tar.gz'),'modified');
  assert.throws(()=>verifyArchive(dir,pub),/archive changed/);
  fs.appendFileSync(file('manifest.json'),' ');
  assert.throws(()=>verifyArchive(dir,pub),/signature/);
});

test('live exploration adapts within one player and replays from a clean start',native,async t=>{
  isolate(t);
  const build={root,engine:'godot'};
  const report=await production('explore',{build,route:{scene,quality:'headless',stepMs:1000/60},
    continuous:true,actions:['ui_down','ui_up'],goals:[{key:'x',min:-1.21}],observe:[pos],frames:3,depth:12},trusted);
  assert.equal(report.status,'passed');
  assert.equal(report.session.exit.code,0);
  assert.equal(report.attempts.length,6);
  const route=report.attempts[report.solution].route;
  for(let i=0;i<report.attempts.length;i++) {
    const step=JSON.parse(fs.readFileSync(path.join(report.session.folder,String(i),'result.json')));
    assert.equal(step.pid,report.session.pid);
  }
  assert.equal(production('play',{build,route},trusted).status,'passed');
});

test('matrix collection binds signed artifacts to the expected project, release and targets',async t=>{
  const {generateKeyPairSync,sign}=await import('node:crypto');
  const {digest}=await import('../lib/project/core/index.mjs');
  const {fileDigest}=await import('../lib/project/core/files.mjs');
  const keys=generateKeyPairSync('ed25519');
  const worker=folder(t), destination=folder(t);
  const publicKey=path.join(destination,'verify.pem');
  fs.writeFileSync(publicKey,keys.publicKey.export({format:'pem',type:'spki'}));
  const prior=process.env.GA_RELEASE_VERIFY_KEY;
  process.env.GA_RELEASE_VERIFY_KEY=publicKey;
  t.after(()=>{ if(prior) process.env.GA_RELEASE_VERIFY_KEY=prior; else delete process.env.GA_RELEASE_VERIFY_KEY; });
  const source={root:folder(t),engine:'godot'};
  fs.cpSync(root,source.root,{recursive:true});
  const target={id:'web',platform:'web',preset:'Web'};
  const request={source,destination,matrix:[target],releaseId:'rc1',collect:{}};
  const collect=patch=>production('release',{...request,collect:{web:worker},...patch},trusted);
  const missing=collect({collect:{}});
  assert.equal(missing.status,'partial');
  const archive=path.join(worker,'build.tar.gz');
  fs.writeFileSync(archive,'test artifact');
  const manifest={schema:'ga.distribution/1',engine:source.engine,releaseId:'rc1',
    id:target.id,platform:target.platform,archive:fileDigest(archive),
    sourceDigest:missing.sourceDigest,targetDigest:digest(target)};
  const store=data=>{
    const bytes=Buffer.from(JSON.stringify(data));
    fs.writeFileSync(path.join(worker,'manifest.json'),bytes);
    fs.writeFileSync(path.join(worker,'manifest.sig'),sign(null,bytes,keys.privateKey));
  };
  store(manifest);
  assert.equal(collect({matrix:[{preset:'Web',platform:'web',id:'web'}]}).status,'passed');
  assert.equal(collect({releaseId:'rc2'}).status,'failed');
  assert.equal(collect({matrix:[{...target,preset:'Other'}]}).status,'failed');
  const machine={arch:'arm64',id:'mac',platform:'darwin'};
  store({...manifest,id:'mac',platform:'darwin',targetDigest:digest(machine),host:{system:'darwin',arch:'arm64'}});
  const unchecked=collect({matrix:[machine],collect:{mac:worker}});
  assert.equal(unchecked.status,'failed');
  assert.match(unchecked.rows[0].reason,/device evidence/);
  store(manifest);
  fs.appendFileSync(path.join(source.root,'walk.gd'),'\n# changed\n');
  assert.equal(collect().status,'failed');
});

test('a player error resumes only the last verified prefix on the pinned build',native,async t=>{
  isolate(t);
  const {openSession,resumeSession}=await import('../lib/runtime/session.mjs');
  const project=folder(t);
  fs.cpSync(root,project,{recursive:true});
  const session=openSession({root:project,engine:'godot'},{trusted:true,scene});
  const move={inputs:[{zone:'move',actions:['ui_up'],frames:3,observe:[pos]}],snapshot:[pos]};
  try {
    await session.step(move);
    await assert.rejects(session.step({inputs:[{zone:'fault',actions:['no_such_action'],frames:1}]}),
      e=>e.incident.kind==='exit-5');
  } finally { await session.close(); }
  assert.equal(session.exit.code,5);
  const read=name=>JSON.parse(fs.readFileSync(path.join(session.folder,name)));
  assert.equal(read('failure.json').sequence,1);
  assert.equal(read('checkpoint.json').completed,1);
  await assert.rejects(resumeSession(session.folder),{exit:3});
  const next=await resumeSession(session.folder,trusted);
  try {
    assert.notEqual(next.pid,session.pid);
    const after=await next.step(move);
    assert.equal(after.sequence,1);
    assert.ok(Math.abs(after.observed.events[0].value+1.6)<.001);
  } finally { await next.close(); }
  const result=read('0/result.json');
  result.observed.events[0].value=777;
  fs.writeFileSync(path.join(session.folder,'0/result.json'),JSON.stringify(result));
  await assert.rejects(resumeSession(session.folder,trusted),/diverged at step 0/);
  fs.appendFileSync(path.join(project,'walk.gd'),'\n# manual change\n');
  await assert.rejects(resumeSession(session.folder,trusted),{exit:4});
});

test('private player installs preserve reviewed modes and reject source changes', {skip:process.platform==='win32'}, t => {
  const root=folder(t), scratch=folder(t), lib=path.join(root,'Player.dylib');
  fs.writeFileSync(lib,'first');
  fs.chmodSync(lib,0o775);
  const pkg={root,files:inventory(root)};
  const copy=path.join(scratch,'copy');
  installBuild(pkg,copy);
  assert.deepEqual(inventory(copy),pkg.files);
  fs.chmodSync(lib,0o755);
  assert.throws(()=>installBuild(pkg,path.join(scratch,'changed-mode')),{exit:4});
  fs.chmodSync(lib,0o775);
  fs.writeFileSync(lib,'second');
  assert.throws(()=>installBuild(pkg,path.join(scratch,'changed-bytes')),{exit:4});
});
