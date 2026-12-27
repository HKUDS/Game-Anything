import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { templatePlan } from '../../../scripts/ci-impact.mjs';
import { discoverTemplates } from '../../../modes/guided/templates/registry.mjs';

test('pack smoke follows declared looks and shared changes cover every pack', () => {
  const registry = discoverTemplates();
  const multi = registry.find(item => item.looks?.length > 1);
  const full = templatePlan([], true);
  assert.equal(full.checks.length, registry.length);
  assert.deepEqual(templatePlan(['README.md', 'games/demo/game/app.js', 'modes/native/creation.md'], false),
    { checks: [], packs: [], composition: false });
  const pack = multi.looks[0];
  const single = 'modes/guided/style-packs/' + pack + '/paint.js';
  assert.deepEqual(templatePlan([single], false), { checks: [], packs: [pack], composition: true });
  const template = 'modes/guided/templates/' + multi.id + '/rules.js';
  assert.deepEqual(templatePlan([single, template], false).packs, [...multi.looks].sort());
  for (const file of ['modes/guided/templates/_shared/build.mjs', 'modes/guided/templates/removed/template.json',
    'harness/core/runtime.mjs', 'modes/guided/style-packs/_shared/painter.js']) {
    assert.deepEqual(templatePlan([file], false), { checks: [], packs: full.packs, composition: true });
  }
});

test('release PRs, manual candidates and pushes without a reliable base request all template reports', t => {
  const cwd = mkdtempSync(path.join(tmpdir(), 'ga-ci-plan-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
    '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' }).trim();
  const commit = version => {
    writeFileSync(path.join(cwd, 'package.json'), JSON.stringify({ version, name: 'example' }));
    git('add', 'package.json');
    git('commit', '-qm', version);
  };
  const plan = (event, before = '') => {
    const script = fileURLToPath(new URL('../../../scripts/ci-impact.mjs', import.meta.url));
    const output = execFileSync(process.execPath, [script], { cwd, encoding: 'utf8',
      env: { ...process.env, GITHUB_EVENT_NAME: event, BEFORE: before } });
    return Object.fromEntries(output.trim().split('\n').map(line => {
      const i = line.indexOf('=');
      return [line.slice(0, i), JSON.parse(line.slice(i + 1))];
    }));
  };
  git('init', '-q');
  commit('1.0.0');
  const before = git('rev-parse', 'HEAD');
  commit('1.1.0');
  const full = templatePlan([], true);
  assert.deepEqual(plan('pull_request'), full);
  assert.deepEqual(plan('workflow_dispatch'), full);
  writeFileSync(path.join(cwd, 'README.md'), 'example');
  git('add', 'README.md');
  git('commit', '-qm', 'docs');
  assert.deepEqual(plan('pull_request'), { checks: [], packs: [], composition: false });
  assert.deepEqual(plan('push', before), { checks: [], packs: full.packs, composition: true });
  assert.deepEqual(plan('push', git('rev-parse', 'HEAD^')), { checks: [], packs: [], composition: false });
  const unrelated = git('commit-tree', 'HEAD^{tree}', '-m', 'previous branch tip');
  for (const unavailable of ['', '0'.repeat(40), 'e'.repeat(40), unrelated]) {
    assert.deepEqual(plan('push', unavailable), full);
  }
});
