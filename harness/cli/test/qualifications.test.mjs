import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { downgradeProblems, qualifications, verdict } from '../lib/qualifications.mjs';
import { reviewEvidence, verificationProblems, verificationPlan } from '../lib/registry.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const player = {
  id: 'switches', genre: 'puzzle', title: 'Switches', version: '1.0.0', entry: 'game/index.html',
  license: { code: 'MIT', file: 'LICENSE' }, platforms: ['desktop', 'phone'],
  play: { mode: 'open', steps: [{ click: '#left', expect: 'One light' }, { click: '#right', expect: 'Both lights' }] },
};
const ui = `<!doctype html><style>body{background:linear-gradient(120deg,navy,orange);font:36px sans-serif;color:white}
button{font:32px sans-serif;padding:20px}</style><p>Light both lamps</p>
<button id="left">Left</button><button id="right">Right</button><h1>Dark</h1>
<script>let mask=0;document.onclick=e=>{
 mask^=e.target.id==='left'?1:2;
 document.querySelector('h1').textContent=['Dark','One light','One light','Both lights'][mask]
}</script>`;

function fixture(t, manifest = player, html = ui) {
  const root = mkdtempSync(path.join(tmpdir(), 'qualifications-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'game-package');
  const evidence = path.join(root, 'evidence');
  mkdirSync(path.join(dir, 'game'), { recursive: true });
  writeFileSync(path.join(dir, 'ga.json'), JSON.stringify(manifest));
  writeFileSync(path.join(dir, manifest.entry), html);
  cpSync(path.join(repo, 'LICENSE'), path.join(dir, 'LICENSE'));
  return (expected = 0, local = false) => {
    const args = local ? ['harness/cli/ga.mjs', 'verify', dir] : ['.github/verify-games.mjs', 'stamp', dir, 'auto'];
    const result = spawnSync(process.execPath, [...args, '--evidence-dir', evidence],
      { cwd: repo, encoding: 'utf8', timeout: 90000 });
    assert.equal(result.status, expected, result.stderr + result.stdout);
    const report = JSON.parse(readFileSync(path.join(evidence, 'qa/verification.json')));
    console.log(manifest.id, report.profile, report.status, report.qualifications, report.suites.player?.summary);
    return report;
  };
}

test('pure open game passes local and isolated stamp with no API, audio, goal, agent or materials', t => {
  const run = fixture(t);
  const local = run(0, true);
  const report = run();
  assert.deepEqual(local.qualifications, report.qualifications);
  assert.equal(report.qualifications.playability, 'PASS');
  assert.equal(report.qualifications.safety, 'PASS');
  assert.equal(report.qualifications.review, 'PENDING');
  assert.ok(Object.values(report.qualifications.capabilities).every(status => status === 'NOT_APPLICABLE'));
  const entry = { id: player.id, version: player.version, digest: report.digest, capabilities: [], verification: { level: 'auto' } };
  const check = () => verificationProblems(entry, report, report.buildDigest, verificationPlan(player, { portfolio: true }), player);
  assert.deepEqual(check(), []);
  entry.verification.targets = ['training'];
  report.qualifications.capabilities.training = 'PASS';
  assert.match(check().join(), /required capability/);
  entry.verification.targets = [];
  report.suites.player.details.profiles.pop();
  assert.match(check().join(), /input observations/);
});

test('visible player results do not certify agent, training, or human review', t => {
  const m = { ...player, id: 'granary', platforms: ['desktop'], claims: { agents: true, determinism: true },
    play: { mode: 'open', steps: [
      { click: '[data-ga-action=plant]', expect: 'Day 1/20 · grain 8 · field 1 · playing' },
      { click: '[data-ga-action=harvest]', expect: 'Day 2/20 · grain 13 · field 0 · playing' },
    ] } };
  const report = fixture(t, m, readFileSync(new URL('fixtures/toy/game/index.html', import.meta.url)))();
  assert.equal(report.qualifications.capabilities.agents, 'PASS');
  assert.equal(report.qualifications.capabilities.determinism, 'PASS');
  assert.ok(report.suites.determinism.details.steps > 0);
  assert.equal(report.qualifications.capabilities.training, 'NOT_APPLICABLE');
});

test('blank frames, missing play evidence and startup faults have different verdicts', t => {
  assert.equal(fixture(t, player, '<body></body>')(1).qualifications.playability, 'FAIL');
  assert.equal(fixture(t, { ...player, play: undefined })(1).qualifications.playability, 'PENDING');
  assert.equal(verdict({ player: { status: 'NOT_RUN', details: { reason: 'launch_failed' } } }, ['player']), 'ENVIRONMENT_ERROR');
  assert.equal(qualifications(player, { suites: {} }).playability, 'NOT_RUN');
});

test('previous release targets cannot be removed by an auto listing', () => {
  const from = { verification: { level: 'reviewed', targets: ['teaching'] }, capabilities: ['navigation'] };
  const to = { verification: { level: 'auto' }, capabilities: [] };
  assert.equal(downgradeProblems(from, to).length, 6);
});

test('finite native play reaches an ending, retries and publishes without advertising reuse', async t => {
  const { registryAdmission } = await import('../lib/registry.mjs');
  const { playableIdentity } = await import('../lib/blind.mjs');
  const root = mkdtempSync(path.join(tmpdir(), 'ga-native-release-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'games/switches');
  const evidence = path.join(root, '.ga-tmp/release-evidence/switches');
  const m = { ...player, domain: 'Logic', engine: 'plain', contributors: [{ name: 'Fixture' }],
    original: true, contentRating: 'everyone', cover: 'game/assets/cover.png',
    catalogue: { setting: 'indoor-court', era: 'contemporary', coreVerb: 'return', layout: 'broadcast', paletteFamily: 'warm-earth' },
    i18n: { locales: ['en', 'zh-CN'], default: 'en' }, platforms: ['desktop'],
    play: { mode: 'finite', steps: [...player.play.steps, { click: '#retry', expect: 'Dark' }] } };
  const save = (file, data) => {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data));
  };
  save(path.join(dir, 'ga.json'), m);
  save(path.join(dir, m.entry), ui.replace('mask^=', "if(e.target.id==='retry')mask=0;else mask^=")
    .replace('<h1>', '<button id="retry">Retry</button><h1>'));
  save(path.join(dir, m.cover), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a92sAAAAASUVORK5CYII=', 'base64'));
  save(path.join(dir, 'game/assets/manifest.json'), { assets: [
    { path: 'cover.png', kind: 'background', source: { kind: 'made', license: 'CC0-1.0' } },
  ] });
  cpSync(path.join(repo, 'LICENSE'), path.join(dir, 'LICENSE'));
  const publish = () => spawnSync(process.execPath, ['harness/cli/ga.mjs', 'publish', dir,
    '--registry', path.join(root, 'registry.json'), '--level', 'auto'], { cwd: repo, encoding: 'utf8', timeout: 90000 });
  assert.match(publish().stdout, /missing play-first/);
  // Synthetic decision only for this isolated registry test.
  save(path.join(evidence, 'qa/acceptance.json'), { version: 1, buildDigest: playableIdentity(dir, m).digest,
    grades: { stability: 'B', playability: 'B', interactionFeedback: 'B', visuals: 'B' },
    visualReview: { reviewer: 'test reviewer', verdict: 'pass' }, ownerAcceptance: { owner: 'test owner', verdict: 'pass' } });
  assert.equal(reviewEvidence({ root: dir, evidenceRoot: evidence }, playableIdentity(dir, m).digest).status, 'PENDING');
  const published = publish();
  assert.equal(published.status, 0, published.stderr + published.stdout);
  const checked = registryAdmission(root);
  assert.ok(checked.ok, checked.problems.join());
  assert.deepEqual(checked.accepted[0].entry.capabilities, []);
  assert.deepEqual(checked.accepted[0].qualifications.capabilities, {});
  assert.equal(checked.accepted[0].qualifications.review, 'PENDING');
  save(path.join(dir, m.entry), ui);
  assert.match(registryAdmission(root).problems.join(), /digest mismatch/);
});

test('training, sound, teaching and advanced API evidence are selected independently', () => {
  const names = claims => verificationPlan({ ...player, claims }, { portfolio: true }).names;
  const extra = claims => names(claims).filter(name => !names({}).includes(name));
  assert.deepEqual(extra({ knowledge: true }), ['groundTruth', 'spec']);
  assert.deepEqual(extra({ training: true }), ['env', 'coverage', 'mastery']);
  assert.deepEqual(extra({ agents: true }), ['agent']);
  assert.deepEqual(extra({ environment: true }), ['env']);
  assert.deepEqual(extra({ determinism: true }), ['determinism']);
  assert.deepEqual(extra({ audio: true }), ['audio']);
  assert.ok(extra({ harness: true }).includes('coreLoop'));
  assert.ok(!extra({ harness: true }).includes('env'));
  const legacy = verificationPlan({ ...player, play: undefined, inputWitness: { version: 2 } }, { portfolio: true });
  assert.ok(legacy.names.includes('input'));
  assert.ok(!legacy.names.includes('env'));
  assert.ok(!legacy.names.includes('audio'));
});
