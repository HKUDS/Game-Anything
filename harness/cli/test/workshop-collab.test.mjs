import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execute } from '../lib/workshop/collab.mjs';

const json = (p) => JSON.parse(fs.readFileSync(p));
const example = json(new URL('../lib/workshop/examples/garden.json', import.meta.url));
function copies(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-team-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const a = path.join(root, 'art'),
    b = path.join(root, 'build');
  for (const dir of [a, b])
    fs.cpSync(new URL('../../../games/garden/game/', import.meta.url), dir, { recursive: true });
  return { a, b };
}
test('two working copies, conflicting edits, shared dependency, idempotent handoff and selective undo', (t) => {
  const { a, b } = copies(t);
  const snapshot = execute('snapshot', example, a);
  fs.appendFileSync(a + '/game.css', '\ncanvas { cursor: pointer }');
  fs.appendFileSync(a + '/index.html', '\n<!-- art -->');
  const packet = execute('send', example, a, snapshot);
  const run = (op) => execute(op, example, b, packet);
  assert.throws(() => run('undo'), /No local/);
  const original = fs.readFileSync(b + '/core.js');
  fs.appendFileSync(b + '/core.js', '\n// editor change');
  assert.deepEqual(run('check').conflicts, ['core.js']);
  assert.throws(() => run('apply'), /Conflict/);
  assert.equal(fs.readFileSync(b + '/index.html', 'base64'), snapshot.files['index.html']);
  fs.writeFileSync(b + '/core.js', original);
  fs.copyFileSync(a + '/game.css', b + '/game.css');
  assert.deepEqual(run('apply').written, ['index.html']);
  assert.deepEqual(run('apply').written, []);
  fs.appendFileSync(b + '/index.html', '<!-- hand -->');
  assert.throws(() => run('undo'), /Conflict/);
  assert.match(fs.readFileSync(b + '/index.html', 'utf8'), /hand/);
  fs.copyFileSync(a + '/index.html', b + '/index.html');
  assert.deepEqual(run('undo').written, ['index.html']);
  assert.equal(fs.readFileSync(b + '/index.html', 'base64'), snapshot.files['index.html']);
  assert.match(fs.readFileSync(b + '/game.css', 'utf8'), /cursor: pointer/);
  packet.changes[0].after = '';
  assert.throws(() => run('apply'), /Packet changed/);
});
for (const rollback of ['complete', 'rename failed', 'cleanup failed']) {
  test('undo preserves a manual copy after a failed apply with rollback ' + rollback, (t) => {
    const { a, b } = copies(t);
    const snapshot = execute('snapshot', example, a);
    const en = 'i18n/en.json',
      zh = 'i18n/zh-CN.json';
    for (const p of [en, zh]) fs.appendFileSync(path.join(a, p), '\n');
    const packet = execute('send', example, a, snapshot);
    const run = (op) => execute(op, example, b, packet);
    const { renameSync, unlinkSync } = fs;
    let rollingBack = false;
    t.mock.method(fs, 'renameSync', (file, backup) => {
      if (path.basename(file) === 'zh-CN.json') {
        rollingBack = true;
        throw Error('File locked');
      }
      if (rollingBack && rollback === 'rename failed' && path.basename(file) === 'en.json')
        throw Error('Rollback locked');
      renameSync(file, backup);
    });
    t.mock.method(fs, 'unlinkSync', (file) => {
      if (rollingBack && rollback === 'cleanup failed' && file.endsWith('.bak')) throw Error('Backup locked');
      unlinkSync(file);
    });
    assert.throws(() => run('apply'), /locked/);
    t.mock.restoreAll();
    if (rollback === 'cleanup failed') assert.throws(() => run('undo'), /No local/);

    fs.copyFileSync(path.join(a, zh), path.join(b, zh));
    assert.deepEqual(run('apply').written, rollback === 'rename failed' ? [] : [en]);
    assert.deepEqual(run('undo').written, [en]);
    assert.equal(fs.readFileSync(path.join(b, en), 'base64'), snapshot.files[en]);
    assert.equal(fs.readFileSync(path.join(b, zh), 'base64'), fs.readFileSync(path.join(a, zh), 'base64'));
  });
}
test('a failed reapplication keeps the earlier receipt even if backup cleanup fails', (t) => {
  const { a, b } = copies(t);
  const snapshot = execute('snapshot', example, a);
  fs.appendFileSync(a + '/game.css', '\ncanvas { cursor: pointer }');
  fs.appendFileSync(a + '/index.html', '\n<!-- art -->');
  const packet = execute('send', example, a, snapshot);
  const run = (op) => execute(op, example, b, packet);
  fs.copyFileSync(a + '/game.css', b + '/game.css');
  assert.deepEqual(run('apply').written, ['index.html']);
  fs.writeFileSync(b + '/game.css', snapshot.files['game.css'], 'base64');
  t.mock.method(
    fs,
    'unlinkSync',
    () => {
      throw Error('Backup locked');
    },
    { times: 1 },
  );
  assert.throws(() => run('apply'), /Backup locked/);
  assert.deepEqual(run('check').pending, ['game.css']);
  fs.copyFileSync(a + '/game.css', b + '/game.css');
  assert.deepEqual(run('undo').written, ['index.html']);
});
test('incremental release, failed rebuild, recovery and corrupt cache', (t) => {
  const { b } = copies(t),
    build = () => execute('build', example, b);
  const first = build();
  assert.equal(first.rebuilt.length, 11);
  fs.appendFileSync(b + '/game.css', '\ncanvas{cursor:auto}');
  const second = build();
  assert.deepEqual(second.rebuilt, ['game.css', 'index.html']);
  assert.equal(second.reused.length, 9);
  const file = b + '/i18n/en.json',
    source = json(file);
  fs.writeFileSync(file, '{"bad":');
  assert.throws(build, /Invalid JSON/);
  assert.equal(json(b + '/.ga-workspace/latest.json').release, second.release);
  assert.deepEqual(json(second.directory + '/i18n/en.json'), source);
  fs.writeFileSync(file, JSON.stringify({ ...source, extra: 'test' }));
  const fixed = build();
  assert.deepEqual(fixed.rebuilt, ['i18n/en.json', 'index.html']);
  fs.writeFileSync(fixed.directory + '/garden.js', 'corrupt');
  assert.deepEqual(build().rebuilt, ['garden.js']);
  fs.appendFileSync(b + '/garden.js', '\nconst invalid =');
  assert.throws(build, /Invalid module/);
});
test('asset graph rejects missing dependencies, aliases and paths outside the project', (t) => {
  const { b } = copies(t);
  const run = (assets) => execute('snapshot', { assets }, b);
  assert.throws(() => run([{ path: 'a', deps: ['missing'] }]), /Undeclared/);
  assert.throws(() => run([{ path: 'a', deps: ['a'] }]), /cycle/);
  assert.throws(() => run([{ path: '../x' }]), /Unsafe/);
  fs.writeFileSync(path.join(b, 'portrait_(cropped).jpg'), 'photo');
  assert.doesNotThrow(() => run([{ path: 'portrait_(cropped).jpg' }]));
  for (const bad of ['art/../(cropped).jpg', 'art/./a', '(tmp)/a', 'img/a;cmd', 'art/a.', 'img/a\\b'])
    assert.throws(() => run([{ path: bad }]), /Unsafe/);
  assert.throws(() => run([{ path: 'a' }, { path: 'A' }]), /Duplicate/);
  fs.symlinkSync('i18n', b + '/alias', 'dir');
  assert.throws(() => run([{ path: 'alias/en.json' }]), /linked/);
});
test('binary handoff is byte exact and compacted JSON retains large ids and spaces', (t) => {
  const { a, b } = copies(t);
  const spec = { assets: [{ path: 'mesh.bin' }, { path: 'scene.json', deps: ['mesh.bin'] }] };
  const raw = Buffer.from([0, 255, 0, 126, 1]);
  for (const dir of [a, b]) {
    fs.writeFileSync(dir + '/mesh.bin', raw);
    fs.writeFileSync(dir + '/scene.json', '{ "id": 9007199254740993, "title": "one  two" }');
  }
  const snapshot = execute('snapshot', spec, a);
  fs.writeFileSync(a + '/mesh.bin', Buffer.from([5, 0, 128, 255]));
  const change = execute('send', spec, a, snapshot);
  execute('apply', spec, b, change);
  const { directory } = execute('build', spec, b);
  assert.deepEqual(fs.readFileSync(directory + '/mesh.bin'), fs.readFileSync(a + '/mesh.bin'));
  assert.equal(
    fs.readFileSync(directory + '/scene.json', 'utf8'),
    '{"id":9007199254740993,"title":"one  two"}\n',
  );
  execute('undo', spec, b, change);
  assert.deepEqual(fs.readFileSync(b + '/mesh.bin'), raw);
});
test('project inventory includes playable resources and excludes local state', (t) => {
  const { a } = copies(t);
  const game = a + '/game';
  fs.mkdirSync(game);
  fs.writeFileSync(a + '/ga.json', JSON.stringify({ id: 'inventory', entry: 'game/index.html' }));
  fs.writeFileSync(game + '/index.html', '<p>Text</p>');
  fs.writeFileSync(game + '/data.json', '{}');
  fs.writeFileSync(game + '/.env', '');
  const first = execute('manifest', {}, a);
  assert.deepEqual(
    first.assets.map((x) => x.path),
    ['game/data.json', 'game/index.html', 'ga.json'],
  );
  execute('build', first, a);
  assert.deepEqual(execute('manifest', {}, a), first);
  fs.symlinkSync('../index.html', game + '/link');
  assert.throws(() => execute('manifest', {}, a), /Linked/);
});
