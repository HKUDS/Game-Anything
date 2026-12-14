import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fillClaimProblems } from '../../../modes/guided/skills/ga-game-design/structures/fill-claims.mjs';
import { validateStructure } from '../../../modes/guided/skills/ga-game-design/structures/validate.mjs';
import { compileFill } from '../../../modes/guided/templates/card-duel/build-rules.mjs';

const read = (relative) => JSON.parse(readFileSync(new URL(relative, import.meta.url)));

test('the six reviewed pilot fills agree with their pinned campaign claims', () => {
  for (const id of ['action-rpg', 'card-duel', 'city-builder']) {
    const structure = read(`../../../modes/guided/skills/ga-game-design/structures/${id}.json`);
    assert.deepEqual(validateStructure(structure), []);
  }
});

test('a well-formed false sentence fails on either side of the reviewed claim', () => {
  const structure = read('../../../modes/guided/skills/ga-game-design/structures/card-duel.json');
  const { knowledge } = compileFill(read('../../../modes/guided/templates/card-duel/design/knowledge.json'),
    read('../../../modes/guided/templates/card-duel/design/levels.json'));
  const reversed = 'An ideal zero-ohm shunt increases the effective resistance.';
  knowledge.rules.find(({ id }) => id === 'K4').statement = reversed;
  knowledge.slots.K4.claim = reversed;
  assert.match(fillClaimProblems(structure.examples[0], knowledge).join('\n'), /K4: knowledge statement disagrees/);
  structure.examples[0].slots.K4.claim = reversed;
  assert.match(validateStructure(structure).join('\n'), /K4: knowledge statement disagrees/);
});
