import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createPlayObserver} from '../lib/creation/play-host.mjs';
import {playEvidence,comparePlayEvidence} from '../lib/creation/play-evidence.mjs';
const state=(extra={})=>({level:1,levelTitle:'One',rules:'v1',seed:17,moves:0,score:0,budget:5,outcome:'playing',...extra});
const trace=(steps,values,extra={})=>({build:'a',device:'desktop',viewport:{width:1100,height:720},steps,
  states:values.map((v,i)=>({step:i-1,at:i*100,state:JSON.stringify(v)})),errors:[],...extra});
const win=(key='a',cost=1)=>trace([{key}],[state(),state({moves:1,score:1,budget:5-cost,outcome:'won'})]);
test('first task input excludes menu, waits, hover, empty clicks and autonomous state changes',()=>{
  const t=trace(['#start',100,{hover:[1,2]},{point:[1,2]},'#auto','#play'],[
    state({outcome:'menu'}),state(),state({score:1}),state({score:1}),state({score:1}),state({score:2}),state({score:3,moves:1})]);
  const r=playEvidence(t);
  assert.equal(r.opening.first.step,5);
  assert.equal(r.actions.find(a=>a.step===4).status,'unattributed-state-change');
  assert.equal(r.opening.humanUnderstanding,'not-measured');
  t.states.at(-1).at=30001;
  assert.equal(playEvidence(t).opening.within30s,false);
});
test('invalid and compacted traces cannot establish first operation',()=>{
  for(const mutate of [t=>t.states[1].stateTruncated=true,t=>t.states[1].observed=false,
    t=>t.states[1].step=9,t=>t.errors.push('input failed'),t=>t.blocked=[{}],t=>delete t.steps,
    t=>t.interCallWaits=[{omitted:true}]]) {
    const t=win();mutate(t);assert.equal(playEvidence(t).status,'incomplete');
    assert.equal(playEvidence(t).opening.first,null);
  }
  assert.equal(playEvidence({after:win().states[1]}).status,'incomplete');
  assert.equal(playEvidence(null).status,'incomplete');
  assert.equal(comparePlayEvidence(null).status,'incomparable');
});
test('title alone is not entering a level; rule changes and true IDs remain separate',()=>{
  const t=trace(['#next','#next'],[state(),state({levelTitle:'Two'}),state({level:2,levelTitle:'Two',rules:'v2'})]);
  const r=playEvidence(t);
  assert.equal(r.levels.titleOnly.length,1);
  assert.deepEqual(r.levels.entries,[{step:1,from:1,to:2,title:'Two',rulesChanged:true}]);
  assert.equal(r.opening.first,null);
  const missing=playEvidence(trace([], [{outcome:'playing'}]));
  assert.ok(missing.gaps.includes('undeclared-level'));
});
test('same-level retry records changed full input timings and actual outcome',()=>{
  const t=trace([100,{key:'a'},'#retry',250,{key:'a'}],[state(),state(),
    state({moves:1,score:1,outcome:'lost',reason:'early'}),state(),state(),state({moves:1,score:2,outcome:'won'})]);
  const r=playEvidence(t).recovery[0];
  assert.equal(r.retry.sameLevel,true);
  assert.equal(r.retry.elapsedMs,100);
  assert.equal(r.recovered.step,4);
  assert.equal(r.comparison.inputChanged,true);
  assert.equal(r.comparison.differentConsequence,true);
  const automatic=structuredClone(t);automatic.steps[2]=100;
  assert.equal(playEvidence(automatic).recovery[0].recovered,null);
  const other=structuredClone(t);other.states[3].state=JSON.stringify(state({level:2}));
  assert.equal(playEvidence(other).recovery[0].recovered,null);
  const absent=structuredClone(t);absent.states[2].state=JSON.stringify({outcome:'lost'});
  assert.equal(playEvidence(absent).recovery[0].retry.sameLevel,null);
});
test('same retry input can recover but does not claim changed action or consequence',()=>{
  const t=trace(['#bad','#retry','#bad'],[state(),state({moves:1,score:1,outcome:'lost'}),state(),state({moves:1,score:1,outcome:'lost'})]);
  const r=playEvidence(t).recovery[0];
  assert.equal(r.comparison.inputChanged,false);
  assert.equal(r.comparison.differentConsequence,false);
});
test('four real traces preserve old and alternative, cost deltas, and rhythm neutrality',()=>{
  const before={old:win(),alternative:win('b',2)},after={old:win('a',3),alternative:win('b',2)};
  for(const t of Object.values(after))t.build='b';
  const m={before,after},saved=structuredClone(m),r=comparePlayEvidence(m);
  assert.equal(r.status,'observed');assert.equal(r.changedBuild,true);
  assert.deepEqual(r.deltas[0].costs.map(c=>c.budget),[4,2]);
  assert.equal(r.decisionQuality,'requires-review');assert.deepEqual(m,saved);
  after.old.steps=[{key:'c'}];assert.ok(comparePlayEvidence(m).reasons.includes('old:changed-inputs'));
});
test('four routes reject mismatched starts, devices and missing observations',()=>{
  const m={before:{old:win(),alternative:win('b')},after:{old:win(),alternative:win('b')}};
  m.after.alternative.states[0].state=JSON.stringify(state({budget:7}));
  assert.ok(comparePlayEvidence(m).reasons.includes('after:different-start-state'));
  m.after.old.device='phone';assert.equal(comparePlayEvidence(m).status,'incomparable');
  delete m.before.old;assert.equal(comparePlayEvidence(m).status,'incomparable');
});

function browserFixture(t){
  const root=mkdtempSync(join(tmpdir(),'ga-replay-'));
  const observer=createPlayObserver();
  t.after(async()=>{try{await observer.close()}finally{rmSync(root,{recursive:true,force:true})}});
  return {root,observer};
}

test('native observer: four routes, actual next level, failure and changed retry', async t=>{
  const {installStage}=await import('../lib/creation/stage.mjs');
  const {root,observer}=browserFixture(t);
  const scene=JSON.parse(readFileSync(new URL('../lib/creation/CODE-ART.md',import.meta.url),'utf8').split('```json')[1].split('```')[0]);
  scene.levels[0].items[0].cost=3;
  scene.levels.push(structuredClone(scene.levels[0]));
  scene.levels[1].goal='Second shift: finish the same practice';
  installStage(root,scene);
  const run=async(name,steps,profile=false)=>{
    const result=await observer.observe(root,{entry:'game/index.html',steps,profile,frame:true});
    assert.deepEqual(result.observations.errors,[]);
    assert.ok(result.image,name);
    return result.observations;
  };
  const old=['#choice-0','#choice-1'],alternative=['#choice-1','#choice-2','#choice-1'];
  const before={old:await run('before-old',old),alternative:await run('before-alternative',alternative)};
  const entry=await run('next-level',[...old,'#reset','#choice-0','#choice-1']);
  const entryReport=playEvidence(entry);
  assert.equal(entryReport.levels.entries[0].to,2);
  assert.equal(entryReport.endpoint.outcome,'won');
  assert.deepEqual(entryReport.levels.completions.map(r=>r.level),[1,2]);
  scene.levels[0].items[0].cost=4;
  writeFileSync(join(root,'game/scene.mjs'),'export default '+JSON.stringify(scene));
  const after={old:await run('after-old',old),alternative:await run('after-alternative',alternative)};
  // The stage source publishes seed only in config, so declare the observed
  // starting fields explicitly.
  const matrix=comparePlayEvidence({before,after},{startFields:['level','score','budget','turn']});
  assert.equal(matrix.status,'observed');
  assert.deepEqual(matrix.deltas.map(r=>r.outcomes),[['won','lost'],['won','won']]);
  const recovery=await run('recovery',[{click:'#choice-0',capture:true},{click:'#choice-1',capture:true},
    {click:'#reset',capture:true},'#choice-1','#choice-2',{click:'#choice-1',capture:true}],true);
  const report=playEvidence(recovery),r=report.recovery[0];
  assert.equal(r.retry.sameLevel,true);assert.equal(r.recovered.step,3);
  assert.equal(r.comparison.inputChanged,true);assert.equal(r.comparison.differentConsequence,true);
  const uninstrumented=playEvidence(await run('recovery-uninstrumented',recovery.steps));
  assert.equal(uninstrumented.recovery[0].comparison.differentConsequence,true);
});

const asyncState=(extra={})=>state({actionId:null,settledActionId:null,...extra});
const delayed=()=>trace(['#act',700],[asyncState(),asyncState({moves:1,actionId:'a'}),
  asyncState({moves:1,actionId:'a',settledActionId:'a',score:1,outcome:'won'})]);
test('delayed task changes belong to input, not wait or capture; timing remains separate',()=>{
  for(const passive of [700,{wait:700,capture:true},{capture:true}]) {
    const t=delayed();t.steps[1]=passive;t.states[1].at=29900;t.states[2].at=31000;
    const r=playEvidence(t);
    assert.equal(r.opening.first.step,0);assert.equal(r.opening.within30s,true);
    assert.equal(r.opening.first.inputAt,29900);assert.equal(r.opening.first.settledAt,31000);
    assert.equal(r.opening.first.settledStep,1);assert.equal(r.actions.length,1);
    assert.deepEqual(r.actionAttribution.gaps,[]);
  }
  const numeric=delayed();for(const row of numeric.states){const s=JSON.parse(row.state);
    if(s.actionId==='a')s.actionId=0;if(s.settledActionId==='a')s.settledActionId=0;row.state=JSON.stringify(s);}
  assert.equal(playEvidence(numeric).opening.first.actionId,0);
});
test('missing, duplicate, autonomous, cross-level, cancelled and interrupted IDs never attribute',()=>{
  const cases=[
    t=>t.steps[0]=100,
    t=>{const s=JSON.parse(t.states[1].state);s.moves=0;t.states[1].state=JSON.stringify(s);},
    t=>{const s=JSON.parse(t.states[0].state);s.actionId='a';t.states[0].state=JSON.stringify(s);},
    t=>{const s=JSON.parse(t.states[2].state);s.settledActionId='other';t.states[2].state=JSON.stringify(s);},
    t=>{const s=JSON.parse(t.states[2].state);s.level=2;t.states[2].state=JSON.stringify(s);},
    t=>{const s=JSON.parse(t.states[2].state);s.moves=0;t.states[2].state=JSON.stringify(s);},
    t=>t.states[1].stateTruncated=true,
    t=>t.steps[1]={hover:[1,1]},
    t=>t.steps[1]='#another',
    t=>{const s=JSON.parse(t.states[2].state);s.score=0;s.outcome='playing';t.states[2].state=JSON.stringify(s);}
  ];
  for(const mutate of cases){const t=delayed();mutate(t);const r=playEvidence(t);
    assert.equal(r.opening.first,null);assert.equal(r.actionAttribution.settlements.length,0);}
  const unfinished=delayed();unfinished.steps.pop();unfinished.states.pop();
  assert.equal(playEvidence(unfinished).actionAttribution.gaps[0].reason,'unsettled-at-end');
});
test('asynchronous failure and recovery bind original inputs and retain actual new consequence',()=>{
  const t=trace(['#bad',700,'#retry','#good',700],[asyncState(),asyncState({moves:1,actionId:1}),
    asyncState({moves:1,actionId:1,settledActionId:1,outcome:'lost'}),asyncState(),
    asyncState({moves:1,actionId:2}),asyncState({moves:1,actionId:2,settledActionId:2,score:1,outcome:'won'})]);
  const r=playEvidence(t).recovery[0];
  assert.equal(r.loss.inputStep,0);assert.equal(r.loss.settledStep,1);
  assert.equal(r.recovered.step,3);assert.equal(r.recovered.settledStep,4);
  assert.equal(r.comparison.inputChanged,true);assert.equal(r.comparison.differentConsequence,true);
  for(const i of [4,5]){const s=JSON.parse(t.states[i].state);s.actionId=1;if(i===5)s.settledActionId=1;t.states[i].state=JSON.stringify(s);}
  assert.equal(playEvidence(t).recovery[0].recovered,null);
});
test('cleared ID and late cancelled callback cannot steal credit for next action',()=>{
  const t=trace(['#act','#cancel','#act',700],[asyncState(),asyncState({moves:1,actionId:1}),asyncState(),
    asyncState({moves:1,actionId:2}),asyncState({moves:1,actionId:2,settledActionId:1,score:1})]);
  const r=playEvidence(t);assert.equal(r.opening.first,null);
  assert.ok(r.actionAttribution.gaps.some(g=>g.reason==='unmatched-settlement'));
});

test('native asynchronous rules: delayed win, loss/retry, cancellation and unsolicited timer',async t=>{
  const {root,observer}=browserFixture(t);
  // A local timed latch game, no external assets/services. Cancel invalidates
  // its callback; debug-late deliberately publishes a stale settlement.
  writeFileSync(join(root,'index.html'),`<!doctype html><meta charset="utf-8">
<style>body{background:#eee8da;color:#322b24;font:24px system-ui;padding:40px}button{font:inherit;margin:10px}output{display:block}</style>
<h1>Timed latch: release the correct latch</h1><button id="good">Release blue latch</button><button id="bad">Release blocked latch</button>
<button id="retry">Retry</button><button id="cancel">Cancel</button><button id="late">Cancel with stale callback</button>
<button id="auto">Observe automatic event</button><output></output>
<script>
let serial=0,epoch=0;
const fresh=()=>({level:1,rules:'timed-latch-v1',seed:17,moves:0,score:0,outcome:'playing',actionId:null,settledActionId:null});
window.gameState=fresh();const show=()=>document.querySelector('output').textContent=JSON.stringify(gameState);
function act(won){if(gameState.outcome!=='playing'||gameState.actionId!==gameState.settledActionId)return;
 const id=++serial,e=epoch;gameState.moves++;gameState.actionId=id;show();
 setTimeout(()=>{if(epoch!==e)return;gameState.score=won?1:0;gameState.outcome=won?'won':'lost';gameState.settledActionId=id;show();},600);}
good.onclick=()=>act(true);bad.onclick=()=>act(false);
function reset(){epoch++;window.gameState=fresh();show();}
retry.onclick=reset;cancel.onclick=reset;
late.onclick=()=>{const stale=gameState.actionId;reset();setTimeout(()=>{gameState.score=1;gameState.settledActionId=stale;show();},600);};
auto.onclick=()=>setTimeout(()=>{gameState.score++;show();},600);show();
</script>`);
  const run=async(name,steps)=>{
    const result=await observer.observe(root,{entry:'index.html',steps,frame:true});
    assert.deepEqual(result.observations.errors,[]);
    assert.ok(result.image,name);
    return playEvidence(result.observations);
  };
  const won=await run('won',['#good',{wait:800,capture:true}]);
  assert.equal(won.opening.first.step,0);assert.equal(won.opening.first.settledStep,1);
  assert.ok(won.opening.first.settledAt>won.opening.first.inputAt);
  const recovered=await run('recovered',['#bad',800,'#retry','#good',800]);
  assert.equal(recovered.recovery[0].loss.inputStep,0);
  assert.equal(recovered.recovery[0].recovered.step,3);
  assert.equal(recovered.recovery[0].recovered.settledStep,4);
  assert.equal(recovered.recovery[0].comparison.differentConsequence,true);
  const cancelled=await run('cancelled',['#good','#cancel',800]);assert.equal(cancelled.opening.first,null);
  const late=await run('late',['#good','#late',800]);assert.equal(late.opening.first,null);
  assert.ok(late.actionAttribution.gaps.some(g=>g.reason==='unmatched-settlement'));
  const auto=await run('automatic',['#auto',800]);assert.equal(auto.opening.first,null);
});

test('same-sample settlement works; repeated settled ID cannot add another attribution',()=>{
  const t=trace(['#act',100],[asyncState(),asyncState({moves:1,actionId:1,settledActionId:1,score:1}),
    asyncState({moves:1,actionId:1,settledActionId:1,score:2})]);
  const r=playEvidence(t);assert.equal(r.opening.first.step,0);assert.equal(r.opening.first.settledStep,0);
  assert.equal(r.actionAttribution.settlements.length,1);
  assert.ok(r.actionAttribution.gaps.some(g=>g.reason==='task-change-without-new-settlement'));
});
