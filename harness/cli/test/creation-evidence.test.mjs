import {projectKey} from '../lib/creation/workspace.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readdirSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {readEvidence} from '../lib/creation/evidence.mjs';
import {moduleTree,sha256} from '../lib/reuse-files.mjs';
import {playableIdentity} from '../lib/blind.mjs';
import {runtimeDigest} from '../lib/preview-runtime.mjs';
import {replayKey} from '../lib/flow/context.mjs';

function fixture(t) {
  const workspace=realpathSync(mkdtempSync(path.join(tmpdir(),'ga-creation-evidence-')));
  t.after(()=>rmSync(workspace,{recursive:true,force:true}));
  const root=path.join(workspace,'game');
  const put=(file,value)=>{mkdirSync(path.dirname(path.join(root,file)),{recursive:true});
    writeFileSync(path.join(root,file),typeof value==='string'?value:JSON.stringify(value))};
  const manifest={id:'evidence-probe',title:'Evidence probe',version:'1.0.0',genre:'probe',entry:'game/index.html'};
  put('ga.json',manifest);put('game/index.html','<button>traffic-queues called garden-transfer</button>');
  put('production/flow.json',{request:'desktop game'});
  const env={GA_LESSON_WORKSPACE:workspace};
  const observe=(agency,result='PASS')=>{
    const build=playableIdentity(root,manifest).digest;
    const summary={build,runtime:runtimeDigest(manifest),platform:'desktop',route:'play',result,
      requestHash:sha256('desktop game'),agency};
    const dir=path.join(workspace,'.ga-workspace',projectKey(root));mkdirSync(dir,{recursive:true});
    writeFileSync(path.join(dir,'latest.json'),JSON.stringify({
      key:replayKey(build,manifest,'desktop','opening-hit-test'),summary,receipt:sha256(JSON.stringify(summary))}));
  };
  return {root,env,put,manifest,observe,workspace};
}

test('ordinary source names do not prove installation or execution and reading creates no files',t=>{
  const {root,env,workspace}=fixture(t);
  const before=readdirSync(workspace,{recursive:true}).sort();
  const evidence=readEvidence(root,env);
  assert.equal(evidence.play,'missing');assert.deepEqual(evidence.sources,[]);
  assert.deepEqual(readdirSync(workspace,{recursive:true}).sort(),before);
  assert.match(evidence.build,/^sha256:[a-f0-9]{64}$/);
});

test('an intact recorded component is installed, while a changed tree loses that status',t=>{
  const {root,env,put}=fixture(t);
  put('game/reuse/transfer/index.mjs','export const step=()=>1;');
  const revision=moduleTree(path.join(root,'game/reuse/transfer'));
  put('game/reuse/sources.json',{version:1,modules:[{id:'transfer',revision,entry:'game/reuse/transfer/index.mjs'}]});
  assert.deepEqual(readEvidence(root,env).sources,[{id:'transfer',revision,execution:'installed'}]);
  put('game/reuse/transfer/index.mjs','export const step=()=>2;');
  const invalid=readEvidence(root,env);assert.deepEqual(invalid.sources,[]);
  assert.ok(invalid.limitations.some(s=>/integrity failed/.test(s)));
});

test('current automatic classifications are read and changed build/runtime/request invalidate them',t=>{
  const {root,env,put,manifest,observe}=fixture(t);
  for(const [status,play] of [['unknown','unknown'],['quiz-only','graded'],['decision-observed','decision']]) {
    observe({status,scope:'sample'});assert.equal(readEvidence(root,env).play,play);
  }
  observe({status:'unknown'},'FAIL');assert.equal(readEvidence(root,env).play,'failed');
  put('game/index.html','<button>Changed</button>');assert.equal(readEvidence(root,env).play,'unknown');
  observe({status:'decision-observed'});
  put('ga.json',{...manifest,viewport:{width:1000,height:700}});assert.equal(readEvidence(root,env).play,'unknown');
  put('ga.json',manifest);put('production/flow.json',{request:'another request'});
  assert.equal(readEvidence(root,env).play,'unknown');
});
