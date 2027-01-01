import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { seededRandom } from '../../agent-api/js/env-runtime.mjs';

function rules(id) {
  const window = {};
  runInNewContext(readFileSync(new URL('../../../games/' + id + '/game/rules.js', import.meta.url), 'utf8'), { window });
  return window.GAME_RULES;
}

test('composition distinguishes a real but unwanted sign from a nonexistent one', () => {
  const game = rules('hanzi');
  const complete = part => [...game.tags({ at: 0, orders: [{ c: '休' }], slotA: 'person', slotB: '' }, { slot: 'b', part })];
  assert.deepEqual(complete('tree'), ['K3:follow', 'K4:follow', 'K5:follow']);
  assert.deepEqual(complete('fire'), ['K3:violate', 'K4:violate', 'K5:follow']);
  assert.deepEqual(complete('moon'), ['K3:violate', 'K5:violate']);
});

test('comparison cost uses the truck payment and excludes counting sort', () => {
  const game = rules('sorter');
  const state = { keys: [1, 2, 3, 4, 5, 6], hand: ['insert', 'select', 'count'], pay: 1.1, bins: 6, slots: 6 };
  const tags = card => game.tags(state, { type: 'sort', card });
  assert.ok(tags('insert').includes('K6:follow'));
  assert.ok(tags('select').includes('K6:violate'));
  assert.ok(!tags('count').some(t => t.startsWith('K6:')));
});

test('fictional Aira scoring considers both the peak and the next in-game reading', () => {
  const game = rules('pharma');
  const tags = (level, size) => game.tags({ beds: [{ drug: 'aira', weight: 60, crcl: 100, level }] },
    size ? { id: 'dose', bed: 0, size } : { id: 'wait' });
  assert.ok(tags(14).includes('K4:follow'));
  assert.ok(tags(10).includes('K4:violate'));
  assert.ok(tags(0, 3).includes('K5:follow'));
  assert.ok(tags(14, 2).includes('K5:violate'));
});

test('bench positions vary reproducibly and shuffled orders keep the same four goals', () => {
  const game = rules('genetics');
  const task = seed => game.env.task({ scenario: 'shuffled', difficulty: 4 }, seededRandom(seed));
  const tasks = Array.from({ length: 48 }, (_, seed) => task(seed));
  assert.deepEqual(task(1), tasks[1]);
  assert.ok(new Set(tasks.map(t => t.slots.join())).size > 8);
  assert.ok(new Set(tasks.map(t => t.orders.join())).size > 1);
  for (const { slots, orders } of tasks) {
    assert.equal(new Set(slots).size, 2);
    assert.deepEqual([...orders].sort(), ['dwarf', 'pink', 'seed', 'twins']);
  }
});

test('balance scoring uses the actual beam and excludes fixed dials', () => {
  const game = rules('reaction');
  const fire = (coef, locked = false) => game.tags({ order: 0, orders: [{ rx: 'water', locked, yield: 100 }], coef, poured: [2, 1] }, { id: 'fire' });
  assert.ok(fire([2, 1, 2]).includes('K4:follow'));
  assert.ok(fire([1, 1, 1]).includes('K4:violate'));
  assert.ok(!fire([2, 1, 2], true).some(t => t.startsWith('K4:')));
});

test('a bridge member under reversing loads must hold both directions', () => {
  const game = rules('bridge');
  const tags = (tool, c) => game.tags({ tool, site: { slots: [{ kind: 'bottom', len: 2 }], mats: [''], need: [{ t: 5, c }] } }, { id: 'slot-0' });
  assert.ok(tags('cable', 5).includes('K2:violate'));
  assert.ok(tags('steel', 5).includes('K2:follow'));
  assert.ok(!tags('cable', 0).some(t => t.startsWith('K2:')));
});

test('weather readings do not carry over between tasks with a shared season id', () => {
  const game = rules('weather');
  const state = seed => {
    const s = { day: 6, _rng: seed };
    game.env.setup(s, { spec: game.env.task({ difficulty: 2 }, seededRandom(seed)), difficulty: 2 });
    s.sid = 1;
    return s;
  };
  const readings = new Set(Array.from({ length: 16 }, (_, i) => JSON.stringify(game.patterns(state(i + 1)))));
  assert.ok(readings.size > 1);
});

for (const id of ['ecology', 'circuits']) {
  test(id + ' animation routes cover each encountered phase and reach both named endings', () => {
    const window = {};
    const base = new URL('../../../games/' + id + '/', import.meta.url);
    for (const file of ['ga-kernel', 'rules']) {
      runInNewContext(readFileSync(new URL('game/' + file + '.js', base), 'utf8'), { window });
    }
    const api = window.GAKernel(window.GAME_RULES).api;
    const { anim } = JSON.parse(readFileSync(new URL('ga.json', base)));
    const seen = new Set(), covered = new Set(), targets = new Set();
    for (const row of anim.cases) {
      api.reset(row.seed);
      for (const action of [...row.prefix, row.action]) {
        for (const move of api.legalActions()) if (!move.idle) seen.add(api.phase() + '/' + move.id);
        if (api.state().turn === row.prefix.length) covered.add(api.phase() + '/' + action);
        assert.ok(api.step(action), row.id + ' ' + action);
      }
      assert.equal(api.status(), row.terminal ?? 'playing', row.id);
      if (!row.target) continue;
      targets.add(api.status());
      if (!row.terminal) assert.ok(api.step(row.nextAction), row.id + ' next input');
    }
    assert.deepEqual(targets, new Set(['playing', 'won', 'lost']));
    assert.deepEqual([...seen].filter(key => !covered.has(key)), []);
  });
}
