import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import { TEXTURES, texturePixels, threeSurface } from '../../tools/art-kits/textures/textures.js';

test('all offline surfaces generate aligned, seeded maps using bundled Three.js', () => {
  for (const name of TEXTURES) {
    const options = { seed: 13, size: 64, repeat: [4, 2] };
    const a = threeSurface(THREE, name, options);
    const b = threeSurface(THREE, name, { ...options, palette: { light: '#001120', dark: '#ffaacc' } });
    const c = threeSurface(THREE, name, { ...options, seed: 14 });
    assert.ok(a.isMeshStandardMaterial);
    assert.deepEqual(a.map.image.data, new Uint8Array(texturePixels(name, options).data));
    assert.notDeepEqual(a.map.image.data, b.map.image.data);
    for (const key of ['map', 'normalMap', 'roughnessMap']) {
      const map = a[key];
      assert.equal(map.colorSpace, key === 'map' ? THREE.SRGBColorSpace : THREE.NoColorSpace);
      assert.deepEqual(map.repeat.toArray(), [4, 2]);
      assert.equal(map.wrapS, THREE.RepeatWrapping);
      assert.equal(map.wrapT, THREE.RepeatWrapping);
      assert.ok(map.flipY && map.generateMipmaps);
      if (key !== 'map') assert.deepEqual(map.image.data, b[key].image.data);
      assert.notDeepEqual(map.image.data, c[key].image.data, name + ' ' + key);
    }
    const n = a.normalMap.image.data;
    const rough = new Set();
    for (let i = 0; i < n.length; i += 4) {
      const length = Math.hypot(n[i] - 127.5, n[i + 1] - 127.5, n[i + 2] - 127.5);
      assert.ok(Math.abs(length - 127.5) < 0.9 && n[i + 2] > 127);
      rough.add(a.roughnessMap.image.data[i + 1]);
    }
    assert.ok(rough.size > 4);
  }
});

test('mortar stays recessed with pale grout and wraps at the left tile edge', () => {
  const a = threeSurface(THREE, 'brick');
  const red = x => a.normalMap.image.data[(8 * 128 + x) * 4];
  assert.ok(red(126) > 128 && red(2) < 128);
  assert.equal(red(0), 128);
  assert.throws(() => threeSurface(THREE, 'wood', { size: 4096 }), /size/);
  assert.throws(() => threeSurface(THREE, 'wood', { repeat: [0, 1] }), /repeat/);
});
