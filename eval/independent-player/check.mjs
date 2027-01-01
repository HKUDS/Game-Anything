// Author control with ordinary keyboard input. Run from the checkout root.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {cpSync,mkdtempSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {inputEvidence} from '../../harness/cli/lib/creation/input-evidence.mjs';
import {designCheck} from '../../harness/cli/lib/creation/design-check.mjs';
import {createPlayObserver} from '../../harness/cli/lib/creation/play-host.mjs';

const build=mkdtempSync(join(tmpdir(),'ga-garden-'));
const observer=createPlayObserver();
const pours=pairs=>pairs.flatMap(pair=>[...pair.split('').map(key=>({key})),1900]);
try {
  cpSync('games/garden/game',join(build,'game'),{recursive:true});
  cpSync('games/garden/ga.json',join(build,'ga.json'));
  const patch=fileURLToPath(new URL('./garden.patch',import.meta.url));
  const design=designCheck();
  const repeated=['13','32','13','32'];
  async function replay(version,pairs,win){
    const steps=[...pours(['12','23']),'#next',...pours(pairs)];
    const {observations:o}=await observer.observe(build,{entry:'game/index.html',steps,frame:true});
    assert.deepEqual(o.errors,[]);
    const state=JSON.parse(o.states.at(-1).state);
    const evidence=inputEvidence(o);
    const advice=design.observe(o.entry,o.device,o.build,[evidence]);
    console.log(version,pairs,state,advice.next);
    assert.equal(evidence.outcome,'unknown');
    assert.deepEqual(advice.winningPatterns,version==='original'?[{level:1,period:4,repeats:2}]:undefined);
    assert.equal(advice.next.some(line=>line.includes('block of 4 inputs')),version==='original');
    assert.equal(state.level,1);
    assert.equal(state.best,4);
    assert.equal(state.pours,4);
    assert.equal(state.busy,false);
    assert.equal(state.win,win);
    assert.deepEqual(state.amount,win&&version==='edited'?[4,0,1]:[1,3,1]);
  }
  await replay('original',repeated,true);
  execFileSync('git',['apply','-p3',patch],{cwd:build});
  await replay('edited',repeated,false);
  await replay('edited',['12','23','31','23'],true);
} finally {await observer.close();rmSync(build,{recursive:true,force:true});}
