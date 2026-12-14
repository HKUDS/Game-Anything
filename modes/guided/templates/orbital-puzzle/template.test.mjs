import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';
import vm from 'node:vm';

import { loadEnv } from '../../../../harness/cli/lib/env.mjs';
import { materializeOrbital, orbitalFiles } from './materialize.mjs';
import { requirements } from './game/look-roles.mjs';

const dir = fileURLToPath(new URL('.', import.meta.url));
const themes = ['default', 'glasshouse', 'midnight'];
const clone = (o) => JSON.parse(JSON.stringify(o));

function makeKernel(files) {
  const context = vm.createContext({ window: {} });
  for (const name of ['ga-kernel.js', 'rules.js']) vm.runInContext(files['game/' + name], context);
  return context.window.GAKernel(context.window.GAME_RULES);
}

test('all themes share the kernel, chart, shell, actions and seed splits', async () => {
  const files = themes.map((theme) => orbitalFiles(theme));
  const manifests = files.map((table) => JSON.parse(table['ga.json']));
  assert.equal(new Set(manifests.map(({ style }) => style.pack)).size, 3);
  assert.equal(new Set(manifests.map(({ domain }) => domain)).size, 3);
  for (const name of ['game/ga-kernel.js', 'game/shell.js', 'game/scene.js', 'game/tutorial.mjs',
    'game/data/domain.source.txt', 'agents/informed.mjs']) {
    assert(files.every((table) => table[name] === files[0][name]), name);
  }
  const launch = JSON.parse(await readFile(new URL('../../../../games/orbit/ga.json', import.meta.url), 'utf8')).env;
  for (const { env } of manifests) {
    assert.deepEqual(env.tasks.splits, launch.tasks.splits);
    assert.deepEqual(env.tasks.difficulties, launch.tasks.difficulties);
    assert.deepEqual(env.actionSpace, launch.actionSpace);
    assert.deepEqual(Object.keys(env.observationSpace.properties), Object.keys(launch.observationSpace.properties));
  }
});

test('identical seed and actions replay, and authored mass and field alter outcomes', () => {
  const replay = (files) => {
    const { api, def } = makeKernel(files);
    api.reset(1);
    const start = api.state();
    const before = def.mech.elements(start.tug);
    assert(def.mech.inWindow(start, before.r, def.mech.target(start).r));
    assert(!api.step('burn-retro-200'));
    assert(api.step('burn-pro-200'));
    assert(api.step('burn-pro-50'));
    const after = api.state();
    const orbit = def.mech.elements(after.tug);
    assert.equal(start.t, after.t);
    assert(after.fuel < start.fuel);
    assert(orbit.ra > before.ra + 500);
    assert(api.step('coast'));
    return clone(api.snapshot());
  };
  const original = orbitalFiles();
  assert.deepEqual(replay(original), replay(original));
  assert.notDeepEqual(replay(original).tug, replay(orbitalFiles('glasshouse')).tug);
  const highCargo = { ...original };
  const config = JSON.parse(original['game/data/rules.json']);
  const before = JSON.stringify(config);
  config.campaign.legs[0].cargo = [1100, 1100];
  highCargo['game/rules.js'] = original['game/rules.js'].replace(before, JSON.stringify(config));
  const burnCost = (files) => {
    const { api } = makeKernel(files);
    api.reset(1);
    api.step('burn-pro-200');
    return api.state().fuel0 - api.state().fuel;
  };
  assert(burnCost(highCargo) > burnCost(original));
});

test('all three look adapters stage every chart role and preserve the compiled gameplay', async (t) => {
  const scratch = path.join(dir, '.ga-tmp');
  mkdirSync(scratch, { recursive: true });
  const target = mkdtempSync(path.join(scratch, 'look-test-'));
  t.after(() => rmSync(target, { recursive: true, force: true }));
  const stock = orbitalFiles();

  for (const pack of ['cozy-pixel', 'ink-and-paper', 'bold-comic']) {
    const root = materializeOrbital(path.join(target, pack), { pack });
    const files = orbitalFiles('default', { pack });
    const { look, feedback } = await import(pathToFileURL(path.join(root, 'game/art-look.js')));
    const { coverage, packForLook } = await import(pathToFileURL(path.join(root, 'game/look-packs/_shared/look/index.mjs')));
    assert.deepEqual(coverage(packForLook(look), requirements), {
      covered: requirements.length, total: requirements.length, missing: [],
    });
    for (const name of [
      'game/data/rules.json', 'game/rules.js', 'game/ga-kernel.js', 'agents/informed.mjs',
      'design/levels.json', 'design/knowledge.json', 'game/i18n/en.json', 'game/i18n/zh-CN.json',
    ]) assert.equal(files[name], stock[name], name);

    const handoff = feedback.event({ id: 'dock', kind: 'contact', objectRole: 'orbit-receiver',
      cueId: 'docked', at: { x: 12, y: 17 } });
    const steady = feedback.sample(handoff, 10, true);
    assert.equal(steady.particleCount, 0);
    assert.equal(steady.easedPhase, 1);
    assert.equal(feedback.sample(handoff, steady.durationMs, true), null);
  }
});

test('an identical departure burn is tagged according to the live transfer window', () => {
  const { api, def } = makeKernel(orbitalFiles());
  api.reset(1);
  assert(api.actionTags('burn-pro-200').includes('K2:follow'));
  for (let i = 0; i < 20; i++) {
    const S = api.state();
    const at = def.mech.elements(S.tug).r;
    if (!def.mech.inWindow(S, at, def.mech.target(S).r)) break;
    assert(api.step('coast'));
  }
  assert(api.actionTags('burn-pro-200').includes('K2:violate'));
});

test('a lower phasing path gains on a receiver ahead', () => {
  const files = orbitalFiles();
  const { api, def } = makeKernel(files);
  api.reset(1);
  const S = api.snapshot();
  S.leg = 1;
  S.tug = def.mech.stationAt(S.st[1], S.t);
  delete S.tug.ang;
  S.fuel = 1000;
  api.restore(S);
  assert(api.actionTags('burn-retro-200').includes('K3:follow'));
  assert(api.actionTags('burn-pro-200').includes('K3:violate'));
  const low = def.mech.elements(def.mech.burned(S.tug, 'retro', .2));
  const high = def.mech.elements(def.mech.burned(S.tug, 'pro', .2));
  assert(low.rp > def.consts.R_HAZARD && low.a < S.st[1].r && S.st[1].r < high.a);
  assert(def.mech.hohmann(low.a, low.a).tof < def.mech.hohmann(high.a, high.a).tof);
});

test('a burn is tagged against the hazard ring only when a deeper burn was on offer', () => {
  const { api, def } = makeKernel(orbitalFiles());
  api.reset(1);
  const S = api.snapshot();
  S.leg = 1;
  S.fuel = 1000;
  const dips = (r, dv) => def.mech.elements(def.mech.burned(def.mech.stationAt({ ...S.st[1], r }, S.t), 'retro', dv)).rp
    < def.consts.R_HAZARD;
  // A ring low enough that the largest retro burn dips into the hazard while the smallest does not.
  let r = def.consts.R_HAZARD + 10;
  while (!(dips(r, .2) && !dips(r, .01))) r += 10;
  S.tug = def.mech.stationAt({ ...S.st[1], r }, S.t);
  delete S.tug.ang;
  api.restore(S);
  assert(api.actionTags('burn-retro-200').includes('K7:violate'));
  assert(api.actionTags('burn-retro-10').includes('K7:follow'));
  const far = api.snapshot();
  far.tug = def.mech.stationAt(far.st[1], far.t);
  delete far.tug.ang;
  api.restore(far);
  assert(!api.actionTags('burn-retro-10').some((tag) => tag.startsWith('K7:')));
});

test('strict earlier deadline wins over a later crossing in the same warp', () => {
  const { api, def } = makeKernel(orbitalFiles());
  const { TICK, WARP, R_HAZARD } = def.consts;
  api.reset(1);
  const snap = api.snapshot();
  snap.legs[0].lock = undefined;
  // This checks deadline order, so the opening contract's tow-backs are switched off.
  snap.legs[0].tows = 0;
  snap.dl = 0;
  const startingOrbit = def.mech.elements(snap.tug);
  let elapsed = 0;
  for (let i = 0; i < 5; i++) snap.tug = def.mech.burned(snap.tug, 'retro', .2);
  assert(def.mech.elements(snap.tug).rp < R_HAZARD);
  api.restore(snap);
  let prior = snap;
  while (api.status() === 'playing' && elapsed < 100) {
    prior = api.snapshot();
    api.step('coast');
    elapsed++;
  }
  assert.equal(api.state().cause, 'reentry');
  assert(elapsed > 2);
  assert(startingOrbit.rp > R_HAZARD);
  api.restore({ ...prior, tug: def.mech.propagate(prior.tug, -2 * TICK),
    t: prior.t - 2 * TICK, dl: prior.t - TICK });
  assert(api.step('warp'));
  assert.equal(api.state().t, prior.t - TICK);
  assert.equal(api.state().cause, 'late');
  assert.equal(def.env.reward(api.state()), -1);
  assert(!def.env.verify(api.state()).success);
  assert(WARP > 2);
});

test('all shipped campaigns complete through the real env, with deterministic restore and verified rewards', async (t) => {
  const scratch = path.join(dir, '.ga-tmp');
  mkdirSync(scratch, { recursive: true });
  const target = mkdtempSync(path.join(scratch, 'rules-test-'));
  t.after(() => rmSync(target, { recursive: true, force: true }));

  for (const theme of themes) {
    const root = materializeOrbital(path.join(target, theme), { theme });
    assert.throws(() => materializeOrbital(root, { theme }), /exists/);
    const { act } = await import(pathToFileURL(path.join(root, 'agents/informed.mjs')));
    const env = await loadEnv(root);
    try {
      const train = env.reset({ seed: 100017, difficulty: 4, split: 'train' });
      assert(env.leakCheck().pass);
      assert.equal(train.observation.legsTotal, 3);
      const heldout = env.reset({ seed: 400017, difficulty: 1, split: 'heldout' });
      assert(env.leakCheck().pass);
      assert.equal(heldout.observation.legsTotal, 1);
      assert.throws(() => env.reset({ seed: 100017, difficulty: 1, split: 'heldout' }), /seed/i);

      const opening = env.reset({ seed: 1 });
      const snapshot = env.snapshot();
      const action = act(opening);
      const once = env.step({ action });
      const continued = env.snapshot();
      env.restore(snapshot);
      assert.deepEqual(env.step({ action }), once);
      assert.deepEqual(env.snapshot(), continued);

      let view = once;
      let turns = 1;
      const dockingRewards = [];
      const witnessedLegs = [];
      while (view.status === 'playing' && turns++ < 600) {
        const id = act(view);
        if (id === 'dock') {
          const fork = env.snapshot();
          assert(view.legal.some(({ id }) => id === 'coast'));
          env.step({ action: 'coast' });
          assert.equal(env.snapshot().state.done, fork.state.done);
          env.restore(fork);
          assert.deepEqual(env.snapshot(), fork);
          witnessedLegs.push(fork.state.legs[fork.state.leg].id);
        }
        view = env.step({ action: id });
        if (id === 'dock') {
          dockingRewards.push(view.rewards.player);
          assert.equal(env.snapshot().state.done, witnessedLegs.length);
        }
      }
      const outcome = env.verify();
      assert.deepEqual(dockingRewards, [.25, .25, .25, 1]);
      assert.deepEqual(witnessedLegs, ['haul', 'catchup', 'descent', 'heavy']);
      assert.equal(view.status, 'won');
      assert(outcome.success);
      assert.equal(outcome.metrics.delivered, 4);
      assert.equal(outcome.score, 4000 + outcome.metrics.fuelSaved);
      assert.equal(env.snapshot().state.mode, 'campaign');
      t.diagnostic(`${theme}: ${turns} turns, verified score ${outcome.score}`);

      if (theme === 'default') {
        let shortDeparture = env.reset({ seed: 1 });
        for (let i = 0; i < 600 && shortDeparture.status === 'playing'; i++) {
          // Take the smaller departure impulse and give the receiver another pass.
          shortDeparture = env.step({ action: i === 1 ? 'coast' : act(shortDeparture) });
        }
        const alternate = env.verify();
        assert.equal(shortDeparture.status, 'won');
        assert.equal(alternate.metrics.delivered, 4);
        assert.notEqual(alternate.score, outcome.score);
        t.diagnostic(`default short departure: ${env.snapshot().state.turn} turns, verified score ${alternate.score}`);
      }
    } finally { env.close(); }
  }
});

test('dock requires distance and enough fuel; a rejected input leaves the state intact', () => {
  const { api, def } = makeKernel(orbitalFiles());
  api.reset(1);
  const snap = api.snapshot();
  assert(!api.legalActions().some(({ id }) => id === 'dock'));
  const tug = snap.tug;
  const receiver = def.mech.target(snap);
  receiver.r = Math.hypot(tug.x, tug.y) + .15 * def.consts.CAP;
  receiver.a0 = Math.atan2(tug.y, tug.x);
  api.restore(snap);
  assert(api.legalActions().some(({ id }) => id === 'dock'));
  api.restore({ ...snap, fuel: 0 });
  const prior = clone(api.snapshot());
  assert(!api.step('dock'));
  assert.deepEqual(clone(api.snapshot()), prior);
});

test('a missed opening window tows the carrier home, then the deadline ends the run', () => {
  const { api } = makeKernel(orbitalFiles());
  api.reset(1);
  const tows = api.state().legs[0].tows;
  assert(tows > 0);
  const firstDeadline = api.state().dl;
  while (api.status() === 'playing' && api.state().tows === 0) api.step('coast');
  const towed = api.state();
  assert.equal(api.status(), 'playing');
  assert.equal(towed.leg, 0);
  assert.equal(towed.fuel, towed.fuel0);
  assert(towed.dl > firstDeadline);
  assert.equal(towed.ev.at(-1).kind, 'tow');
  let steps = 0;
  while (api.status() === 'playing' && steps++ < 2000) api.step(api.legalActions().find(({ id }) => id === 'warp') ? 'warp' : 'coast');
  assert.equal(api.status(), 'lost');
  assert(['late', 'shift'].includes(api.state().cause));
  assert(api.state().tows <= tows);
});

test('the opening ceiling refuses burns that throw the far side past the receiver ring', () => {
  const { api, def } = makeKernel(orbitalFiles());
  api.reset(1);
  const S = api.state();
  const ceiling = def.mech.target(S).r + S.legs[0].ceiling * def.consts.CAP;
  for (let i = 0; i < 40 && api.status() === 'playing'; i++) {
    const burns = api.legalActions().filter(({ id }) => id.startsWith('burn-'));
    if (!burns.length) break;
    api.step(burns[0].id);
    assert(def.mech.elements(api.state().tug).ra <= ceiling + 1e-6);
  }
});

test('recorded difficulty routes still bring the carrier to the start of their legs', () => {
  const files = orbitalFiles();
  const { mortalityCohorts } = JSON.parse(files['design/levels.json']);
  assert(mortalityCohorts.length >= 1);
  const { api } = makeKernel(files);
  for (const { beat, routes } of mortalityCohorts) {
    assert(routes.length >= 10);
    assert.equal(new Set(routes.map(({ seed }) => seed)).size, routes.length);
    for (const { seed, actions } of routes) {
      api.reset(seed);
      for (const id of actions) assert(api.step(id), `${beat} seed ${seed}: ${id} refused`);
      assert.equal(api.status(), 'playing');
      assert.equal(api.phase(), beat);
    }
  }
});
