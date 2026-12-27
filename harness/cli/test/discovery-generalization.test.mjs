import test from 'node:test';
import assert from 'node:assert/strict';
import {loadReuseCatalog} from '../lib/discovery/catalog.mjs';
import {discoverCapabilities} from '../lib/discovery/index.mjs';
import {requestedMechanism} from '../lib/discovery/relations.mjs';

const catalog = await loadReuseCatalog(undefined,{offline:true,env:{}});
const candidates = async request=>(await discoverCapabilities(request,{catalog})).candidates;

test('service ordering transfers across descriptions with waiting or deterioration',async()=>{
  for (const request of [
    '一家寿司店只有两个师傅，客人一波波进来，让我决定先招待谁，招待太慢的人会离开。',
    'Two nurses run a busy emergency ward. Decide which patient should receive care first before their condition worsens.',
    'Visitors line up for two rides. Pick who boards next and stop people leaving after a long wait.',
    '在两个入口受理陆续到达的请求，让我选择先受理谁，没及时处理的请求会失效。',
    'New requests arrive over time. Choose which request should be attended to first before it expires.',
  ]) {
    const [first] = await candidates(request);
    assert.equal(first?.id,'traffic-queues',request);
    assert.equal(first.ranking.mechanism.frame.transition,'backlog');
    assert.ok(first.ranking.mechanism.frame.evidence.length>=2);
  }
});

test('conserved transfer accepts alternate container wording while retaining arity',async()=>{
  for (const request of [
    '在三个杯子间把水倒来倒去，不能洒出去，最后量出四升。',
    'Pour water between three cups without spilling. Reach a target volume.',
  ]) {
    const [first] = await candidates(request);
    assert.equal(first?.id,'garden-transfer',request);
    assert.ok(first.ranking.mechanism.matched.includes('constraint:vessels=3'));
  }
  assert.deepEqual(await candidates('在四个杯子间把水倒来倒去，最后量出四升。'),[]);
});

test('question framing and unsupported order decisions do not establish a queue rule',async()=>{
  for (const request of [
    'Process food orders by choosing the word that correctly completes each sentence, one quiz item per customer.',
    '处理排队的食品订单，玩家只需要选出每句英语中的正确单词，每个顾客就是一道选择题。',
    'Choose which planet to explore first before the mission expires.',
    '选择先给哪幅画涂色，只画正在排队的人物，不计算任何等待时间。',
    'Do not schedule traffic queues. Players draw road signs and collect traffic lights.',
    'Choose which song should be played first before the audience leaves.',
  ]) assert.deepEqual(await candidates(request),[],request);
});

test('unknown causal consequences remain explicit limitations of a partial rule match',async()=>{
  for (const request of [
    '调度排队等待的船只，每次放行都会永久减少闸门耐久，闸门坏了就永久封港。',
    'Schedule waiting arrivals. Each time a request is served, it permanently reduces the gate durability.',
  ]) {
    const [first] = await candidates(request);
    assert.equal(first?.id,'traffic-queues',request);
    assert.ok(first.ranking.mechanism.gaps.some(g=>g.startsWith('unverified consequence: ')),request);
    assert.ok(first.ranking.mechanism.gaps.some(g=>/永久|permanent/iu.test(g)),request);
  }
  const frame=requestedMechanism('安排有限的窗口，先服务排队等待的请求。');
  assert.deepEqual(frame.unverifiedEffects,[]);
});

test('a prohibition on harm preserves a positive operational requirement',async()=>{
  const [first]=await candidates('不要让顾客无限等待，要安排有限的灶台，处理排队的订单。');
  assert.equal(first?.id,'traffic-queues');
  assert.deepEqual(await candidates('Transfer liquid between three containers. Each pour must lose volume by evaporation.'),[]);
});
