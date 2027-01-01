import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { designPlan, designerPrompt, parseDecisions, linePrompt } from '../lib/creation/design-game.mjs';
import { gamePlan } from '../lib/creation/game-plan.mjs';

const base = { subject: '飞兽', title: '林间信使', body: 'glider', mode: 'timing', scenery: 'canopy' };
const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
test('design contract resolves distinct moving silhouettes and real board rules', () => {
  for (const [mode, body, build, layout] of [
    ['timing', 'swimmer', 'disc', 'duet'],
    ['route', 'machine', 'broad', 'rise'],
    ['queue', 'runner', 'compact', 'arc'],
    ['switch', 'none', undefined, 'bench'],
  ]) {
    const raw = { ...base, mode, body, layout, ...(build ? { build } : {}) };
    const { game, resolved } = designPlan(raw);
    assert.deepEqual(gamePlan(game).plan, resolved);
    assert.equal(resolved.layout, layout);
    if (body === 'swimmer') assert.ok(resolved.loft.width > 3);
    if (body === 'machine') assert.equal(resolved.shape.gaze, 'display');
    if (mode === 'switch') assert.equal(resolved.token, 'flame');
    if (mode === 'queue') assert.equal(resolved.cargo, 'basket');
  }
  const plan = designPlan({ ...base, crest: 'horn', accent: '#da8a31', build: 'compact' }).resolved;
  assert.equal(plan.parts[0].path.length, 4);
  assert.equal(plan.shape.legs, 'none');
  assert.equal(plan.feature, 'wings');
});
test('only decisions are accepted, ambiguous mechanics or executable inputs fail closed', () => {
  for (const value of [
    [],
    null,
    { unsupported: 'other' },
    { ...base, mode: 'other' },
    { ...base, layout: 'rise' },
    { ...base, build: 'ribbon' },
    { ...base, crest: 'javascript' },
    { ...base, title: '<script>' },
    { ...base, coat: 'red' },
    { ...base, sketch: 'run()' },
    { ...base, shape: {} },
    { ...base, ['__proto__']: 'x' },
  ])
    assert.throws(() => designPlan(value));
  assert.equal(designPlan({ ...base, cargo: 'crate', tail: 'brush' }).notes.length, 2);
});
test('data-only installed CLI boundary accepts stdin, preserves original inputs and saves real recovery', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'ga-design-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const call = (input, ...args) =>
    execFileSync(process.execPath, [cli, 'design-game', ...args], { cwd, input, encoding: 'utf8', stdio: 'pipe' });
  assert.equal(call('', '--prompt').trim(), designerPrompt);
  const input = JSON.stringify({
    ...base,
    body: 'upright',
    mode: 'queue',
    token: 'bloom',
    dressing: 'botanical',
    renderStyle: 'ceramic',
  });
  const preview = JSON.parse(call(input, '--check'));
  assert.equal(preview.plan.cargo, 'basket');
  assert.throws(() => call('{"sketch":"oops"}'));
  assert.throws(() => call(' '.repeat(16385)));
  assert.deepEqual(readdirSync(cwd), []);
  const result = JSON.parse(call(input));
  assert.deepEqual(result.design, preview);
  assert.ok(result.verified && result.desktop.recovery && result.chapters.wins.length === 3);
  assert.ok(existsSync(result.review.path));
  const sketch = join(cwd, 'game/sketch.mjs');
  const before = readFileSync(sketch);
  assert.throws(() => call(input));
  assert.deepEqual(readFileSync(sketch), before);
});

test('contact pools stay on the ground through jumps, relighting and board movement', async () => {
  const T = await import('../../../modes/guided/starters/3d/renderer-min/three.module.js');
  const { groundLight } = await import('../../../integrations/skills/ga-threejs/references/gameplay.mjs');
  const scene = new T.Scene(),
    floor = new T.Group(),
    root = new T.Group();
  floor.name = 'terrain.floor';
  floor.position.y = -1.72;
  scene.add(floor);
  const kit = { scene },
    board = { roots: [new T.Group(), new T.Group()] };
  assert.equal(groundLight({ T, kit, plan: {} }), undefined);
  const tick = groundLight({
    T,
    kit,
    hero: { root },
    board,
    plan: { mode: 'switch', light: 'night', scenery: 'coast', renderStyle: 'velvet' },
  });
  const [shadow, a, b] = scene.getObjectByName('ground-light').children;
  const state = { slots: [{ active: true }, { active: false }] };
  tick({ scale: 0.8, size: 1 }, state, 0, 0);
  const strength = shadow.material.uniforms.strength.value;
  assert.ok(a.visible && !b.visible);
  board.roots[1].position.x = -3;
  root.position.x = 1;
  tick({ scale: 0.9, size: 0.8 }, { slots: state.slots.slice().reverse() }, 1, 1);
  assert.equal(b.position.x, -3);
  assert.ok(!a.visible && b.visible);
  assert.equal(shadow.position.x, 1);
  assert.ok(shadow.material.uniforms.strength.value < strength);
});

test('choose independent supports, back geometry and flight surfaces without a stock character', async () => {
  const T = await import('../../../modes/guided/starters/3d/renderer-min/three.module.js');
  const { workshop } = await import('../../../integrations/skills/ga-threejs/references/details.mjs');
  const { spawnHero } = await import('../../../integrations/skills/ga-threejs/references/cast.mjs');
  const { vehicleHero } = await import('../../../integrations/skills/ga-threejs/references/gameplay.mjs');
  const kit = { scene: new T.Scene(), ...workshop(T) }, stage = { track() {} };
  const flight = designPlan({ ...base, ear: 'long', wing: 'petal' }).resolved;
  assert.equal(flight.shape.wing, 'petal');
  assert.equal(flight.shape.ear, 'long');
  const signatures = new Set();
  for (const mantle of ['scales', 'quills', 'curl']) {
    const plan = designPlan({ ...base, body: 'runner', mantle, ear: 'round' }).resolved;
    const actor = spawnHero({ T, kit, stage, plan });
    const cover = actor.root.getObjectByName('mantle-' + mantle);
    assert.ok(cover && cover.geometry.attributes.position.count > 100);
    const box = new T.Box3().setFromObject(cover, true);
    assert.ok(Number.isFinite(box.max.z) && box.min.y > -1.64);
    signatures.add(box.max.y.toFixed(4));
    actor.dispose();
  }
  assert.equal(signatures.size, 3);
  for (const drive of ['wheels', 'tracks', 'hover']) {
    const plan = designPlan({ ...base, body: 'machine', drive, mode: 'route', crest: 'rod', gaze: 'display' }).resolved;
    assert.equal(plan.shape.drive, drive);
    assert.equal(plan.shape.gaze, undefined);
    assert.equal(plan.parts, undefined);
    const hero = vehicleHero({ T, kit, stage, plan, shot: { yaw: 0 } });
    hero.act(-1);
    hero.tick(1, .25, { outcome: 'playing' }, .5, false);
    assert.ok(hero.root.rotation.y < 0);
    hero.reset();
    hero.dispose();
    assert.equal(kit.scene.children.length, 0);
  }
  for (const other of [{ drive: 'wheels' }, { body: 'none', ear: 'round' }, { mantle: 'scales' }, { body: 'upright', wing: 'petal' }])
    assert.throws(() => designPlan({ ...base, ...other }));
  assert.throws(() => gamePlan({ ...base, shape: { drive: 'hover' } }));
});

test('strict decision lines keep punctuation inside values and reject ambiguous or executable input', () => {
  const input = 'title=山中, 快送！\r\nsubject=驿使\nmode=route\nbody=runner\nscenery=ridge\ntoken=letter\n';
  const run = (value, ...args) => execFileSync(process.execPath, [cli, 'design-game', '--lines', ...args], { input: value, encoding: 'utf8', stdio: 'pipe' });
  assert.equal(run('', '--prompt').trim(), linePrompt);
  assert.equal(JSON.parse(run(input, '--check')).plan.token, 'letter');
  assert.equal(designPlan(parseDecisions(input, true)).resolved.title, '山中, 快送！');
  for (const bad of ['subject=重复', 'mode:queue', 'evil=alert(1)', 'a=x=y', 'title=<x>', 'unsupported=自由制作', '__proto__=x'])
    assert.throws(() => designPlan(parseDecisions(input + bad, true)));
  assert.throws(() => parseDecisions('{"a":"b":"c":"d"}'));
  assert.throws(() => parseDecisions(input));
});
