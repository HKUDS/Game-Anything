import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { basicQualityProblems } from '../lib/basic-quality.mjs';
import { registryAdmission } from '../lib/registry.mjs';
import { downgradeProblems } from '../lib/qualifications.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const cli = path.join(repo, 'harness/cli/ga.mjs');
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const put = (root, relative, value) => {
  mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
  writeFileSync(path.join(root, relative), typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value));
};
function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-basic-quality-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const game = path.join(root, 'games/lamps'), evidence = path.join(root, '.ga-tmp/release-evidence/lamps');
  const manifest = { id: 'lamps', title: 'Lamps', version: '1.0.0', genre: 'logic puzzle', domain: 'Logic', engine: 'plain',
    entry: 'game/index.html', cover: 'game/assets/cover.png', contributors: [{ name: 'Fixture contributor' }],
    license: { code: 'MIT', file: 'LICENSE' }, contentRating: 'everyone', original: true,
    platforms: ['desktop'], i18n: { locales: ['en'], default: 'en' }, claims: { training: true },
    play: { mode: 'finite', steps: [{ click: '#left', expect: 'One lamp' }, { click: '#right', expect: 'Both lamps' },
      { click: '#retry', expect: 'Dark' }] } };
  put(game, 'ga.json', manifest);
  put(game, manifest.entry, `<!doctype html><html lang="en"><meta charset="utf-8"><link rel="icon" href="data:,">
  <link rel="stylesheet" href="./style.css">
  <p>Light both lamps, then Retry</p><button id="left">Left lamp</button><button id="right">Right lamp</button>
  <button id="retry">Retry</button><h1>Dark</h1><script src="./main.js"></script></html>`);
  put(game, 'game/style.css', `body{background:linear-gradient(120deg,#172742,#c27d46);color:white;font:32px sans-serif;padding:30px}
  button{font:28px sans-serif;padding:24px;margin:20px}h1{padding:40px;background:#583d58}`);
  put(game, 'game/main.js', `let mask=0;document.onclick=event=>{
  if(event.target.id==='left')mask|=1;if(event.target.id==='right')mask|=2;if(event.target.id==='retry')mask=0;
  document.querySelector('h1').textContent=['Dark','One lamp','One lamp','Both lamps'][mask];};`);
  put(game, manifest.cover, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a92sAAAAASUVORK5CYII=', 'base64'));
  put(game, 'game/assets/manifest.json', { assets: [{ path: 'cover.png', kind: 'background', source: { kind: 'made', license: 'CC0-1.0' } }] });
  cpSync(path.join(repo, 'LICENSE'), path.join(game, 'LICENSE'));
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], { cwd: repo, encoding: 'utf8', timeout: 60000,
    env: { ...process.env, GA_BROWSER_ENGINE: 'chromium', GA_CHROMIUM_CHANNEL: '' } });
  return { root, game, evidence, manifest, run };
}

test('basic real verification, default publication and registry admission require no owner and award no unmeasured capability', { timeout: 120000 }, (t) => {
  const { root, game, evidence, run } = fixture(t);
  const result = run('verify', game, '--profile', 'portfolio', '--level', 'basic', '--evidence-dir', evidence, '--json');
  assert.equal(result.status, 0, result.stderr + result.stdout);
  const report = read(path.join(evidence, 'qa/verification.json'));
  assert.equal(report.level, 'basic');
  assert.deepEqual(Object.keys(report.suites), ['packageSafety', 'assets', 'player']);
  assert.equal(report.qualifications.safety, 'PASS');
  assert.equal(report.qualifications.playability, 'PASS');
  assert.equal(report.qualifications.review, 'PENDING');
  assert.equal(report.qualifications.capabilities.training, 'NOT_RUN');
  assert.match(report.notVerified, /not performed|not certified/);
  assert.equal(existsSync(path.join(evidence, 'qa/acceptance.json')), false);
  const problems = (value = report, options = {}) => basicQualityProblems(game, value, { evidenceRoot: evidence, ...options });
  assert.deepEqual(problems(), []);
  const registry = path.join(root, 'registry.json');
  const published = run('publish', game, '--registry', registry);
  assert.equal(published.status, 0, published.stderr + published.stdout);
  const listing = read(registry).games[0];
  assert.equal(listing.verification.level, 'basic');
  assert.deepEqual(listing.capabilities, []);
  const admitted = registryAdmission(root);
  assert.equal(admitted.ok, true, admitted.problems.join('\n'));
  assert.deepEqual(admitted.accepted[0].qualifications.capabilities, {});
  assert.equal(admitted.accepted[0].qualifications.review, 'PENDING');
  const stamp = spawnSync(process.execPath, [path.join(repo, '.github/verify-games.mjs'), 'stamp', game, 'basic',
    '--evidence-dir', evidence], { cwd: repo, encoding: 'utf8', timeout: 60000 });
  assert.equal(stamp.status, 0, stamp.stderr + stamp.stdout);
  assert.equal(registryAdmission(root).ok, true);
  const hub = spawnSync(process.execPath, [path.join(repo, 'gamehub/build.mjs'), path.join(root, 'built-hub'), root],
    { cwd: repo, encoding: 'utf8', timeout: 60000, env: { ...process.env, GA_RELEASE_EVIDENCE_ROOT: path.dirname(evidence),
      GA_HUB_ORIGIN: '', GA_GAME_DOMAIN: '', GA_HUB_SITE_URL: '', GA_AGX_ORIGIN: '' } });
  assert.equal(hub.status, 0, hub.stderr + hub.stdout);
  const catalog = read(path.join(root, 'built-hub/site/hub/catalog.json'));
  assert.equal(catalog.games[0].id, 'lamps');
  const reuse = read(path.join(root, 'built-hub/site/hub/reuse/index.json'));
  assert.ok(reuse.starters.some(row => row.id === 'lamps'));
  const current = read(path.join(evidence, 'qa/verification.json'));
  const frame = path.join(evidence, current.basicEvidence.files[0].path);
  const bytes = readFileSync(frame);
  rmSync(frame);
  assert.match(problems(current).join('\n'), /artifact missing or changed/);
  assert.equal(registryAdmission(root).ok, false);
  writeFileSync(frame, bytes);
  assert.deepEqual(problems(current), []);
  writeFileSync(frame, Buffer.concat([bytes, Buffer.from('tampered')]));
  assert.match(problems(current).join('\n'), /artifact missing or changed/);
  writeFileSync(frame, bytes);
  assert.equal(registryAdmission(root).ok, true);
  for (const transform of [
    copy => { copy.suites.player.status = 'FAIL'; },
    copy => { copy.qualifications.capabilities.training = 'PASS'; },
    copy => { copy.runtimeDigest = 'old'; },
    copy => { copy.level = 'auto'; },
    copy => { copy.scope = 'subset'; },
    copy => { copy.basicEvidence.files = []; },
    copy => { copy.basicEvidence.files.pop(); },
  ]) {
    const changed = structuredClone(report); transform(changed);
    assert.notDeepEqual(problems(changed), []);
  }
  assert.notDeepEqual(problems(report, { since: Date.now() + 1000 }), []);
  put(game, 'game/index.html', readFileSync(path.join(game, 'game/index.html'), 'utf8') + '\n<!-- changed build -->');
  assert.notDeepEqual(problems(), []);
});

test('basic local flow allows only recognized process evidence while public publication stays body-only', { timeout: 120000 }, (t) => {
  const { root, game, run } = fixture(t);
  put(game, 'production/flow.json', { version: 9, creationMode: 'guided', request: 'Fixture', lang: 'en' });
  put(game, 'design/kickoff.json', { chosen: { primaryDevice: 'desktop' } });
  const verify = () => run('verify', game, '--profile', 'portfolio', '--level', 'basic', '--json');
  const healthy = verify();
  assert.equal(healthy.status, 0, healthy.stderr + healthy.stdout);
  assert.deepEqual(basicQualityProblems(game), []);
  put(game, 'private-notes.txt', 'Not a recognized game-body or flow record.');
  const privateFile = verify();
  assert.equal(privateFile.status, 1, privateFile.stderr + privateFile.stdout);
  assert.match(privateFile.stdout, /private-notes\.txt/);
  rmSync(path.join(game, 'private-notes.txt'));
  const published = run('publish', game, '--registry', path.join(root, 'registry.json'));
  assert.equal(published.status, 1);
  assert.match(published.stdout, /process path/);
});

test('existing auto and reviewed listings cannot silently become basic or lose capability targets', () => {
  for (const level of ['auto', 'reviewed']) {
    const previous = { verification: { level, targets: ['training'] }, capabilities: ['routing'] };
    const next = { verification: { level: 'basic' }, capabilities: [] };
    const problems = downgradeProblems(previous, next);
    assert.ok(problems.some(problem => problem.includes('downgrade')));
    assert.ok(problems.some(problem => problem.includes('training')));
    assert.ok(problems.some(problem => problem.includes('routing')));
  }
});

test('player observes a newly painted panel and rejects text that remains transparent', { timeout: 60000 }, t => {
  const { game, evidence, manifest, run } = fixture(t);
  const original = readFileSync(path.join(game, manifest.entry), 'utf8')
    .replace('<script src="./main.js"></script>', '<script>' + readFileSync(path.join(game, 'game/main.js'), 'utf8') + '</script>');
  const control = original.replace('<h1>Dark</h1>', '<section><h1>Dark</h1></section>')
    .replace("document.querySelector('h1').textContent", `
      const panel = document.querySelector('section');
      panel.animate([{opacity:0},{opacity:1}],{duration:250,delay:250,fill:'both'});
      document.querySelector('h1').textContent`);
  const verify = html => {
    put(game, manifest.entry, html);
    const result = run('verify', game, '--profile', 'portfolio', '--level', 'basic',
      '--only', 'player', '--evidence-dir', evidence, '--json');
    return JSON.parse(result.stdout).suites.player;
  };
  const pass = verify(control);
  assert.equal(pass.status, 'PASS', pass.summary);
  assert.deepEqual(pass.details.profiles[0].runs.map(r => r.length), [3, 3]);
  // The status can be a separate live region away from the animated panel.
  const sibling = control.replace('<section><h1>Dark</h1></section>',
    '<h1 style="position:absolute;top:200vh">Dark</h1><section>Off</section>')
    .replace('panel.animate', "panel.textContent = 'Lit: ' + mask; panel.animate");
  const separate = verify(sibling);
  assert.equal(separate.status, 'PASS', separate.summary);
  const invisible = verify(control.replace('{opacity:1}', '{opacity:0}'));
  assert.equal(invisible.status, 'FAIL');
  assert.match(invisible.summary, /play\.steps\[0\].*One lamp/);
});

test('detached basic admission keeps successful episodes and reports a missing menu before policy work', { timeout: 180000 }, t => {
  const { root, run } = fixture(t);
  const game = path.join(root, 'sample');
  const init = run('init', game, '--id', 'sample', '--title', 'Sample');
  assert.equal(init.status, 0, init.stderr);
  const manifest = read(path.join(game, 'ga.json'));
  manifest.license = { code: 'MIT', file: 'LICENSE' };
  cpSync(path.join(repo, 'LICENSE'), path.join(game, 'LICENSE'));
  const verify = label => {
    put(game, 'ga.json', manifest);
    const evidence = path.join(root, label);
    const result = run('verify', game, '--profile', 'portfolio', '--level', 'basic', '--evidence-dir', evidence, '--json');
    assert.ifError(result.error);
    const report = read(path.join(evidence, 'qa/verification.json'));
    return { result, report, problems: basicQualityProblems(game, report, { evidenceRoot: evidence }) };
  };
  const healthy = verify('healthy');
  assert.equal(healthy.result.status, 0, healthy.result.stderr);
  assert.equal(healthy.report.suites.coreLoop.status, 'PASS');
  assert.ok(healthy.report.shots.length);
  assert.deepEqual(healthy.problems, []);
  manifest.controlWitness = { ready: '#missing-menu', playing: '#missing-play', paused: '#missing-pause',
    start: ['start'], pause: ['pause'], resume: ['resume'], reset: ['reset'] };
  const broken = verify('broken');
  assert.notEqual(broken.result.status, 0);
  assert.equal(broken.report.suites.controls.status, 'FAIL');
  assert.match(broken.report.suites.controls.summary, /Expected one visible control state/);
  assert.equal(broken.report.suites.restart.status, 'PASS');
  assert.equal(broken.report.suites.coreLoop.details.blockedBy, 'controls');
  assert.equal(broken.report.suites.coreLoop.status, 'NOT_RUN');
  assert.match(broken.result.stderr, /Resolve controls first/);
  assert.doesNotMatch(broken.result.stderr, /coreLoop started|Replay the reported policy seed/);
  assert.equal(broken.report.shots, undefined);
  assert.ok(broken.problems.some(problem => problem.includes('controls did not pass')));
});

test('basic publish enforces hosted script loading with and without cached local evidence', { timeout: 90000 }, t => {
  const { root, game, evidence, run } = fixture(t);
  const registry = path.join(root, 'registry.json');
  const entry = path.join(game, 'game/index.html');
  put(game, 'game/index.html', readFileSync(entry, 'utf8').replace('<script src="./main.js"></script>',
    '<script type="importmap">{"imports":{"lamps":"./main.js"}}</script><script type="module" src="./boot.js"></script>'));
  put(game, 'game/boot.js', "import 'lamps';");
  const local = run('verify', game, '--profile', 'portfolio', '--level', 'basic', '--evidence-dir', evidence);
  assert.equal(local.status, 0, local.stderr + local.stdout);
  const report = path.join(evidence, 'qa/verification.json');
  const original = readFileSync(report);
  for (const directory of [path.dirname(evidence), path.join(root, 'fresh')]) {
    const rejected = run('publish', game, '--registry', registry, '--evidence-root', directory);
    assert.equal(rejected.status, 1, rejected.stderr + rejected.stdout);
    assert.match(rejected.stderr + rejected.stdout, /module specifier|module name|resolve.*lamps/i);
    assert.equal(existsSync(registry), false);
    assert.deepEqual(readFileSync(report), original);
  }
});
