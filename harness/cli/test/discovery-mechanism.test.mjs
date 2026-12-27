import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {moduleTree,sha256} from '../lib/reuse-files.mjs';
import {resources} from '../lib/discovery/resources.mjs';
import {suppliedRules} from '../lib/discovery/rule-facts.mjs';
import {loadReuseCatalog,searchReuse} from '../lib/reuse.mjs';
import {discoverCapabilities} from '../lib/discovery/index.mjs';

const catalog = await loadReuseCatalog(undefined,{offline:true,env:{}});
const candidates = async (request,source=catalog)=>(await discoverCapabilities(request,{catalog:source})).candidates;

test('rank the action and its computed result, including unimplemented consequences',async()=>{
  for (const request of [
    '在暴风雨前调度有限泊位，处理排队等待的救援船并减少积压。',
    'Schedule limited dock capacity to serve ships waiting in a queue before a storm.',
  ]) {
    const [first] = await candidates(request);
    assert.equal(first.id,'traffic-queues');
    const {mechanism} = first.ranking;
    assert.equal(mechanism.mode,'contract');
    assert.equal(mechanism.rule.method,'approach');
    assert.ok(mechanism.matched.includes('transition:backlog'));
    assert.ok(mechanism.matched.includes('consequence:waiting'));
    assert.ok(mechanism.gaps.includes('constraint:deadline'));
  }
  const [pour] = await candidates('在三个容器之间转移液体，容量分别为 8、5、3，目标总量守恒。');
  assert.ok(pour.ranking.mechanism.matched.includes('constraint:capacities=8/5/3'));
  const [first] = await candidates('Schedule dock capacity for ships in a queue while saving dock time.');
  assert.equal(first.id,'expedition-dispatch');
  assert.ok(first.ranking.mechanism.matched.includes('consequence:spare-time'));
});

test('role collisions, negation, immutable state and incompatible arity reject lexical nominees',async()=>{
  for (const request of [
    '做一款名为《排队调度》的游戏，实际操作是控制小鸟避开障碍。',
    '在三个容器之间转移液体，容量分别为 100、60、40，每次只能倒满或倒空。',
    'Transfer liquid between containers with capacities of 100, 60 and 40 while conserving volume.',
    'Compose a song with a tempo of 225 BPM and a final cadence.',
    '排队调度只作背景，玩家拖拽图案，根据轮廓给容器贴标签。',
    'Do not schedule traffic queues. Players draw road signs and collect traffic lights.',
    'Turn the queue into a background only. Schedule music based on a chosen tempo.',
    '把液体在四个容器之间转移，要求总量守恒，达到指定目标水位。',
    'Transfer water between three containers. Each pour must lose volume by evaporation.',
    '分配有限的电力给温室和氧气设备，在漫长的夜晚维持生存。',
    'Choose a bridge, select traffic signs, and collect steel badges in a timed spelling game.',
  ]) {
    assert.deepEqual(await candidates(request),[],request);
    assert.deepEqual(searchReuse(catalog,request),[],request);
  }
});

test('trusted interfaces survive missing copy and reject identically worded wrong revisions',async()=>{
  const request='Transfer liquid between three vessels while conserving volume.';
  const real=catalog.index.modules.find(row=>row.id==='garden-transfer');
  const copy={...real,description:'',api:''};
  const other={...real,id:'similar',description:request,api:request};
  const source={index:{version:1,modules:[other,copy]}};
  const [first,...rest]=await candidates(request,source);
  assert.equal(first.id,real.id);
  assert.deepEqual(rest,[]);
  assert.ok(first.ranking.mechanism.matched.includes('constraint:vessels=3'));
  copy.revision='a'.repeat(64);
  copy.description=request;
  assert.deepEqual(await candidates(request,source),[]);
  assert.deepEqual(searchReuse(source,request),[]);
  assert.equal((await candidates('garden-transfer',source))[0].ranking.mechanism.mode,'id');
});

test('independent reviewed rules bind distinct inputs to state changes in two languages',async()=>{
  for(const [req,id] of [
    ['连接串联电路，让我试着点亮灯泡，同时避免过载。','circuits-network'],
    ['Wire the lamps in parallel and keep each bulb from burning out.','circuits-network'],
    ['选择材料建造桁架桥，观察不同跨度下的抗压能力。','bridge-truss'],
    ['Compare the numbers and sort the array with the fewest swaps.','sorter-sequence'],
    ['Compose a song with a tempo of 120 BPM and a final cadence.','harmony-songbook'],
    ['Navigate to the beacons and reply with a rhythm.','relay-navigation'],
    ['调节利率，观察几个月后通胀与经济的变化。','monetary-cycle'],
  ]) assert.equal((await candidates(req))[0]?.id,id,req);
});

test('reviewed rule identities match the bundled implementation and module tree',()=>{
  for (const resource of resources(catalog.index).filter(r=>r.domain==='simulation')) {
    const rules=suppliedRules(resource);
    assert.ok(rules.length,resource.id);
    const file=path.join(catalog.root,resource.kind==='mechanic'?'generators/expedition':'',resource.source.entry);
    assert.equal(moduleTree(path.dirname(file)),resource.source.revision,resource.id);
    assert.equal(sha256(readFileSync(file)),rules[0].fileDigest,resource.id);
  }
});
