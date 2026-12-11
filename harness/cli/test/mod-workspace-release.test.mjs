import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { buildCatalog } from '../lib/mod/catalog.mjs';
import { match } from '../lib/mod/match.mjs';
import { json, syntheticReview, writeJson } from './fixtures/mod-host-review.mjs';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const city = { schemaVersion: 1, entry: 'game', locale: 'en', gameId: 'cities-skylines',
  ownedGames: ['cities-skylines'], edition: 'i', platform: 'desktop', gameVersion: '1.17', topic: 'urban heat' };
const tides = { schemaVersion: 1, entry: 'topic', locale: 'en', topic: 'tides' };
const readCatalogue = (releasesRoot) => buildCatalog({ releasesRoot }).catalog;

function setup(t, request) {
  const root = mkdtempSync(path.join(tmpdir(), 'ga-mod-workspace-release-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeJson(path.join(root, 'request.json'), request);
  return root;
}

function invoke(root, args, { code = 0, preload } = {}) {
  const result = spawnSync(process.execPath, [...(preload ? ['--require', preload] : []), cli, 'mod', ...args, '--json'],
    { cwd: root, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.status, code, result.stdout + result.stderr);
  return code === 2 ? result.stderr : JSON.parse(result.stdout);
}

test('compatibility checks an owned desktop target before intake and rechecks it at plan', (t) => {
  const root = setup(t, city);
  const matched = invoke(root, ['match', 'request.json']);
  assert.equal(matched.candidates[0].templateId, 'heat-island');
  assert.deepEqual(matched.preflight.confirm, ['save-copy']);
  invoke(root, ['init', 'request.json', 'city']);
  invoke(root, ['plan', 'city']);
  const requestPath = path.join(root, 'city', 'request.json');
  writeJson(requestPath, { ...city, ownedGames: [] });
  const rejected = invoke(root, ['plan', 'city'], { code: 1 });
  assert.match(rejected.problems.join('\n'), /game-not-owned.*cities-skylines\/i/);
  assert.equal(existsSync(path.join(root, 'city', 'builds')), false);
});

for (const [field, value, reason] of [
  ['platform', 'phone', 'platform-unsupported'],
  ['ownedGames', ['terraria'], 'game-not-owned'],
  ['gameVersion', '1.18', 'version-unsupported'],
  ['edition', 'ii', 'edition-unsupported'],
  ['loader', 'other', 'loader-unsupported'],
]) {
  test(`intake refuses explicit ${reason} without files`, (t) => {
    const root = setup(t, { ...city, [field]: value });
    const rejected = invoke(root, ['match', 'request.json'], { code: 1 });
    assert.equal(rejected.reason, reason);
    assert.deepEqual(rejected.candidates, []);
    assert.equal(rejected.incompatibility.target.edition, 'i');
    const output = invoke(root, ['init', 'request.json', 'city', '--template', 'heat-island'], { code: 2 });
    assert.ok(output.includes(reason), output);
    assert.deepEqual(readdirSync(root), ['request.json']);
  });
}

test('intake distinguishes unknown prerequisites, an unsupported topic and an explicit opt-in', (t) => {
  const root = setup(t, { ...city, topic: 'an alpine cooking competition' });
  const unsupported = invoke(root, ['match', 'request.json']);
  assert.equal(unsupported.reason, 'topic-not-covered');
  assert.equal(unsupported.topic, 'an alpine cooking competition');
  assert.deepEqual(unsupported.candidates, []);
  assert.equal(unsupported.optInTemplate, 'heat-island');
  invoke(root, ['init', 'request.json', 'no-workspace'], { code: 2 });
  assert.equal(existsSync(path.join(root, 'no-workspace')), false);
  const chosen = invoke(root, ['init', 'request.json', 'opt-in', '--template', 'heat-island']);
  assert.equal(chosen.templateId, 'heat-island');

  writeJson(path.join(root, 'request.json'), { schemaVersion: 1, locale: 'en', entry: 'game', gameId: 'minecraft' });
  const ore = invoke(root, ['match', 'request.json']);
  assert.equal(ore.preflight.newTerrain, true);
  assert.ok(ore.preflight.confirm.includes('ownership'));
  assert.ok(ore.preflight.confirm.includes('gameVersion'));
  assert.equal(ore.candidates[0].canDownload, false);
  const wrongGuide = invoke(root, ['init', 'request.json', 'wrong-edition', '--template', 'heat-island'], { code: 2 });
  assert.match(wrongGuide, /game-mismatch/);
  assert.equal(existsSync(path.join(root, 'wrong-edition')), false);
});

test('remix target refuses a different host or base version before writing', (t) => {
  const root = setup(t, city);
  mkdirSync(path.join(root, 'CityBase', 'Source'), { recursive: true });
  writeFileSync(path.join(root, 'CityBase', 'Source', 'Mod.cs'), 'public class Base : IUserMod { }\n');
  mkdirSync(path.join(root, 'WorldPack', 'data'), { recursive: true });
  writeFileSync(path.join(root, 'WorldPack', 'data', 'fixture.txt'), 'base data\n');
  writeJson(path.join(root, 'WorldPack', 'pack.mcmeta'), { pack: { pack_format: 18, description: 'Base' } });
  const wrongHost = invoke(root, ['remix', 'request.json', 'WorldPack', 'wrong-host'], { code: 2 });
  assert.match(wrongHost, /the mod is for minecraft\/java/);
  const correct = invoke(root, ['remix', 'request.json', 'CityBase', 'city']);
  assert.equal(correct.templateId, 'heat-island');
  invoke(root, ['plan', 'city']);
  writeJson(path.join(root, 'request.json'), { ...city, gameId: 'minecraft', topic: 'ore', ownedGames: ['minecraft'],
    edition: 'java', gameVersion: '1.21.1' });
  const wrongVersion = invoke(root, ['remix', 'request.json', 'WorldPack', 'wrong-version'], { code: 2 });
  assert.match(wrongVersion, /base-version-unsupported.*format 48/);
  assert.equal(existsSync(path.join(root, 'wrong-host')), false);
  assert.equal(existsSync(path.join(root, 'wrong-version')), false);
});

test('preview release guide identifies who installs and where to experiment', (t) => {
  const root = setup(t, { schemaVersion: 1, entry: 'game', locale: 'en', gameId: 'gta-v' });
  const matched = invoke(root, ['match', 'request.json']);
  assert.ok(matched.preflight.confirm.includes('server-host'));
  assert.equal(matched.preflight.target.loader, 'fivem');
  invoke(root, ['init', 'request.json', 'server']);
  const build = invoke(root, ['build', 'server']);
  const guide = execFileSync('unzip', ['-p', build.zip, 'INSTALL.md'], { encoding: 'utf8' });
  assert.match(guide, /server host installs/);
  assert.match(guide, /copy of your save or world/);
  assert.match(guide, /Settings and removal/);
});

test('stale build refuses verification and publication after a valid settings edit', (t) => {
  const root = setup(t, city);
  invoke(root, ['init', 'request.json', 'city']);
  const first = invoke(root, ['build', 'city']);
  const repeat = invoke(root, ['build', 'city']);
  assert.equal(repeat.inputSha256, first.inputSha256);
  assert.deepEqual(readFileSync(repeat.zip), readFileSync(first.zip));
  const verify = invoke(root, ['verify', 'city'], { code: 1 });
  assert.deepEqual(verify.checks.map(({ status }) => status), ['pass', 'pass', 'not_run']);
  const parameters = path.join(root, 'city', 'parameters.json');
  writeJson(parameters, { ...json(parameters), parkReachMeters: 256 });
  let stale = invoke(root, ['verify', 'city'], { code: 1 });
  assert.match(stale.checks[1].problems.join('\n'), /rebuild/);
  stale = invoke(root, ['release', 'city', '--preview', '--into', 'release'], { code: 1 });
  assert.match(stale.problems.join('\n'), /rebuild/);
  assert.equal(existsSync(path.join(root, 'release')), false);
  const updated = invoke(root, ['build', 'city']);
  assert.notEqual(updated.sha256, first.sha256);
  assert.notEqual(updated.inputSha256, first.inputSha256);
  const refs = path.join(root, 'city', 'design', 'knowledge.json');
  writeJson(refs, { ...json(refs), goal: 'Goal clarified without altering generated source' });
  assert.match(invoke(root, ['verify', 'city'], { code: 1 }).checks[1].problems.join('\n'), /rebuild/);
  const equivalent = invoke(root, ['build', 'city']);
  assert.equal(equivalent.sha256, updated.sha256);
  assert.notEqual(equivalent.inputSha256, updated.inputSha256);
});

test('release promotes or withdraws the exact preview and preserves digest-identical workspace siblings', (t) => {
  const root = setup(t, tides);
  const into = path.join(root, 'catalogue');
  const builds = ['one', 'two', 'three'].map((dir) => {
    invoke(root, ['init', 'request.json', dir, '--id', 'same-name']);
    return invoke(root, ['build', dir]);
  });
  assert.equal(builds[0].sha256, builds[1].sha256);
  const publish = (dir, ...flags) => invoke(root, ['release', dir, ...flags, '--into', into]);
  const first = publish('one', '--preview');
  const second = publish('two', '--preview');
  const third = publish('three', '--preview');
  assert.equal(new Set([first.id, second.id, third.id]).size, 3);
  assert.equal(readCatalogue(into).previews.length, 3);

  writeJson(builds[0].hostCheck, syntheticReview(builds[0].hostCheck));
  const promoted = publish('one');
  assert.equal(promoted.id, first.id);
  assert.equal(existsSync(first.dir), false);
  const approved = readCatalogue(into);
  assert.deepEqual(approved.releases.map(({ id }) => id), [first.id]);
  assert.ok(approved.previews.every(({ status }) => status === 'available-untested-zip'));
  assert.equal(approved.releases[0].status, 'installed-and-tested-zip');
  assert.equal(approved.releases[0].testedTarget.loaderVersion, '2024.6');
  assert.equal(match({ ...tides, loaderVersion: '2024.6' }, approved).candidates[0].canDownload, true);
  assert.equal(match({ ...tides, loaderVersion: '2024.7' }, approved).candidates[0].canDownload, false);
  assert.ok(existsSync(path.join(promoted.dir, 'qa', 'evidence', 'install.txt')));
  assert.equal(readFileSync(path.join(promoted.dir, '.gitignore'), 'utf8'), '/qa/evidence/\n');

  const check = json(builds[1].hostCheck);
  check.runs[0].target.loaderVersion = '2024.6';
  Object.assign(check.runs[0].steps[0], { status: 'fail', observed: 'synthetic native loader failure' });
  writeJson(builds[1].hostCheck, check);
  const refused = invoke(root, ['release', 'two', '--preview', '--into', into], { code: 1 });
  assert.deepEqual(refused.withdrawn, [second.id]);
  assert.equal(existsSync(second.dir), false);
  assert.deepEqual(readCatalogue(into).previews.map(({ id }) => id), [third.id]);
  assert.deepEqual(readCatalogue(into).releases.map(({ id }) => id), [first.id]);
  check.runs[0].steps[0].status = 'not_run';
  writeJson(builds[1].hostCheck, check);
  writeFileSync(path.join(third.dir, 'INSTALL.md'), 'Unrelated instructions');
  assert.deepEqual(readCatalogue(into).previews, []);
  const noResurrection = invoke(root, ['release', 'two', '--preview', '--into', into], { code: 1 });
  assert.match(noResurrection.problems.join('\n'), /withdrawn/);
});

test('release withdraws an exact previous build even after a new build', (t) => {
  const root = setup(t, city);
  const into = path.join(root, 'catalogue');
  invoke(root, ['init', 'request.json', 'city']);
  const first = invoke(root, ['build', 'city']);
  const preview = invoke(root, ['release', 'city', '--preview', '--into', into]);
  const parameters = path.join(root, 'city', 'parameters.json');
  writeJson(parameters, { ...json(parameters), parkReachMeters: 256 });
  const next = invoke(root, ['build', 'city']);
  assert.notEqual(next.sha256, first.sha256);
  const failed = json(first.hostCheck);
  Object.assign(failed.runs[0].steps[0], { status: 'fail', observed: 'synthetic load failure for the old build' });
  writeJson(first.hostCheck, failed);
  const result = invoke(root, ['release', 'city', '--into', into], { code: 1 });
  assert.deepEqual(result.withdrawn, [preview.id]);
  assert.deepEqual(readCatalogue(into).previews, []);
});

test('release index swap preserves the visible release when promotion is interrupted', (t) => {
  const root = setup(t, tides);
  const into = path.join(root, 'catalogue');
  invoke(root, ['init', 'request.json', 'tides']);
  const build = invoke(root, ['build', 'tides']);
  const preview = invoke(root, ['release', 'tides', '--preview', '--into', into]);
  writeJson(build.hostCheck, syntheticReview(build.hostCheck));
  const preload = path.join(root, 'interrupt-index.cjs');
  writeFileSync(preload, `const fs = require('node:fs');
const rename = fs.renameSync;
fs.renameSync = (from, to) => {
  if (to.endsWith('/catalogue/index.json')) throw new Error('fixture interrupted index swap');
  return rename(from, to);
};
require('node:module').syncBuiltinESMExports();
`);
  const interrupted = spawnSync(process.execPath, ['--require', preload, cli, 'mod', 'release', 'tides', '--into', into],
    { cwd: root, encoding: 'utf8' });
  assert.notEqual(interrupted.status, 0);
  assert.match(interrupted.stderr, /fixture interrupted index swap/);
  assert.deepEqual(readCatalogue(into).previews.map(({ id }) => id), [preview.id]);
  assert.deepEqual(readdirSync(into).sort(), [path.basename(preview.dir), 'index.json'].sort());
  assert.equal(invoke(root, ['release', 'tides', '--into', into]).id, preview.id);
});
