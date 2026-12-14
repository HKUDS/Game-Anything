import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { playableIdentity } from '../lib/blind.mjs';
import { loadEnv } from '../lib/env.mjs';
import { templateResidue, topicMatch } from '../lib/residue.mjs';
import { loadPackage } from '../../core/runtime.mjs';
import { requirementPins } from '../../evaluation/review-binding.mjs';
import { sha256 } from '../lib/encoding.mjs';
import { spec } from '../../evaluation/suites.mjs';

const cli = path.join(import.meta.dirname, '../ga.mjs');
const input = 'game/data/rules.json';
const request = '给我做一款信号旗比赛的游戏。旗手用尽可能少的动作，把旗语传给下一站。';

function adopted(t) {
  const root = mkdtempSync(path.join(tmpdir(), 'ga-template-evidence-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = (...parts) => path.join(root, ...parts);
  const write = (relative, value) => writeFileSync(file(relative), JSON.stringify(value, null, 2));
  const read = (relative) => JSON.parse(readFileSync(file(relative), 'utf8'));
  write('ga.json', { title: 'XXX', id: 'flag-relay', version: '0.1.0' });
  execFileSync(process.execPath, [cli, 'init', root, '--adopt', '--id', 'flag-relay',
    '--title', 'XXX', '--template', 'logic-puzzle']);
  const manifest = read('ga.json');
  const copy = {
    en: { title: 'XXX', subtitle: 'XXX', goal: 'Deliver the marked signals before the move limit expires.' },
    'zh-CN': { title: 'XXX', subtitle: 'XXX', goal: '在步数耗尽之前，给接收员传递正确的讯号。' },
  };
  write('ga.json', { ...manifest, domain: '讯号接力', knowledgeGoal: copy['zh-CN'].goal });
  for (const [locale, table] of Object.entries(copy)) write(`game/i18n/${locale}.json`, table);
  write('requirements.json', { version: 1, frozen: true, userWords: request, requirements: [
    { id: 'R1', source: 'user', quote: '把旗语传给下一站', check: { kind: 'play' } },
    { id: 'R2', source: 'user', quote: '信号旗比赛', check: { kind: 'visual' } },
  ] });
  write('design/knowledge.json', { version: 1, rules: [{ id: 'K1', kind: 'skill',
    statement: 'Each swap reverses neighboring signal positions. The mark must receive the expected position before the move limit.',
    source: 'Package rules', accuracy: 'simplified', dependsOn: [] }] });
  writeFileSync(file('env-card.md'), '# Signal relay\n\nKeep swaps within the receiver’s move limit.\n');
  const compile = (...args) => execFileSync(process.execPath, ['build-rules.mjs', ...args], { cwd: root, encoding: 'utf8' }).trim();
  const report = () => spec({ pkg: loadPackage(root) });
  return { root, file, write, read, compile, report, audit: () => templateResidue(loadPackage(root)) };
}

test('CJK topic hints match words without treating parts of compounds as a topic match', () => {
  const words = '帮我做一个关于光合作用的游戏';
  assert.deepEqual(topicMatch(words, '光合作用决定叶片的产糖量'), { judged: true, terms: ['光合作用'], matched: ['光合作用'] });
  assert.deepEqual(topicMatch(words, '跨区合作，观察叶片将日照转成糖'), { judged: true, terms: ['光合作用'], matched: [] });
});

test('a Chinese title and reformatted input do not clear starter rules, and a stale rebuild names the live file', async (t) => {
  const { file, write, read, compile, report } = adopted(t);
  const config = read(input);
  assert.match(compile('--check'), /match/);
  write('ga.json', { ...read('ga.json'), title: '信号旗比赛' });
  write('game/i18n/zh-CN.json', { ...read('game/i18n/zh-CN.json'), title: '信号旗比赛' });
  writeFileSync(file(input), JSON.stringify(config)); // Whitespace change only.
  let result = await report();
  assert.equal(result.status, 'FAIL', result.summary);
  assert.match(result.summary, /game\/data\/rules\.json is unchanged/);
  assert.match(result.summary, /game\/rules\.js is unchanged/);
  config.handmade[0].limit++;
  write(input, config);
  result = await report();
  assert.equal(result.status, 'FAIL', result.summary);
  assert.match(result.summary, /game\/rules\.js is unchanged/);
  assert.doesNotMatch(result.summary, /game\/data\/rules\.json is unchanged/);
  t.diagnostic(result.details.residue.problems.join(' · '));
});

test('a rebuilt Chinese package with no topic word overlap uses the play and visual verdicts', async (t) => {
  const { root, file, write, read, compile, report, audit } = adopted(t);
  const config = read(input);
  config.handmade[0].limit--;
  write(input, config);
  compile();
  assert.match(compile('--check'), /match/);
  const env = await loadEnv(root);
  try {
    env.api.reset(1);
    assert.equal(env.api.state().left, config.handmade[0].limit);
  } finally { env.close(); }
  const residue = await audit();
  assert.deepEqual(residue.problems, []);
  assert.deepEqual(residue.details.topic.matched, []);
  assert.ok(residue.details.topic.hint);

  assert.equal((await report()).status, 'PENDING');
  mkdirSync(file('qa'));
  write('qa/replay.json', { observedMoveLimit: config.handmade[0].limit });
  const visual = 'Fixture for the independent reviewer’s visual observation.\n';
  const session = { requirements: requirementPins(read('requirements.json')),
    buildDigest: playableIdentity(root, read('ga.json')).digest };
  const review = { builder: 'test builder', reviewer: 'independent test reviewer', session, verdicts: [
    { id: 'R1', status: 'built', evidence: 'qa/replay.json', evidenceDigest: sha256(readFileSync(file('qa/replay.json'))) },
    { id: 'R2', status: 'built', evidence: 'qa/visual.txt', evidenceDigest: sha256(visual) },
  ] };
  write('qa/review.json', review);
  await t.test('rejects absent and empty visual evidence for a built rule', async () => {
    const missing = await report();
    assert.equal(missing.status, 'FAIL', missing.summary);
    assert.match(missing.summary, /R2.*qa\/visual\.txt/);
    writeFileSync(file('qa/visual.txt'), '');
    const empty = await report();
    assert.equal(empty.status, 'FAIL', empty.summary);
    assert.match(empty.summary, /readable, nonempty file/);
  });
  await t.test('accepts the independent review with readable evidence', async () => {
    writeFileSync(file('qa/visual.txt'), visual);
    const confirmed = await report();
    assert.equal(confirmed.status, 'PASS', confirmed.summary);
    assert.match(confirmed.summary, /2 built/);
    t.diagnostic(`${confirmed.summary} · rebuilt live opening budget ${config.handmade[0].limit}`);
  });
});

test('malformed declared locale JSON names its file even when the other table is valid', async (t) => {
  const { file, audit } = adopted(t);
  const error = 'game/i18n/zh-CN.json: invalid locale JSON';
  assert.ok(!(await audit()).problems.includes(error));
  writeFileSync(file('game/i18n/zh-CN.json'), '{"goal":');
  const { problems } = await audit();
  assert.ok(problems.includes(error), problems.join('\n'));
});
