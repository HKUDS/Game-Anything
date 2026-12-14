import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import * as C from '../../../modes/guided/starters/3d/game/vendor/cannon-es.js';
import { makeDynamics } from '../../../modes/guided/skills/ga-build/kit/three/dynamics.js';
import { turnedProfile } from '../../../modes/guided/skills/ga-build/kit/three/optics.js';
import { openBrowser, pressStart, serve } from '../../core/runtime.mjs';

test('profile matches dimensions and rigid bodies settle on the same ground at 30/60 Hz', () => {
  const profile = turnedProfile(T, [[0, 0], [.5, .3], [.5, 1], [0, 1]]);
  profile.computeBoundingBox();
  assert.deepEqual(profile.boundingBox.getSize(new T.Vector3()).toArray(), [1, 1, 1]);
  for (const fps of [30, 60]) {
    const dynamics = makeDynamics(C);
    const ground = new T.Group();
    ground.position.y = -.5;
    dynamics.bind(ground, new C.Box(new C.Vec3(3, .5, 3)));
    const node = new T.Group();
    node.position.y = 3;
    dynamics.bind(node, new C.Sphere(.5), 1);
    for (let i = 0; i < 2 * fps; i++) dynamics.advance(1 / fps);
    assert.ok(Math.abs(node.position.y - .5) < .001);
  }
});

test('3D normal quality paints GLSL and post, and opt-in WebGPU paints or falls back', async t => {
  const server = await serve(fileURLToPath(new URL('../../../modes/guided/starters/3d/', import.meta.url)));
  t.after(server.close);
  const browser = await openBrowser();
  t.after(() => browser.close());
  for (const query of ['post=1', 'renderer=webgpu']) {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    await page.goto(`${server.base}/game/index.html?inspect=1&${query}`);
    await page.waitForFunction(() => window.__GA_THREE__?.()?.actor);
    await page.evaluate(async () => {
      await import('./vendor/three/addons/loaders/GLTFLoader.js');
      const { MeshoptDecoder } = await import('./vendor/meshopt_decoder.js');
      await MeshoptDecoder.ready;
    });
    await pressStart(page);
    await page.keyboard.press('c');
    await page.waitForFunction(() => window.__GA_THREE__().preset === 'diorama');
    const backend = await page.locator('#arena').getAttribute('data-renderer');
    t.diagnostic(query + ' → ' + backend);
    assert.ok(backend === 'webgl2' || (query !== 'post=1' && backend === 'webgpu'));
    const image = await page.locator('#arena').screenshot();
    if (process.env.GA_THREE_EVIDENCE_DIR) {
      const { writeFile } = await import('node:fs/promises');
      await writeFile(process.env.GA_THREE_EVIDENCE_DIR + '/' + query + '.png', image);
    }
    const { default: sharp } = await import('sharp');
    const stats = await sharp(image).stats();
    assert.ok(stats.channels[0].stdev > 10);
    assert.deepEqual(errors, []);
    await page.close();
  }
});
