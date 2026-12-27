import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const skills = new URL('../../../integrations/skills/', import.meta.url);
const read = (file) => readFileSync(new URL(file, skills), 'utf8');
const guide = read('game-anything/references/acceptance.md');
const shared = guide.split('## Shared Play Capture\n')[1].split('## Agree on what to compare')[0];
const example = () => JSON.parse(shared.match(/```json\n([\s\S]+?)\n```/)[1]);

function checkCapture({ buildDigest, device, locale, seed, source, moments }) {
  const { opening, middle, ending, retry } = moments;
  assert.ok(buildDigest && device && locale && Number.isInteger(seed));
  assert.equal(source, 'human');
  assert.ok(opening.phase && opening.action && opening.frame && Number.isFinite(opening.seconds));
  assert.ok(middle.phase && middle.frame && middle.alternative && middle.stake && middle.consequence);
  assert.notEqual(middle.action, middle.alternative);
  assert.ok(ending.phase && ['win', 'loss'].includes(ending.firstResult));
  assert.ok(ending.win?.frame && ending.win.cause);
  assert.ok(ending.loss?.frame && ending.loss.cause);
  assert.notEqual(ending.win.frame, ending.loss.frame);
  assert.notEqual(ending.win.cause, ending.loss.cause);
  assert.ok(retry.phase && retry.offered);
  if (retry.taken) assert.ok(retry.change && retry.frame);
}

test('one shared capture connects all reviewers to the action, consequence and retry', () => {
  checkCapture(example());
  for (const file of ['ga-game-design/references/mda.md', 'ga-ux-flow/workflow.md',
    'ga-playtest-research/workflow.md', 'ga-blind-playtest/workflow.md', 'ga-review/workflow.md',
    'ga-art-review/workflow.md', 'ga-art-polish/workflow.md']) {
    assert.match(read(file), /acceptance\.md#shared-play-capture/, file);
  }
  assert.match(shared, /below the fold/);
  assert.match(shared, /stake is unreadable/);
  assert.match(shared, /cause unrelated to play/);
  assert.match(shared, /voluntarily takes the retry opportunity/);
  assert.match(read('ga-blind-playtest/workflow.md'), /only the normal player-facing cues/);
});

test('a policy replay, forced choice, cause-free ending or undocumented retry cannot fill a human example', () => {
  for (const change of [
    (capture) => { capture.source = 'policy'; },
    ({ moments: { opening } }) => { delete opening.action; },
    ({ moments: { middle } }) => { middle.alternative = middle.action; },
    ({ moments: { ending } }) => { delete ending.loss.cause; },
    ({ moments: { retry } }) => { delete retry.change; },
  ]) {
    const capture = example();
    change(capture);
    assert.throws(() => checkCapture(capture));
  }
});
