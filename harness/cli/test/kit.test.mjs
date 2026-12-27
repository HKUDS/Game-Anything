import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, symlinkSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { observe } from '../lib/creation/play-host.mjs';
import { installKit } from '../lib/creation/kit.mjs';

function project(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'ga-kit-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('Native start and kit produce a working offline 3D scene with interactive controls', async t => {
  const dir = project(t);
  const cli = (...args) => JSON.parse(execFileSync(process.execPath,
    [fileURLToPath(new URL('../ga.mjs', import.meta.url)), ...args, '--json'], {cwd:dir, encoding:'utf8'}));
  const start = cli('start', '.', '制作一个潮汐电站3D游戏', '--mode', 'native');
  assert.equal(start.current, 'create');
  for (const id of ['scene', 'object-storage', 'pointer-drag']) {
    const result = cli('kit', '.', id);
    assert.equal(result.id, id);
    assert.deepEqual(cli('kit', '.', id), result);
    assert.ok(result.files.some(file => file.endsWith('/LICENSE')));
  }
  assert.equal(JSON.parse(readFileSync(path.join(dir,'game/assets/manifest.json'))).assets.length, 3);
  writeFileSync(path.join(dir,'game/index.html'), `<body><canvas style="width:240px;height:160px"></canvas>
    <button data-drag-id="a">Move</button><button data-drop-id="dock">Dock</button>
    <script type="module">
    import {createScene,THREE} from './ga-scene.mjs';
    import {create} from './vendor/object-storage/index.mjs';
    import {create as drag} from './vendor/pointer-drag/index.mjs';
    const view=createScene(document.querySelector('canvas'));
    view.scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshNormalMaterial()));
    view.render();
    const store=create({containers:[{id:'ship',capacity:1},{id:'dock',capacity:1}],items:[{id:'a',location:'ship'}]});
    window.gameState={draws:view.renderer.info.render.calls};
    drag({root:document.body,onDrop:({id,target})=>{window.gameState.move=store.move(id,target)}});
    </script>`);
  const {observations:r} = await observe(dir,{entry:'game/index.html',steps:['[data-drag-id]','[data-drop-id]']});
  assert.deepEqual(r.errors,[]);
  const state=JSON.parse(r.states.at(-1).state);
  assert.ok(state.draws > 0);
  assert.equal(state.move.to,'dock');
});

test('kit preserves existing sources and rejects linked directories', t => {
  const dir=project(t);
  writeFileSync(path.join(dir,'ga.json'),'{}');
  assert.throws(()=>installKit(dir,'unknown'),/Choose/);
  installKit(dir,'object-storage');
  const file=path.join(dir,'game/vendor/object-storage/index.mjs');
  writeFileSync(file,'custom');
  assert.throws(()=>installKit(dir,'object-storage'),/Preserving/);
  assert.equal(readFileSync(file,'utf8'),'custom');
  symlinkSync(dir,path.join(dir,'game/assets'),'junction');
  assert.throws(()=>installKit(dir,'scene'),/real directory/);
  assert.equal(existsSync(path.join(dir,'game/ga-scene.mjs')),false);
});
