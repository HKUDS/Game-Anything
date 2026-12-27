import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {flowStatus,newProject} from '../lib/flow.mjs';
import {getCreationContext} from '../lib/flow/index.mjs';
import {experienceAdvice} from '../lib/flow/next.mjs';
import {initGame} from '../lib/init.mjs';
import {fileURLToPath} from 'node:url';
import {playableIdentity} from '../lib/blind.mjs';
import {runtimeDigest} from '../lib/preview-runtime.mjs';
import {sha256} from '../lib/reuse-files.mjs';
import {diagnosticKey} from '../lib/verification/cache.mjs';
import {runVerification} from '../lib/verification/index.mjs';

function project(t) {
  const base=mkdtempSync(path.join(os.tmpdir(),'ga-creation-'));
  t.after(()=>rmSync(base,{recursive:true,force:true}));
  return path.join(base,'target');
}
const read=file=>JSON.parse(readFileSync(file));
const repo=fileURLToPath(new URL('../../../', import.meta.url));

test('direct creation reads the current project without migrating or mutating it',async t=>{
  const root=project(t);
  newProject(root,'调查证据',{mode:'guided',engine:'creation',again:true});
  const file=path.join(root,'production/flow.json');
  const old=read(file);
  assert.equal(old.engine,'creation');
  assert.equal(flowStatus(root,{record:false}).current.id,'create');
  const context=await getCreationContext(root,{discover:true,offline:true,env:{}});
  assert.equal(context.request,'调查证据');
  assert.equal(context.stage,'discover');
  assert.equal(existsSync(path.join(root,'qa/sessions/flow-timeline.json')),false);
  assert.deepEqual(read(file),old);
});

test('experience advice requires a current build, runtime and real evidence bytes',async t=>{
  const root=project(t);
  initGame(repo,root,{id:'test',title:'Play'},()=>{});
  const manifest=read(path.join(root,'ga.json'));
  const observation={schemaVersion:1,buildDigest:playableIdentity(root,manifest).digest,runtimeDigest:runtimeDigest(manifest)};
  const evidence=[{path:manifest.entry,sha256:sha256(readFileSync(path.join(root,manifest.entry)))}];
  const recommendImprovements=()=>Array.from({length:5},(_,i)=>({summary:'item '+i,evidence,limitations:[]}));
  const options={observation,recommendImprovements};
  assert.equal((await experienceAdvice(root,options)).advice.length,3);
  assert.equal((await experienceAdvice(root,{...options,all:true})).advice.length,5);
  evidence[0].sha256='invalid';
  assert.equal((await experienceAdvice(root,options)).advice.length,0);
  observation.runtimeDigest='stale';
  assert.match((await experienceAdvice(root,options)).limitations[0],/runtime/);
});

test('quick CLI diagnostics reuse only matching inputs and never issue full approval',{timeout:120000},async t=>{
  const root=project(t);
  initGame(repo,root,{id:'test',title:'Play'},()=>{});
  const result=await runVerification(root,{quick:true});
  assert.equal(result.scope,'subset');
  assert.equal(result.status,'PASS');
  assert.equal((await runVerification(root,{quick:true})).reusedDiagnostic,true);
  const key=diagnosticKey(root,[]);
  const file=path.join(root,'ga.json');
  writeFileSync(file,JSON.stringify({...read(file),play:{steps:[{expect:'Changed'}]}}));
  assert.notEqual(diagnosticKey(root,[]),key);
  assert.equal(existsSync(path.join(root,'qa/verification.json')),false);
});
