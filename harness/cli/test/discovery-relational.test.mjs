import test from 'node:test';
import assert from 'node:assert/strict';
import {loadReuseCatalog,searchReuse} from '../lib/reuse.mjs';
import {discoverCapabilities} from '../lib/discovery/index.mjs';
import {requestedMechanism} from '../lib/discovery/relations.mjs';

const catalog=await loadReuseCatalog(undefined,{offline:true,env:{}});
const candidates=async request=>(await discoverCapabilities(request,{catalog})).candidates;

test('objects in independent predicates and location adjuncts cannot establish a rule',async()=>{
  for (const request of [
    '把乘客转移到出口，三个容器始终密封不动。',
    'Transfer passengers between terminals while three containers stay sealed.',
    'Compose a letter while music plays.',
    'Compare two invoices, and place the numbers in a footer.',
    'Connect a console and draw the lamps.',
    'Connect a keyboard to the console beside the lamps.',
  ]) {
    assert.deepEqual(requestedMechanism(request).frames,[],request);
    assert.deepEqual(await candidates(request),[],request);
    assert.deepEqual(searchReuse(catalog,request),[],request);
  }
});

test('positive bindings survive independent observations, choices and prevention clauses',async()=>{
  for (const [request,id] of [
    ['Transfer liquid between three vessels while conserving volume.','garden-transfer'],
    ['Wire the lamps beside the console and keep each bulb from burning out.','circuits-network'],
    ['调节利率，观察几个月后通胀与经济的变化。','monetary-cycle'],
    ['在暴风雨到来前决定先救谁、走哪条路，每次选择都要有看得见的代价和不同结局。','expedition-dispatch'],
    ['客人陆续到达，分配有限的灶台和人手，选择先招待谁。','traffic-queues'],
  ]) assert.equal((await candidates(request))[0]?.id,id,request);
});

test('negation binds through modifiers and grammatical objects in both languages',async()=>{
  for (const request of [
    'Do not ever wire the lamps.',
    'There is no need to manually schedule any waiting requests.',
    'Do not let me wire the lamps.',
    'The circuits must never be connected.',
    '无需实际接线，灯泡只是图标。',
    '不能给灯泡接线，只让它们上下移动。',
  ]) {
    assert.deepEqual(requestedMechanism(request).frames,[],request);
    assert.deepEqual(await candidates(request),[],request);
  }
});

test('forbidding a loss differs from requiring it, with contrast restoring positive polarity',async()=>{
  for (const request of [
    'Pour water between three containers without evaporation or spillage.',
    '把水倒入三个容器，不要让液体蒸发或损耗，保持总量不变。',
    'Transfer liquid between containers. Clouds evaporate above the scene.',
  ]) assert.equal((await candidates(request))[0]?.id,'garden-transfer',request);
  for (const request of [
    'Pour water between three containers without evaporation but allow spillage.',
    '把水倒入三个容器，不要让液体蒸发，但是每次倒水都会损耗一升。',
    'Transfer water between three containers. Each pour must lose volume by evaporation.',
  ]) assert.deepEqual(await candidates(request),[],request);
});

test('a negated answer-only format does not erase an operational queue requirement',async()=>{
  for (const request of [
    'Do not only choose the correct answers to process orders. Let me control the waiting queue.',
    '不要只通过选择正确答案来处理订单，我要真的控制排队时间。',
  ]) assert.equal((await candidates(request))[0]?.id,'traffic-queues',request);
  assert.deepEqual(await candidates('Process orders only by choosing the correct answers, one quiz item per order.'),[]);
});

test('reported text cannot act as controls, while implementable quoted controls remain',async()=>{
  for (const request of [
    '台词是“请连接电路”，实际操作是拖动图标走迷宫。',
    '图中写着 Transfer liquid between three containers，实际玩法是躲避落石。',
    'The caption reads "Wire the lamps". Players avoid falling stones.',
  ]) assert.deepEqual(await candidates(request),[],request);
  for (const request of [
    '玩家需要“连接电路”并观察灯泡亮灭。',
    'Implement "wire the lamps in parallel" as the player action.',
  ]) assert.equal((await candidates(request))[0]?.id,'circuits-network',request);
});

test('a later positive instruction is evaluated after an earlier scoped prohibition',async()=>{
  const request='Do not wire the console. Wire the lamps in parallel and avoid overload.';
  assert.equal((await candidates(request))[0]?.id,'circuits-network');
});
