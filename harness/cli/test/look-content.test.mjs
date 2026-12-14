import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContentBindings } from '../../../modes/guided/style-packs/_shared/look/content.mjs';
import { createLook, role } from '../../../modes/guided/style-packs/_shared/look/index.mjs';
import { createPresentation, maxPresentationParticles, presentationKinds } from '../../../modes/guided/style-packs/_shared/look/presentation.mjs';
import { pack as comic } from '../../../modes/guided/style-packs/bold-comic/look.mjs';
import { pack as pixel } from '../../../modes/guided/style-packs/cozy-pixel/look.mjs';
import { pack as ink } from '../../../modes/guided/style-packs/ink-and-paper/look.mjs';
import { easeOut } from '../../../modes/guided/style-packs/_shared/draw.mjs';
import { motionTheme } from '../../../modes/guided/style-packs/_shared/recipes.mjs';

const fixture = (file) => readFileSync(new URL(`fixtures/look-content/${file}`, import.meta.url), 'utf8');
const acoustics = JSON.parse(fixture('acoustics.json'));
const freight = JSON.parse(fixture('freight.json'));
const required = ['destination', 'payload'];
const at = Object.freeze({ x: 100, y: 70 });
const from = Object.freeze({ x: 36, y: 70 });
const anchors = { from };
const packs = { 'bold-comic': comic, 'cozy-pixel': pixel, 'ink-and-paper': ink };
const tokens = (id) => JSON.parse(readFileSync(new URL(`../../../modes/guided/style-packs/${id}/pack.json`, import.meta.url), 'utf8'));

function canvasTrace() {
  const marks = [];
  const ctx = {
    save() {}, restore() {}, drawImage() {}, setTransform() {}, resetTransform() {}, closePath() {},
    beginPath() { marks.push(['path']); },
    moveTo(...point) { marks.push(['move', ...point]); },
    lineTo(...point) { marks.push(['line', ...point]); },
    fill() { marks.push(['fill', this.fillStyle]); },
    stroke() { marks.push(['stroke', this.strokeStyle]); },
    fillRect(...box) { marks.push(['rect', ...box, this.fillStyle]); },
  };
  ctx.canvas = { ownerDocument: { createElement: () => ({ getContext: () => ctx }) } };
  return { ctx, marks };
}

function frame(look, ctx, paint, extra) {
  look.frame(ctx, { viewport: { w: 160, h: 140 }, time: .06, locale: 'en', ...extra }, 0, () => {}, paint);
}

function playTopic(topic, packId, amounts, pointer = at) {
  const pack = packs[packId];
  const content = createContentBindings(topic, { required });
  const presentation = createPresentation(content, tokens(packId), pack.presentation);
  const geometry = { at, from, hitBox: { x: 79, y: 55, width: 42, height: 30 } };
  const props = [];
  const prop = (_host, d) => props.push({ at: d.at, state: d.state, noun: d.content.noun.en,
    art: fixture(d.content.visual.asset) });
  const look = createLook({ ...pack, entity: { ...pack.entity, roles: { ...pack.entity.roles, destination: role(prop) } } }, { content });
  const { ctx, marks } = canvasTrace();
  const { available, capacity } = topic.scenario;
  let total = 0;
  const outcomes = [], samples = [];
  const { x, y, width, height } = geometry.hitBox;
  const hit = pointer.x >= x && pointer.x < x + width && pointer.y >= y && pointer.y < y + height;
  for (const [i, amount] of amounts.entries()) {
    if (!hit) break;
    const accepted = total + amount <= Math.min(capacity, available);
    const kind = accepted ? 'transfer' : 'rejected-action';
    const delta = accepted ? amount : 0;
    total += delta;
    const state = total === capacity ? 'full' : 'open';
    outcomes.push({ accepted, total, state });
    const event = presentation.event({ id: `place-${i}`, kind, objectRole: 'destination', sourceRole: 'payload',
      at, anchors, state, cueId: accepted ? 'transfer' : 'overflow', deltas: { transfer: delta } });
    const sample = presentation.sample(event, 60);
    frame(look, ctx, () => {
      look.entity({ role: 'destination', at, state });
      look.effect(sample);
    });
    samples.push(sample);
  }
  return { geometry, outcomes, props, marks, samples };
}

test('one topic keeps its input geometry, rule outcomes and assets across three real painters', () => {
  const results = Object.keys(packs).map((id) => playTopic(acoustics, id, [2, 3, 2]));
  const [comicResult, pixelResult, inkResult] = results;
  assert.deepEqual(comicResult.outcomes, [{ accepted: true, total: 2, state: 'open' },
    { accepted: false, total: 2, state: 'open' }, { accepted: true, total: 4, state: 'full' }]);
  for (const result of [pixelResult, inkResult]) {
    assert.deepEqual(result.geometry, comicResult.geometry);
    assert.deepEqual(result.outcomes, comicResult.outcomes);
    assert.deepEqual(result.props, comicResult.props);
    assert.deepEqual(result.samples[0].at, at);
  }
  assert.deepEqual(results.map(({ samples }) => samples[0].treatment), ['stamp', 'particles', 'held-pose']);
  assert(results.every(({ marks }) => marks.length > 0));
  assert.equal(new Set(results.map(({ marks }) => JSON.stringify(marks))).size, 3);
  for (const id of Object.keys(packs)) assert.deepEqual(playTopic(acoustics, id, [2], from).outcomes, []);
});

test('a topic swap changes nouns, art and specific cues without changing the fixture stage', () => {
  const baffle = playTopic(acoustics, 'bold-comic', [2, 2]);
  const bin = playTopic(freight, 'bold-comic', [2, 2]);
  assert.deepEqual(bin.geometry, baffle.geometry);
  assert.equal(baffle.props[0].noun, 'Baffle frame');
  assert.equal(bin.props[0].noun, 'Sorting bin');
  assert.notEqual(baffle.props[0].art, bin.props[0].art);
  assert.equal(bin.samples[0].source.noun.en, 'Parcel');
  assert.equal(baffle.samples[0].source.noun.en, 'Felt panel');
  assert.deepEqual(bin.samples[0].deltas.transfer, { value: 2, cue: bin.samples[0].cue });
  assert.equal(bin.samples[0].cue.unit.en, 'parcels');
  assert.equal(baffle.samples[0].cue.unit.en, 'panels');
  assert.equal(bin.samples[1].cue.text.en, 'Not enough room in the bin');
  assert.equal(bin.samples[1].deltas.transfer.value, 0);
  assert.equal(bin.outcomes.at(-1).state, 'open');
  assert.equal(baffle.outcomes.at(-1).state, 'full');
});

test('critical bindings accept explicit, role-specific fallbacks and reject missing or invalid data', () => {
  const fallback = { noun: { en: 'Receiver' }, visual: { symbol: 'receiver-outline' } };
  const fallbacks = { destination: fallback };
  assert.equal(createContentBindings(acoustics, { required, fallbacks }).require('destination').fallback, false);
  const roles = { payload: acoustics.roles.payload };
  const content = createContentBindings({ roles }, { required, fallbacks });
  assert.deepEqual(content.require('destination'), { ...fallback, cues: {}, role: 'destination', fallback: true });
  assert.equal(content.get('optional'), undefined);
  assert.throws(() => createContentBindings({ roles }, { required }), /Missing content binding for role "destination"/);
  assert.throws(() => createContentBindings({ roles: { ...roles, destination: { noun: { en: 'Missing art' } } } },
    { required, fallbacks }), /needs one visual/);
});

test('content role aliases carry only bindings through world projection and keep DOM text under the host', () => {
  const observed = [];
  const pack = { ...comic, entity: { ...comic.entity, roles: { prop: role((_host, d) => observed.push(d)) } } };
  const content = createContentBindings(acoustics, { required });
  const look = createLook(pack, { content });
  const { ctx } = canvasTrace();
  const space = { space: 'world', at: { x: 5, y: 7 } };
  const element = { dataset: {}, textContent: 'Frame', ariaLabel: 'Frame' };
  frame(look, ctx, () => {
    look.entity({ ...space, role: 'prop', contentRole: 'destination', state: 'ready' });
    assert.throws(() => look.entity({ ...space, role: 'prop', contentRole: 'missing' }), /Missing content binding/);
    look.hint({ role: 'destination', element });
  }, { project: ({ x, y }) => ({ x: x * 3, y: y * 2 }) });
  assert.deepEqual(observed[0].at, { x: 15, y: 14 });
  assert.equal(observed[0].state, 'ready');
  assert.equal(observed[0].content, content.require('destination'));
  assert.equal(element.textContent, 'Frame');
  assert.equal(element.ariaLabel, 'Frame');
});

test('all five event kinds preserve template IDs and match kit timing, including signed changes', () => {
  const content = createContentBindings(acoustics);
  const packTokens = tokens('bold-comic');
  const presentation = createPresentation(content, packTokens);
  const motion = motionTheme(packTokens, false);
  for (const kind of presentationKinds) {
    const event = presentation.event({ id: `fixture:${kind}`, kind, at, anchors, objectRole: 'destination',
      deltas: { transfer: -1 } });
    const duration = motion.contact;
    const sample = presentation.sample(event, duration / 2);
    assert.equal(sample.id, `fixture:${kind}`);
    assert.equal(sample.kind, kind);
    assert.equal(sample.durationMs, duration);
    assert.equal(sample.phase, .5);
    assert.equal(sample.easedPhase, easeOut(.5));
    assert.deepEqual(sample.anchors, anchors);
    assert.equal(sample.deltas.transfer.value, -1);
    assert.equal(presentation.sample(event, 0).phase, 0);
    assert.equal(presentation.sample(event, -1), null);
    assert.equal(presentation.sample(event, duration), null);
  }
  const custom = createPresentation(content, packTokens, { transfer: { durationMs: 200, ease: (phase) => phase ** 2 } });
  const transfer = custom.event({ id: 'custom-curve', kind: 'transfer', at, objectRole: 'destination' });
  assert.equal(custom.sample(transfer, 50).phase, .25);
  assert.equal(custom.sample(transfer, 50).easedPhase, .0625);
  assert.equal(custom.sample(transfer, 200), null);
});

test('reduced motion draws a static local cue and the normal pixel burst draws only its bounded count', () => {
  const content = createContentBindings(freight);
  const presentation = createPresentation(content, tokens('cozy-pixel'), pixel.presentation);
  const event = presentation.event({ id: 'accepted', kind: 'contact', at, objectRole: 'destination' });
  const look = createLook(pixel);
  const { ctx, marks } = canvasTrace();
  function draw(age, reducedMotion) {
    const sample = presentation.sample(event, age, reducedMotion);
    frame(look, ctx, () => look.effect(sample), { reducedMotion });
    return { marks: marks.splice(0), sample };
  }
  const normal = draw(32, false);
  assert.equal(normal.marks.length, 10);
  assert(normal.marks.length <= maxPresentationParticles);
  assert.notDeepEqual(normal.marks, draw(150, false).marks);
  const reduced = draw(32, true);
  assert.equal(reduced.sample.phase, 1);
  assert.equal(reduced.sample.treatment, 'stamp');
  assert.equal(reduced.sample.particleCount, 0);
  assert.equal(reduced.marks.length, 3);
  assert.deepEqual(reduced.marks, draw(160, true).marks);
  assert.equal(presentation.sample(event, normal.sample.durationMs, true), null);
});

test('every pack distinguishes a win, loss and ordinary transfer in both motion modes', () => {
  const content = createContentBindings(freight);
  for (const [id, pack] of Object.entries(packs)) {
    const presentation = createPresentation(content, tokens(id), pack.presentation);
    function draw(kind, state, reducedMotion) {
      const { ctx, marks } = canvasTrace();
      const look = createLook(pack);
      const event = presentation.event({ id: 'ending', kind, at, state, objectRole: 'destination' });
      frame(look, ctx, () => look.effect(presentation.sample(event, 50, reducedMotion)), { reducedMotion });
      return marks;
    }
    for (const reducedMotion of [false, true]) {
      const win = draw('terminal-payoff', 'won', reducedMotion);
      const loss = draw('terminal-payoff', 'lost', reducedMotion);
      const transfer = draw('transfer', 'open', reducedMotion);
      const geometry = (marks) => marks.map(([verb, ...args]) => [verb, ...args.filter(Number.isFinite)]);
      assert.equal(new Set([win, loss, transfer].map((marks) => JSON.stringify(geometry(marks)))).size, 3, id);
    }
  }
});

test('bad event inputs fail before the painter can silently play a generic cue', () => {
  const content = createContentBindings(freight);
  const packTokens = tokens('bold-comic');
  const presentation = createPresentation(content, packTokens);
  const base = { id: 'fixture', kind: 'contact', at, objectRole: 'destination' };
  assert.throws(() => presentation.event({ ...base, objectRole: 'unknown' }), /Missing content binding/);
  assert.throws(() => presentation.event({ ...base, cueId: 'unknown' }), /Missing content cue/);
  assert.throws(() => presentation.event({ ...base, deltas: { transfer: Infinity } }), /must be finite/);
  assert.throws(() => presentation.event({ ...base, at: { x: 0, y: NaN } }), /finite anchor/);
  assert.throws(() => presentation.event({ ...base, kind: 'ambient' }), /Unknown presentation event kind/);
  assert.throws(() => createPresentation(content, packTokens, { default: { treatment: 'particles', particleCount: 17 } }),
    /must number 1–16/);
});
