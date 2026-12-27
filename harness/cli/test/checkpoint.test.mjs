import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, truncate, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { openCheckpoint, recordCheckpoint } from '../lib/checkpoint.mjs';
import { newProject, QUICK_CHECK } from '../lib/flow.mjs';
import { playableIdentity } from '../lib/blind.mjs';
import { runtimeDigest } from '../lib/preview-runtime.mjs';
import { evidenceSet, suiteApplicability, verificationPlan } from '../lib/registry.mjs';

async function fixture(t, { entry, i18n } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'checkpoint-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(path.join(root, 'ga.json'), JSON.stringify({
    id: 'retail-demo', title: 'Shop <&> Day', version: '0.0.1', entry, i18n,
  }));
  await mkdir(path.join(root, 'production', 'evidence'), { recursive: true });
  return root;
}

const reviewArt = (width, height, background) => sharp({
  create: { width, height, channels: 3, background },
}).composite([{ input: Buffer.from('<svg width="12" height="12"><circle cx="6" cy="6" r="6" fill="white"/></svg>'),
  gravity: 'centre' }]).png();
const still = (root, background) => reviewArt(48, 30, background).toFile(path.join(root, 'production', 'evidence', 'target.png'));

async function reviewProtocol(root) {
  const manifest = { ...JSON.parse(await readFile(path.join(root, 'ga.json'))), platforms: ['desktop'], genre: 'checkpoint fixture',
    claims: { agents: false, knowledge: false, audio: false } };
  await writeFile(path.join(root, 'ga.json'), JSON.stringify(manifest));
  const build = playableIdentity(root, manifest).digest;
  const folder = 'qa/shots/00000000-0000-0000-0000-000000000000';
  await mkdir(path.join(root, folder), { recursive: true });
  const frames = {};
  for (let i = 0; i < 3; i++) {
    const file = `${folder}/path-${i}.png`;
    const bytes = await reviewArt(48, 30, ['green', 'blue', 'gold'][i]).toBuffer();
    await writeFile(path.join(root, file), bytes);
    frames[file] = createHash('sha256').update(bytes).digest('hex');
  }
  await writeFile(path.join(root, folder, 'path.json'), JSON.stringify({ buildDigest: build,
    runtimeDigest: runtimeDigest(manifest), status: 'won', frames }));
  // Synthetic protocol prerequisites isolate feedback storage and presentation.
  // The frozen review still loads the real fixture. These are not measured suite results.
  const suites = Object.fromEntries(QUICK_CHECK.map(id => [id, suiteApplicability(manifest, id, { root }) ?? {
    status: 'PASS', summary: 'Synthetic protocol prerequisite for feedback storage',
    details: id === 'input' ? { target: '#advance' } : id === 'controls' ? { profiles: { desktop: { status: 'PASS' } } } : {},
  }]));
  await mkdir(path.join(root, 'qa/subsets/quick'), { recursive: true });
  await writeFile(path.join(root, 'qa/subsets/quick/verification.json'), JSON.stringify({ version: 1, scope: 'subset',
    profile: 'default', game: manifest.id, gameVersion: manifest.version, at: new Date().toISOString(),
    buildDigest: build, runtimeDigest: runtimeDigest(manifest), evidenceSet: evidenceSet(verificationPlan(manifest), build), suites }));
}

test('a style revise rejects a bad or oversized feedback file and keeps earlier evidence', async (t) => {
  const root = await fixture(t);
  await still(root, 'blue');
  const good = 'production/evidence/target.png';
  const review = await openCheckpoint(root, 'target');
  t.after(review.close);
  const options = { revision: review.revision, verdict: 'revise', note: 'More contrast, please.' };
  const initial = await recordCheckpoint(root, 'target', { ...options, shot: [good] });
  assert.deepEqual(initial.decision.shots.map(({ path }) => path), [`production/evidence/feedback/${review.revision}-1.png`]);
  const dir = path.join(root, 'production/evidence/feedback');
  const original = await readFile(initial.report);
  await writeFile(path.join(root, 'wrong.png'), '<svg/>');
  await assert.rejects(recordCheckpoint(root, 'target', { ...options, shot: [good, 'wrong.png'] }), /wrong\.png must be a PNG, JPEG or WebP/);
  await writeFile(path.join(root, 'big.png'), '');
  await truncate(path.join(root, 'big.png'), 64 * 1024 * 1024 + 1);
  await assert.rejects(recordCheckpoint(root, 'target', { ...options, shot: ['big.png'] }), /64 MiB image limit/);
  await assert.rejects(recordCheckpoint(root, 'target', { ...options, still: 'big.png' }), /64 MiB image limit/);
  assert.deepEqual(await readdir(dir), [`${review.revision}-1.png`]);
  assert.deepEqual(await readFile(initial.report), original);
  const again = await recordCheckpoint(root, 'target', { ...options, shot: [good] });
  assert.ok(again.decision.shots[0].path.endsWith('-2.png'));
});

test('greybox CLI saves repeatable feedback paths from the package and cwd and shows them in next', async (t) => {
  const root = await fixture(t, { entry: 'game/index.html' });
  const cwd = await mkdtemp(path.join(os.tmpdir(), 'ga-feedback-cwd-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await mkdir(path.join(root, 'game'));
  await writeFile(path.join(root, 'game/index.html'), '<h1>First shift</h1>');
  const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
  const run = (verb, ...args) => spawnSync(process.execPath, [cli, verb, root, ...args], { cwd, encoding: 'utf8' });
  const started = run('start', 'Make the first prompt larger', '--mode', 'guided', '--offline');
  assert.equal(started.status, 0, started.stderr);
  const flow = JSON.parse(await readFile(path.join(root, 'production/flow.json')));
  assert.equal(flow.version, 9);
  assert.equal(flow.creationMode, 'guided');
  await reviewProtocol(root);
  const review = await openCheckpoint(root, 'greybox');
  t.after(review.close);
  const image = (format) => sharp({ create: { width: 12, height: 12, channels: 3, background: 'gold' } }).toFormat(format).toBuffer();
  const expected = [await image('jpeg'), await image('webp')];
  await writeFile(path.join(root, 'package.jpg'), expected[0]);
  await writeFile(path.join(cwd, 'owner.webp'), expected[1]);
  const note = 'The launch prompt is too small.';
  const flags = ['--revision', review.revision, '--note', note, '--shot', 'package.jpg', '--shot', 'owner.webp'];
  assert.match(run('checkpoint', 'greybox', '--verdict', 'approve', ...flags).stderr, /--shot is only for --verdict revise/);
  const result = run('checkpoint', 'greybox', '--verdict', 'revise', '--json', ...flags);
  assert.equal(result.status, 0, result.stderr);
  const saved = JSON.parse(result.stdout).decision;
  assert.equal(saved.note, note);
  assert.equal(saved.round, 1);
  assert.equal(saved.buildDigest, review.buildDigest);
  assert.deepEqual(saved.shots, expected.map((bytes, i) => ({
    path: `production/evidence/feedback/${review.revision}-${i + 1}.${['jpeg', 'webp'][i]}`,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  })));
  const ledger = JSON.parse(await readFile(path.join(root, 'production/checkpoints.json'), 'utf8'));
  assert.deepEqual(ledger.decisions, [saved]);
  // Editing the current flow must preserve its recorded feedback and screenshot paths.
  await writeFile(path.join(root, 'game/index.html'), '<h1>Revised shift</h1>');
  const next = run('next');
  assert.equal(next.status, 0, next.stderr);
  assert.ok(next.stdout.includes(note));
  assert.match(next.stdout, /Open each feedback screenshot before fixing/);
  for (const [i, { path: relative }] of saved.shots.entries()) {
    assert.ok(next.stdout.includes(relative));
    assert.deepEqual(await readFile(path.join(root, relative)), expected[i]);
  }
});

test('style checkpoint names missing evidence without a filesystem stack', async (t) => {
  const root = await fixture(t);
  const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
  const run = (...flags) => spawnSync(process.execPath, [cli, 'checkpoint', root, 'style', '--json', ...flags],
    { encoding: 'utf8' });
  for (const [relative, flags] of [
    ['production/evidence/target.png', []],
    ['custom.png', ['--still', 'custom.png']],
    ['custom.json', ['--target-set', 'custom.json']],
  ]) {
    const result = run(...flags);
    assert.equal(result.status, 2);
    assert.ok(result.stderr.includes(relative));
    assert.doesNotMatch(result.stderr, /ENOENT|\n\s+at /);
  }
  assert.match(run().stderr, /--still <image> or --target-set <json>/);
});

test('the style review page serves four exact views and the English phone alone can stale the verdict', async (t) => {
  const root = await fixture(t);
  const rows = [[1280, 800], [390, 844]].flatMap(([width, height]) =>
    ['zh-CN', 'en'].map((locale) => ({ width, height, locale, path: `production/evidence/${width}-${locale}.png` })));
  const image = ({ width, height, path: relative }, background) =>
    reviewArt(width, height, background).toFile(path.join(root, relative));
  for (const row of rows) await image(row, 'green');
  const set = path.join(root, 'production/evidence/target-set.json');
  await writeFile(set, JSON.stringify(rows));
  const review = await openCheckpoint(root, 'target');
  t.after(review.close);
  assert.equal(review.views.length, 4);
  const html = await fetch(review.url).then((res) => res.text());
  for (const view of review.views) {
    assert.ok(html.includes(`${view.width}×${view.height} · ${view.locale}`));
    assert.ok(html.includes(`src="./${view.name}"`));
    const original = await readFile(path.join(root, view.path));
    const served = await fetch(new URL(view.name, review.url)).then((res) => res.arrayBuffer());
    assert.deepEqual(Buffer.from(served), original);
    assert.equal(view.sha256, createHash('sha256').update(original).digest('hex'));
  }
  const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
  const record = (revision) => spawnSync(process.execPath, [cli, 'checkpoint', root, 'style',
    '--revision', revision, '--verdict', 'approve', '--note', 'Opening works.', '--json'], { encoding: 'utf8' });
  const before = record(review.revision);
  assert.equal(before.status, 0, before.stderr);
  assert.deepEqual(JSON.parse(before.stdout).decision.views, review.views);
  await image(rows.at(-1), 'red');
  const after = record(review.revision);
  assert.equal(after.status, 2);
  assert.match(after.stderr, /review revision differs/);
  const ledger = JSON.parse(await readFile(path.join(root, 'production/checkpoints.json'), 'utf8'));
  assert.equal(ledger.decisions.length, 1);

  await writeFile(set, JSON.stringify(rows.slice(1)));
  await assert.rejects(openCheckpoint(root, 'target'), /needs 4 distinct image paths/);
  await writeFile(set, JSON.stringify(rows));
  await still(root, 'green');
  await writeFile(path.join(root, rows[0].path), await readFile(path.join(root, 'production/evidence/target.png')));
  await assert.rejects(openCheckpoint(root, 'target'), /must be 1280×800 pixels/);
});

test('style review shows a mock-up before an entry exists and appends exact owner words', async (t) => {
  const root = await fixture(t);
  await still(root, 'green');
  const review = await openCheckpoint(root, 'target');
  t.after(review.close);

  const response = await fetch(review.url);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Shop &lt;&amp;&gt; Day/);
  assert.match(html, /定风格.*Approve the style/);
  assert.match(html, new RegExp(review.revision));
  assert.equal((await fetch(new URL('ga.json', review.url))).status, 404);
  const image = await fetch(new URL('target.png', review.url));
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await image.arrayBuffer()),
    await readFile(path.join(root, 'production', 'evidence', 'target.png')));

  const note = '  字再大一点。\nKeep the camera.  ';
  const first = await recordCheckpoint(root, 'target', { revision: review.revision, verdict: 'revise', note });
  const second = await recordCheckpoint(root, 'target', {
    revision: review.revision, verdict: 'approve', note: '可以继续。',
  });
  const ledger = JSON.parse(await readFile(first.report, 'utf8'));
  assert.equal(first.decision.note, note);
  assert.deepEqual(ledger.decisions, [first.decision, second.decision]);

  await still(root, 'red');
  await assert.rejects(recordCheckpoint(root, 'target', {
    revision: review.revision, verdict: 'approve', note: 'go',
  }), /review revision differs/);
  assert.deepEqual(JSON.parse(await readFile(first.report, 'utf8')), ledger);
});

test('greybox opens both actual HTML entries on an isolated frozen build', async (t) => {
  const root = await fixture(t, { entry: 'game/Shop day.html', i18n: { locales: ['zh-CN', 'en'], default: 'zh-CN' } });
  await mkdir(path.join(root, 'game'));
  const entry = path.join(root, 'game', 'Shop day.html');
  await writeFile(entry, '<h1>First shift</h1>');
  await writeFile(path.join(root, 'game', 'props.js'), 'export const stock = 4;');
  await writeFile(path.join(root, 'requirements.json'), JSON.stringify({ userWords: 'private feedback' }));
  await writeFile(path.join(root, 'production/evidence/hidden.txt'), 'private evidence');
  const review = await openCheckpoint(root, 'greybox');
  t.after(review.close);

  const page = await fetch(review.url);
  assert.equal(page.headers.get('cache-control'), 'no-store');
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  const html = await page.text();
  assert.match(html, /两分钟试玩.*Two-minute playtest/);
  const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(hrefs.every((href) => href.startsWith('../game/')));
  const links = hrefs.map((href) => new URL(href, review.url));
  assert.deepEqual(links.map((url) => url.searchParams.get('lang')), ['zh-CN', 'en']);
  assert.ok(links.every((url) => url.origin === new URL(review.url).origin));
  assert.equal(review.playUrl, links[0].href);
  assert.equal(review.access, 'this-device');
  assert.equal(review.locale, 'zh-CN');
  assert.equal(review.separateDevice, 'unavailable');
  assert.match(html, /This device\. Separate-device preview unavailable/);
  const asset = await fetch(new URL('props.js', links[0]));
  assert.equal(asset.status, 200);
  assert.equal(await asset.text(), 'export const stock = 4;');
  const manifest = await fetch(new URL('/ga.json', links[0]));
  assert.equal(manifest.status, 200);
  assert.equal((await manifest.json()).i18n.default, 'zh-CN');
  for (const relative of ['/requirements.json', '/production/evidence/hidden.txt', './hidden.txt']) {
    assert.equal((await fetch(new URL(relative, review.url))).status, 404, relative);
  }
  await assert.rejects(recordCheckpoint(root, 'greybox', { revision: review.revision, verdict: 'approve', note: 'I played to an ending.',
    'owner-play': 'result' }), /current physical first-move witness/);
  const saved = await recordCheckpoint(root, 'greybox', { revision: review.revision, verdict: 'approve', note: 'Go on.' });
  assert.match(saved.decision.buildDigest, /^sha256:[a-f0-9]{64}$/);
  assert.equal(review.buildDigest, saved.decision.buildDigest);
  assert.equal(saved.decision.participation, undefined);

  await writeFile(entry, '<h1>Different shift</h1>');
  for (const url of links) {
    const response = await fetch(url);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.match(response.headers.get('content-security-policy'), /connect-src 'self'/);
    assert.equal(await response.text(), '<h1>First shift</h1>');
  }
  await assert.rejects(recordCheckpoint(root, 'greybox', {
    revision: review.revision, verdict: 'approve', note: 'Go on.',
  }), /review revision differs/);
});

test('a one-pixel style still is rejected and a real review image opens in the flow locale', async (t) => {
  const root = await fixture(t);
  newProject(root, '字再放大一点，保留当前画面。', { lang: 'zh-CN', mode: 'guided' });
  assert.equal(JSON.parse(await readFile(path.join(root, 'production/flow.json'))).version, 9);
  await sharp({ create: { width: 1, height: 1, channels: 3, background: 'red' } }).png()
    .toFile(path.join(root, 'placeholder.png'));
  await assert.rejects(openCheckpoint(root, 'target', { still: 'placeholder.png' }), /one-pixel/);
  await sharp({ create: { width: 48, height: 30, channels: 3, background: 'white' } }).png()
    .toFile(path.join(root, 'blank.png'));
  await assert.rejects(openCheckpoint(root, 'target', { still: 'blank.png' }), /mock-up is blank/);
  await still(root, 'green');
  const review = await openCheckpoint(root, 'target');
  t.after(review.close);
  const html = await fetch(review.url).then((response) => response.text());
  assert.match(html, /<html lang="zh-CN">/);
  assert.match(html, /<title>.*定风格<\/title>/);
});

test('after a greybox revise, approval needs a changed playable build', async (t) => {
  const root = await fixture(t, { entry: 'game/index.html' });
  await mkdir(path.join(root, 'game'));
  const entry = path.join(root, 'game/index.html');
  await writeFile(entry, '<main>First layout</main>');
  const first = await openCheckpoint(root, 'greybox');
  t.after(first.close);
  await recordCheckpoint(root, 'greybox', { revision: first.revision, verdict: 'revise', note: 'Move the goal.' });
  const approve = (revision) => recordCheckpoint(root, 'greybox', { revision, verdict: 'approve', note: 'The goal is clear.' });
  await assert.rejects(approve(first.revision), /owner asked for changes/);
  await writeFile(entry, '<main>Goal above the board</main>');
  const next = await openCheckpoint(root, 'greybox');
  t.after(next.close);
  assert.equal((await approve(next.revision)).decision.verdict, 'approve');
});

test('invalid evidence or a linked ledger leaves the owner record untouched', async (t) => {
  const root = await fixture(t);
  await assert.rejects(openCheckpoint(root, 'slice'), /style\|greybox/);
  await assert.rejects(openCheckpoint(root, 'target', { still: '../target.png' }), /invalid package path/i);
  const image = path.join(root, 'production', 'evidence', 'target.png');
  await writeFile(image, '<svg/>');
  await assert.rejects(openCheckpoint(root, 'target'), /must be a PNG, JPEG or WebP/);
  await still(root, 'green');
  const review = await openCheckpoint(root, 'target');
  t.after(review.close);
  await symlink(image, path.join(root, 'production', 'checkpoints.json'));
  await assert.rejects(recordCheckpoint(root, 'target', {
    revision: review.revision, verdict: 'approve', note: 'go',
  }), /must be a regular file/);
  assert.equal((await sharp(image).metadata()).format, 'png');
});
