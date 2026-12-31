import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync,
  symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { prepareReleaseEvidence } from '../.github/prepare-release-evidence.mjs';
import { checkRegistry, packageDigest } from '../harness/cli/lib/registry.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const execute = promisify(execFile);

// Reuse existing identities and records as data fixtures; these are not release approvals.
function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-release-evidence-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const registry = json(path.join(repo, 'registry.json'));
  const index = json(path.join(repo, 'gamehub/evidence/index.json'));
  const game = index.games.find(row => row.id === 'os-clinic');
  index.games = [game];
  delete index.launchAudio;
  registry.games = registry.games.filter(row => row.id === game.id);
  game.files = game.files.filter((row) => ['qa/verification.json', 'qa/acceptance.json'].includes(row.path));
  game.references = [];
  for (const row of game.files) {
    const file = path.join(root, row.source);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, readFileSync(path.join(repo, row.source)));
  }
  const reportRow = game.files.find((row) => row.path === 'qa/verification.json');
  const report = json(path.join(root, reportRow.source));
  delete report.evidenceDigest;
  const saveReport = () => {
    const bytes = Buffer.from(JSON.stringify(report, null, 2) + '\n');
    writeFileSync(path.join(root, reportRow.source), bytes);
    Object.assign(reportRow, { bytes: bytes.length, sha256: sha(bytes) });
  };
  const save = () => {
    writeFileSync(path.join(root, 'registry.json'), JSON.stringify(registry));
    writeFileSync(path.join(root, 'gamehub/evidence/index.json'), JSON.stringify(index));
  };
  saveReport();
  save();
  return { root, registry, index, game, report, reportRow, save, saveReport,
    out: path.join(root, 'release') };
}

async function rejected(f, pattern, options = {}) {
  await assert.rejects(prepareReleaseEvidence(f.out, { root: f.root, ...options }), pattern);
  assert.equal(existsSync(f.out), false, 'a failed preparation leaves no output');
}

function inventory(root, prefix = '', files = new Map()) {
  for (const name of readdirSync(path.join(root, prefix)).sort()) {
    const relative = path.posix.join(prefix, name);
    const file = path.join(root, relative);
    if (lstatSync(file).isDirectory()) inventory(root, relative, files);
    else files.set(relative, { bytes: readFileSync(file).length, sha256: sha(readFileSync(file)) });
  }
  return files;
}

test('each published game has a pinned release report for its registered package', () => {
  const {games} = json(path.join(repo, 'registry.json'));
  const evidence = json(path.join(repo, 'gamehub/evidence/index.json')).games;
  assert.deepEqual(evidence.map(row => row.id).sort(), games.map(row => row.id).sort());
  for (const game of games) {
    const record = evidence.find(row => row.id === game.id);
    assert.equal(record.packageDigest, game.digest);
    const report = record.files.find(row => row.path === game.verification.report);
    assert.equal(sha(readFileSync(path.join(repo, report.source))), report.sha256);
  }
});

test('stages only declared pinned files and accepts the report schema without evidenceDigest', async (t) => {
  const f = fixture(t);
  writeFileSync(path.join(f.root, 'gamehub/evidence/os-clinic/unlisted.txt'), 'not declared');
  const result = await prepareReleaseEvidence(f.out, { root: f.root });
  assert.equal(result.games, 1);
  assert.equal(result.files, 2);
  assert.deepEqual([...inventory(f.out).keys()], ['os-clinic/qa/acceptance.json', 'os-clinic/qa/verification.json']);
  assert.deepEqual(json(path.join(f.out, 'os-clinic/qa/acceptance.json')),
    json(path.join(repo, 'gamehub/evidence/os-clinic/qa/acceptance.json')));
  assert.equal(Object.hasOwn(result, 'approved'), false);
});

test('an existing output remains untouched and output cannot pollute games or source evidence', async (t) => {
  const f = fixture(t);
  mkdirSync(f.out);
  writeFileSync(path.join(f.out, 'keep.txt'), 'preserve me');
  await assert.rejects(prepareReleaseEvidence(f.out, { root: f.root }), /unused/);
  assert.equal(readFileSync(path.join(f.out, 'keep.txt'), 'utf8'), 'preserve me');
  for (const directory of ['games', 'gamehub/evidence']) {
    mkdirSync(path.join(f.root, directory), { recursive: true });
    await assert.rejects(prepareReleaseEvidence(path.join(f.root, directory, 'release'), { root: f.root }), /outside game packages/);
  }
});

test('CLI failure names the descriptor file and leaves the requested output unused', async (t) => {
  const f = fixture(t);
  f.index.games = [];
  f.save();
  await assert.rejects(execute(process.execPath, [path.join(repo, '.github/prepare-release-evidence.mjs'), f.out, f.root]), (error) => {
    assert.equal(error.code, 1);
    assert.match(error.stderr, /os-clinic: missing release evidence descriptor in gamehub\/evidence\/index\.json/);
    return true;
  });
  assert.equal(existsSync(f.out), false);
});

test('rejects missing descriptors, unregistered identities and stale registry/report bindings', async (t) => {
  const cases = [
    ['missing descriptor', (f) => { f.index.games = []; }, /missing release evidence descriptor/],
    ['unregistered', (f) => { f.game.id = 'unregistered'; }, /no current registry listing/],
    ['registry package', (f) => { f.registry.games[0].digest = 'sha256:' + '0'.repeat(64); }, /package digest/],
    ['report package', (f) => { f.report.digest = 'sha256:' + '0'.repeat(64); }, /report identity is stale/],
    ['report build', (f) => { f.report.buildDigest = 'sha256:' + '0'.repeat(64); }, /report identity is stale/],
    ['report game', (f) => { f.report.game = 'other-game'; }, /report identity is stale/],
    ['report version', (f) => { f.report.gameVersion = '999.0.0'; }, /report identity is stale/],
    ['duplicate identity', (f) => { f.index.games.push(structuredClone(f.game)); }, /Duplicate/],
  ];
  for (const [name, mutate, pattern] of cases) await t.test(name, async (t) => {
    const f = fixture(t);
    mutate(f);
    f.saveReport();
    f.save();
    await rejected(f, pattern);
  });
});

test('rejects local traversal, symlinks, missing or changed files and destination collisions', async (t) => {
  const cases = [
    ['parent traversal', (f, row) => { row.source = '../outside.json'; }, /relative file path/],
    ['absolute source', (f, row) => { row.source = '/tmp/outside.json'; }, /relative file path/],
    ['backslash source', (f, row) => { row.source = 'data\\outside.json'; }, /relative file path/],
    ['output traversal', (f, row) => { row.path = '../escape.json'; }, /relative file path/],
    ['missing source', (f, row) => { unlinkSync(path.join(f.root, row.source)); }, /ENOENT/],
    ['changed source', (f, row) => { writeFileSync(path.join(f.root, row.source), 'changed'); }, /byte count or sha256 changed/],
    ['file symlink', (f, row) => {
      unlinkSync(path.join(f.root, row.source));
      symlinkSync(path.join(repo, row.source), path.join(f.root, row.source));
    }, /without symlinks/],
    ['directory symlink', (f, row) => {
      symlinkSync(path.join(repo, 'gamehub/evidence/os-clinic/qa'), path.join(f.root, 'alias'));
      row.source = 'alias/acceptance.json';
    }, /without symlinks/],
    ['duplicate destination', (f, row) => { row.path = f.reportRow.path; }, /duplicate evidence destination/],
    ['file directory collision', (f, row) => { row.path = 'qa'; }, /collides with a directory/],
    ['missing report declaration', (f) => { f.game.files = f.game.files.filter((row) => row.path !== 'qa/verification.json'); }, /declare the registry verification report/],
  ];
  for (const [name, mutate, pattern] of cases) await t.test(name, async (t) => {
    const f = fixture(t);
    mutate(f, f.game.files.find((row) => row.path === 'qa/acceptance.json'));
    f.save();
    await rejected(f, pattern);
  });
});

test('checks an existing evidenceDigest after staging and removes an incomplete output', async (t) => {
  const f = fixture(t);
  f.report.evidenceDigest = packageDigest(f.root, { files: new Map(f.game.files.map((row) => [row.path, path.join(f.root, row.source)])) });
  f.saveReport();
  f.save();
  await prepareReleaseEvidence(f.out, { root: f.root });
  rmSync(f.out, { recursive: true });
  f.report.evidenceDigest = 'sha256:' + '0'.repeat(64);
  f.saveReport();
  f.save();
  await rejected(f, /staged evidence does not match/);
});

async function referenceServer(t) {
  const bytes = Buffer.from('reference transport probe');
  const requests = [];
  const server = createServer((request, response) => {
    requests.push(request.url);
    if (request.url === '/redirect') {
      response.writeHead(302, { Location: 'https://user:password@unapproved.example/reference' });
      response.end();
    } else { response.end(bytes); }
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }));
  let route = '/reference';
  // Exercise real HTTP transport on loopback; the opt-in parity test uses production HTTPS.
  const fetchImpl = async (url, options) => {
    assert.equal(url, 'https://fixtures.example/reference');
    assert.equal(options.redirect, 'manual');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
    const response = await fetch(`http://127.0.0.1:${server.address().port}${route}`, options);
    return new Response(response.body, { status: response.status, headers: response.headers });
  };
  return { bytes, requests, fetchImpl, redirect: () => { route = '/redirect'; } };
}

function addReference(f, bytes) {
  const row = { path: 'design/refs/probe.jpg', url: 'https://fixtures.example/reference', bytes: bytes.length, sha256: sha(bytes) };
  f.game.references.push(row);
  return row;
}

test('downloads real HTTP bytes through the injected transport and does not trust inline reference data', async (t) => {
  const server = await referenceServer(t);
  const f = fixture(t);
  const row = addReference(f, server.bytes);
  row.data = 'must not bypass fetch or pins';
  f.save();
  await prepareReleaseEvidence(f.out, { root: f.root, fetchImpl: server.fetchImpl });
  assert.deepEqual(readFileSync(path.join(f.out, 'os-clinic', row.path)), server.bytes);
  assert.deepEqual(server.requests, ['/reference']);
});

test('rejects redirects, remote hash/byte changes and unsafe URLs without leftover output', async (t) => {
  for (const [name, mutate, pattern] of [
    ['redirect', (row, server) => { server.redirect(); }, /redirects are not allowed/],
    ['remote hash', (row) => { row.sha256 = '0'.repeat(64); }, /byte count or sha256 changed/],
    ['remote size', (row) => { row.bytes--; }, /exceeds its declared byte count/],
    ['HTTP URL', (row) => { row.url = 'http://fixtures.example/reference'; }, /must use HTTPS/],
    ['credentialed URL', (row) => { row.url = 'https://user:password@fixtures.example/reference'; }, /without credentials/],
    ['Steam host', (row) => { row.steamApp = '868360'; row.path = 'design/refs/868360.jpg'; }, /unexpected Steam reference/],
  ]) await t.test(name, async (t) => {
    const server = await referenceServer(t);
    const f = fixture(t);
    const row = addReference(f, server.bytes);
    mutate(row, server);
    f.save();
    await rejected(f, pattern, { fetchImpl: server.fetchImpl });
    assert.ok(server.requests.length <= 1, 'no request follows a redirect');
    if (/URL|Steam/.test(name)) assert.equal(server.requests.length, 0);
  });
});

test('live evidence matches both legacy listings byte for byte and passes registry admission', {
  skip: process.env.GA_RELEASE_EVIDENCE_LIVE !== '1', timeout: 120_000,
}, async (t) => {
  const trial = mkdtempSync(path.join(os.tmpdir(), 'ga-release-live-'));
  t.after(() => rmSync(trial, { recursive: true, force: true }));
  const old = path.join(trial, 'old');
  const current = path.join(trial, 'current');
  await execute(process.execPath, [path.join(repo, '.github/prepare-clinic-evidence.mjs'), old], { timeout: 60_000 });
  const result = await prepareReleaseEvidence(current, { root: repo });
  assert.equal(result.games, json(path.join(repo, 'registry.json')).games.length);
  assert.equal(result.files, inventory(current).size);
  for (const id of ['os-clinic', 'ai-under-the-hood']) {
    assert.deepEqual(inventory(path.join(current, id)), inventory(path.join(old, id)));
  }
  const standaloneRoot = path.join(trial, 'standalone');
  await execute(process.execPath, [path.join(repo, '.github/verify-games.mjs'), 'fetch', repo, standaloneRoot], { timeout: 45_000 });
  const checked = checkRegistry(repo, { evidenceRoot: current, standaloneRoot });
  assert.equal(checked.ok, true, checked.problems.join('\n'));
});

test('launch audio stages only pinned route bytes and never admits extra listings', async t => {
  for (const mode of ['valid','edited','duplicate','other']) {
    const f=fixture(t);
    const routes=json(path.join(repo,'gamehub/evidence/index.json')).launchAudio;
    assert.deepEqual(routes.map(row=>row.id),['circuits','ecology']);
    for (const {id} of routes) {
      const file='gamehub/evidence/'+id+'/qa/audio-route.json';
      mkdirSync(path.dirname(path.join(f.root,file)),{recursive:true});
      writeFileSync(path.join(f.root,file),readFileSync(path.join(repo,file)));
    }
    f.index.launchAudio=routes;
    if(mode==='edited')routes[0].bytes++;
    if(mode==='duplicate')routes.push(routes[0]);
    if(mode==='other')routes[0].id='../unlisted';
    f.save();
    if(mode!=='valid'){
      await rejected(f,mode==='edited'?/byte count/:/launch audio/);
      continue;
    }
    const result=await prepareReleaseEvidence(f.out,{root:f.root});
    assert.equal(result.games,1);
    assert.equal(result.files,inventory(f.out).size);
    for(const row of routes)assert.deepEqual([...inventory(path.join(f.out,row.id))],
      [['qa/audio-route.json',{bytes:row.bytes,sha256:row.sha256}]]);
  }
});
