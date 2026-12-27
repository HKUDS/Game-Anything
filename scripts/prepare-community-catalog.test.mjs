import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { basicEntry, candidateEvidenceProblems, communityCandidates, communityDockerArgs,
  prepareCommunityCatalog } from '../.github/prepare-community-catalog.mjs';
import { registryAdmission } from '../harness/cli/lib/registry.mjs';
import { publicationRemovalProblems } from '../harness/cli/lib/publication.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const put = (root, relative, value) => {
  mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
  writeFileSync(path.join(root, relative), typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value));
};
const sha = file => createHash('sha256').update(readFileSync(file)).digest('hex');
function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-community-catalog-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  put(root, 'registry.json', { version: 1, games: [] });
  put(root, 'gamehub/catalog.config.json', { firstParty: [] });
  return root;
}
function game(root, id = 'lamps') {
  const dir = path.join(root, 'games', id);
  const manifest = { id, title: 'Lamps', version: '1.0.0', genre: 'logic puzzle', domain: 'Logic', engine: 'plain',
    entry: 'game/index.html', cover: 'game/assets/cover.png', contributors: [{ name: 'Fixture contributor' }],
    license: { code: 'MIT', file: 'LICENSE' }, contentRating: 'everyone', original: true,
    platforms: ['desktop'], i18n: { locales: ['en'], default: 'en' }, claims: { training: true },
    play: { mode: 'finite', steps: [{ click: '#left', expect: 'One lamp' }, { click: '#right', expect: 'Both lamps' },
      { click: '#retry', expect: 'Dark' }] } };
  put(dir, 'ga.json', manifest);
  put(dir, manifest.entry, `<!doctype html><html lang="en"><meta charset="utf-8"><link rel="icon" href="data:,">
    <link rel="stylesheet" href="./style.css">
    <p>Light both lamps, then Retry</p><button id="left">Left lamp</button><button id="right">Right lamp</button>
    <button id="retry">Retry</button><h1>Dark</h1><script src="./main.js"></script></html>`);
  put(dir, 'game/style.css', `body{background:linear-gradient(120deg,#172742,#c27d46);color:white;font:32px sans-serif;padding:30px}
    button{font:28px sans-serif;padding:24px;margin:20px}h1{padding:40px;background:#583d58}`);
  put(dir, 'game/main.js', `let mask=0;document.onclick=event=>{
    if(event.target.id==='left')mask|=1;if(event.target.id==='right')mask|=2;if(event.target.id==='retry')mask=0;
    document.querySelector('h1').textContent=['Dark','One lamp','One lamp','Both lamps'][mask];};`);
  put(dir, manifest.cover, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a92sAAAAASUVORK5CYII=', 'base64'));
  put(dir, 'game/assets/manifest.json', { assets: [{ path: 'cover.png', kind: 'background', source: { kind: 'made', license: 'CC0-1.0' } }] });
  cpSync(path.join(repo, 'LICENSE'), path.join(dir, 'LICENSE'));
  return { dir, manifest };
}

test('candidate mapping preserves explicit public metadata and never grants capabilities or firstParty status', t => {
  const root = fixture(t), { manifest } = game(root);
  const entry = basicEntry(manifest, 'games/lamps', 'sha256:' + 'a'.repeat(64));
  assert.equal(entry.verification.level, 'basic');
  assert.deepEqual(entry.capabilities, []);
  assert.equal(entry.contributors[0].name, 'Fixture contributor');
  assert.deepEqual(entry.license, manifest.license);
  const found = communityCandidates(root);
  assert.deepEqual(found.failures, []);
  assert.equal(found.candidates.length, 1);
  assert.equal(found.candidates[0].entry.digest.startsWith('sha256:'), true);
  put(root, 'gamehub/catalog.config.json', { firstParty: ['lamps'] });
  const preserved = communityCandidates(root);
  assert.equal(preserved.candidates.length, 0);
  assert.match(preserved.skipped[0].reason, /preserved/);
});

test('withdrawing a retained game is explicit and survives later catalog builds without republishing or downgrading it', t => {
  const root = fixture(t), { manifest } = game(root);
  const entry = basicEntry(manifest, 'games/lamps', 'sha256:' + 'a'.repeat(64));
  entry.verification.level = 'auto';
  const before = { version: 1, games: [entry] }, after = { version: 1, games: [] };
  const exists = relative => existsSync(path.join(root, relative));
  assert.match(publicationRemovalProblems(before, after, { firstParty: [] }, exists)[0], /automatically republish/);
  const withdrawn = { firstParty: [], withdrawn: ['lamps'] };
  assert.deepEqual(publicationRemovalProblems(before, after, withdrawn, exists), []);
  put(root, 'gamehub/catalog.config.json', withdrawn);
  for (let build = 0; build < 2; build++) {
    const found = communityCandidates(root);
    assert.deepEqual(found.failures, []);
    assert.equal(found.candidates.length, 0);
    assert.match(found.skipped[0].reason, /withdrawn/);
  }
  put(root, 'registry.json', before);
  assert.match(communityCandidates(root).failures[0].reason, /removed from registry/);
  assert.deepEqual(publicationRemovalProblems(before, after, { firstParty: [] }, () => false), []);
  put(root, 'gamehub/catalog.config.json', { firstParty: [], withdrawn: ['../lamps'] });
  assert.throws(() => communityCandidates(root), /invalid.*withdrawn/);
});

test('old drafts are inspectable skips, requested publications fail missing rights or authors, and materials stay excluded', t => {
  const root = fixture(t), { manifest } = game(root);
  delete manifest.contributors;
  delete manifest.license;
  put(root, 'games/lamps/ga.json', manifest);
  const old = communityCandidates(root);
  assert.equal(old.failures.length, 0);
  assert.match(old.skipped[0].reason, /contributors|license/);
  assert.equal(old.skipped[0].publicationRequested, false);
  const requested = communityCandidates(root, { publicationPaths: ['games/lamps', 'games/missing'] });
  assert.equal(requested.failures.length, 2);
  assert.equal(requested.failures[0].publicationRequested, true);
  assert.match(requested.failures[0].reason, /contributors|license/);
  put(root, 'games/lamps/ga.json', { ...manifest, material: true });
  assert.match(communityCandidates(root).skipped[0].reason, /materials/);
  delete manifest.material;
  put(root, 'games/lamps/ga.json', { ...manifest, title: ' ＸＸＸ ' });
  assert.match(communityCandidates(root).skipped[0].reason, /placeholder/);
});

test('colliding IDs, symlinks, missing entries and process files cannot become candidates', t => {
  const root = fixture(t), first = game(root);
  game(root, 'other');
  put(root, 'games/other/ga.json', first.manifest);
  assert.match(communityCandidates(root).failures[0].reason, /conflicts/);
  rmSync(path.join(root, 'games/other'), { recursive: true });
  symlinkSync(first.dir, path.join(root, 'games/link'));
  assert.match(communityCandidates(root).failures[0].reason, /real directory/);
  rmSync(path.join(root, 'games/link'));
  put(root, 'games/lamps/ga.json', { ...first.manifest, entry: 'game/missing.html' });
  assert.match(communityCandidates(root).failures[0].reason, /Missing public package/);
  put(root, 'games/lamps/ga.json', first.manifest);
  put(root, 'games/lamps/package.json', { scripts: { prepare: 'malicious hook' } });
  assert.match(communityCandidates(root).failures[0].reason, /body files only/);
});

test('worker command preserves CI isolation and invokes trusted stamp basic without submitted hooks', () => {
  const args = communityDockerArgs({ name: 'owned-fixture', image: 'trusted-fixture', stage: '/body', siblings: '/catalog-data', evidenceDir: '/detached' });
  for (const pair of [['--network', 'none'], ['--cap-drop', 'ALL'], ['--security-opt', 'no-new-privileges'], ['--pids-limit', '768']]) {
    assert.equal(args[args.indexOf(pair[0]) + 1], pair[1]);
  }
  assert.ok(args.includes('--read-only'));
  assert.equal(args[args.indexOf('--env') + 1], 'GA_COMMUNITY_GAME_HEADERS=1');
  assert.ok(args.includes('type=bind,source=/body,target=/catalog/games/.candidate,readonly'));
  assert.deepEqual(args.slice(-7), ['node', '.github/verify-games.mjs', 'stamp', '/catalog/games/.candidate', 'basic', '--evidence-dir', '/evidence']);
  assert.equal(args.includes('npm'), false);
});

test('preparation never overwrites an existing output, source evidence or checkout metadata', async t => {
  const root = fixture(t), out = path.join(root, 'already');
  mkdirSync(out); put(out, 'keep.txt', 'keep');
  await assert.rejects(prepareCommunityCatalog(root, out), /unused/);
  assert.equal(readFileSync(path.join(out, 'keep.txt'), 'utf8'), 'keep');
  mkdirSync(path.join(root, 'games'));
  await assert.rejects(prepareCommunityCatalog(root, path.join(root, 'games', 'output')), /outside games/);
  const before = sha(path.join(root, 'registry.json'));
  const prepared = await prepareCommunityCatalog(root, path.join(root, 'empty'));
  assert.deepEqual(prepared.failures, []);
  assert.deepEqual(read(prepared.registryFile), { version: 1, games: [] });
  assert.equal(sha(path.join(root, 'registry.json')), before);
  const draft = game(root);
  delete draft.manifest.license;
  put(draft.dir, 'ga.json', draft.manifest);
  const failed = await prepareCommunityCatalog(root, path.join(root, 'missing-rights'), { publicationPaths: ['games/lamps'] });
  assert.equal(failed.registryFile, null);
  assert.match(failed.failures[0].reason, /license/);
  assert.deepEqual(read(path.join(root, 'missing-rights/result.json')), failed);
});

const image = process.env.GA_COMMUNITY_TEST_IMAGE;
test('real isolated basic automatically lists a bare community game, builds it, preserves existing evidence, and rejects unsafe assets',
  { skip: !image, timeout: 600000 }, async t => {
    const root = fixture(t), { dir, manifest } = game(root);
    const before = [sha(path.join(root, 'registry.json')), sha(path.join(root, 'gamehub/catalog.config.json'))];
    const prepared = await prepareCommunityCatalog(root, path.join(root, 'prepared'), { image, publicationPaths: ['games/lamps'] });
    assert.deepEqual(prepared.failures, [], JSON.stringify(prepared));
    assert.deepEqual(prepared.added, [{ id: 'lamps', path: 'games/lamps' }]);
    const effective = read(prepared.registryFile), entry = effective.games[0];
    assert.equal(entry.verification.level, 'basic');
    assert.deepEqual(entry.capabilities, []);
    assert.deepEqual([sha(path.join(root, 'registry.json')), sha(path.join(root, 'gamehub/catalog.config.json'))], before);
    const admission = registryAdmission(root, { registry: effective, evidenceRoot: prepared.evidenceRoot });
    assert.equal(admission.ok, true, admission.problems.join('\n'));
    const reportFile = path.join(prepared.evidenceRoot, 'lamps/qa/verification.json'), report = read(reportFile);
    assert.equal(report.scope, 'full'); assert.equal(report.level, 'basic');
    assert.equal(report.qualifications.capabilities.training, 'NOT_RUN');
    assert.equal(report.qualifications.review, 'PENDING');
    assert.ok(report.basicEvidence.files.length);
    const build = spawnSync(process.execPath, ['gamehub/build.mjs', path.join(root, 'built'), root], {
      cwd: repo, encoding: 'utf8', timeout: 60000, env: { ...process.env,
        GA_EFFECTIVE_REGISTRY_FILE: prepared.registryFile, GA_RELEASE_EVIDENCE_ROOT: prepared.evidenceRoot,
        GA_HUB_ORIGIN: 'https://hub.example.test', GA_GAME_DOMAIN: 'play.example.net', GA_HUB_SITE_URL: '', GA_AGX_ORIGIN: '' } });
    assert.equal(build.status, 0, build.stdout + build.stderr);
    const catalog = read(path.join(root, 'built/site/hub/catalog.json'));
    assert.equal(catalog.games[0].community, true);
    assert.equal(catalog.games[0].playable, true);
    assert.ok(existsSync(path.join(root, 'built/game-origins/lamps/game/index.html')));
    const candidate = communityCandidates(root).candidates[0];
    const original = readFileSync(reportFile);
    put(prepared.evidenceRoot, 'lamps/qa/verification.json', { ...report, runtimeDigest: 'changed' });
    assert.ok(candidateEvidenceProblems(root, candidate, prepared.evidenceRoot, 0).length);
    writeFileSync(reportFile, original);
    const shot = path.join(prepared.evidenceRoot, 'lamps', report.basicEvidence.files[0].path);
    const originalShot = readFileSync(shot); writeFileSync(shot, 'changed frame');
    assert.ok(candidateEvidenceProblems(root, candidate, prepared.evidenceRoot, 0).length);
    writeFileSync(shot, originalShot);
    const body = path.join(dir, manifest.entry), originalBody = readFileSync(body);
    writeFileSync(body, Buffer.concat([originalBody, Buffer.from('\n<!-- changed body -->')]));
    assert.ok(candidateEvidenceProblems(root, candidate, prepared.evidenceRoot, 0).length);
    writeFileSync(body, originalBody);
    put(root, 'registry.json', effective);
    const originalEvidenceHash = sha(reportFile);
    const bad = game(root, 'unsafe');
    put(bad.dir, 'game/assets/private.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8"/></svg>');
    put(bad.dir, 'game/assets/manifest.json', { assets: [
      { path: 'cover.png', kind: 'background', source: { kind: 'made', license: 'CC0-1.0' } },
      { path: 'private.svg', kind: 'icon', source: { kind: 'imported', license: 'owner-authorized', scope: 'private' } },
    ] });
    const rejected = await prepareCommunityCatalog(root, path.join(root, 'rejected'), { image, evidenceRoot: prepared.evidenceRoot });
    assert.equal(rejected.registryFile, null);
    assert.ok(rejected.failures.some(row => row.id === 'unsafe'));
    assert.equal(existsSync(path.join(root, 'rejected/effective-registry.json')), false);
    assert.equal(sha(reportFile), originalEvidenceHash);
    assert.deepEqual(read(path.join(root, 'registry.json')), effective);
    assert.ok(existsSync(path.join(rejected.evidenceRoot, 'lamps/qa/verification.json')));
    rmSync(bad.dir, { recursive: true });
    const preserved = await prepareCommunityCatalog(root, path.join(root, 'preserved'), { image, evidenceRoot: prepared.evidenceRoot });
    assert.deepEqual(preserved.failures, []);
    assert.deepEqual(read(preserved.registryFile), effective);
    assert.equal(sha(path.join(preserved.evidenceRoot, 'lamps/qa/verification.json')), originalEvidenceHash);
    t.diagnostic(`Real Docker ${image}: bare lamps -> basic full -> effective community listing -> playable Hub origin; private asset blocked. No owner approval or unmeasured capability awarded.`);
  });

test('community verification exercises the game origin policy on real module imports', { timeout: 90000 }, t => {
  const root = fixture(t), { dir, manifest } = game(root);
  const entry = path.join(dir, manifest.entry);
  const html = readFileSync(entry, 'utf8');
  const verify = (name, enabled) => {
    const evidence = path.join(root, name);
    const result = spawnSync(process.execPath, ['harness/cli/ga.mjs', 'verify', dir,
      '--profile', 'portfolio', '--level', 'basic', '--evidence-dir', evidence], {
      cwd: repo, encoding: 'utf8', env: { ...process.env, GA_COMMUNITY_GAME_HEADERS: enabled ? '1' : '0' },
    });
    assert.equal(result.signal, null, result.stderr);
    const report = read(path.join(evidence, 'qa/verification.json'));
    assert.equal(report.suites.packageSafety.status, 'PASS');
    assert.equal(report.suites.assets.status, 'PASS');
    return report.suites.player;
  };
  put(dir, 'game/boot.js', "import 'lamps';");
  put(dir, manifest.entry, html.replace('<script src="./main.js"></script>',
    '<script type="importmap">{"imports":{"lamps":"./main.js"}}</script><script type="module" src="./boot.js"></script>'));
  assert.equal(verify('preview', false).status, 'PASS');
  const rejected = verify('blocked', true);
  assert.equal(rejected.status, 'FAIL');
  assert.match(rejected.summary, /module specifier|module name|resolve.*lamps/i);
  put(dir, 'game/boot.js', "import './main.js';");
  put(dir, manifest.entry, html.replace('<script src="./main.js">', '<script type="module" src="./boot.js">'));
  assert.equal(verify('external', true).status, 'PASS');
});
