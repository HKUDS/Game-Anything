import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { keyartPrompt } from '../lib/pack-keyart.mjs';

const boxes = { '16x9': [0, 0, 1280, 0.25], '3x4': [0, 0, 720, 0.333] };
const titles = { en: 'Paper Routes', 'zh-CN': '纸上路线' };
const base = { job: 'job-dir', titles, manifest: {}, cover: {}, boxes };

test('keyartPrompt carries the pitch, genre, look and scene into the prompt', () => {
  const prompt = keyartPrompt({
    ...base,
    manifest: {
      genre: 'Puzzle',
      tagline: 'Fold the map to open roads',
      look: { identity: 'paper courier', palette: ['red', 'cream'], camera: 'isometric' },
    },
    cover: { keyart: { scene: 'the courier unfolds the map at dawn' } },
    stylePack: { name: { en: 'Cozy Pixel' }, description: { en: 'Soft pixel art' } },
  });
  assert.ok(prompt.startsWith('Make store key art for an original browser game called "Paper Routes" (纸上路线).\n'));
  assert.ok(prompt.includes('What the player does: Fold the map to open roads\n'));
  assert.ok(prompt.includes('Genre: Puzzle\n'));
  assert.ok(prompt.includes("The game's look:\n- identity: paper courier\n- palette: red, cream\n- camera: isometric\n"));
  assert.ok(prompt.includes('Style pack: Cozy Pixel — Soft pixel art\n'));
  assert.ok(prompt.includes('Scene: the courier unfolds the map at dawn\n'));
});

test('keyartPrompt prefers the keyart pitch, then tagline, knowledge and learning goals', () => {
  const pitchLine = (manifest, cover) => keyartPrompt({ ...base, manifest, cover }).match(/What the player does: ([^\n]*)/)?.[1];
  assert.equal(pitchLine({ tagline: 'Tag', knowledgeGoal: 'Know', learningGoal: 'Learn' }, { keyart: { pitch: 'Keyart' } }), 'Keyart');
  assert.equal(pitchLine({ tagline: 'Tag', knowledgeGoal: 'Know', learningGoal: 'Learn' }, {}), 'Tag');
  assert.equal(pitchLine({ knowledgeGoal: 'Know', learningGoal: 'Learn' }, {}), 'Know');
  assert.equal(pitchLine({ learningGoal: 'Learn' }, {}), 'Learn');
  assert.equal(pitchLine({}, {}), undefined);
});

test('keyartPrompt falls back to a default scene and rounds the calm band percentages', () => {
  const prompt = keyartPrompt(base);
  assert.ok(prompt.includes('Scene: the single most exciting moment of play, with the player character acting and the world reacting.\n'));
  assert.ok(prompt.includes('16:9: keep the top 25% calm and low-detail (the title is set there later in code); keep faces out of the bottom 12%.'));
  assert.ok(prompt.includes('3:4: compose for the tall canvas (do not crop the 16:9 one); keep the top 33% calm and low-detail (the title is set there later in code); keep faces out of the bottom 12%.'));
  assert.ok(!prompt.includes('What the player does:'));
  assert.ok(!prompt.includes('Genre:'));
  assert.ok(!prompt.includes("The game's look:"));
  assert.ok(!prompt.includes('Style pack:'));
});

test('keyartPrompt names the job outputs and the provenance file', () => {
  const prompt = keyartPrompt(base);
  assert.ok(prompt.includes(`save as ${join('job-dir', 'keyart-16x9.png')}`));
  assert.ok(prompt.includes(`save as ${join('job-dir', 'keyart-3x4.png')}`));
  assert.ok(prompt.includes(`Then write ${join('job-dir', 'provenance.json')}`));
});
