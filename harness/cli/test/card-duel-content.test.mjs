import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { initGame } from '../lib/init.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const source = path.join(repo, 'harness/kits/genre-templates/card-duel/design');

test('init compiles the selected topic independently of the pack and keeps template titles', (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'ga-card-duel-fill-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const name of ['knowledge', 'pooling']) {
    const knowledge = path.join(source, name + '.json');
    const game = path.join(root, name);
    initGame(repo, game, { template: 'card-duel', pack: 'ink-and-paper', knowledge }, () => {});
    const authored = JSON.parse(readFileSync(knowledge, 'utf8'));
    const read = (file) => JSON.parse(readFileSync(path.join(game, file), 'utf8'));
    const manifest = read('ga.json');
    assert.equal(manifest.domain, authored.topic);
    assert.equal(manifest.templateStyle.pack, 'ink-and-paper');
    assert.deepEqual(read('game/data/knowledge-input.json'), authored);
    for (const lang of ['en', 'zh-CN']) {
      const { title, subtitle } = read('game/i18n/' + lang + '.json');
      assert.deepEqual([title, subtitle], ['XXX', 'XXX']);
    }
    const check = execFileSync(process.execPath, [path.join(game, 'build-rules.mjs'), '--check'], { encoding: 'utf8' });
    assert.match(check, /match authored inputs/);
  }
});

test('init refuses an invalid or unsupported fill before publishing a target', (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'ga-card-duel-fill-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const game = path.join(root, 'game');
  const knowledge = path.join(root, 'bad.json');
  const authored = JSON.parse(readFileSync(path.join(source, 'pooling.json'), 'utf8'));
  delete authored.slots.K4;
  writeFileSync(knowledge, JSON.stringify(authored));
  const run = (template) => initGame(repo, game, { template, knowledge }, () => {});
  assert.throws(() => run('card-duel'), /K4 operator/);
  assert.equal(existsSync(game), false);
  assert.throws(() => run('room-management'), /requires --template card-duel/);
  assert.equal(existsSync(game), false);
});
