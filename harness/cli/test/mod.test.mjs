import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildCatalog, hubCatalog, loadTemplate, readHosts } from '../lib/mod/catalog.mjs';
import { match, requestProblems } from '../lib/mod/match.mjs';
import { hostCheckStatus, hostCheckTemplate, HOST_SPEC_FILE, HOST_STEPS } from '../lib/mod/verify.mjs';
import { decodeNbt, encodeNbt, lintFunctions, nbt } from '../lib/mod/adapters/minecraft-java.mjs';
import { modBuild } from '../lib/mod/commands.mjs';
import { ADAPTERS } from '../lib/mod/adapters/index.mjs';
import { syntheticReview } from './fixtures/mod-host-review.mjs';

const ga = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const run = (args, cwd) => spawnSync(process.execPath, [ga, ...args], { cwd, encoding: 'utf8' });
const { catalog } = buildCatalog({ releasesRoot: path.join(tmpdir(), 'ga-mod-no-releases') });
const req = (extra) => ({ schemaVersion: 1, locale: 'zh-CN', ...extra });

function workspace(request) {
  const dir = mkdtempSync(path.join(tmpdir(), 'ga-mod-test-'));
  writeFileSync(path.join(dir, 'request.json'), JSON.stringify(request));
  return dir;
}

test('no match, planned hosts, wrong edition, not owned and unsupported versions each say so', () => {
  assert.deepEqual(match(req({ entry: 'topic', topic: '量子场论重整化' }), catalog),
    { candidates: [], reason: 'no-match', nextAction: 'ask-agent', topic: '量子场论重整化' });
  const planned = { ...catalog.templates[0], id: 'later', gameId: 'later-game', stage: 'planned' };
  const withPlanned = { ...catalog, hosts: [...catalog.hosts, { ...catalog.hosts[0], gameId: 'later-game', edition: planned.edition, adapter: false }],
    templates: [...catalog.templates, planned] };
  const later = match(req({ entry: 'game', gameId: 'later-game' }), withPlanned);
  assert.equal(later.nextAction, 'save-request');
  assert.ok(later.candidates.every((row) => !row.canGenerate));
  assert.equal(match(req({ entry: 'game', gameId: 'minecraft', edition: 'bedrock' }), catalog).reason, 'edition-unsupported');
  assert.equal(match(req({ entry: 'game', gameId: 'minecraft', ownedGames: ['terraria'] }), catalog).reason, 'game-not-owned');
  assert.equal(match(req({ entry: 'game', gameId: 'minecraft', topic: '烹饪' }), catalog).reason, 'topic-not-covered');
  const version = match(req({ entry: 'game', gameId: 'minecraft', gameVersion: '1.20.4' }), catalog);
  assert.equal(version.reason, 'version-unsupported');
  assert.deepEqual(version.candidates, []);
});

test('request checks reject bad shapes and path-like template IDs', () => {
  assert.deepEqual(requestProblems(req({ entry: 'topic', topic: 'x' }), catalog), []);
  assert.ok(requestProblems(req({ entry: 'game', gameId: 'pong' }), catalog).length);
  assert.ok(requestProblems(req({ entry: 'topic', topic: 'x', templateId: '../evil' }), catalog).some((p) => p.includes('path')));
  assert.ok(requestProblems({ entry: 'topic', topic: 'x', locale: 'fr' }, catalog).length >= 2);
});

test('NBT round-trips, including empty and compound lists', () => {
  const value = nbt.compound({ a: nbt.list('string', []), b: nbt.list('compound', [nbt.compound({ h: nbt.int(3) })]), c: nbt.long(5), s: nbt.string('矿场') });
  assert.deepEqual(decodeNbt(encodeNbt(value)), { a: [], b: [{ h: 3 }], c: 5n, s: '矿场' });
});

test('the function linter catches unknown commands, missing functions and broken text', () => {
  const files = new Map([['p/data/ga/function/a.mcfunction', 'say hi\nfunction ga:nope\ntellraw @a {broken']]);
  const problems = lintFunctions(files);
  assert.equal(problems.length, 3);
});

const unzipText = (zip, name) => execFileSync('unzip', ['-p', zip, name.replace(/[[\]*?]/g, '\\$&')], { encoding: 'utf8' });

function fixture(root, files) {
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), body);
  }
  return root;
}

const BASES = {
  minecraft: ['MyPack', { 'pack.mcmeta': '{"pack":{"pack_format":48,"description":"mine"}}', 'data/mypack/function/hi.mcfunction': 'say hi\n' }],
  'stardew-valley': ['[CP] New Shops', {
    'manifest.json': '{ "Name": "New Shops", "Author": "a", "Version": "1.0.0", "UniqueID": "a.NewShops", // note\n "ContentPackFor": { "UniqueID": "Pathoschild.ContentPatcher" }, }',
    'content.json': '{ "Format": "2.0.0", "Changes": [ { "Action": "Load", "Target": "Portraits/Pierre", "FromFile": "assets/p.png" } ] }', 'assets/p.png': 'PNG' }],
  'gta-v': ['my-jobs', { 'fxmanifest.lua': "fx_version 'cerulean'\ngame 'gta5'\nserver_script 'server.lua'\n", 'server.lua': "print('jobs')\n" }],
  civilization: ['BetterMaps', { 'BetterMaps.modinfo': '<?xml version="1.0" encoding="utf-8"?>\n<Mod id="11111111-2222-3333-4444-555555555555" version="1">\n  <Properties>\n    <Name>Better Maps</Name>\n  </Properties>\n  <InGameActions>\n    <UpdateText id="T"><File>Text.xml</File></UpdateText>\n  </InGameActions>\n  <Files>\n    <File>Text.xml</File>\n  </Files>\n</Mod>\n', 'Text.xml': '<GameData/>\n' }],
  'cities-skylines': ['TrafficTweaks', { 'Source/Mod.cs': 'using ICities;\nnamespace TrafficTweaks {\n    public class TrafficTweaksMod : IUserMod {\n        public string Name { get { return "Traffic Tweaks"; } }\n        public string Description { get { return "t"; } }\n    }\n}\n' }],
  terraria: ['OreBits', { 'build.txt': 'displayName = Ore Bits\nversion = 0.1\n', 'OreBits.csproj': '<Project Sdk="Microsoft.NET.Sdk"><Import Project="..\\tModLoader.targets" /></Project>\n', 'OreBits.cs': 'using Terraria.ModLoader;\nnamespace OreBits { public class OreBits : Mod { } }\n' }],
};

test('remix refuses the wrong game, unknown mods and a base changed after the fact', () => {
  const dir = workspace(req({ entry: 'game', gameId: 'cities-skylines', locale: 'en' }));
  try {
    fixture(path.join(dir, 'tml', 'OreBits'), BASES.terraria[1]);
    const wrong = run(['mod', 'remix', 'request.json', 'tml/OreBits', 'ws'], dir);
    assert.equal(wrong.status, 2);
    assert.match(wrong.stderr, /mod is for terraria/);
    fixture(path.join(dir, 'junk'), { 'a/readme.txt': 'hi' });
    assert.match(run(['mod', 'remix', 'request.json', 'junk', 'ws2'], dir).stderr, /could not tell which game/);
    fixture(path.join(dir, 'cs', 'TrafficTweaks'), BASES['cities-skylines'][1]);
    assert.equal(run(['mod', 'remix', 'request.json', 'cs/TrafficTweaks', 'ws3'], dir).status, 0);
    writeFileSync(path.join(dir, 'ws3', 'base', 'Source', 'Mod.cs'), '// edited\n', { flag: 'a' });
    const plan = run(['mod', 'plan', 'ws3'], dir);
    assert.equal(plan.status, 1);
    assert.match(plan.stdout, /base\/ changed/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const MODS = [
  ['minecraft', 'real-ore-deposits', 'ore', '找矿', '/pack.mcmeta', /missing .*pack\.mcmeta/],
  ['civilization', 'river-silt', 'dam', '泥沙', '/RiverSilt.lua', /RiverSilt\.lua/],
  ['cities-skylines', 'heat-island', 'heat island', '热岛', '/HeatIsland.cs', /no C# source/],
  ['gta-v', 'real-grip', 'friction', '刹车', '/grip_model.lua', /grip_model\.lua/],
  ['stardew-valley', 'real-soil', 'crop rotation', '轮作', '/SoilModel.cs', /SoilModel\.cs/],
  ['terraria', 'tides', 'tides', '潮汐', '/OceanTides.cs', /OceanTides\.cs/],
];

const jsonFile = (file) => JSON.parse(readFileSync(file, 'utf8'));
function cli(dir, args, status = 0) {
  const result = run(['mod', ...args, '--json'], dir);
  assert.equal(result.status, status, result.stderr || result.stdout);
  return JSON.parse(result.stdout);
}

test('the catalogue lists six enhancement mods, each on a game with an adapter', () => {
  assert.deepEqual(catalog.hosts.map(({ gameId }) => gameId), MODS.map(([gameId]) => gameId));
  assert.ok(catalog.hosts.every(({ adapter }) => adapter));
  assert.deepEqual(catalog.templates.map(({ id }) => id).sort(), MODS.map(([, id]) => id).sort());
  for (const template of catalog.templates) {
    for (const locale of ['en', 'zh-CN']) assert.ok(template.card[locale].title && template.card[locale].firstAction, template.id);
    assert.ok(Array.isArray(template.automation), template.id);
  }
  const minecraft = catalog.hosts[0].target;
  assert.equal(minecraft.gameVersion, '1.21.1');
  assert.equal(minecraft.loader, null);
  assert.deepEqual(minecraft.requiredContent, []);
  assert.equal(readHosts().find(({ gameId }) => gameId === 'stardew-valley').adapter, 'stardew-smapi');
});

test('plan rejects invalid parameters and rules, and verify detects a swapped ZIP', (t) => {
  const dir = workspace(req({ entry: 'topic', locale: 'en', topic: 'ore' }));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cli(dir, ['init', 'request.json', 'ore']);
  const root = path.join(dir, 'ore');
  const planPath = path.join(root, 'plan.json');
  const paramsPath = path.join(root, 'parameters.json');
  const plan = readFileSync(planPath);
  const params = readFileSync(paramsPath);
  const invalid = JSON.parse(plan);
  invalid.bindings[0].ruleId = 'K9';
  invalid.target.gameVersion = '1.20.4';
  writeFileSync(planPath, JSON.stringify(invalid));
  writeFileSync(paramsPath, '{"density":"none","extra":1}');
  const { problems } = cli(dir, ['plan', 'ore'], 1);
  for (const field of ['K9', 'target', 'density', 'extra']) {
    assert.ok(problems.some((problem) => problem.includes(field)), problems.join('\n'));
  }
  writeFileSync(planPath, plan);
  writeFileSync(paramsPath, params);
  const built = cli(dir, ['build', 'ore']);
  writeFileSync(built.zip, 'not a zip');
  assert.match(cli(dir, ['verify', 'ore'], 1).checks[1].problems[0], /build digest/);
});

function stageRelease(dir, built) {
  const root = path.join(dir, 'releases');
  const manifest = jsonFile(path.join(path.dirname(built.zip), 'release.json'));
  const destination = path.join(root, manifest.id);
  mkdirSync(destination, { recursive: true });
  cpSync(built.zip, path.join(destination, 'player.zip'));
  writeFileSync(path.join(destination, 'release.json'), JSON.stringify(manifest));
  writeFileSync(path.join(destination, 'INSTALL.md'), unzipText(built.zip, 'INSTALL.md'));
  writeFileSync(path.join(root, 'index.json'), JSON.stringify({ releases: [manifest.id] }));
  const recordPath = path.join(destination, 'host-check.json');
  cpSync(built.hostCheck, recordPath);
  return { root, manifest, recordPath };
}

for (const [gameId, templateId, en, zh, removed, diagnosis] of MODS) {
  test(`${templateId} matches in both locales and builds reproducibly`, async (t) => {
    const { template } = await loadTemplate(templateId);
    for (const [locale, topic] of [['en', en], ['zh-CN', zh]]) {
      const request = req({ entry: 'topic', locale, topic });
      const result = match(request, catalog);
      assert.equal(result.candidates[0]?.templateId, templateId);
      assert.equal(result.nextAction, 'generate');
      assert.ok(result.candidates.length <= 3);
      const game = match({ ...request, entry: 'game', gameId }, catalog);
      assert.deepEqual(game.candidates.map((candidate) => candidate.templateId), [templateId]);
      assert.equal(game.nextAction, 'generate');

      const dir = workspace(request);
      t.after(() => rmSync(dir, { recursive: true, force: true }));
      assert.equal(cli(dir, ['init', 'request.json', 'first']).templateId, templateId);
      cli(dir, ['plan', 'first']);
      const first = cli(dir, ['build', 'first']);
      const record = jsonFile(first.hostCheck);
      const spec = JSON.parse(unzipText(first.zip, HOST_SPEC_FILE));
      assert.deepEqual(Object.fromEntries(record.runs[0].steps.map(({ id, expected }) => [id, expected])), spec.steps);
      for (const id of HOST_STEPS) assert.ok(spec.steps[id].startsWith(template.hostCheck[locale][id]));
      assert.deepEqual(cli(dir, ['verify', 'first'], 1).checks.map(({ status }) => status), ['pass', 'pass', 'not_run']);

      if (locale === 'en') {
        cli(dir, ['init', 'request.json', 'second']);
        const second = cli(dir, ['build', 'second']);
        assert.equal(second.sha256, first.sha256);
        assert.deepEqual(readFileSync(second.zip), readFileSync(first.zip));

        const { root, manifest, recordPath } = stageRelease(dir, first);
        const published = () => buildCatalog({ releasesRoot: root }).catalog;
        assert.equal(published().releases.length, 0);
        const finished = syntheticReview(first.hostCheck);
        cpSync(path.join(path.dirname(first.hostCheck), 'evidence'), path.join(path.dirname(recordPath), 'qa', 'evidence'), { recursive: true });
        writeFileSync(recordPath, JSON.stringify(finished));
        if (gameId === 'stardew-valley' || gameId === 'cities-skylines') {
          assert.equal(published().releases.length, 0, 'source-only or incomplete measured review cannot be released');
        } else {
          assert.equal(match(request, published()).candidates[0].releaseId, manifest.id);
          assert.equal(match(request, published()).nextAction, 'download');
        }
      }
    }
  });

  test(`${templateId} rejects a package with an essential file removed`, async () => {
    const { template, module } = await loadTemplate(templateId);
    const host = readHosts().find((row) => row.gameId === gameId);
    const adapter = ADAPTERS[host.adapter];
    const plan = { id: templateId, templateId, locale: 'en', title: template.card.en.title, target: host.target };
    const { defaults } = template;
    const { files, root } = adapter.files({ plan, params: defaults, content: module.content(defaults, 'en'), title: plan.title });
    assert.deepEqual(adapter.check(files, plan, root), []);
    assert.ok(files.delete([...files.keys()].find((file) => file.endsWith(removed))));
    assert.match(adapter.check(files, plan, root).join('\n'), diagnosis);
  });

  test(`${templateId} remixes an existing mod ZIP`, (t) => {
    const dir = workspace(req({ entry: 'game', gameId, locale: 'en' }));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const [folder, files] = BASES[gameId];
    const mods = path.join(dir, 'mods');
    fixture(path.join(mods, folder), files);
    execFileSync('zip', ['-qr', 'base.zip', folder], { cwd: mods });
    const remix = cli(dir, ['remix', 'request.json', 'mods/base.zip', 'mixed']);
    assert.equal(remix.templateId, templateId);
    assert.equal(remix.base.files, Object.keys(files).length);
    const { zip } = cli(dir, ['build', 'mixed']);
    assert.deepEqual(cli(dir, ['verify', 'mixed'], 1).checks.map(({ status }) => status), ['pass', 'pass', 'not_run']);
    const { root } = jsonFile(path.join(path.dirname(zip), 'release.json'));
    const names = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).trim().split('\n');
    for (const [name, body] of Object.entries(files)) {
      const basePrefix = gameId === 'stardew-valley' ? `${root}/Base Mod/` : '';
      const outputName = name.endsWith('.modinfo') ? `${root}.modinfo` : name;
      const entry = names.find((item) => item.startsWith(basePrefix) && item.endsWith(`/${outputName}`));
      assert.ok(entry, `${name} is carried over`);
      const actual = unzipText(zip, entry);
      if (name === 'fxmanifest.lua') assert.match(actual, /client_script 'ga_real_grip\.lua'/);
      else if (name.endsWith('.modinfo')) assert.match(actual, /RiverSilt\.lua/);
      else assert.equal(actual, body, `${name} is unchanged`);
    }
    assert.match(unzipText(zip, 'INSTALL.md'), /remix/);
  });
}

test('Stardew releases require host evidence for the exact packaged DLL', async (t) => {
  const dir = workspace(req({ entry: 'topic', topic: 'crop rotation', locale: 'en' }));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cli(dir, ['init', 'request.json', 'soil']);
  const source = cli(dir, ['build', 'soil']);
  assert.match(unzipText(source.zip, 'INSTALL.md'), /Testers only/);

  const workspaceDir = path.join(dir, 'soil');
  const dllPath = path.join(dir, 'RealSoil.dll');
  const rejected = await modBuild(workspaceDir, dllPath);
  assert.match(rejected.problems.join('\n'), /could not read --compiled-dll/);
  writeFileSync(dllPath, 'bad DLL');
  assert.match((await modBuild(workspaceDir, dllPath)).problems.join('\n'), /managed PE CLI header/);

  // Structurally managed PE fixture for ZIP and digest checks.
  const dll = Buffer.alloc(512);
  dll.writeUInt16LE(0x5a4d);
  dll.writeUInt32LE(64, 0x3c);
  dll.writeUInt32LE(0x4550, 64);
  dll.writeUInt16LE(224, 84);
  dll.writeUInt16LE(0x10b, 88);
  dll.writeUInt32LE(16, 180);
  dll.writeUInt32LE(0x2000, 296);
  dll.writeUInt32LE(72, 300);
  writeFileSync(dllPath, dll);
  cpSync(source.sourceReceipt, dllPath + '.source.json');
  const built = await modBuild(workspaceDir, dllPath);
  assert.equal(built.status, 'pass', built.problems.join('\n'));
  assert.notEqual(built.sha256, source.sha256);
  assert.doesNotMatch(unzipText(built.zip, 'INSTALL.md'), /SDK|dotnet/);
  assert.deepEqual(readFileSync((await modBuild(workspaceDir, dllPath)).zip), readFileSync(built.zip));
  const { root, manifest, recordPath } = stageRelease(dir, built);
  const record = syntheticReview(built.hostCheck);
  cpSync(path.join(path.dirname(built.hostCheck), 'evidence'), path.join(path.dirname(recordPath), 'qa', 'evidence'), { recursive: true });
  assert.deepEqual(record.compiledDll, manifest.compiledDll);
  assert.deepEqual(execFileSync('unzip', ['-p', built.zip, manifest.compiledDll.path]), dll);
  assert.equal(buildCatalog({ releasesRoot: root }).catalog.releases.length, 0);
  writeFileSync(recordPath, JSON.stringify(record));
  writeFileSync(built.hostCheck, JSON.stringify(record));
  assert.equal(cli(dir, ['verify', 'soil']).status, 'pass');
  assert.equal(buildCatalog({ releasesRoot: root }).catalog.releases.length, 1);
  record.compiledDll.sha256 = '0'.repeat(64);
  writeFileSync(recordPath, JSON.stringify(record));
  writeFileSync(built.hostCheck, JSON.stringify(record));
  assert.match(cli(dir, ['verify', 'soil'], 1).checks[2].problems[0], /does not describe the compiled DLL/);
  assert.equal(buildCatalog({ releasesRoot: root }).catalog.releases.length, 0);

  dll[dll.length - 1] = 1;
  writeFileSync(dllPath, dll);
  assert.notEqual((await modBuild(workspaceDir, dllPath)).sha256, built.sha256);
  assert.equal(cli(dir, ['verify', 'soil'], 1).status, 'not_run');
});
test('the exact versioned host run passes with reviewed case evidence and no legacy positive can promote', (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'ga-host-record-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sha = 'a'.repeat(64);
  const host = readHosts()[0];
  const target = { gameId: host.gameId, edition: host.edition, ...host.target };
  const spec = { steps: Object.fromEntries(HOST_STEPS.map((id) => [id, `Required: ${id}`])) };
  const context = { target, spec, evidenceRoot: root };
  const template = hostCheckTemplate(sha, target, spec);
  const file = path.join(root, 'host-check.json');
  writeFileSync(file, JSON.stringify(template));
  const record = syntheticReview(file);
  const evaluate = (value) => hostCheckStatus(value, sha, context);
  assert.equal(evaluate(record).status, 'pass');
  assert.equal(evaluate(null).status, 'not_run');
  assert.equal(evaluate(template).status, 'not_run');
  assert.equal(evaluate({ ...record, sha256: 'b'.repeat(64) }).status, 'not_run');
  assert.equal(evaluate({ ...record, schemaVersion: 1 }).status, 'not_run');
  const partial = structuredClone(record);
  partial.runs[0].steps.pop();
  assert.equal(evaluate(partial).status, 'not_run');
  for (const [change, expected] of [
    [(run) => { run.target.platform = 'phone'; }, /target must match/],
    [(run) => { run.target.gameVersion = '1.21.4'; }, /target must match/],
    [(run) => { run.target.loader = 'other'; }, /target must match/],
    [(run) => { run.testedAt = '2026-02-30T00:00:00Z'; }, /timestamp/],
    [(run) => { run.testedAt = 'not a date'; }, /timestamp/],
    [(run) => { run.tester = ' '; }, /reviewer/],
    [(run) => { run.steps[0].scenario = ''; }, /save\/scenario/],
    [(run) => { run.steps[0].action = ''; }, /action/],
    [(run) => { run.steps[0].expected = 'Different promise'; }, /required observation/],
    [(run) => { run.steps[0].evidence = null; }, /evidence path/],
    [(run) => { run.steps[0].evidence.path = 'evidence/missing.txt'; }, /file missing/],
    [(run) => { run.steps[0].evidence.path = 'evidence/../../missing.txt'; }, /relative evidence path/],
    [(run) => { run.steps[1].evidence = run.steps[0].evidence; }, /distinct case evidence/],
    [(run) => { run.steps.push(run.steps[0]); }, /duplicate case/],
    [(run) => { run.steps[2].comparison = 'opposite'; }, /expected comparison/],
  ]) {
    const invalid = structuredClone(record);
    change(invalid.runs[0]);
    const review = evaluate(invalid);
    assert.equal(review.status, 'fail');
    assert.match(review.problems.join('\n'), expected);
  }
  writeFileSync(path.join(root, record.runs[0].steps[0].evidence.path), 'different bytes');
  assert.match(evaluate(record).problems.join('\n'), /bytes do not match/);
});

test('ga mod release lists an untested build as a preview and moves it to releases once its in-game run passes', (t) => {
  const dir = workspace(req({ entry: 'topic', locale: 'en', topic: 'tides' }));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const into = path.join(dir, 'releases');
  cli(dir, ['init', 'request.json', 'tides']);
  const built = cli(dir, ['build', 'tides']);
  const refused = cli(dir, ['release', 'tides', '--into', into], 1);
  assert.match(refused.problems.join('\n'), /--preview/);

  const preview = cli(dir, ['release', 'tides', '--preview', '--into', into]);
  assert.equal(preview.channel, 'preview');
  const listed = () => buildCatalog({ releasesRoot: into });
  assert.deepEqual(listed().catalog.releases, []);
  assert.deepEqual(listed().catalog.previews.map(({ id }) => id), [preview.id]);
  assert.deepEqual(listed().releaseDirs.map(({ id }) => id), [preview.id]);
  const request = req({ entry: 'topic', locale: 'en', topic: 'tides' });
  const found = match(request, listed().catalog);
  assert.equal(found.candidates[0].previewId, preview.id);
  assert.equal(found.candidates[0].canDownload, false);
  assert.equal(found.nextAction, 'download-preview');
  assert.equal(found.candidates[0].delivery, 'available-untested-zip');

  // A recorded failure takes the preview down.
  const record = jsonFile(built.hostCheck);
  const failed = structuredClone(record);
  failed.runs[0].target.loaderVersion = '2024.6';
  Object.assign(failed.runs[0].steps[0], { status: 'fail', observed: 'did not load' });
  writeFileSync(path.join(preview.dir, 'host-check.json'), JSON.stringify(failed));
  assert.deepEqual(listed().catalog.previews, []);
  assert.match(listed().problems.join('\n'), /did not load/);

  // A passing run turns the same build into a verified release, which a later preview cannot replace.
  writeFileSync(built.hostCheck, JSON.stringify(syntheticReview(built.hostCheck)));
  const verified = cli(dir, ['release', 'tides', '--into', into]);
  assert.equal(verified.channel, 'verified');
  assert.deepEqual(listed().catalog.releases.map(({ id }) => id), [preview.id]);
  assert.deepEqual(listed().catalog.previews, []);
  assert.equal(match(request, listed().catalog).nextAction, 'download');
});

test('ga mod release refuses Stardew Valley tester source even as a preview', (t) => {
  const dir = workspace(req({ entry: 'topic', locale: 'en', topic: 'crop rotation' }));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cli(dir, ['init', 'request.json', 'soil']);
  cli(dir, ['build', 'soil']);
  const refused = cli(dir, ['release', 'soil', '--preview', '--into', path.join(dir, 'releases')], 1);
  assert.match(refused.problems.join('\n'), /compiled-dll/);
});

test('GameHub lists only mods with something to download, and only their games', (t) => {
  assert.deepEqual(hubCatalog(catalog).templates, [], 'nothing downloadable, nothing listed');
  assert.deepEqual(hubCatalog(catalog).hosts, []);
  const dir = workspace(req({ entry: 'topic', locale: 'en', topic: 'tides' }));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const into = path.join(dir, 'releases');
  cli(dir, ['init', 'request.json', 'tides']);
  cli(dir, ['build', 'tides']);
  cli(dir, ['release', 'tides', '--preview', '--into', into]);
  const full = buildCatalog({ releasesRoot: into }).catalog;
  const hub = hubCatalog(full);
  assert.deepEqual(hub.templates.map(({ id }) => id), ['tides']);
  assert.deepEqual(hub.hosts.map(({ gameId }) => gameId), ['terraria']);
  assert.deepEqual(hub.previews, full.previews);
  assert.equal(full.templates.length, MODS.length, 'ga mod match still sees every mod');
});
