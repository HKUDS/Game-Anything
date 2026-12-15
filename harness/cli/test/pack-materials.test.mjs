import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { discoverTemplates } from '../../../modes/guided/templates/registry.mjs';
import { loadPackage, openBrowser, openGame, serve } from '../../core/runtime.mjs';
import {
  captureNativeSwatch, captureSwatch, compositionProblems, selectedPack, settledSnapshot, lookCoverage, packMaterialRows,
  recolorProblems, requestedRoles, scorePackBallot, titleProblems,
} from '../../../scripts/check-pack-materials.mjs';

test('the pack matrix reads declared pairs and rejects duplicate or invalid declarations', () => {
  const declared = packMaterialRows(discoverTemplates());
  assert.ok(declared.some(({ template, pack }) => template === 'action-rpg' && pack === 'cozy-pixel'));
  assert.equal(declared.filter(({ template }) => template === 'traffic-3d').length, 4);
  assert.throws(() => packMaterialRows([{ id: 'broken', looks: ['cozy-pixel', 'cozy-pixel'] }]), /unique pack IDs/);
  assert.throws(() => packMaterialRows([{ id: 'broken', looks: ['../other'] }]), /unique pack IDs/);
});

test('ported templates register an independent role contract for each material shard', async () => {
  const templates = [...new Set(packMaterialRows(discoverTemplates()).map(({ template }) => template))];
  for (const template of templates) {
    const roles = await requestedRoles(template);
    if (roles !== null) assert.ok(roles.length > 0, template);
  }
  await assert.rejects(requestedRoles('../other'), /Invalid template ID/);
});

test('material title slots must be XXX even when sample content has its own labels', () => {
  const copy = { en: { title: 'XXX', subtitle: 'XXX', rules: { title: 'Resistance' } },
    'zh-CN': { title: 'XXX', subtitle: 'XXX' } };
  assert.deepEqual(titleProblems({ title: 'XXX' }, copy), []);
  copy['zh-CN'].subtitle = '阿明';
  assert.deepEqual(titleProblems({ title: 'A Ready-Made Title', subtitle: 'A Canned Subtitle' }, copy),
    ['ga.json:title must be XXX', 'ga.json:subtitle must be XXX', 'game/i18n/zh-CN.json:subtitle must be XXX']);
});

test('the selected pack is read from style or templateStyle', () => {
  assert.equal(selectedPack({ style: { pack: 'cozy-pixel' } }), 'cozy-pixel');
  assert.equal(selectedPack({ templateStyle: { pack: 'bold-comic', version: 1 } }), 'bold-comic');
  assert.equal(selectedPack({}), undefined);
  assert.notEqual(selectedPack({ style: { pack: 'ink-and-paper' } }), 'cozy-pixel');
});

test('controls are compared at rest, and endless motion fails', async () => {
  let reads = 0;
  const settling = { evaluate: async () => ({ x: Math.min(++reads, 3) }), waitForTimeout: async () => {} };
  assert.deepEqual(await settledSnapshot(settling, { interval: 1, limit: 50 }), { x: 3 });
  let tick = 0;
  const restless = { evaluate: async () => ({ x: ++tick }), waitForTimeout: async () => {} };
  await assert.rejects(settledSnapshot(restless, { interval: 1, limit: 20 }), /did not come to rest/);
});

test('composition comparison catches legality, state and moved inputs', async (t) => {
  const before = { legal: [{ id: 'strike' }, { id: 'wait', idle: true }], state: { turn: 0 },
    status: 'playing', targets: [{ id: 'strike', center: [320, 550], bounds: [300, 530, 340, 570] }], viewport: [1280, 800] };
  const same = { before, after: { ...structuredClone(before), state: { turn: 1 } }, action: 'strike' };
  await t.test('accepts identical hit bounds and centres', () => {
    assert.deepEqual(compositionProblems(same, structuredClone(same)), []);
  });
  const changed = structuredClone(same);
  changed.before.legal.pop();
  changed.before.targets[0] = { id: 'strike', center: [350, 550], bounds: [330, 530, 370, 570] };
  changed.after.state.turn++;
  assert.deepEqual(compositionProblems(same, changed),
    ['before legal differs', 'before targets differ (strike moved up to 30px)', 'after state differs']);
  await t.test('accepts a resized target that still covers the reference centre', () => {
    const resized = structuredClone(same);
    resized.before.targets[0] = { id: 'strike', center: [329, 550], bounds: [301, 528, 358, 572] };
    assert.deepEqual(compositionProblems(same, resized), []);
  });
  await t.test('rejects a target moved off the reference centre', () => {
    const moved = structuredClone(same);
    moved.before.targets[0] = { id: 'strike', center: [341, 550], bounds: [321, 530, 361, 570] };
    assert.deepEqual(compositionProblems(same, moved), ['before targets differ (strike moved up to 21px)']);
  });
  await t.test('rejects a missing or renamed action', () => {
    const renamed = structuredClone(same);
    renamed.before.targets[0].id = 'guard';
    assert.deepEqual(compositionProblems(same, renamed), ['before targets differ (actions strike vs guard)']);
    const missing = structuredClone(same);
    missing.before.targets = [];
    assert.deepEqual(compositionProblems(same, missing), ['before targets differ (actions strike vs )']);
  });
});

test('blind scoring keeps the 90% bar, confusion, ambiguity and the recolor control', () => {
  const packs = ['ink-and-paper', 'cozy-pixel', 'bold-comic'];
  const trials = packs.flatMap((pack) => [0, 1, 2, 3].map((n) => ({ file: `${pack}-${n}.png`, pack })));
  trials.push({ file: 'control.png', pack: packs[0], control: 'recolor' });
  const ballot = Object.fromEntries(trials.map(({ file, pack }) => [file.slice(0, -4), pack]));
  ballot['cozy-pixel-2'] = 'indistinguishable';
  assert.deepEqual([scorePackBallot(trials, ballot).pass, scorePackBallot(trials, ballot).ambiguous], [true, 1]);
  ballot['bold-comic-3'] = 'ink-and-paper';
  const scored = scorePackBallot(trials, ballot);
  assert.equal(scored.pass, false);
  assert.equal(scored.confusion['bold-comic']['ink-and-paper'], 1);
  ballot['bold-comic-3'] = 'bold-comic';
  ballot.control = 'bold-comic';
  assert.equal(scorePackBallot(trials, ballot).pass, false);
});

test('real packed styles differ structurally and their actual role maps expose missing roles and states', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'ga-pack-material-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const ga = fileURLToPath(new URL('../ga.mjs', import.meta.url));
  const browser = await openBrowser();
  t.after(() => browser.close());
  const packs = ['cozy-pixel', 'ink-and-paper', 'bold-comic'];
  const requested = [
    { method: 'entity', role: 'mechanic', states: ['playing', 'won', 'lost'] },
    { method: 'entity', role: 'drive', states: ['open', 'warning', 'impact', 'cleared', 'locked'] },
  ];
  const swatches = [];
  let recolor;
  for (const pack of packs) {
    const dir = path.join(root, pack);
    execFileSync(process.execPath, [ga, 'init', dir, '--template', 'action-rpg', '--pack', pack]);
    const server = await serve(dir);
    try {
      const game = await openGame(browser, loadPackage(dir), server.base, { start: false, injectAgent: false });
      try {
        assert.ok(game.apiReady, game.readinessError);
        assert.deepEqual(await game.page.evaluate(lookCoverage, requested), { covered: 2, issues: [] });
        if (pack === 'cozy-pixel') {
          await game.page.evaluate(async () => {
            const { packForLook } = await import('./look-packs/_shared/look/index.mjs');
            const { look } = await import('./art-look.js');
            const { roles } = packForLook(look).entity;
            delete roles.mechanic;
            roles.drive.states = roles.drive.states.filter((state) => state !== 'impact');
          });
          const missing = await game.page.evaluate(lookCoverage, requested);
          assert.equal(missing.covered, 0);
          assert.match(missing.issues[0], /missing entity\.mechanic/);
          assert.equal(missing.issues[1], 'missing entity.drive states impact');
        }
      } finally { await game.context.close(); }
      swatches.push(await captureSwatch(browser, server.base, pack));
      if (pack === 'cozy-pixel') {
        recolor = { ...await captureSwatch(browser, server.base, pack, { recolor: true }), pack: 'renamed-recolor' };
      }
    } finally { await server.close(); }
  }
  assert.deepEqual(recolorProblems(swatches), []);
  assert.notEqual(recolor.image, swatches[0].image);
  assert.deepEqual(recolorProblems([...swatches, recolor]),
    ['renamed-recolor: same drawing commands as cozy-pixel (recolor only)']);
});

test('Three material check passes a different rendered treatment and rejects a recolor', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'ga-native-material-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const ga = fileURLToPath(new URL('../ga.mjs', import.meta.url));
  const browser = await openBrowser();
  t.after(() => browser.close());
  const samples = [];
  let recolor;
  for (const pack of ['clay-stopmotion', 'voxel-workshop']) {
    const dir = path.join(root, pack);
    execFileSync(process.execPath, [ga, 'init', dir, '--template', 'traffic-3d', '--pack', pack]);
    const server = await serve(dir);
    try {
      const game = await openGame(browser, loadPackage(dir), server.base,
        { start: false, injectAgent: false, seed: 1000, reducedMotion: 'reduce' });
      try {
        assert.ok(game.apiReady, game.readinessError);
        samples.push(await captureNativeSwatch(game.page, pack));
        if (pack === 'clay-stopmotion') recolor = await captureNativeSwatch(game.page, 'recolored-clay', { recolor: true });
      } finally { await game.context.close(); }
    } finally { await server.close(); }
  }
  await t.test('accepts distinct clay and voxel treatments', () => {
    assert.deepEqual(recolorProblems(samples), []);
  });
  await t.test('rejects a different palette applied to the same rendered treatment', () => {
    assert.notEqual(recolor.image, samples[0].image);
    assert.deepEqual(recolorProblems([...samples, recolor]),
      ['recolored-clay: same drawing commands as clay-stopmotion (recolor only)']);
  });
});
