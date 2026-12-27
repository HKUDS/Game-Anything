import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { declaredLocaleProblems, portfolioLocaleProblems } from '../lib/presentation.mjs';

const skills = new URL('../../../integrations/skills/', import.meta.url);
const skill = (name) => readFileSync(new URL(`${name}/workflow.md`, skills), 'utf8');

function scope(prose) {
  assert.doesNotMatch(prose, /(?:both (?:base |required )?locales|bilingual play from the first commit|in every package.*zh-CN|every package.*bilingual)/i);
}

function timing({ design, art, production }) {
  assert.match(design, /Concept \(Step 2\)/);
  assert.doesNotMatch(design, /(?:Concept|Design) \(stage [45]\)/);
  assert.match(art, /At step 6, make a styled, playable first move/);
  assert.match(art, /owner sees one key-art still beside live opening and contact frames/);
  assert.match(production, /first owner-playable is the checkpoint for two minutes or the first result/);
  assert.match(production, /60-minute evidence requirement only when the release claims a production vertical slice/);
}

test('craft guidance scopes locale and production work and puts the pitch before art', () => {
  const docs = ['ga-game-design', 'ga-domain', 'ga-build', 'ga-narrative', 'ga-audio',
    'ga-art-direction', 'ga-localization', 'ga-accessibility', 'ga-input-controls',
    'ga-engine-godot', 'ga-engine-unity', 'ga-production'].map(skill);
  docs.forEach(scope);
  timing({ design: docs[0], art: docs[5], production: docs[11] });
  assert.match(docs[1], /before concept pitches/);
  assert.match(docs[3], /once the rules and action event map exist/);
  assert.match(docs[4], /design\/audio-events\.json/);
  assert.match(docs[6], /Catalogue releases require `zh-CN` and `en`/);
  assert.match(docs[11], /ga start <dir> "<their reply, word for word>"/);
});

test('the live locale contract allows a private locale and requires both catalogue locales', () => {
  const single = { default: 'en', locales: ['en'] };
  const catalogue = { default: 'en', locales: ['en', 'zh-CN'] };
  assert.deepEqual(declaredLocaleProblems(single), []);
  assert.deepEqual(portfolioLocaleProblems(catalogue), []);
  assert.deepEqual(portfolioLocaleProblems(single), ['portfolio requires both en and zh-CN']);
});

test('stale concept timing, blanket bilingual scope and hour-long first play are rejected', () => {
  const docs = { design: skill('ga-game-design'), art: skill('ga-art-direction'),
    production: skill('ga-production') };
  assert.throws(() => timing({ ...docs, design: docs.design.replace('Step 2', 'stage 4') }));
  assert.throws(() => timing({ ...docs, art: docs.art.replace('At step 6', 'At step 5') }));
  assert.throws(() => scope('Play both required locales on the first private build.'));
  assert.throws(() => timing({ ...docs, production: docs.production
    .replace('two minutes or the first result', 'at least one hour') }));
});
