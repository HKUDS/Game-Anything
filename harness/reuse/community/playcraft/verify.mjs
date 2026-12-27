import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {createScheduler} from './scheduler.mjs';
const read=name=>fs.readFileSync(new URL(name,import.meta.url),'utf8');
const window={};
for(const file of ['ga-kernel','rules'])vm.runInNewContext(read('original/game/'+file+'.js'),{window});
const rules=window.GAME_RULES;
const kernel=window.GAKernel({...rules,init:(s,t)=>rules.init(s,t,1)});
kernel.api.reset(1000);
for(const id of ['admit','dispatch-0','admit','dispatch-0','admit','dispatch-1','dispatch-1','admit'])assert.ok(kernel.api.step(id));
const source=kernel.api.snapshot();
assert.equal(source.urgentWait,2);
const initial={stations:source.cpus,jobs:source.patients.filter(p=>p.st!=='future').map(p=>({
  id:p.id,label:p.urgent?'Urgent job':'Routine job '+p.id,work:p.workTotal,progress:p.prog,
  patience:p.patience,urgent:p.urgent,state:p.st,station:p.room<0?null:p.room
}))};
assert.deepEqual(JSON.parse(read('example.json')),JSON.parse(JSON.stringify(initial)));
const preempt=createScheduler(initial),wait=createScheduler(initial);
const first=preempt.step('preempt');
kernel.api.step('preempt');
for(const job of first.jobs){
  const p=kernel.S.patients.find(p=>p.id===job.id);
  assert.equal(job.state,p.st);assert.equal(job.progress,p.prog);assert.equal(job.patience,p.patience);
}
const paused=first.jobs.find(j=>first.events.some(e=>e.kind==='preempt-out'&&e.job===j.id));
assert.equal(paused.progress,initial.jobs.find(j=>j.id===paused.id).progress);
assert.equal(first.jobs.find(j=>j.urgent).state,'done');
assert.ok(preempt.actions().some(a=>a.type==='dispatch'));
kernel.api.restore(source);
for(let turn=0;turn<2;turn++){wait.step('tick');kernel.api.step('tick');}
const second=wait.snapshot();
assert.equal(second.jobs.find(j=>j.urgent).state,'left');
assert.equal(second.status,'lost');assert.equal(kernel.api.status(),'lost');
assert.equal(second.strikes,kernel.S.strikes);
assert.equal(second.departed,kernel.S.bad);
assert.equal(first.status,'playing');
const changed=structuredClone(initial);changed.jobs.find(j=>j.urgent).patience=4;
const tolerant=createScheduler(changed);tolerant.step('tick');tolerant.step('tick');
assert.equal(tolerant.snapshot().status,'playing');
console.log(JSON.stringify({sourceSeed:1000,sourceTick:source.tick,preempt:first,wait:second,changedPatience:tolerant.snapshot().status},null,2));
