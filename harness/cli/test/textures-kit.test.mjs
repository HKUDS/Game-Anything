import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PALETTES, TEXTURES, texturePixels, textureCanvas, threeTexture } from '../../tools/art-kits/textures/textures.js';

const px = ({ data, width }, x, y) => { const o = (y * width + x) * 4; return [data[o], data[o + 1], data[o + 2]]; };
const diff = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);

/**
 * Seam check: the step from the last column to the first (where tiles meet) against the typical step
 * between neighbouring columns inside the tile; same for rows. A tileable texture has no larger step there.
 */
function seam(img) {
  const n = img.width;
  let wrapX = 0, wrapY = 0, inner = 0, count = 0;
  for (let i = 0; i < n; i++) {
    wrapX += diff(px(img, n - 1, i), px(img, 0, i));
    wrapY += diff(px(img, i, n - 1), px(img, i, 0));
    for (let k = 0; k < n - 1; k += 7) { inner += diff(px(img, k, i), px(img, k + 1, i)) + diff(px(img, i, k), px(img, i, k + 1)); count += 2; }
  }
  return { x: wrapX / n, y: wrapY / n, inner: inner / count };
}
const tileable = (s) => s.x <= s.inner * 1.6 + 3 && s.y <= s.inner * 1.6 + 3;

test('every texture is deterministic for a seed and changes with the seed', () => {
  assert.deepEqual(TEXTURES, Object.keys(DEFAULT_PALETTES));
  for (const name of TEXTURES) {
    const a = texturePixels(name, { size: 64, seed: 5 });
    const b = texturePixels(name, { size: 64, seed: 5 });
    const c = texturePixels(name, { size: 64, seed: 6 });
    assert.deepEqual(a.data, b.data, `${name} repeats for the same seed`);
    assert.notDeepEqual(a.data, c.data, `${name} changes with the seed`);
    assert.ok(a.data.every((v, i) => i % 4 !== 3 || v === 255), `${name} is opaque`);
  }
});

test('every texture tiles: the step across opposite edges is no larger than a step inside', () => {
  for (const name of TEXTURES) {
    const s = seam(texturePixels(name, { size: 96, seed: 2 }));
    assert.ok(tileable(s), `${name}: wrap step x ${s.x.toFixed(1)}, y ${s.y.toFixed(1)} vs inner ${s.inner.toFixed(1)}`);
  }
});

test('the seam check catches a texture that does not tile', () => {
  const n = 96, data = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const o = (y * n + x) * 4; data[o] = x * 2; data[o + 1] = 120 + (x * y) % 7; data[o + 2] = y * 2; data[o + 3] = 255;
  }
  assert.equal(tileable(seam({ width: n, height: n, data })), false);
});

test('the palette follows the art bible: a new base colour moves the texture toward it; bad input is refused', () => {
  const mean = (img) => { const s = [0, 0, 0]; for (let i = 0; i < img.data.length; i += 4) for (let c = 0; c < 3; c++) s[c] += img.data[i + c]; return s.map((v) => v / (img.data.length / 4)); };
  const plain = mean(texturePixels('plaster', { size: 48 }));
  const blue = mean(texturePixels('plaster', { size: 48, palette: { base: '#3050c0', light: '#6080e0', dark: '#203080' } }));
  assert.ok(plain[0] > plain[2], "warm by default");
  assert.ok(blue[2] > blue[0] + 80, "blue once the bible says so");
  assert.throws(() => texturePixels('plaster', { palette: { base: 'blue' } }), /#rrggbb/);
  assert.throws(() => texturePixels('marble'), /unknown texture marble/);
  assert.throws(() => texturePixels('wood', { size: 3 }), /size/);
});

test('canvas and three.js helpers wrap the same pixels', () => {
  let put;
  const createCanvas = (w, h) => ({
    width: w, height: h,
    getContext: () => ({ createImageData: (iw, ih) => ({ data: new Uint8ClampedArray(iw * ih * 4) }), putImageData: (img, x, y) => { put = { img, x, y }; } }),
  });
  const canvas = textureCanvas('brick', { size: 32, seed: 4, createCanvas });
  assert.equal(canvas.width, 32);
  assert.deepEqual(put.img.data, texturePixels('brick', { size: 32, seed: 4 }).data);
  class CanvasTexture { constructor(image) { this.image = image; } }
  const THREE = { CanvasTexture, RepeatWrapping: 1000, SRGBColorSpace: 'srgb' };
  const t = threeTexture(THREE, 'grass', { size: 16, createCanvas });
  assert.ok(t instanceof CanvasTexture);
  assert.equal(t.wrapS, 1000); assert.equal(t.wrapT, 1000); assert.equal(t.colorSpace, 'srgb');
});
