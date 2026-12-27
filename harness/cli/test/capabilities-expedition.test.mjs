import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { writeFileSync } from 'node:fs';
import { serve, openBrowser } from '../../core/runtime.mjs';
import { studioInventory } from '../lib/capabilities/inventory.mjs';
import { dispatch } from '../../reuse/generators/expedition/queue.mjs';
import { texturePixels } from '../../reuse/generators/expedition/texture.mjs';

const repo = path.resolve(import.meta.dirname, '../../..');
test('two queue goals, controlled texture and original Studio inventory', async () => {
  assert.ok((await studioInventory(repo)).some(i => i.id === 'score' && i.entry === 'samples'));
  assert.equal(dispatch('harbour').step(55).success, true);
  assert.equal(dispatch('rescue').step(55).success, false);
  assert.throws(() => dispatch('rescue').step(90));
  const grain = seed => texturePixels('paper', { seed, size: 32 }).data;
  assert.deepEqual(grain(1), grain(1));
  assert.notDeepEqual(grain(1), grain(2));
});

test('Studio visual edits, shader recompilation, PCM, lifecycle and recording', async t => {
  const server = await serve(repo);
  t.after(() => server.close());
  const browser = await openBrowser();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.text().includes('Shader Error')) errors.push(m.text()); });
  await page.goto(server.base + '/harness/tools/art-kits/studio/expedition.html');
  assert.deepEqual(errors, []);
  const pixels = () => page.locator('canvas').evaluate(c => c.toDataURL());
  const first = await pixels();
  await page.fill('#shirt','#f00000');
  assert.notEqual(await pixels(), first);
  await page.click('#clear');
  assert.match(await page.locator('output').innerText(), /0/);
  await page.click('#voice');
  await page.click('#stop');
  const result = await page.evaluate(async () => {
    const base = '/harness/reuse/generators/expedition/';
    const { create } = await import(base+'index.mjs');
    const { record } = await import(base+'record.mjs');
    const { instrument } = await import(base+'audio.mjs');
    const { relief } = await import(base+'world.mjs');
    const { alpineTerrain } = await import(base+'terrain.mjs');
    const T = await import('/games/objection/game/vendor/three/three.module.js');
    const renderer = new T.WebGLRenderer();
    renderer.setSize(128,128);
    const { mountains, trees } = alpineTerrain(T, false);
    mountains.computeVertexNormals();
    const material = relief(T), scene = new T.Scene(), camera = new T.PerspectiveCamera(55,1,.1,100);
    camera.position.set(0,8,6);
    camera.lookAt(0,2,-20);
    scene.add(new T.Mesh(mountains,material));
    function render() {
      renderer.render(scene,camera);
      return renderer.domElement.toDataURL();
    }
    const bright = render();
    material.uniforms.sunlight.value = .1;
    const dark = render();
    material.fragmentShader = material.fragmentShader.replace('.08,.2,.29','.7,.1,.3');
    material.needsUpdate = true;
    const edited = render();
    mountains.dispose(); trees.dispose(); material.dispose(); renderer.dispose();
    async function sample(event, pitch=1, mute=false) {
      const ac = new OfflineAudioContext(1,24000,24000);
      const synth = instrument(ac,{pitch});
      synth.play('voice');
      synth.play(event);
      synth.mute(mute);
      const buffer = await ac.startRendering();
      synth.dispose();
      if (synth.active) throw Error('Leaked voices');
      return buffer.getChannelData(0).reduce((sum,v) => sum + v*v,0);
    }
    const pcm = await Promise.all([sample('pickup'),sample('pickup',1.5),sample('cleared'),sample('waiting'),sample('voice'),sample('voice',1,true)]);
    const canvas = document.querySelector('canvas'), ctx = {scene:canvas.getContext('2d')};
    const clips = [], shots = [];
    for(const strength of [.15,.65]) {
      const reel = create(ctx,{strength});
      reel.allocate(65);
      reel.update(.6,.6);
      const still = canvas.toDataURL();
      reel.pause();
      reel.update(2,1.4);
      if(still !== canvas.toDataURL()) throw Error('Paused timeline changed');
      shots.push(still);
      const clip = await record(canvas,reel,.55);
      clips.push(Array.from(new Uint8Array(await clip.arrayBuffer())));
      reel.dispose();
    }
    const empty = create(ctx,{actor:false});
    empty.update(0,0);
    empty.dispose();
    return { pcm, clips, changed: [bright!==dark,dark!==edited,shots[0]!==shots[1],canvas.toDataURL()!==shots[1]] };
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(result.changed,[true,true,true,true]);
  assert.equal(result.pcm.pop(),0);
  assert.equal(new Set(result.pcm).size,5);
  assert.ok(result.pcm.every(n => n > 0));
  for (const [i, bytes] of result.clips.entries()) {
    assert.ok(bytes.length > 1000);
    if (process.env.GA_SAVE_REELS) writeFileSync(path.join(repo,'.ga-tmp/expedition-'+i+'.webm'),Buffer.from(bytes));
  }
});

test('reef and bridge respond to one dispatch without taking ownership of the scene', async t => {
  const server = await serve(repo);
  t.after(() => server.close());
  const browser = await openBrowser();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(server.base + '/harness/tools/art-kits/studio/expedition.html');
  const result = await page.evaluate(async () => {
    const THREE = await import('/games/objection/game/vendor/three/three.module.js');
    const { lagoon } = await import('/harness/reuse/examples/composition/lagoon.mjs');
    const scene = new THREE.Scene(), host = new THREE.Group();
    scene.add(host);
    const audioContext = new OfflineAudioContext(1,22050,44100);
    const example = lagoon({ THREE, scene, audioContext });
    const [, bank, school] = scene.children;
    const x = school.children[0].position.x;
    const sunlight = bank.material.uniforms.sunlight;
    const previous = sunlight.value;
    example.update(1);
    const moved = x !== school.children[0].position.x;
    const state = example.allocate(65);
    const pcm = await audioContext.startRendering();
    example.removeSchool();
    const y = bank.position.y;
    example.update(3);
    const retained = bank.parent === scene && y !== bank.position.y && !school.parent;
    example.dispose();
    return [moved,state.success,previous !== sunlight.value,pcm.getChannelData(0).some(x => Math.abs(x) > .001),
      retained, scene.children.length === 1 && host.parent === scene];
  });
  assert.deepEqual(result,[true,true,true,true,true,true]);
});
