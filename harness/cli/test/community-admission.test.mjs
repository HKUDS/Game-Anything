import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { communitySummary, copyEvidence, evidenceFiles, submissionHistory, submissionPublicationProblems,
  submissionRemovalProblems, submissionVerification, withdrawnSubmission } from '../../../.github/verify-games.mjs';
import { isPackageBodyPath } from '../lib/package-layout.mjs';
import { playableIdentity } from '../lib/blind.mjs';
import { packageInventory, portfolioGateProblems, verificationPlan } from '../lib/registry.mjs';
import { basicSuites } from '../lib/qualifications.mjs';
import { basicQualityProblems } from '../lib/basic-quality.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const put = (root, file, value) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value));
};
const scratch = (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-community-admission-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
};
const manifest = {
  id: 'lamps', title: 'Lamps', version: '1.0.0', genre: 'puzzle', entry: 'game/index.html',
  domain: 'Logic', engine: 'plain', cover: 'game/assets/cover.png',
  contributors: [{ name: 'Fixture contributor' }], contentRating: 'everyone', original: true,
  platforms: ['desktop'], license: { code: 'MIT', file: 'LICENSE' },
  play: { mode: 'open', steps: [{ click: '#left', expect: 'One lamp' }, { click: '#right', expect: 'Both lamps' }] },
};
const cover = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a92sAAAAASUVORK5CYII=', 'base64');
const coverAsset = { path: 'cover.png', kind: 'background', source: { kind: 'made', license: 'CC0-1.0' } };
const html = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="./style.css"><p>Light both lamps</p><button id="left">Left lamp</button><button id="right">Right lamp</button><h1>Dark</h1>
<script src="./main.js"></script>`;
const style = `
body{background:linear-gradient(120deg,#172742,#c27d46);color:white;font:32px sans-serif;padding:30px}
button{font:28px sans-serif;padding:24px;margin:20px}h1{padding:40px;background:#583d58}
`;
const script = `let mask=0; document.onclick=event=>{
 if(event.target.id==='left')mask|=1;if(event.target.id==='right')mask|=2;
 document.querySelector('h1').textContent=['Dark','One lamp','One lamp','Both lamps'][mask];
};`;

test('unlisted community submissions select full basic quality; prior listings retain their level', () => {
  assert.deepEqual(submissionVerification(null, undefined, { basePackageExists: false }),
    { admission: false, level: 'basic', reportFile: 'qa/verification.json' });
  assert.equal(submissionVerification(null, undefined, { basePackageExists: true }).level, 'basic');
  const listed = { verification: { level: 'reviewed' }, capabilities: ['routing'] };
  for (const [entry, previous] of [[listed, undefined], [null, listed], [undefined, undefined], [null, undefined]]) {
    const plan = submissionVerification(entry, previous, entry === null && previous ? { basePackageExists: false } : undefined);
    assert.equal(plan.admission, false);
    assert.equal(plan.reportFile, 'qa/verification.json');
    if (previous || entry) assert.equal(plan.level, 'reviewed');
  }
  assert.deepEqual(basicSuites(manifest), ['packageSafety', 'assets', 'player']);
  const api = { ...manifest, play: undefined, pipeline: 2, inputWitness: { version: 2 } };
  assert.deepEqual(basicSuites(api), ['packageSafety', 'assets', 'launch', 'render', 'input', 'controls', 'restart', 'coreLoop']);
});

test('base/current firstParty IDs stay protected while an old unlisted draft still uses basic', (t) => {
  const checkout = scratch(t);
  const git = (args) => {
    const result = spawnSync('git', ['-c', 'user.name=Admission test', '-c', 'user.email=admission@example.invalid', ...args],
      { cwd: checkout, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  git(['init', '--quiet']);
  put(checkout, 'games/existing/ga.json', { id: 'existing' });
  put(checkout, 'games/first-party/ga.json', { id: 'first-party' });
  put(checkout, 'gamehub/catalog.config.json', { firstParty: ['formerly-published', 'first-party'] });
  git(['add', 'games/existing/ga.json', 'games/first-party/ga.json', 'gamehub/catalog.config.json']);
  git(['commit', '--quiet', '-m', 'trusted base fixture']);
  const base = git(['rev-parse', 'HEAD']);
  // Removing an old published ID or adding a new one cannot change its full gate.
  put(checkout, 'gamehub/catalog.config.json', { firstParty: ['new-first-party'] });
  for (const [directory, id, reason] of [
    ['renamed', 'formerly-published', 'previousFirstParty'],
    ['first-party', 'renamed-id', 'previousFirstParty'],
    ['brand-new', 'new-first-party', 'currentFirstParty'],
    ['new-first-party', 'renamed-id', 'currentFirstParty'],
  ]) {
    const history = submissionHistory(base, checkout, `games/${directory}`, id);
    assert.equal(history[reason], true);
    assert.deepEqual(submissionVerification(null, undefined, history),
      { admission: false, level: 'auto', reportFile: 'qa/verification.json' });
  }
  const fresh = submissionHistory(base, checkout, 'games/new-draft', 'new-draft');
  assert.deepEqual(fresh, { basePackageExists: false, currentFirstParty: false, previousFirstParty: false });
  assert.equal(submissionVerification(null, undefined, fresh).level, 'basic');
  const oldDraft = submissionHistory(base, checkout, 'games/existing', 'existing');
  assert.equal(oldDraft.basePackageExists, true);
  assert.equal(submissionVerification(null, undefined, oldDraft).level, 'basic');
  assert.throws(() => submissionHistory('0'.repeat(40), checkout, 'games/new-draft', 'new-draft'), /trusted base commit/);
});

test('PR public metadata checks the real cover and licence without inventing contributor or rights fields', t => {
  const game = scratch(t);
  put(game, 'ga.json', manifest);
  put(game, manifest.entry, html);
  put(game, manifest.cover, cover);
  cpSync(path.join(repo, 'LICENSE'), path.join(game, 'LICENSE'));
  const problems = m => submissionPublicationProblems(m, packageInventory(game), 'games/lamps');
  assert.deepEqual(problems(manifest), []);
  for (const field of ['contributors', 'license', 'cover']) {
    const missing = { ...manifest }; delete missing[field];
    assert.match(problems(missing).join('; '), new RegExp(field));
  }
  rmSync(path.join(game, manifest.cover));
  assert.match(problems(manifest).join('; '), /Missing public cover file/);
  put(game, manifest.cover, cover);
  put(game, 'LICENSE', '');
  assert.match(problems(manifest).join('; '), /licence file is empty/);
  assert.match(problems({ ...manifest, material: true }).join('; '), /materials/);
});

test('PR removal refuses an accidental basic fallback unless the retained package is explicitly withdrawn', t => {
  const root = scratch(t);
  put(root, 'gamehub/catalog.config.json', { firstParty: [] });
  put(root, 'games/lamps/ga.json', manifest);
  const before = { games: [{ id: 'lamps', source: { kind: 'in-repo', path: 'games/lamps' }, verification: { level: 'reviewed' } }] };
  const after = { games: [] };
  assert.match(submissionRemovalProblems(before, after, root).join('; '), /withdrawn|automatically republish/);
  put(root, 'gamehub/catalog.config.json', { firstParty: [], withdrawn: ['lamps'] });
  assert.deepEqual(submissionRemovalProblems(before, after, root), []);
  assert.match(submissionRemovalProblems(before, before, root).join('; '), /withdrawn games must be removed/);
  put(root, 'gamehub/catalog.config.json', { firstParty: [] });
  rmSync(path.join(root, 'games/lamps'), { recursive: true });
  assert.deepEqual(submissionRemovalProblems(before, after, root), []);
});

test('explicit withdrawal skips publication verification without awarding a passing qualification', () => {
  const after = { games: [] }, config = { firstParty: [], withdrawn: ['lamps'] };
  assert.equal(withdrawnSubmission(null, manifest, 'games/lamps', after, config), true);
  assert.equal(withdrawnSubmission(null, manifest, 'games/lamps', after, { firstParty: [] }), false);
  assert.equal(withdrawnSubmission({}, manifest, 'games/lamps', after, config), false);
  assert.equal(withdrawnSubmission(null, manifest, 'games/lamps', { games: [{ id: 'lamps' }] }, config), false);
  assert.equal(withdrawnSubmission(null, manifest, 'games/lamps', after, { ...config, firstParty: ['lamps'] }), false);
  assert.equal(withdrawnSubmission(null, { ...manifest, id: 'renamed' }, 'games/lamps', after,
    { firstParty: ['lamps'], withdrawn: ['renamed'] }), false);
  const summary = communitySummary({ status: 'PASS', packages: 1, games: [{ id: 'lamps', withdrawn: true,
    status: 'NOT_APPLICABLE', qualifications: { safety: 'NOT_RUN', playability: 'NOT_RUN', review: 'NOT_RUN', capabilities: {} } }] });
  assert.match(summary, /Explicitly withdrawn; no publication qualification/);
  assert.match(summary, /Package \/ 包安全 \| Incomplete/);
});

test('basic summary discloses unmeasured human review and capabilities', () => {
  const summary = communitySummary({ status: 'PASS', packages: 1,
    games: [{ id: manifest.id, status: 'PASS', level: 'basic', qualifications: {
      safety: 'PASS', playability: 'PASS', review: 'PENDING', capabilities: { training: 'NOT_RUN' },
    } }] });
  assert.match(summary, /Basic quality checks safety and playability/);
  assert.match(summary, /training \| Incomplete/);
  assert.match(summary, /Human review \/ 人工评审 \| Awaiting review/);
});

test('artifact copying retains only fresh reports and never promotes subsets to full verification', (t) => {
  const root = scratch(t);
  const evidence = path.join(root, 'evidence');
  const output = path.join(root, 'artifact');
  put(evidence, 'qa/verification.json', { status: 'old-full-report' });
  const submitted = new Map(evidenceFiles(evidence).map(([relative, file]) =>
    [relative, lstatSync(file, { bigint: true }).ctimeNs]));
  put(evidence, 'qa/subsets/packageSafety-assets-player-portfolio/verification.json', { status: 'raw-subset' });
  put(evidence, 'qa/subsets/packageSafety-assets-player-portfolio/shots/player-desktop-opening.png', 'fresh-frame');
  copyEvidence(evidence, output, submitted);
  assert.equal(existsSync(path.join(output, 'qa/verification.json')), false);
  assert.equal(existsSync(path.join(output, 'qa/subsets/packageSafety-assets-player-portfolio/verification.json')), false);
  assert.equal(existsSync(path.join(output, 'qa/subsets/packageSafety-assets-player-portfolio/shots/player-desktop-opening.png')), true);
  put(evidence, 'qa/verification.json', { scope: 'full', level: 'basic', status: 'PASS' });
  copyEvidence(evidence, output, submitted);
  assert.equal(JSON.parse(readFileSync(path.join(output, 'qa/verification.json'))).level, 'basic');
});

test('real full basic stamp accepts a playable game without an environment and rejects unsafe or broken submissions', { timeout: 90_000 }, async (t) => {
  const root = scratch(t);
  const stamp = (name, m = manifest, source = html, setup = () => {}) => {
    const game = path.join(root, name);
    const evidence = path.join(root, name + '-evidence');
    put(game, 'ga.json', { ...m, id: name });
    put(game, 'game/index.html', source);
    put(game, 'game/style.css', style);
    put(game, 'game/main.js', script);
    put(game, manifest.cover, cover);
    put(game, 'game/assets/manifest.json', { assets: [coverAsset] });
    cpSync(path.join(repo, 'LICENSE'), path.join(game, 'LICENSE'));
    setup(game, evidence);
    const result = spawnSync(process.execPath, ['.github/verify-games.mjs', 'stamp', game, 'basic',
      '--evidence-dir', evidence], { cwd: repo, encoding: 'utf8', timeout: 30_000,
      env: { ...process.env, GA_BROWSER_ENGINE: 'chromium', GA_CHROMIUM_CHANNEL: '' } });
    const report = existsSync(path.join(evidence, 'qa/verification.json'))
      ? JSON.parse(readFileSync(path.join(evidence, 'qa/verification.json'))) : undefined;
    return { result, report, evidence };
  };
  await t.test('no env and no review records are needed for safety and real repeated player input', () => {
    const { result, report, evidence } = stamp('working');
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(report.status, 'PASS');
    assert.equal(report.scope, 'full');
    assert.equal(report.level, 'basic');
    assert.equal(report.qualifications.safety, 'PASS');
    assert.equal(report.qualifications.playability, 'PASS');
    assert.equal(report.qualifications.capabilities.environment, 'NOT_APPLICABLE');
    assert.equal(report.qualifications.capabilities.training, 'NOT_APPLICABLE');
    assert.equal(report.qualifications.review, 'PENDING');
    assert.equal(existsSync(path.join(evidence, 'qa/admission.json')), false);
    assert.equal(report.suites.env, undefined);
  });
  await t.test('the PR stamp rejects a boot module that needs a blocked inline import map', () => {
    const source = html.replace('<script src="./main.js"></script>',
      '<script type="importmap">{"imports":{"app":"./main.js"}}</script><script type="module" src="./boot.js"></script>');
    const { result, report } = stamp('blocked-map', manifest, source, dir => put(dir, 'game/boot.js', "import 'app';"));
    assert.notEqual(result.status, 0);
    assert.equal(report.suites.player.status, 'FAIL');
    assert.match(report.suites.player.summary, /module specifier|module name|resolve.*app/i);
  });
  await t.test('bad entry cannot pass', () => {
    const { result } = stamp('bad-entry', { ...manifest, entry: 'game/missing.html' });
    assert.notEqual(result.status, 0, result.stdout + result.stderr);
  });
  for (const field of ['contributors', 'license', 'cover']) await t.test(`missing public ${field} fails before browser verification`, () => {
    const missing = { ...manifest }; delete missing[field];
    const { result, report } = stamp('missing-' + field, missing);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Public submission metadata/);
    assert.match(result.stderr, new RegExp(field));
    assert.equal(report, undefined);
  });
  await t.test('a declared cover must be a real package file', () => {
    const { result } = stamp('missing-cover-file', manifest, html, game => rmSync(path.join(game, manifest.cover)));
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Missing public cover file/);
  });
  await t.test('a private owner-authorized asset cannot be distributed', () => {
    const { result, report } = stamp('private-asset', manifest, html, (game) => {
      put(game, 'game/assets/icon.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="red"/></svg>');
      put(game, 'game/assets/manifest.json', { assets: [coverAsset, { path: 'icon.svg', kind: 'ui',
        source: { kind: 'owner-authorized', license: 'CC0-1.0', scope: 'private',
          rightsHolder: 'Fixture owner', authorizationEvidence: 'Private fixture use only' } }] });
    });
    assert.notEqual(result.status, 0, result.stdout + result.stderr);
    assert.equal(report.qualifications.safety, 'FAIL');
    assert.match(report.suites.assets.summary, /private owner-authorized assets cannot be distributed/);
  });
  await t.test('an input whose expected result already exists is rejected', () => {
    const { result, report } = stamp('failed-first-move', { ...manifest,
      play: { ...manifest.play, steps: [{ click: '#left', expect: 'Dark' }, manifest.play.steps[1]] } });
    assert.notEqual(result.status, 0, result.stdout + result.stderr);
    assert.equal(report.qualifications.playability, 'FAIL');
    assert.match(report.suites.player.summary, /already visible before input/);
  });
});

test('the same real harness build passes basic while missing training still fails the existing auto gate', { timeout: 90_000 }, (t) => {
  const root = scratch(t);
  const generated = path.join(root, 'generated');
  const game = path.join(root, 'game');
  const evidence = path.join(root, 'evidence');
  const init = spawnSync(process.execPath, ['harness/cli/ga.mjs', 'init', generated, '--id', 'harvest', '--title', 'Harvest'],
    { cwd: repo, encoding: 'utf8', timeout: 20_000 });
  assert.equal(init.status, 0, init.stdout + init.stderr);
  const manifest = JSON.parse(readFileSync(path.join(generated, 'ga.json')));
  manifest.platforms = ['desktop'];
  manifest.claims = { harness: true, training: true, knowledge: false };
  manifest.license = { code: 'MIT', file: 'LICENSE' };
  Object.assign(manifest, { domain: 'Harvest', contributors: [{ name: 'Fixture contributor' }],
    contentRating: 'everyone', original: true, cover: 'game/assets/cover.png' });
  // This is a playable work in progress: the training capability is declared but not supplied.
  delete manifest.env;
  const copyBody = (folder, prefix = '') => {
    for (const item of readdirSync(folder, { withFileTypes: true })) {
      const relative = prefix + item.name;
      if (item.isDirectory()) copyBody(path.join(folder, item.name), relative + '/');
      else if (isPackageBodyPath(relative, manifest)) {
        mkdirSync(path.dirname(path.join(game, relative)), { recursive: true });
        cpSync(path.join(folder, item.name), path.join(game, relative));
      }
    }
  };
  copyBody(generated);
  put(game, 'ga.json', manifest);
  put(game, manifest.cover, cover);
  const ledgerFile = path.join(game, 'game/assets/manifest.json');
  const ledger = existsSync(ledgerFile) ? JSON.parse(readFileSync(ledgerFile)) : { assets: [] };
  put(game, 'game/assets/manifest.json', { ...ledger, assets: [...ledger.assets.filter(row => row.path !== 'cover.png'), coverAsset] });
  cpSync(path.join(repo, 'LICENSE'), path.join(game, 'LICENSE'));
  const build = playableIdentity(game, manifest).digest;
  const run = (args) => spawnSync(process.execPath, args, { cwd: repo, encoding: 'utf8', timeout: 60_000,
    env: { ...process.env, GA_BROWSER_ENGINE: 'chromium', GA_CHROMIUM_CHANNEL: '' } });
  const stamp = run(['.github/verify-games.mjs', 'stamp', game, 'basic', '--evidence-dir', evidence]);
  assert.equal(stamp.status, 0, stamp.stdout + stamp.stderr);
  const admitted = JSON.parse(readFileSync(path.join(evidence, 'qa/verification.json')));
  assert.equal(admitted.status, 'PASS');
  assert.equal(admitted.buildDigest, build);
  assert.ok(basicSuites(manifest).every(name => admitted.suites[name].status === 'PASS'));
  assert.equal(admitted.suites.coreLoop.details.episodes, 58);
  assert.equal(admitted.suites.coreLoop.details.ended, 58);
  assert.equal(admitted.qualifications.capabilities.training, 'NOT_RUN');
  assert.equal(admitted.level, 'basic');
  assert.equal(admitted.scope, 'full');
  assert.equal(admitted.suites.env, undefined);
  assert.deepEqual(basicQualityProblems(game, admitted, { evidenceRoot: evidence }), []);
  const environment = run(['harness/cli/ga.mjs', 'verify', game, '--only', 'env', '--profile', 'portfolio',
    '--level', 'auto', '--evidence-dir', evidence, '--json']);
  assert.equal(environment.status, 1, environment.stdout + environment.stderr);
  const measured = JSON.parse(environment.stdout);
  assert.equal(measured.buildDigest, build);
  assert.equal(measured.suites.env.status, 'FAIL');
  assert.match(measured.suites.env.summary, /Incomplete env version, observation space, action space, capabilities or observe hook/);
  // Feed actual measured suites into the unchanged formal gate; this is not a fabricated full report.
  const oldGate = portfolioGateProblems(manifest, verificationPlan(manifest, { portfolio: true }),
    { ...admitted.suites, ...measured.suites }, undefined, 'auto', game);
  assert.ok(oldGate.includes('verification: env did not pass'), oldGate.join('\n'));
  assert.equal(playableIdentity(game, manifest).digest, build);
  t.diagnostic(`Same build ${build}: basic PASS; measured env FAIL; unchanged auto portfolio gate rejects env. Full unrelated quality suites were not rerun.`);
});
