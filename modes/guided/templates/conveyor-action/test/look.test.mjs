import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { loadEnv } from '../../../../../harness/cli/lib/env.mjs';
import { materializeTemplate } from '../../build.mjs';
import { requiredRoles } from '../game/look-roles.mjs';

const { looks } = JSON.parse(await readFile(new URL('../template.json', import.meta.url), 'utf8'));
const shared = ['game/data/rules.json', 'game/data/domain.source.txt', 'game/data/environment.source.txt', 'game/rules.js',
  'game/ga-kernel.js', 'game/presentation.js', 'design/knowledge.json', 'design/levels.json', 'requirements.json', 'agents/informed.mjs'];
const localePaths = ['game/i18n/en.json', 'game/i18n/zh-CN.json'];

test('named looks implement every scene and DOM role with the same rules and copy', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ga-conveyor-look-'));
  t.after(() => rm(dir, { force: true, recursive: true }));
  const materials = Object.fromEntries([undefined, ...looks].map(pack => [
    pack ?? 'default', materializeTemplate('conveyor-action', join(dir, pack ?? 'default'), { pack }),
  ]));
  for (const id of looks) {
    const game = join(materials[id], 'game');
    const { look } = await import(pathToFileURL(join(game, 'art-look.js')));
    const { coverage, packForLook } = await import(pathToFileURL(join(game, 'look-packs/_shared/look/index.mjs')));
    const result = coverage(packForLook(look), requiredRoles);
    assert.deepEqual(result, { covered: requiredRoles.length, total: requiredRoles.length, missing: [] }, id);
    t.diagnostic(id + ': ' + result.covered + '/' + result.total + ' roles');
    for (const file of [...shared, ...localePaths]) {
      assert.deepEqual(await readFile(join(materials[id], file)), await readFile(join(materials.default, file)), file);
    }
    for (const file of localePaths) {
      const copy = JSON.parse(await readFile(join(materials[id], file), 'utf8'));
      assert.equal(copy.title, 'XXX');
      assert.equal(copy.subtitle, 'XXX');
    }
  }
});

test('the same sorting rule decides matched routes in each shipped phase', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ga-conveyor-routes-'));
  t.after(() => rm(dir, { force: true, recursive: true }));
  for (const theme of ['default', 'cider', 'mail', 'airport']) {
    const pkg = materializeTemplate('conveyor-action', join(dir, theme), { theme, pack: 'ink-and-paper' });
    const { act } = await import(pathToFileURL(join(pkg, 'agents/informed.mjs')));
    const config = JSON.parse(await readFile(join(pkg, 'game/data/rules.json'), 'utf8'));
    const env = await loadEnv(pkg);
    const task = { seed: 400111, split: 'heldout', difficulty: 2, scenario: 'solo' };
    try {
      let view = env.reset(task);
      const route = [];
      while (view.status === 'playing' && route.length < 200) {
        const action = act(view);
        route.push(action);
        view = env.step({ action });
      }
      assert.equal(view.status, 'won', theme);
      view = env.reset(task);
      const lateRoute = [];
      while (view.status === 'playing' && lateRoute.length < 200) {
        const { round, remaining, warmup } = view.observation;
        const action = round >= 2 && (warmup || remaining > config.settle) ? 'wait' : act(view);
        lateRoute.push(action);
        view = env.step({ action });
      }
      assert.equal(view.status, 'won', theme + ' last-safe-tick policy');
      assert.notDeepEqual(lateRoute, route);
      const endings = [];
      for (const round of [0, 2, Math.ceil(config.rounds / 2)]) {
        function follow(misread) {
          let now = env.reset(task);
          let i = 0;
          while (now.observation.round < round) now = env.step({ action: route[i++] });
          const start = now.observation;
          const bin = config.cuts.filter(cut => start.size >= cut).length;
          const action = 'bin-' + (1 + (bin + Number(misread)) % 3);
          now = env.step({ action });
          while (now.observation.round === round) now = env.step({ action: 'wait' });
          return { start, good: now.observation.good - start.good, bad: now.observation.bad - start.bad };
        }
        const exact = follow(false), wrong = follow(true);
        assert.deepEqual(exact.start, wrong.start);
        assert.deepEqual([exact.good, exact.bad, wrong.good, wrong.bad], [1, 0, 0, 1], theme + ' round ' + round);
        endings.push(exact.start.size);
      }
      t.diagnostic(theme + ': wins at ' + route.length + ' early / ' + lateRoute.length +
        ' last-safe-tick actions; 3 matched phase forks, readings ' + endings.join(', '));
    } finally { env.close(); }
  }
});
