import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const root = new URL('../../reuse/', import.meta.url);
const readJSON = url => JSON.parse(readFileSync(url, 'utf8'));
const {modules} = readJSON(new URL('community/index.json', root));

test('Folio components include a working entry, preview and verified local dependencies', async () => {
  const parts = modules.filter(row => row.id.startsWith('folio-'));
  assert.ok(parts.length);
  for (const row of parts) {
    const receipt = new URL(row.provenance, root);
    const {files, sha256, license} = readJSON(receipt);
    assert.equal(license, row.license);
    assert.equal(sha256, files['index.mjs']);
    const verified = new Set();
    for (const [name, expected] of Object.entries(files)) {
      const url = new URL(name, receipt);
      assert.equal(createHash('sha256').update(readFileSync(url)).digest('hex'), expected, url.href);
      verified.add(url.href);
    }
    for (const path of [row.entry, row.demo, ...row.dependencies.filter(d => d.startsWith('community/'))]) {
      assert.ok(verified.has(new URL(path, root).href), path);
    }
    assert.equal(typeof (await import(new URL(row.entry, root))).create, 'function', row.id);
    const preview = readFileSync(new URL('community/previews/' + row.id + '.jpg', root));
    assert.equal(preview.readUInt16BE(), 0xffd8, row.id);
  }
});

test('Folio models animate finite meshes and toggle their action off again', async () => {
  const THREE = await import('../../../modes/guided/starters/3d/game/assets/three/three.module.js');
  const models = modules.filter(row => row.kind === 'model' && row.id.startsWith('folio-'));
  assert.ok(models.length);
  for (const {id, entry} of models) {
    const {create} = await import(new URL(entry, root));
    const model = create(THREE);
    function pose() {
      model.object.updateMatrixWorld(true);
      const matrices = [];
      model.object.traverse(node => {
        if (!node.isMesh) return;
        assert.ok(node.matrixWorld.elements.every(Number.isFinite), id);
        matrices.push(...node.matrixWorld.elements);
      });
      assert.ok(matrices.length > 0, id);
      const bounds = new THREE.Box3().setFromObject(model.object);
      assert.ok(!bounds.isEmpty() && Number.isFinite(bounds.getSize(new THREE.Vector3()).length()), id);
      return matrices;
    }
    try {
      model.update(0);
      const initial = pose();
      const toggle = model.explode ? () => model.explode() : () => model.action();
      if (model.explode) {
        model.speed(0);
        model.update(0.1);
        assert.deepEqual(pose(), initial, id);
      }
      assert.equal(toggle(), true, id);
      for (let frame = 0; frame < 60; frame++) model.update(1 / 60);
      assert.notDeepEqual(pose(), initial, id);
      assert.equal(toggle(), false, id);
    } finally {
      model.dispose();
    }
  }
});

test('Folio music renders stereo audio and plays a loop from the requested offset', async () => {
  const {create, score} = await import('../../reuse/community/folio-courtyard/index.mjs');
  const track = create();
  assert.equal(track.rate, 24000);
  assert.equal(track.left.length, track.right.length);
  assert.equal(track.duration, track.left.length / track.rate);
  assert.deepEqual(track.sections.map(section => section.name), score.order);
  assert.ok(track.left.some((sample, i) => sample !== track.right[i]));
  const channels = [];
  const source = {
    connect(destination) { assert.equal(destination, context.destination); },
    start(when, offset) { assert.deepEqual([when, offset], [0, 1.5]); },
  };
  const context = {
    destination: {},
    createBuffer(count, length, rate) {
      assert.deepEqual([count, length, rate], [2, track.left.length, track.rate]);
      return {copyToChannel(data, channel) { channels[channel] = data; }};
    },
    createBufferSource() { return source; },
  };
  assert.equal(track.play(context, 1.5), source);
  assert.equal(source.loop, true);
  assert.equal(channels[0], track.left);
  assert.equal(channels[1], track.right);
});
