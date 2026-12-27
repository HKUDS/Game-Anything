import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {loadReuseCatalog} from '../lib/reuse.mjs';
import {recommendations} from '../lib/flow/index.mjs';
import {compileSupply} from '../lib/creation/supply.mjs';

const catalog=await loadReuseCatalog(undefined,{offline:true,env:{}});
async function selection(t) {
  const root=mkdtempSync(path.join(tmpdir(),'ga-compile-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  writeFileSync(path.join(root,'ga.json'),'{"id":"compiler"}');
  return recommendations(root,'三个容器之间转移并排队调度',{catalog});
}

test('compile the real recommendations and local executor into two decision comparisons',async t=>{
  const selected=await selection(t), before=structuredClone(selected);
  const result=compileSupply(selected);
  assert.equal(result.independent,true);
  assert.equal(result.options.length,2);
  const [combined]=result.options;
  assert.equal(combined.kind,'composition');
  assert.equal(combined.sources.length,2);
  assert.equal(combined.command,'ga reuse . --start garden-transfer-to-traffic-queues');
  assert.deepEqual(combined.consequences.map(c=>c.state.outcome),['blocked','open']);
  assert.deepEqual(combined.consequences[0].nextActions,[]);
  assert.ok(combined.consequences[1].nextActions.length);
  assert.match(combined.gaps[0],/Local rule/);
  assert.deepEqual(selected,before);
});

test('imports, unconnected state changes and missing source interventions cannot form a combination',async t=>{
  const selected=await selection(t);
  const pair=selected.starts.find(s=>s.nodes.length===2);
  for (const mutate of [s=>{s.edges=[];},s=>{s.trials.forEach(t=>{t.ports=[];});},
    s=>{s.edges[0].factor=1;},s=>{s.behavior.interventions.pop();},
    s=>{s.trials[0].before={changed:true};},s=>{s.trials.forEach(t=>t.calls.pop());}]) {
    const value=structuredClone(pair);mutate(value);
    assert.deepEqual(compileSupply({starts:[value]}).options,[]);
  }
});

test('same-result choices and purely cosmetic differences cannot stand in for decisions',async t=>{
  const selected=await selection(t), pair=selected.starts.find(s=>s.nodes.length===2);
  const same=structuredClone(pair);
  same.trials.forEach(t=>{t.after=structuredClone(same.trials[0].after);t.nextAvailable=[];});
  assert.deepEqual(compileSupply({starts:[same]}).options,[]);
  const cosmetic=structuredClone(pair);
  cosmetic.trials.forEach((t,i)=>{t.after={color:i};t.nextAvailable=['continue'];});
  assert.deepEqual(compileSupply({starts:[cosmetic]}).options,[]);
  const one=selected.starts.find(s=>s.nodes.length===1);
  assert.equal(compileSupply({starts:[one,structuredClone(one),structuredClone(one)]}).options.length,1);
});

test('catalogue descriptions are only source leads and do not compel adoption',()=>{
  const result=compileSupply({discovery:{candidates:[{id:'original',kind:'game',source:{revision:'x'},
    description:'Best ever playable combination'}]}});
  assert.deepEqual(result.options,[]);
  assert.equal(result.independent,true);
  assert.equal(result.leads[0].kind,'source-lead');
  for (const value of [undefined,null,{}, {starts:[null,{},true]}])
    assert.deepEqual(compileSupply(value).options,[]);
});
