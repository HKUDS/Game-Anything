import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compareExperience, audioActivity, recommendImprovements} from '../lib/experience/index.mjs';
import {effort, analyzeContribution} from '../lib/feedback/contribution.mjs';

const o = { platform:'phone', scenario:'a', initial:{state:{},route:{steps:[{click:'#a'}]}}, events:[],
  result:'PASS', frames:[], errors:[], resourceCalls:[] };
test('control conditions and diagnostic scope', async () => {
  assert.equal(compareExperience(o,{...o,platform:'desktop'}).comparable,false);
  assert.equal(compareExperience(o,{...o,result:'FAIL'}).changes[0].effect,'regressed');
  assert.equal(compareExperience(o,o,'decision').comparable,false);
  assert.ok(compareExperience(o,{...o,initial:{state:{},route:{steps:[{click:'#b'}]}}},'decision').comparable);
  assert.ok(compareExperience(o,{...o,idle:{},result:'NOT_RUN'},'idle').comparable);
  assert.equal(recommendImprovements({...o,result:'FAIL',errors:['clipped','clipped again']}).length,1);
  assert.equal(audioActivity({calls:[{failed:true}]}),'failed');
  assert.equal(audioActivity({peak:0}),'sampled-silence');
  assert.equal(audioActivity({calls:[{muted:true}]}),'muted');
  assert.equal(audioActivity({},'silent'),'designed-silence');
  assert.equal(effort([[2,10],[1,5],[12,13]]),10);
  const c = await analyzeContribution(o,{resource:{id:'a',revision:'b'},applicable:['visual']});
  assert.equal(c.dimensions.audio,'not-applicable');
  assert.equal(c.dimensions.visual,'unknown');
  assert.equal(c.executed,false);
});
