import test from 'node:test';
import assert from 'node:assert/strict';
import {evolve} from '../lib/creation/evolution.mjs';

const hash='a'.repeat(64),build='sha256:'+'b'.repeat(64),before='sha256:'+'c'.repeat(64);
const ref={path:'qa/sessions/creation-trial.json',sha256:hash};
const lesson={lessonId:'known',advisable:true,outcome:'improved',problem:'A target moved.',fix:'Keep its node mounted and repeat the input.',
  context:{interaction:'unstable-target'},evidence:[hash]};
const trial={summary:'Recorded informed policy completed 4/4 episodes. Seed 1001 was playing after 600 steps. Inspect progress. npx --no-install ga replay \'/tmp/game\' \'/tmp/game/qa/sessions/creation-replay-test.json\'',evidence:[ref]};

test('Current input failure wins over gameplay, strategy and transferable advice',()=>{
  const result=evolve({learning:{result:'FAIL',problem:'Tap did not reach its target.',fix:'Move the overlay.',kind:'blocked-target',traceId:hash,
    needsRevision:true,agency:{status:'quiz-only',scope:'complete',evidence:[hash]}},lessons:[lesson],advice:[trial]});
  assert.equal(result.phase,'repair');
  assert.equal(result.issue,'Tap did not reach its target.');
  assert.equal(result.action,'Move the overlay.');
  assert.deepEqual(result.evidence,[hash]);
  assert.equal(result.adoption.status,'unselected');
});

test('Only evidenced complete grading conflicting with the request requires a gameplay repair',()=>{
  const learning={result:'PASS',needsRevision:true,agency:{status:'quiz-only',scope:'complete',reason:'Only repeated grading was observed.',fix:'Make stocking alter inventory.',evidence:[hash]}};
  const result=evolve({learning,advice:[trial],lessons:[lesson]});
  assert.equal(result.phase,'repair');assert.equal(result.action,learning.agency.fix);
  assert.equal(evolve({learning:{...learning,agency:{...learning.agency,scope:'sample'}}}).phase,'observe');
  assert.equal(evolve({learning:{...learning,needsRevision:false}}).phase,'observe');
  assert.equal(evolve({learning:{...learning,agency:{...learning.agency,evidence:[]}}}).phase,'observe');
});

test('Real trial provenance selects the specific seed replay before generic advice',()=>{
  const result=evolve({advice:[{summary:'An applicable local observation.',evidence:[hash]},trial],lessons:[lesson],lang:'en'});
  assert.equal(result.phase,'retest');assert.match(result.issue,/1001/);
  assert.equal(result.action,trial.summary.slice(trial.summary.indexOf('npx --no-install')));
  assert.deepEqual(result.evidence,[ref]);
  assert.equal(result.adoption.status,'unselected');
  assert.equal(evolve({advice:[{summary:trial.summary,evidence:[]}]}).phase,'none');
});

test('Applicable lessons propose transfer without claiming adoption or repair',()=>{
  const result=evolve({lessons:[{...lesson,advisable:false},lesson]});
  assert.equal(result.phase,'transfer');assert.equal(result.action,lesson.fix);
  assert.equal(result.retention.status,'unknown');
  assert.deepEqual(result.adoption,{status:'unselected',causality:'unverified'});
  assert.equal(evolve({lessons:[{...lesson,evidence:[]}]}).phase,'none');
  const caution=evolve({lessons:[lesson,{...lesson,outcome:'regressed',advisable:false}],lang:'en'});
  assert.equal(caution.phase,'transfer');assert.match(caution.action,/regression observation/);
});

test('A selected suggestion with changed code needs a matched retest',()=>{
  const result=evolve({selection:{status:'selected',lessonId:'known',build:before},learning:{build,result:'PASS',traceId:hash},lang:'en'});
  assert.equal(result.phase,'retest');assert.match(result.action,/original input/);
  assert.equal(result.adoption.status,'selected');
  const shown=evolve({selection:{status:'shown',lessonId:'known'},lessons:[lesson]});
  assert.equal(shown.adoption.status,'unselected');
});

test('An improvement receipt must match its actual comparison and stays causally unverified',()=>{
  const learning={result:'PASS',build,before,traceId:hash,status:'recorded',
    dimensions:{interaction:'improved',mechanics:'unknown'},comparison:{baseline:hash,kind:'unstable-target',changed:[hash],outcome:'improved'},
    adoption:{status:'replayed-improvement',lessonId:'known',build:before,after:build,traceId:hash,baseline:hash,kind:'unstable-target'}};
  const result=evolve({learning});
  assert.equal(result.retention.status,'recorded');assert.equal(result.adoption.status,'replayed-improvement');
  assert.equal(result.adoption.causality,'unverified');
  for(const replacement of [{before:build},{traceId:'d'.repeat(64)},{result:'NOT_RUN'},
    {comparison:{...learning.comparison,changed:[]}},{dimensions:{interaction:'improved',mechanics:'regressed'}}])
    assert.equal(evolve({learning:{...learning,...replacement}}).adoption.status,'unverified');
  assert.equal(evolve({learning,selection:{status:'selected',lessonId:'different'}}).adoption.status,'unverified');
});

test('Unknown observations remain observation work and recorded memories retain their scope',()=>{
  const result=evolve({learning:{status:'baseline',agencyMemory:'recorded',agency:{status:'unknown',reason:'No stable common start.'}},lang:'en'});
  assert.equal(result.phase,'observe');assert.match(result.action,/same start/);
  assert.deepEqual(result.retention,{status:'recorded',scope:'local'});
  assert.equal(result.adoption.status,'unselected');
  assert.deepEqual(evolve(),{phase:'none',issue:'',action:'',evidence:[],retention:{status:'unknown',scope:'local'},adoption:{status:'unselected',causality:'unverified'}});
});

test('Finalization keeps the current unresolved issue and gives recovery without declaring it fixed',()=>{
  const result=evolve({learning:{result:'FAIL',issue:'The dock is obstructed.',traceId:hash},budget:{phase:'finalize'},recovery:{command:'ga serve . --last-playable'},lang:'en'});
  assert.equal(result.phase,'repair');assert.equal(result.issue,'The dock is obstructed.');
  assert.match(result.action,/End this tuning session/);assert.match(result.action,/--last-playable/);
  assert.equal(result.adoption.status,'unselected');
});

test('Selection and evidence processing are deterministic and do not mutate their inputs',()=>{
  const inputs={learning:{status:'compared',agency:{status:'unknown',evidence:[hash,hash]}},lessons:[lesson],advice:[trial]};
  const original=JSON.stringify(inputs),a=evolve(inputs),b=evolve(inputs);
  assert.deepEqual(a,b);assert.equal(JSON.stringify(inputs),original);
  assert.equal(evolve({advice:[{summary:'A local observation.',evidence:[hash]}],lang:'en'}).phase,'transfer');
});
