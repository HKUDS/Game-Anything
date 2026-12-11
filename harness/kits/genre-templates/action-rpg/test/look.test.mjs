import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coverage, createLook, methods, role } from '../../../style-packs/_shared/look/index.mjs';
import { pack as pixel } from '../../../style-packs/cozy-pixel/look.mjs';
import { actionRpgLook as pixelLook } from '../../../style-packs/cozy-pixel/look/action-rpg.mjs';
import { pack as ink } from '../../../style-packs/ink-and-paper/look.mjs';
import { actionRpgLook as inkLook } from '../../../style-packs/ink-and-paper/look/action-rpg.mjs';
import { pack as comic } from '../../../style-packs/bold-comic/look.mjs';
import { actionRpgLook as comicLook } from '../../../style-packs/bold-comic/look/action-rpg.mjs';
import { actFor, latchBanks, roomScenery } from '../game/rooms.js';
import { encounterCues } from '../game/audio-flow.js';
import { walkable } from '../rules/geometry.js';
import { actionRpgFiles } from '../materialize.mjs';

const packs = { 'cozy-pixel': pixelLook(pixel), 'ink-and-paper': inkLook(ink), 'bold-comic': comicLook(comic) };
const expectations = Object.entries({
  background: { room: [], ambient: [], vista: [], apron: [], light: [], foreground: [], 'room-light': [] },
  entity: { mechanic: ['playing', 'won', 'lost'], drive: ['open', 'warning', 'impact', 'cleared', 'locked'], bench: [],
    'room-fixture': [], 'latch-bank': ['active', 'standby', 'warning', 'spent', 'locked'], kit: ['quick', 'long'] },
  tile: { floor: [], 'room-dressing': [] },
  link: { rail: [], 'room-edge': [], 'drive-axis': ['open', 'warning'] },
  surface: { panel: [], plate: [], mast: [] },
  meter: { route: [], latches: ['open', 'warning', 'cleared'], readout: ['normal', 'warning'] },
  hint: { lane: ['contact', 'blocked'], danger: ['warning', 'urgent'], flank: [], footing: [], reach: [], control: ['ready', 'primary'],
    label: ['normal', 'warning'], delta: ['gain', 'cost'] },
  effect: { contact: [], recovery: [], trail: [], presentation: ['released', 'rejected', 'sweep', 'entry', 'won', 'lost'],
    payoff: ['entry', 'exit', 'won', 'lost'] },
}).flatMap(([method, roles]) => Object.entries(roles).map(([role, states]) => ({ method, role, states })));

test('the three looks declare every action-rpg role and required interaction state', () => {
  for (const [id, pack] of Object.entries(packs)) {
    assert.deepEqual(coverage(pack, expectations), { covered: expectations.length, total: expectations.length, missing: [] }, id);
  }
  assert.deepEqual(coverage(pixel, [
    { method: 'hint', role: 'unknown' },
    { method: 'entity', role: 'drive', states: ['open', 'disabled'] },
  ]), { covered: 0, total: 2,
    missing: [{ method: 'hint', role: 'unknown', states: [] },
      { method: 'entity', role: 'drive', states: ['disabled'] }] });
});

test('Canvas host routes undeclared roles to the pack and leaves overlay nodes in place', () => {
  const calls = [];
  const paint = (method, route) => (host, descriptor) => {
    calls.push([method, route, descriptor.at, host.time, host.locale]);
  };
  const pack = Object.fromEntries(methods.map((method) => [method, {
    fallback: paint(method, 'fallback'), roles: { special: role(paint(method, 'special')), control: role(paint(method, 'control')) },
  }]));
  const look = createLook(pack);
  const ctx = { setTransform() {}, drawImage() {}, save() {}, restore() {} };
  ctx.canvas = { ownerDocument: { createElement: () => ({ getContext: () => ctx }) } };
  const frame = { viewport: { w: 1280, h: 800 }, time: 5, locale: 'en',
    reducedMotion: true, project: ({ x, y }) => ({ x: x * 2, y: y * 3 }) };
  const canvasDescriptor = { space: 'world', at: { x: 4, y: 5 } };
  look.frame(ctx, frame, 1, () => {
    look.background({ ...canvasDescriptor, role: 'special' });
  }, () => {
    for (const method of methods) look[method]({ ...canvasDescriptor, role: 'unknown' });
  });
  assert.deepEqual(calls, [['background', 'special', { x: 8, y: 15 }, 0, 'en'],
    ...methods.map((method) => [method, 'fallback', { x: 8, y: 15 }, 0, 'en'])]);
  const element = { dataset: {}, textContent: 'Dodge' };
  assert.equal(look.hint({ role: 'control', variant: 'command', state: 'ready', element }), element);
  assert.equal(element.textContent, 'Dodge');
  assert.deepEqual(element.dataset, { look: 'hint', lookRole: 'control', lookVariant: 'command', lookState: 'ready' });
  assert.equal(look.hint({ role: 'unknown', element }), element);
  assert.ok(Object.hasOwn(element.dataset, 'lookFallback'));
});

test('pack selection keeps the original rules, locale tables and levels', () => {
  const original = actionRpgFiles();
  const preserved = ['design/knowledge.json', 'game/rules.js', 'game/shell.js', 'game/data/rules.json', 'game/i18n/en.json',
    'game/i18n/zh-CN.json', 'design/levels.json', 'agents/policy.mjs', 'agents/informed.mjs'];
  for (const id of Object.keys(packs)) {
    const files = actionRpgFiles('default', { pack: id });
    const manifest = JSON.parse(files['ga.json']);
    assert.equal(manifest.templateStyle.pack, id);
    for (const path of preserved) assert.equal(files[path], original[path], `${id}: ${path}`);
    assert.match(files['game/art-look.js'], new RegExp(id + '/look.mjs'));
    assert(files[`game/look-packs/${id}/look.css`]);
    assert(files[`game/look-packs/${id}/look/action-rpg.mjs`]);
  }
});

test('room staging follows the traversal geometry and exposes the act silhouette', () => {
  const plan = {
    project: (x, y) => ({ x, y }),
    face: (x, y, u, v) => [[x, y], [u, y], [u, v], [x, v]],
    cell: (x, y) => ({ rect: {}, polygon: [[x, y]] }),
    end: 10, dx: 1, small: false, compact: false,
  };
  const layout = (bay, visual, bridge) => {
    const calls = [];
    const record = (event) => calls.push(event);
    roomScenery({ tile: record, entity: record, link: record, background: record }, plan,
      { visual, bridge }, bay, false, walkable);
    return calls;
  };
  assert.deepEqual(Array.from({ length: 10 }, (_, i) => actFor(i)),
    ['workshop', 'workshop', 'workshop', 'works', 'works', 'works', 'works', 'vault', 'vault', 'vault']);
  const narrow = layout(0, 'test-bay');
  assert.equal(narrow.filter(({ role }) => role === 'floor').length, 15);
  assert.ok(narrow.some(({ id }) => id === 'shoulder-1'));
  const turn = layout(4, 'shutter-bay');
  assert.ok(turn.some(({ role, variant }) => role === 'room-fixture' && variant === 'shutter'));
  for (const bridge of [-2, 2]) {
    const span = layout(6, 'span-bay', bridge);
    assert.ok(span.some(({ id }) => id === 'channel'));
    assert.deepEqual(span.filter(({ id }) => /^tile:-?\d+:0$/u.test(id)).map(({ id }) => id), ['tile:' + bridge + ':0']);
  }
  const climax = layout(9, 'relay-bay');
  assert.ok(climax.some(({ variant }) => variant === 'vault-gate'));
  assert.equal(climax.filter(({ id }) => id.startsWith('vault-ring')).length, 3);
});

test('the active bank follows the real release count and collapses when all latches clear', () => {
  const enemy = { latches: 7 };
  for (let released = 0; released <= 7; released++) {
    const bank = latchBanks(enemy, released, 3);
    assert.equal(bank.reduce((sum, node) => sum + node.left, 0), 7 - released);
    assert.equal(bank.filter(({ active }) => active).length, Number(released < 7));
  }
});

test('semantic sound follows actual events and terminal status takes precedence', () => {
  const strike = { id: 'strike', good: true, contact: true, newlyWarned: true };
  assert.deepEqual(encounterCues(strike, 'playing'),
    [{ role: 'contact', material: 'action-contact' }, { role: 'pressure', material: 'action-warning' }]);
  assert.deepEqual(encounterCues({ ...strike, newlyWarned: false, good: false }, 'playing'), [{ role: 'mistake' }]);
  assert.deepEqual(encounterCues(strike, 'won'), [{ role: 'win' }]);
  assert.deepEqual(encounterCues(strike, 'lost'), [{ role: 'loss' }]);
});

test('the two compiled fills bind the same critical roles to their own drive symbols and rule cues', () => {
  const binding = (options) => JSON.parse(actionRpgFiles('default', options)['game/data/content.json']).roles;
  const moment = binding({});
  const area = binding({ fill: 'area' });
  assert.deepEqual(Object.keys(area), Object.keys(moment));
  assert.deepEqual(Object.keys(area.drive.cues), Object.keys(moment.drive.cues));
  assert.equal(moment.drive.visual.symbol, 'pivot');
  assert.equal(area.drive.visual.symbol, 'triangle');
  assert.deepEqual(binding({ fill: 'area', pack: 'bold-comic' }), area);
});
