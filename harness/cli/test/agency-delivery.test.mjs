import {projectKey} from '../lib/creation/workspace.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {cpSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {basicQualityProblems} from '../lib/basic-quality.mjs';
import {flowStatus,recordDelivery} from '../lib/flow.mjs';
import {playableIdentity} from '../lib/blind.mjs';
import {sha256} from '../lib/reuse-files.mjs';
import {runtimeDigest} from '../lib/preview-runtime.mjs';
import {serve} from '../../core/runtime.mjs';

const repo=fileURLToPath(new URL('../../../',import.meta.url));
const cli=path.join(process.env.GA_TEST_PACKAGE_ROOT || repo,'harness/cli/ga.mjs');
const execute=promisify(execFile);
const read=(root,file)=>JSON.parse(readFileSync(path.join(root,file),'utf8'));
function put(root,file,value) {
  mkdirSync(path.dirname(path.join(root,file)),{recursive:true});
  writeFileSync(path.join(root,file),typeof value==='string'?value:JSON.stringify(value,null,2));
}

// The same playable bytes and replay are used for both requests. The first
// wrong answer can be retried. The two accepted answers lead to a real
// completion screen, and the retry restores the opening word.
const html=`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">
<title>Word endings</title><style>
body{font:24px system-ui;background:linear-gradient(120deg,#f6eedf,#cdb185);color:#302b23;margin:32px}
main{max-width:800px;padding:32px;border:8px solid #795936;background:#ead2a9}
button{font:inherit;padding:20px;margin:12px;background:#e4c088;border:3px solid #684b31}
[draggable]{padding:32px;background:#c9e4be;border:4px solid #527b53}
</style><main id="stage"></main><script>
const words=['tree','leaf'];let index=0;
function reset(){index=0;stage.innerHTML='<h1>Choose an ending</h1><span id="life">❤❤❤</span>'+
 '<div draggable="true" id="word">tree</div>'+
 '<button id="first" onclick="index===0?miss():advance()">First ending</button>'+
 '<button id="second" onclick="index===0?advance():miss()">Second ending</button>'+
 '<div role="status" id="hint"></div>'}
function miss(){hint.innerText='Try the other ending';life.innerText=life.innerText.slice(1)}
function advance(){hint.innerText='✓';setTimeout(()=>{
 index++;if(index===words.length){
  stage.innerHTML='<h1>Quiz complete</h1><button id="retry" onclick="reset()">Play again</button>';
 }else{word.innerText=words[index];hint.innerText=''}
},1000)}
reset();</script></html>`;

async function run(workspace,...args) {
  const env={...process.env,GA_LESSON_WORKSPACE:workspace,GA_LESSONS_DISABLED:'0',
    GA_BROWSER_ENGINE:'chromium',GA_CHROMIUM_CHANNEL:'',GA_DEADLINE_MS:'',GA_RESERVE_MS:''};
  try {
    return {code:0,...await execute(process.execPath,[cli,...args],{cwd:workspace,env,
      timeout:180000,maxBuffer:4*1024*1024})};
  } catch(error) {
    return {code:error.code,stdout:error.stdout??'',stderr:error.stderr??String(error)};
  }
}

test('actual automatic replay blocks conflicting basic handover and permits an explicitly requested quiz',
  {timeout:360000},async t=>{
  const workspace=mkdtempSync(path.join(tmpdir(),'ga-agency-delivery-'));
  t.after(()=>rmSync(workspace,{recursive:true,force:true}));
  let build;
  for(const [name,request,conflict] of [
    ['forbidden','Build a desktop word game. Avoid quiz-only play and multiple-choice drills.',true],
    ['allowed','Make a desktop multiple-choice quiz game with retry.',false],
  ]) {
    const root=path.join(workspace,name);
    const start=await run(workspace,'start',root,request,'--mode','native','--offline','--again','--json');
    assert.equal(start.code,0,start.stdout+start.stderr);
    const manifest={id:'word-probe',title:'Word endings',version:'0.1.0',genre:'word game',
      entry:'game/index.html',platforms:['desktop'],license:{code:'MIT',file:'LICENSE'},
      claims:{agents:false,knowledge:false,audio:false},play:{mode:'finite',steps:[
        {click:'#second',expect:'leaf'},{click:'#first',expect:'Quiz complete'},
        {click:'#retry',expect:'tree'},
      ]}};
    put(root,'ga.json',manifest);
    put(root,'game/index.html',html);
    cpSync(path.join(repo,'LICENSE'),path.join(root,'LICENSE'));
    put(root,'requirements.json',{version:1,frozen:true,userWords:request,
      requirements:[{id:'R1',text:request,source:'user',quote:request,check:{kind:'play'}}]});
    const actual=playableIdentity(root,manifest).digest;
    if(build) assert.equal(actual,build,'the request, rather than game bytes, distinguishes the cases');
    build=actual;

    const verified=await run(workspace,'verify',root,'--profile','portfolio','--level','basic','--json');
    const report=read(root,'qa/verification.json');
    assert.equal(report.buildDigest,actual);
    assert.equal(report.runtimeDigest,runtimeDigest(manifest));
    assert.equal(report.scope,'full');
    assert.equal(report.level,'basic');
    for(const name of ['packageSafety','assets','player']) {
      assert.equal(report.suites[name].status,'PASS',JSON.stringify(report.suites[name]));
    }
    assert.equal(report.playReview?.needsRevision,conflict,verified.stdout+verified.stderr);
    const observation=read(workspace,'.ga-workspace/'+projectKey(root)+'/latest.json');
    assert.equal(observation.receipt,sha256(JSON.stringify(observation.summary)));
    assert.equal(observation.summary.build,actual);
    assert.equal(observation.summary.stage,'verify');

    if(conflict) {
      assert.equal(report.playReview.status,'quiz-only');
      assert.equal(report.playReview.scope,'complete');
      assert.equal(report.status,'FAIL');
      assert.notEqual(verified.code,0);
      assert.ok(basicQualityProblems(root).some(p=>/conflict|gameplay/i.test(p)));
      assert.notEqual(flowStatus(root).current.id,'deliver');
      await assert.rejects(recordDelivery(root,'qa/sessions/delivery-input.json'),
        /finish current flow checks/);
    } else {
      assert.equal(report.playReview.status,'requested-quiz');
      assert.equal(report.status,'PASS');
      assert.equal(verified.code,0,verified.stdout+verified.stderr);
      assert.deepEqual(basicQualityProblems(root),[]);
      const ready=flowStatus(root);
      assert.equal(ready.current.id,'deliver');
      const server=await serve(root);
      try {
        put(root,'qa/sessions/delivery-input.json',{version:1,...ready.deliveryIdentity,
          link:server.base+'/game/index.html',route:'loopback',verifiedAt:new Date().toISOString()});
        const delivered=await recordDelivery(root,'qa/sessions/delivery-input.json');
        assert.equal(delivered.current.id,'delivered');
      } finally {await server.close()}
    }
  }
});
