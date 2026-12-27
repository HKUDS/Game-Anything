import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { sample } from '../../contracts/r2/fixtures.mjs';
import { inspectActions } from '../lib/player.mjs';
import { installProbe } from '../lib/experience/probe.mjs';
import { analyzeGameplay, compareStrategies, searchRoutes, runStrategies } from '../lib/experience/index.mjs';
import { visualStatus } from '../lib/experience/visual.mjs';

test('C49 C59 trusted delayed callback versus startup, offscreen, blocked and disabled UI',async t=>{
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.addInitScript('window.__gaActions=('+inspectActions.toString()+')');
  await page.addInitScript(installProbe);
  await page.goto('data:text/html,'+encodeURIComponent(`<button disabled>D</button><button style="position:absolute;top:200vh">X</button>
    <button style="pointer-events:none">B</button><button id="ok" onclick="setTimeout(()=>this.textContent='done',25)">Go</button>
    <script>setInterval(()=>window.poll=1,5)</script>`));
  await page.click('#ok');
  await page.waitForFunction(()=>window.poll && document.querySelector('#ok').innerText==='done');
  const r=await page.evaluate(()=>window.__gaReadExperience());
  assert.deepEqual(r.actions.controls.map(x=>x.status),['disabled','offscreen','occluded','available']);
  assert.deepEqual(r.available,['ok']);
  assert.deepEqual(r.settlements.map(s=>s.cause.target),['ok']);
  assert.deepEqual(await page.evaluate(()=>{window.__GA__={legalActions:()=>[{id:'left'}]};return window.__gaReadExperience().available}),['left']);
});

test('C50 C54–57 state, cost visibility, branch meters and frame diagnosis',()=>{
  const trace=sample('play-trace');
  Object.assign(trace.steps[0],{costText:'6 fuel',visibleBefore:'turn',expected:'blocked'});
  trace.audio=[{calls:[{muted:true}],branches:[0,0.1]}];
  trace.errors=['clipping','clipping'];
  const {issues,audio}=analyzeGameplay(trace);
  assert.equal(issues.length,3);
  assert.deepEqual(issues[0].actions,['1→2']);
  assert.deepEqual(audio[0].branches.map(b=>b.status),['sampled-silence','signal']);
  assert.equal(audio[0].muted,1);
  assert.deepEqual([{clipped:true},{renderError:true},{colors:1},{animating:true,variance:45,colors:20}].map(visualStatus),
    ['clipped','render-error','possibly-blank','animating']);
  assert.equal(visualStatus({colors:1,hasText:true}),'low-detail');
  assert.equal(analyzeGameplay({...trace,evidence:[]}).unavailable,true);
});

test('C51 budget and replay instability never prove impossibility',async()=>{
  const result=await searchRoutes({endings:['A','B','C'],maxRuns:3,maxDepth:1,
    proofs:[{ending:'C',reason:'invariant',evidence:sample('play-trace').evidence}],
    replay:async route=>route.length?{ending:'A',state:{x:1}}:{available:['x']}});
  assert.deepEqual(result.uncovered,['B']);
  assert.equal(result.reached.length,1);
  let n=0;
  assert.equal((await searchRoutes({replay:async()=>({ending:++n})})).failures.length,1);
});

test('C52–53 controlled choice, copy-only changes and failed trial denominator',async()=>{
  const a=sample('play-trace'), b=structuredClone(a);
  b.steps[0].action='1→3';
  b.steps[0].visible=['new text'];
  b.steps[0].after.message='ok';
  assert.deepEqual(compareStrategies([a,b]).differences[0].consequences,[]);
  b.steps[0].after.queue=0;
  assert.deepEqual(compareStrategies([a,b]).differences[0].consequences[0].fields,['queue']);
  b.run.platform='phone';
  assert.equal(compareStrategies([a,b]).controlled,1);
  const result=await runStrategies({seed:1,play:async({strategy})=>{
    if(strategy==='random') throw Error('crash');
    return {...a,won:true};
  }});
  assert.equal(result.total,5);
  assert.equal(result.controlled,4);
  assert(result.diagnostics.some(x=>String(x).includes('shortcut')));
});

import { comparisonRuntimeDigest } from '../lib/reuse-observe.mjs';
import { runtimeDigest } from '../lib/preview-runtime.mjs';
import { compareExperience } from '../lib/experience/index.mjs';
import { recordImprovement } from '../lib/feedback/index.mjs';

test('exact-text timeout is not clipping, version-only comparison needs two new receipts',async()=>{
  function observation(version,extra={}) {
    const manifest={id:'test',version,entry:'game/index.html',engine:'dom',...extra};
    const pass=version==='2';
    return {schemaVersion:1,game:'test',platform:'desktop',scenario:'pay',result:pass?'PASS':'FAIL',
      runtimeDigest:runtimeDigest(manifest),comparisonRuntimeDigest:comparisonRuntimeDigest(manifest),
      errors:pass?[]:['play.steps[0] expected exact visible text "Paid": locator.waitFor: Timeout 5000ms exceeded'],
      buildDigest:runtimeDigest(manifest),initial:{viewport:{width:800,height:600},
        route:{steps:[{click:'#pay',expect:'Paid'},{click:'#reset',expect:'Ready'}]}},
      events:pass?[{click:'#pay',expect:'Paid'},{click:'#reset',expect:'Ready'}]:[],
      stateChanges:pass?[{phase:'step-0',visible:'Paid'},{phase:'step-1',visible:'Ready'}]:[{phase:'failure',visible:'Pending'}]};
  }
  const a=observation('1'), b=observation('2');
  const trace=o=>analyzeGameplay(o).trace;
  assert.match(analyzeGameplay(a).issues[0].fix,/exact result text/);
  assert.match(analyzeGameplay({...a,errors:['Control was outside a locked viewport']}).issues[0].fix,/viewport/);
  assert.notEqual(a.runtimeDigest,b.runtimeDigest);
  assert(compareExperience(a,b).comparable);
  assert.equal((await recordImprovement(trace(a),trace(b))).dimensions.interaction,'improved');
  for(const other of [observation('2',{engine:'3d'}),observation('2',{env:{mode:'fast'}}),
    observation('2',{entry:'game/other.html'}),{...b,comparisonRuntimeDigest:undefined}]) {
    assert(!compareExperience(a,other).comparable);
    assert.equal((await recordImprovement(trace(a),trace(other))).code,'NOT_COMPARABLE');
  }
  b.initial.route.steps[1].expect='Different';
  assert.equal((await recordImprovement(trace(a),trace(b))).code,'NOT_COMPARABLE');
});
