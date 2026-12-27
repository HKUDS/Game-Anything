import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {score} from './evaluate.mjs';

const plans=JSON.parse(readFileSync(new URL('./routes.json',import.meta.url)));
const runs=win=>plans.map(moves=>({plan:moves,moves,start:'opening',first:moves[0],aboveFold:true,
  outcome:win(moves)?'win':'loss',reset:true}));

test('a constant win does not demonstrate choice or order sensitivity',()=>{
  const {metrics}=score(runs(()=>true),true);
  assert.equal(metrics.both,false);
  assert.equal(metrics.order,false);
  assert.equal(metrics.pivot,false);
  assert.equal(metrics.repetition,false);
  assert.equal(metrics.retry,false);
});
test('changing the order or just one move is supported by two actual traces',()=>{
  const good=runs(m=>m[0]!==m[1] && m[0]!==m[5]);
  const report=score(good,true);
  assert.equal(report.wins+report.losses,36);
  assert.equal(new Set(plans).size,36);
  assert.ok(report.witnesses.order);
  assert.ok(report.witnesses.pivot);
  assert.equal(report.score,10);
  assert.equal(score(good,false).score,0);
  const unknown=good.map(r=>({...r,outcome:'unknown'}));
  assert.equal(score(unknown,true).metrics.repetition,false);
  assert.equal(score(unknown,true).metrics.length,false);
});

import {endingOf} from './evaluate.mjs';
test('a repeated verdict in a HUD and dialog agrees, opposite verdicts conflict',()=>{
  assert.equal(endingOf(['胜利','胜利！']),'win');
  assert.equal(endingOf(['失败','失败']),'loss');
  assert.equal(endingOf(['胜利','失败']),null);
  assert.equal(endingOf(['体温归零立即失败']),null);
});
