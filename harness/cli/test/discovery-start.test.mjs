import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {recommendations} from '../lib/flow/index.mjs';
import {inspectReuse,loadReuseCatalog} from '../lib/reuse.mjs';
import {moduleTree,sha256} from '../lib/reuse-files.mjs';
import {applyStart,optionalStarts} from '../lib/discovery/start.mjs';
import {evaluateInheritance} from '../lib/feedback/innovation.mjs';

const catalog = await loadReuseCatalog(fileURLToPath(new URL('../../reuse/index.json',import.meta.url)));
const queue = 'traffic-queues', transfer = 'garden-transfer';
function project(t) {
  const root = mkdtempSync(path.join(tmpdir(),'ga-start-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  writeFileSync(path.join(root,'ga.json'),JSON.stringify({id:'dock',version:'1.0.0'}));
  return root;
}
test('recommendations compare actual local choices without installing or executing catalog code',async t=>{
  const root = project(t);
  const {starts} = await recommendations(root,'晚高峰不断来客，我得分配有限的灶台和人手',{catalog,persist:true});
  assert.equal(starts[0].command,'ga reuse . --start traffic-queues');
  assert.deepEqual(starts[0].trials.map(t=>t.after.outcome),['blocked','open']);
  const bridge = await recommendations(root,'bridge-truss',{catalog});
  assert.deepEqual(bridge.starts[0].trials.map(t=>t.after.outcome),['buckled','supported']);
  assert.equal(existsSync(path.join(root,'game')),false);
  assert.deepEqual((await recommendations(root,'给画布分配颜料',{catalog})).starts,[]);
  assert.deepEqual(await optionalStarts({candidates:[{id:queue,revision:'f'.repeat(64)}]}),[]);
  await assert.rejects(applyStart(root,'../escape'),/Unknown/);
});

test('installed starts replay real choices, preserve source receipts and refuse edited adapters',async t=>{
  for (const id of [queue,transfer,'garden-transfer-to-traffic-queues']) {
    const root = project(t);
    const {starts} = await recommendations(root,'三个容器之间转移并排队调度',{catalog});
    const start = starts.find(s=>s.id===id);
    assert.ok(start,id);
    const applied = await applyStart(root,id);
    assert.deepEqual(applied.sources.map(m=>[m.id,m.author,m.revision]),
      start.nodes.map(n=>[n.id,n.source.author,n.source.revision]));
    assert.equal(applied.composition.status,'planned');
    const file = path.join(root,applied.entry);
    const live = await import(pathToFileURL(file));
    assert.deepEqual(start.trials,live.available(live.initial).map(a=>live.step(live.initial,a)));
    assert.ok(inspectReuse(root).modules.every(m=>m.installed && m.execution==='unverified'));
    const buildDigest = moduleTree(path.join(root,'game'));
    const target = live.plan.switches.at(-1);
    function run(enabled) {
      const trace = live.replay([start.trials[0].action],{[target]:enabled});
      return {...trace,schemaVersion:2,errors:[],evidence:[sha256(JSON.stringify(trace))],
        run:{buildDigest,initial:live.initial,caseId:id,platform:'node'}};
    }
    const off = run(false), on = run(true);
    on.restored = run(true);
    assert.equal(off.steps[0].calls.includes(target),false);
    assert.equal(evaluateInheritance(off,on).level,3);
    if (id==='garden-transfer-to-traffic-queues') {
      assert.deepEqual(on.steps[0].ports.map(p=>p.value),[4,2400]);
      assert.equal(on.steps[0].after.backlog,100);
      assert.deepEqual(off.steps[0].after.amount,on.steps[0].after.amount);
      assert.equal(off.steps[0].after.backlog,0);
      assert.deepEqual(evaluateInheritance(off,on).edges,[{index:0,step:0,sender:0,receiver:1}]);
      assert.deepEqual(on.steps[0].nextAvailable,[]);
      assert.ok(off.steps[0].nextAvailable.length);
    } else {
      assert.equal(off.composition.status,'planned');
      off.composition.nodes[0].source.revision='f'.repeat(64);
      assert.equal(evaluateInheritance(off,on).level,2);
    }
    await applyStart(root,id);
    const linked = await recommendations(root,'三个容器之间转移并排队调度',{catalog});
    assert.ok(!linked.starts.some(s=>s.id===id));
    writeFileSync(file,'// creator changes');
    await assert.rejects(applyStart(root,id),/edited start/);
    assert.equal(readFileSync(file,'utf8'),'// creator changes');
  }
});
