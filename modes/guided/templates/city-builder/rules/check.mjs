import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { materializeTemplate } from '../../build.mjs';
import { chooseAction } from '../agents/policy.mjs';

const structure = JSON.parse(readFileSync(new URL('../../../../../integrations/skills/ga-game-design/structures/city-builder.json', import.meta.url), 'utf8'));
const phases = structure.levels.map(({ id }) => id);
const secondsPer = { connect: 12, plan: 10, wait: 8, preview: 8, undo: 2 };
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const run = (api, actions) => actions.forEach((id) => assert.ok(api.step(id), id));
const informed = (def, api) => chooseAction(def, { observation: def.observe(api.state()), legal: api.legalActions() });
function replayTo(def, api, predicate) {
  while (!predicate(api.state())) {
    assert.equal(api.status(), 'playing');
    run(api, [informed(def, api)]);
  }
}

for (const [index, theme] of ['default', 'settling'].entries()) {
  test(theme + ' fill materialization, slot boundaries and district progression', (t) => {
    const tmp = mkdtempSync(join(tmpdir(), 'ga-city-test-'));
    t.after(() => rmSync(tmp, { recursive: true, force: true }));
    const dir = materializeTemplate('city-builder', join(tmp, 'city'), { theme });
    const read = (name) => readFileSync(join(dir, name), 'utf8');
    const window = {};
    runInNewContext(read('game/ga-kernel.js') + '\n' + read('game/rules.js'), { window });
    const def = window.GAME_RULES;
    const game = window.GAKernel(def).api;
    const slots = JSON.parse(read('design/knowledge.json')).slots;
    assert.deepEqual(slots, structure.examples[index].slots);
    const k = Object.fromEntries(Object.entries(def.config.slots).map(([id, { parameters }]) => [id, parameters]));
    game.reset(1);
    const initial = game.snapshot();
    assert.equal(game.step('zone-homes'), false);
    assert.deepEqual(game.snapshot(), initial);
    const low = def.predict(initial, 'road-low', 'zone-homes');
    const ridge = def.predict(initial, 'road-ridge', 'zone-homes');
    assert.ok(low.loading < ridge.loading);
    assert.equal(low.served, 3);
    assert.equal(ridge.served, 0);
    const coefficient = k.K1.coefficient;
    k.K1.coefficient *= .75;
    assert.ok(def.predict(initial, 'road-ridge', 'zone-homes').served);
    k.K1.coefficient = coefficient;
    run(game, ['road-low', 'zone-homes', 'wait']);
    assert.equal(game.state().lots[0][0].served, 3);
    const first = game.snapshot();
    game.reset(1);
    run(game, ['road-low', 'zone-homes', 'wait']);
    assert.deepEqual(game.snapshot(), first);

    replayTo(def, game, (S) => S.round === 1 && S.stage === 1);
    const beforeStore = game.snapshot();
    const open = def.predict(beforeStore, beforeStore.road, 'zone-basin');
    const closed = def.predict(beforeStore, beforeStore.road, 'zone-homes');
    assert.ok(open.low && !closed.low && closed.ridge);
    assert.equal(open.bursts[0].captured, k.K2.freeCapacity);
    assert.equal(open.bursts[0].captured + open.bursts[0].excess, open.bursts[0].volume);
    assert.equal(open.bursts[0].excessRoute, k.K2.excessRoute);
    const capacity = k.K2.freeCapacity;
    k.K2.freeCapacity = 1;
    assert.equal(def.predict(beforeStore, beforeStore.road, 'zone-basin').served, 0);
    k.K2.freeCapacity = capacity;
    run(game, ['zone-basin', 'wait']);
    assert.equal(game.state().lastRun.beforeLow, false);
    assert.equal(game.state().lastRun.beforeRidge, true);

    replayTo(def, game, (S) => S.round === 2 && S.stage === 1);
    const path = game.state();
    const correct = def.route(path) === def.names.firstSite ? 'site-left' : 'site-right';
    const bypass = correct === 'site-left' ? 'site-right' : 'site-left';
    run(game, [bypass, 'preview']);
    assert.equal(game.state().rehearsal.intercepted, false);
    assert.equal(game.state().rehearsal.served, 0);
    run(game, ['undo', correct]);
    assert.equal(game.state().current.intercepted, true);
    assert.ok(game.state().current.served);
    assert.equal(game.step('undo'), false);

    replayTo(def, game, (S) => S.round === 3 && S.stage === 1);
    const pulse = game.state();
    const steady = def.predict(pulse, pulse.road, 'pace-steady');
    const short = def.predict(pulse, pulse.road, 'pace-burst');
    assert.equal(steady.bursts[0].volume, short.bursts[0].volume);
    assert.ok(steady.bursts[0].duration > short.bursts[0].duration);
    assert.ok(steady.served && !short.served);
    const rateLimit = k.K4.rateLimit;
    const factor = def.config.permits.pulse.limit;
    k.K4.rateLimit = short.peak / factor;
    assert.equal(def.predict(pulse, pulse.road, 'pace-burst').low, true);
    k.K4.rateLimit -= .001;
    assert.equal(def.predict(pulse, pulse.road, 'pace-burst').low, false);
    k.K4.rateLimit = rateLimit;

    replayTo(def, game, (S) => S.round === 3 && S.window === 1 && S.stage === 1);
    const practice = game.snapshot();
    const placement = def.route(practice) === def.names.firstSite ? 'site-left' : 'site-right';
    const disconnected = placement === 'site-left' ? 'site-right' : 'site-left';
    assert.deepEqual([...game.actionTags(placement)], ['K3:follow']);
    assert.deepEqual([...game.actionTags(disconnected)], ['K3:violate']);
    run(game, [placement]);
    assert.ok(game.state().current.accepted);
    game.restore(practice);
    const beforeFlip = def.structureParameters();
    def.setStructureParameter('K3', 'position', def.names.otherSite);
    assert.deepEqual(game.snapshot(), practice);
    run(game, [placement]);
    assert.equal(game.state().current.accepted, false);
    assert.equal(game.state().current.capacity, 0);
    def.setStructureParameter('K3', 'position', beforeFlip.K3.position);
    game.restore(practice);

    replayTo(def, game, (S) => S.round === 4 && S.stage === 1);
    const expansion = game.state();
    const expanded = def.predict(expansion, expansion.road, 'zone-basin');
    assert.ok(expanded.served && !expanded.low && expanded.ridge);
    assert.equal(def.predict(expansion, expansion.road, 'zone-homes').served, 0);
    const profile = def.config.permits.expansion;
    const extra = profile.extra;
    profile.extra = 0;
    assert.ok(def.predict(expansion, expansion.road, 'zone-basin').loading < expanded.loading);
    profile.extra = extra;
    run(game, ['zone-basin', 'wait']);
    assert.ok(game.state().lastRun.after > game.state().lastRun.before);

    replayTo(def, game, (S) => S.round === 5 && S.window === 2 && S.stage === 1);
    const junction = game.state();
    const junctionSite = def.route(junction) === def.names.firstSite ? 'site-left' : 'site-right';
    const split = def.predict(junction, junction.road, junctionSite);
    assert.ok(split.bursts[0].diverted > 0 && split.served);
    def.config.permits.junction.diversion = 0;
    assert.equal(def.predict(junction, junction.road, junctionSite).served, 0);
    def.config.permits.junction.diversion = .4;

    replayTo(def, game, (S) => S.round === 6 && S.stage === 0 && S.variant % 2 === 1);
    const survey = game.state();
    assert.equal(def.predict(survey, 'road-low', 'zone-compact').served, 0);
    assert.ok(def.predict(survey, 'road-ridge', 'zone-compact').served);

    replayTo(def, game, (S) => S.round === 7 && S.stage === 1);
    const release = game.state();
    assert.equal(def.predict(release, release.road, 'zone-basin').served, 0);
    run(game, ['store-release', 'preview']);
    assert.ok(game.state().rehearsal.release > 0 && game.state().rehearsal.served);
    run(game, ['undo', 'store-release']);

    replayTo(def, game, (S) => S.round === 8 && S.stage === 1);
    const reversed = game.state();
    const reversedSite = def.route(reversed) === def.names.firstSite ? 'site-left' : 'site-right';
    const flipped = def.predict(reversed, reversed.road, reversedSite);
    def.config.permits.reversal.reverse = false;
    assert.equal(def.predict(reversed, reversed.road, reversedSite).served, 0);
    def.config.permits.reversal.reverse = true;
    assert.ok(flipped.served);

    replayTo(def, game, (S) => S.round === 9 && S.stage === 1);
    const twin = game.state();
    const late = def.predict(twin, twin.road, 'pace-steady');
    assert.ok(late.low && late.ridge && !late.onTime && !late.served);
    const plan = def.predict(twin, twin.road, 'pace-burst');
    const [firstBurst, secondBurst] = plan.bursts;
    assert.ok(secondBurst.at > firstBurst.at && secondBurst.rate > firstBurst.rate);
    assert.ok(plan.low && plan.ridge && plan.onTime && plan.served);
    k.K4.rateLimit = (firstBurst.rate + secondBurst.rate) * .5 / def.config.permits.twin.limit;
    assert.equal(def.predict(twin, twin.road, 'pace-burst').served, 0, 'second pulse alone can close a link');
    k.K4.rateLimit = rateLimit;
    replayTo(def, game, (S) => S.round === 10);
    assert.equal(game.status(), 'won');
    assert.equal(def.env.verify(game.state()).score, 10);
    def.setStructureParameter('K4', 'rateLimit', rateLimit * .5);
    game.reset(1);
    assert.deepEqual(def.structureParameters(), beforeFlip);
    run(game, Array(31).fill('wait'));
    assert.equal(game.status(), 'lost');
    assert.equal(game.legalActions().length, 0);

    const times = [], byPhase = phases.map(() => []);
    for (let seed = 400000; seed < 400030; seed++) {
      game.reset(seed);
      const visits = new Map();
      while (game.status() === 'playing') {
        const id = informed(def, game);
        const phase = game.phase();
        const action = game.legalActions().find((action) => action.id === id);
        visits.set(phase, (visits.get(phase) ?? 0) + secondsPer[action.type]);
        run(game, [id]);
      }
      assert.equal(game.status(), 'won', String(seed));
      assert.deepEqual([...visits.keys()], phases);
      assert.equal(game.phase(), 'l10');
      const minutes = [...visits.values()].map((seconds) => seconds / 60);
      minutes.forEach((duration, i) => byPhase[i].push(duration));
      times.push(minutes.reduce((a, b) => a + b));
    }
    const complete = median(times);
    assert.ok(complete >= 15 && complete <= 20);
    t.diagnostic(`${theme}: 30/30 wins, ${complete.toFixed(2)} min median (range ${Math.min(...times).toFixed(2)}–${Math.max(...times).toFixed(2)}); per district ${byPhase.map((values) => median(values).toFixed(2)).join(', ')}`);
  });
}
