import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { tuneFrame } from '../lib/frame-tune.mjs';

const frame = (background, layers = []) => sharp({ create: { width: 200, height: 100, channels: 3, background } })
  .composite(layers.map(([left, top, width, height, color]) => ({
    input: { create: { width, height, channels: 3, background: color } }, left, top,
  }))).png().toBuffer();

const centred = (size) => ({ left: (1 - size) / 2, top: 0.2, right: (1 + size) / 2, bottom: 0.8 });

test('a healthy twilight grade with small, bright windows stays unchanged', async () => {
  const png = await frame('#121531', [[94, 40, 20, 22, '#fec782']]);
  const result = await tuneFrame(png, { exposure: 0.91, distance: 17, bounds: centred(0.82) });
  assert.deepEqual(result.issues, []);
  assert.equal(result.exposure, 0.91);
  assert.equal(result.distance, 17);
  assert.equal(result.score, 100);
  assert.ok(result.metrics.p50 < 30 && result.metrics.p98 > 180);
});

test('use the subject histogram rather than raising exposure for black borders or lowering it for sky', async () => {
  const bounds = { left: 0.1, top: 0.4, right: 0.9, bottom: 0.6 };
  for (const border of ['#000', '#fff']) {
    const shot = await frame(border, [[20, 40, 160, 20, '#666']]);
    const result = await tuneFrame(shot, { bounds });
    assert.equal(result.metrics.p50, 102);
    assert.equal(result.score, 100);
    assert.deepEqual(result.issues, []);
  }
});

test('one correction is bounded and improved recaptures beat the original while regressions lose', async () => {
  const dark = await tuneFrame(await frame('#161616'));
  assert.deepEqual(dark.issues, ['underexposed']);
  assert.ok(dark.exposure > 1 && dark.exposure <= 1.24);
  const brighter = await tuneFrame(await frame('#222'), dark);
  assert.ok(brighter.score > dark.score);
  const clipped = await tuneFrame(await frame('#fff'), dark);
  assert.ok(clipped.issues.includes('blank-frame') && clipped.issues.includes('overexposed'));
  assert.ok(clipped.exposure < dark.exposure && clipped.exposure >= 0.8 * dark.exposure);
  assert.ok(clipped.score < dark.score);
  const healthy = await tuneFrame(await frame('#aeaeae'), clipped);
  assert.equal(healthy.exposure, clipped.exposure);
  assert.equal(healthy.score, 100);
});

test('reprojecting the subject after zoom improves framing in both directions', async () => {
  const png = await frame('#8099ab');
  for (const fill of [0.65, 1.14]) {
    const original = await tuneFrame(png, { bounds: centred(fill) });
    const newFill = fill * 14 / original.distance;
    const recapture = await tuneFrame(png, { distance: original.distance, bounds: centred(newFill) });
    assert.ok(recapture.score > original.score);
    assert.deepEqual(recapture.issues, []);
    assert.equal(original.distance, recapture.distance);
  }
  for (const fill of [0.75, 0.92]) assert.equal((await tuneFrame(png, { bounds: centred(fill) })).score, 100);
});

test('respect camera limits and avoid zooming into an off-axis subject or measuring an invisible one', async () => {
  const png = await frame('#111');
  assert.equal((await tuneFrame(png, { bounds: centred(0.62), distance: 12 })).distance, 11);
  assert.equal((await tuneFrame(png, { bounds: centred(1.2), distance: 31 })).distance, 32);
  const edge = await tuneFrame(png, { bounds: { left: 0.7, top: 0.4, right: 0.96, bottom: 0.6 } });
  assert.equal(edge.distance, 14);
  const offscreen = await tuneFrame(png, { bounds: { left: 1.1, right: 1.3, top: 0.1, bottom: 0.2 } });
  assert.deepEqual(offscreen.issues, ['subject-clipped']);
  assert.equal(offscreen.exposure, 1);
  assert.ok(offscreen.distance > 14 && offscreen.score < edge.score);
});

test('invalid projections, nonfinite settings and corrupt input fail explicitly', async () => {
  const png = await frame('#999');
  await assert.rejects(tuneFrame(png, { bounds: { left: 1, right: 0, top: 0, bottom: 1 } }), /bounds/);
  await assert.rejects(tuneFrame(png, { distance: NaN }), /distance/);
  await assert.rejects(tuneFrame(Buffer.from('invalid')), /image/);
});

test('dimmed daylight with a compressed range is flagged while authored dusk stays intact', async () => {
  const png = await frame('#2c2c2c', [[40, 20, 60, 50, '#3d3d3d']]);
  assert.deepEqual((await tuneFrame(png, { exposure: 0.24 })).issues, ['underexposed']);
  assert.deepEqual((await tuneFrame(png)).issues, []);
});
