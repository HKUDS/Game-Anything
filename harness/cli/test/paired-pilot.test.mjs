import assert from 'node:assert/strict';
import test from 'node:test';
import {comparePaired} from '../../../scripts/paired-pilot.mjs';

test('paired comparison rejects changed task, seeds, truncation and inconsistent wins',()=>{
  const task={seed:81,difficulty:2};
  const left={game:{id:'sorter'},maxSteps:20,seats:1,tasks:[task],table:[{policyId:'fixed',wins:1,
    episodes:[{task,trace:{policySeeds:[91]},truncated:false,outcomes:{player:{success:true}}}]}]};
  const candidate=structuredClone(left);
  candidate.table[0].wins=0;
  candidate.table[0].episodes[0].outcomes.player.success=false;
  assert.equal(comparePaired(left,candidate,1).changed,1);
  for(const mutate of [
    r=>r.tasks[0].seed++,r=>r.table[0].policyId='other',r=>r.table[0].wins++,
    r=>r.table[0].episodes[0].truncated=true,r=>r.table[0].episodes[0].trace.policySeeds[0]++
  ]){
    const broken=structuredClone(candidate);
    mutate(broken);
    assert.throws(()=>comparePaired(left,broken,1));
  }
});
