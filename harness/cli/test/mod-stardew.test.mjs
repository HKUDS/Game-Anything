import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { loadTemplate, readHosts, readReleases } from '../lib/mod/catalog.mjs';
import * as adapter from '../lib/mod/adapters/stardew-smapi.mjs';

const loaded = await loadTemplate('real-soil');
const host = readHosts().find(({ gameId }) => gameId === 'stardew-valley');
const { template, module: { content, checkParams } } = loaded;
const plan = { templateId: template.id, locale: 'en', title: template.card.en.title, target: host.target };
const make = () => adapter.files({ plan, content: content(template.defaults, 'en') });
const ga = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

// Only exercises packaging/header validation. This buffer cannot load as a mod.
function managedHeaderFixture() {
  const bytes = Buffer.alloc(512);
  const pe = 64;
  const optional = pe + 24;
  bytes.writeUInt16LE(0x5a4d);
  bytes.writeUInt32LE(pe, 0x3c);
  bytes.writeUInt32LE(0x4550, pe);
  bytes.writeUInt16LE(224, pe + 20);
  bytes.writeUInt16LE(0x10b, optional);
  bytes.writeUInt32LE(16, optional + 92);
  bytes.writeUInt32LE(0x2000, optional + 208);
  bytes.writeUInt32LE(72, optional + 212);
  return bytes;
}
const baseManifest = {
  Name: 'New Shops', Author: 'a', Version: '1.0.0', UniqueID: 'a.NewShops',
  ContentPackFor: { UniqueID: 'Pathoschild.ContentPatcher' },
};
const basePack = new Map([
  ['manifest.json', JSON.stringify(baseManifest)],
  ['content.json', '{ "Format": "1.29.0", "Changes": [] }\n'],
  ['assets/opaque.bin', Buffer.from([0, 254, 62])],
]);

test('the SMAPI source archive is self-contained and includes both in-game locales', () => {
  const { files, root } = make();
  assert.deepEqual(adapter.check(files, plan, root), []);
  assert.deepEqual([...files.keys()].sort(), [
    'CropProfiles.cs', 'ModEntry.cs', 'RealSoil.csproj', 'SoilModel.cs', 'config.json', 'i18n/default.json',
    'i18n/zh.json', 'manifest.json',
  ].map((name) => `${root}/${name}`));
  const manifest = JSON.parse(files.get(`${root}/manifest.json`));
  assert.equal(manifest.EntryDll, 'RealSoil.dll');
  assert.equal(manifest.MinimumGameVersion, '1.6.0');
  assert.equal(manifest.ContentPackFor, undefined);
  assert.match(adapter.installSteps(plan, root).where.join('\n'), /Testers only/);
  assert.match(adapter.installSteps(plan, root).where.join('\n'), /dotnet build RealSoil.csproj/);
  const chinese = adapter.files({ plan: { ...plan, title: template.card['zh-CN'].title }, content: content(template.defaults, 'zh-CN') });
  assert.equal(JSON.parse(chinese.files.get(`${root}/manifest.json`)).Name, '土壤肥力');
});

test('compiled delivery keeps only SMAPI runtime files and uses player install steps', () => {
  const { files, root } = make();
  const dllPath = adapter.compiledDllPath(root);
  adapter.addCompiledDll(files, root, managedHeaderFixture());
  assert.deepEqual(adapter.check(files, plan, root), []);
  assert.deepEqual([...files.keys()].sort(), [
    'RealSoil.dll', 'config.json', 'i18n/default.json', 'i18n/zh.json', 'manifest.json',
  ].map((name) => `${root}/${name}`));
  for (const locale of ['en', 'zh-CN']) {
    const install = adapter.installSteps({ ...plan, locale }, root, { compiled: true }).where.join('\n');
    assert.match(install, /RealSoil\.dll.*manifest\.json/);
    assert.doesNotMatch(install, /SDK|dotnet|--compiled-dll/);
  }
  files.set(dllPath, Buffer.from('MZ invalid'));
  assert.match(adapter.check(files, plan, root).join('\n'), /managed PE CLI header/);
});

test('checkParams rejects disabled depletion, invalid strengths and unsupported keys', () => {
  for (const strength of [0, 49, 151, NaN, 60.5, '100']) {
    assert.match(checkParams({ ...template.defaults, strength }).join('\n'), /strength/);
  }
  assert.match(checkParams({ ...template.defaults, overlayKey: 'None' }).join('\n'), /overlayKey/);
  for (const strength of [50, 100, 150]) {
    const params = { strength, overlayKey: 'F9' };
    assert.deepEqual(checkParams(params), []);
    assert.deepEqual(JSON.parse(content(params, 'en').sources['config.json']), { Strength: strength, OverlayKey: 'F9' });
  }
});

test('static package check catches a mismatched entry DLL, bad source, or missing output inputs', () => {
  const mutations = [
    ['manifest.json', (value) => value.replace('RealSoil.dll', 'Wrong.dll'), /must load RealSoil.dll/],
    ['RealSoil.csproj', (value) => value.replace('net6.0', 'net8.0'), /TargetFramework/],
    ['SoilModel.cs', (value) => value + '}', /unbalanced/],
    ['ModEntry.cs', (value) => value.replace('class ModEntry : Mod', 'class ModEntry'), /SMAPI Entry override/],
    ['config.json', (value) => value.replace('100', '0'), /Strength/],
    ['i18n/zh.json', (value) => value.replace('{{k}}', ''), /readout values/],
    ['i18n/zh.json', (value) => value.replace('low-n', 'missing'), /one-line low-n hint/],
  ];
  for (const [name, change, expected] of mutations) {
    const { files, root } = make();
    const key = `${root}/${name}`;
    files.set(key, change(files.get(key)));
    assert.match(adapter.check(files, plan, root).join('\n'), expected, name);
  }
  const { files, root } = make();
  files.delete(`${root}/CropProfiles.cs`);
  assert.match(adapter.check(files, plan, root).join('\n'), /missing CropProfiles.cs/);
});

test('remix carries a base pack or binary mod byte for byte beside Real Soil', () => {
  const binaryBase = new Map([
    ['manifest.json', JSON.stringify({ Name: 'Existing Mod', UniqueID: 'a.Existing', EntryDll: 'Existing.dll' })],
    ['Existing.dll', Buffer.from([77, 90, 0, 123])],
  ]);
  for (const base of [basePack, binaryBase]) {
    const merged = adapter.merge({ base, ours: make() });
    assert.deepEqual(adapter.check(merged.files, plan, merged.checkRoot), []);
    for (const [name, value] of base) {
      assert.equal(merged.files.get(`${merged.root}/Base Mod/${name}`), value);
    }
    assert.match(adapter.installSteps({ ...plan, remix: true }, merged.root).where.join('\n'), /separate folder/);
  }
  const ours = make();
  const sameMod = new Map([['manifest.json', ours.files.get(`${ours.root}/manifest.json`)]]);
  assert.throws(() => adapter.merge({ base: sameMod, ours }), /already contains Real Soil/);
});

const profiles = [...make().files.get('Real Soil/CropProfiles.cs')
  .matchAll(/^\s*\["(\w+)"\] = new\("(\w+)", new\((\d+), (\d+), (\d+)\), "(\w+)"(?:, (\d+))?\),/gm)]
  .map(([, crop, seed, n, p, k, evidence, fixedN]) => ({ crop, seed, draw: [n, p, k].map(Number), evidence, fixedN: Number(fixedN ?? 0) }));

test('every vanilla 1.6.15 seed-to-harvest pair has a sourced, explicit profile', () => {
  // Independent roster transcribed from the 1.6.15 Data/Crops and Data/Objects extract.
  const roster = `299:300 499:454 489:274 494:284 429:597 481:258 491:278 BroccoliSeeds:Broccoli
    802:90 CarrotSeeds:Carrot 474:190 433:433 497:404 487:270 493:282 488:272 425:595 885:771
    476:248 301:398 473:188 302:304 482:260 477:250 479:254 472:24 833:832 453:376 475:192
    PowdermelonSeeds:Powdermelon 490:276 890:889 484:264 485:266 478:252 496:396 486:268 745:400
    455:593 SummerSquashSeeds:SummerSquash 431:421 347:417 831:830 480:256 427:591 273:271 483:262
    495:16 498:412 492:280 251:815`.split(/\s+/);
  assert.deepEqual(profiles.map(({ seed, crop }) => `${seed}:${crop}`).sort(), roster.sort());
  for (const { crop, evidence, draw } of profiles) {
    const source = loaded.knowledge.cropEvidence[evidence];
    assert.match(source?.source ?? '', /^https:\/\//, crop);
    assert.ok(source.basis, crop);
    assert.ok(draw[1] > 0 && draw[2] > 0, crop);
  }
  assert.deepEqual(profiles.filter((row) => row.fixedN > 0 || row.draw[0] === 0).map((row) => [row.crop, row.fixedN]), [['188', 4]]);
  assert.deepEqual(profiles.find((row) => row.crop === '433').draw, [4, 1, 3]);
  assert.match(loaded.knowledge.cropEvidence.tropical.basis, /Rubiaceae/);
});

test('the shipped rates are the documented field-removal and amendment projections', () => {
  const source = make().files.get('Real Soil/SoilModel.cs');
  const points = (values) => values.map((number) => Math.round(number / 5));
  for (const [crop, amounts] of [
    ['270', [55, 8, 30]], ['254', [95, 17, 120]],
    ['276', [4, 1.2, 6.8].map((value) => value * 20)], ['192', [90, 45, 160]],
    ['252', [3.5, 0.6, 6.9].map((value) => value * 10)], ['188', [0, 20, 35]],
    ['SummerSquash', [32, 12, 56]], ['832', [9, 2.3 * 2.291, 29 * 1.205].map((value) => value * 0.892)],
    ['830', [64.5, 23.2 * 2.291, 94.7 * 1.205].map((value) => value * 0.892)],
  ]) {
    assert.deepEqual(profiles.find((row) => row.crop === crop)?.draw, points(amounts), crop);
  }
  const dosage = points([10 * 10 * 0.55, 4 * 10 * 0.80, 8 * 10 * 0.90]);
  for (const [index, fertilizer] of ['368', '369', '919'].entries()) {
    assert.ok(source.includes(`"(O)${fertilizer}" => new(${dosage.map((value) => value * (index + 1)).join(', ')})`));
  }
  const bean = profiles.find((row) => row.crop === '188');
  assert.equal(bean.fixedN, points([20])[0]);
  assert.match(source, /const decimal CoverNitrogen = 9;/);
  assert.match(source, /IncorporateCover\(Nutrients soil\) => soil\.Change\(new Nutrients\(CoverNitrogen, 0, 0\)\)/);
  assert.match(source, /WinterNight\(Nutrients soil\) => soil\.Change\(new Nutrients\(0\.25m, 0, 0\)\)/);
});

test('one farm year of bean and cover rotation restores N for less gold than fertilizing cauliflower', (t) => {
  // Project the shipped C# ledger at default strength. Crop dates and prices are Stardew 1.6 inputs.
  const model = make().files.get('Real Soil/SoilModel.cs');
  const fresh = /Fresh = new\((\d+), (\d+), (\d+)\)/.exec(model).slice(1).map(Number);
  const quality = /"\(O\)369" => new\((\d+), (\d+), (\d+)\)/.exec(model).slice(1).map(Number);
  const coverN = Number(/CoverNitrogen = (\d+);/.exec(model)[1]);
  const winterN = Number(/WinterNight.*new Nutrients\(([\d.]+)m, 0, 0\)/.exec(model)[1]);
  const cauliflower = profiles.find(({ crop }) => crop === '190');
  const bean = profiles.find(({ crop }) => crop === '188');
  const shortageLine = Number(/available < (\d+) \* needed/.exec(model)[1]) * cauliflower.draw[0];
  const seasonDays = 28;
  const nights = 4 * seasonDays;

  function year({ rotate = false, fertilize = false } = {}) {
    let soil = fresh;
    const paidGold = 80 + (rotate ? 60 : 80) + (fertilize ? 150 : 0);
    const change = (delta) => {
      soil = soil.map((nutrient, index) => Math.max(0, Math.min(100, nutrient + delta[index])));
    };
    const harvest = ({ draw }, credit = 0) => change([credit - draw[0], -draw[1], -draw[2]]);
    if (fertilize) change(quality);

    let minN = Math.min(fresh[0], soil[0]);
    for (let day = 1; day <= nights; day++) {
      // Plant cauliflower on Spring 1. After its Spring 13 harvest, replant cauliflower or beans.
      if (day === 13) harvest(cauliflower);
      if (rotate && day === 23) harvest(bean, bean.fixedN);
      if (!rotate && day === 25) harvest(cauliflower);
      if (rotate && day === 26) harvest(bean);
      // Leave summer and most of fall empty. Fiber planted Fall 21 matures before Winter 1.
      if (rotate && day === nights) change([coverN, 0, 0]);
      if (day > 3 * seasonDays) change([winterN, 0, 0]);
      minN = Math.min(minN, soil[0]);
    }
    return { soil, minN, paidGold };
  }

  const continuous = year();
  const rotation = year({ rotate: true });
  const fertilizerOnly = year({ fertilize: true });
  t.diagnostic(`N shortage below ${shortageLine}. ${JSON.stringify({ continuous, rotation, fertilizerOnly })}`);
  assert.equal(shortageLine, 40);
  assert.deepEqual(continuous, { soil: [27, 44, 20], minN: 20, paidGold: 160 });
  assert.deepEqual(rotation, { soil: [60, 44, 26], minN: 40, paidGold: 140 });
  assert.deepEqual(fertilizerOnly, { soil: [49, 56, 48], minN: 42, paidGold: 310 });
  assert.ok(continuous.soil[0] < shortageLine);
  assert.ok(rotation.minN >= shortageLine && rotation.soil[0] > shortageLine);
  assert.ok(fertilizerOnly.minN >= shortageLine && rotation.paidGold < fertilizerOnly.paidGold);
});

test('the 50–150% range keeps a fresh tile above every severe threshold', () => {
  for (const [strength, maxDraw, cornAfterFive] of [
    [50, [10, 4.5, 16], [32.5, 55, 45]],
    [100, [20, 9, 32], [5, 50, 30]],
    [150, [30, 13.5, 48], [0, 45, 15]],
  ]) {
    assert.deepEqual(checkParams({ ...template.defaults, strength }), []);
    const maxima = [0, 1, 2].map((i) => Math.max(...profiles.map(({ draw }) => draw[i] * strength / 100)));
    assert.deepEqual(maxima, maxDraw);
    const corn = profiles.find((row) => row.crop === '270').draw;
    assert.deepEqual(corn.map((draw) => Math.max(0, 60 - 5 * draw * strength / 100)), cornAfterFive);
    assert.ok(maxima.every((draw) => draw <= 60));
  }
});

test('the native growth, extra produce and grade callbacks use separate nutrient effects', () => {
  const { files, root } = make();
  const hooks = files.get(`${root}/ModEntry.cs`);
  assert.match(hooks, /nameof\(Crop\.newDay\)[\s\S]*?transpiler: Patch\(nameof\(AdjustGrowth\)\)/);
  assert.match(hooks, /nameof\(Crop\.harvest\)[\s\S]*?transpiler: Patch\(nameof\(AdjustHarvest\)\)/);
  assert.match(hooks, /\.DelaysGrowth\(Game1\.Date\.TotalDays\)/);
  assert.match(hooks, /CropShortages\(crop, dirt\)\.HarvestCount\(count\)/);
  assert.match(hooks, /shortage\.HarvestQuality\(quality\)/);
  assert.match(hooks, /location is IslandWest \|\| location\.IsGreenhouse/);
  assert.match(hooks, /nameof\(Crop\.hitWithHoe\)[\s\S]*?postfix: Patch\(nameof\(AfterCropHoed\)\)/);
  assert.match(hooks, /ReferenceEquals\(farm, Game1\.getFarm\(\)\) && farm\.GetSeason\(\) == Season\.Winter && IsMatureCover\(crop\)/);
  assert.match(hooks, /AfterCropHoed\([\s\S]*?CanIncorporateCover\(dirt\.Location, __instance\)[\s\S]*?SoilModel\.IncorporateCover\([\s\S]*?__result = true;/);
  const model = files.get(`${root}/SoilModel.cs`);
  assert.match(model, /DelaysGrowth\(int day\) => N > 0/);
  assert.match(model, /HarvestCount\(int count\) => P == 0/);
  assert.match(model, /HarvestQuality\(int quality\) => K switch/);
  const zh = JSON.parse(files.get(`${root}/i18n/zh.json`));
  assert.deepEqual([zh['low-n'], zh['low-p'], zh['low-k']], ['缺氮：长得慢', '缺磷：额外收成少', '缺钾：星级低']);
  for (const locale of ['default', 'zh']) {
    assert.match(JSON.parse(files.get(`${root}/i18n/${locale}.json`))['winter-cover'], /\{\{n\}\}/);
  }
});

const sdk = spawnSync('dotnet', ['--list-sdks'], { encoding: 'utf8' });
const runtime = spawnSync('dotnet', ['--list-runtimes'], { encoding: 'utf8' });
const canRunModel = sdk.status === 0 && /^6\./m.test(sdk.stdout) && /^Microsoft\.NETCore\.App 6\./m.test(runtime.stdout ?? '');

test('the C# model isolates N, P and K at both strength boundaries and at default', { skip: canRunModel ? false : '.NET 6 SDK and runtime unavailable' }, (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'ga-stardew-model-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(path.join(dir, 'Model.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net6.0</TargetFramework></PropertyGroup></Project>');
  writeFileSync(path.join(dir, 'SoilModel.cs'), make().files.get('Real Soil/SoilModel.cs'));
  writeFileSync(path.join(dir, 'CropProfiles.cs'), make().files.get('Real Soil/CropProfiles.cs'));
  writeFileSync(path.join(dir, 'Program.cs'), `
using System;
using GameAnything.RealSoil;
static void Equal<T>(T actual, T expected) where T : IEquatable<T>
{
    if (!actual.Equals(expected)) throw new Exception($"Expected {expected}, found {actual}");
}
var corn = CropProfiles.ByHarvest["270"].Draw;
var fresh = Nutrients.Fresh;
Equal(SoilModel.Deficiencies(fresh, corn), default(Shortages));
foreach (int s in new[] {50, 100, 150})
{
    decimal factor = SoilModel.Strength(s);
    Equal(factor, s / 100m);
    var draw = corn.Scale(factor);
    Equal(draw, new Nutrients(11 * factor, 2 * factor, 6 * factor));
    var n = SoilModel.Deficiencies(new Nutrients(0, 100, 100), draw);
    var p = SoilModel.Deficiencies(new Nutrients(100, 0, 100), draw);
    var k = SoilModel.Deficiencies(new Nutrients(100, 100, 0), draw);
    Equal(n, new Shortages(2,0,0));
    Equal(p, new Shortages(0,2,0));
    Equal(k, new Shortages(0,0,2));
    Equal(n.DelaysGrowth(6), true);
    Equal(n.DelaysGrowth(7), false);
    Equal(n.HarvestCount(4), 4);
    Equal(n.HarvestQuality(4), 4);
    Equal(p.DelaysGrowth(6), false);
    Equal(p.HarvestCount(4), 1);
    Equal(p.HarvestQuality(4), 4);
    Equal(k.DelaysGrowth(6), false);
    Equal(k.HarvestCount(4), 4);
    Equal(k.HarvestQuality(4), 0);
    var mild = SoilModel.Deficiencies(draw, draw);
    Equal(mild, new Shortages(1,1,1));
    Equal(mild.DelaysGrowth(5), true);
    Equal(mild.DelaysGrowth(6), false);
    Equal(mild.HarvestCount(4), 2);
    Equal(mild.HarvestCount(1), 1);
    Equal(mild.HarvestQuality(4), 2);
    Equal(mild.HarvestQuality(2), 1);
    Equal(mild.HarvestQuality(1), 0);
    Equal(SoilModel.Deficiencies(draw.Scale(2), draw), default(Shortages));
    foreach (var row in CropProfiles.ByHarvest.Values)
    {
        var freshStatus = SoilModel.Deficiencies(fresh, row.Draw.Scale(factor));
        Equal(freshStatus.N, 0);
        Equal(freshStatus.P, 0);
        Equal(freshStatus.K < 2, true);
    }
}
Equal(SoilModel.Strength(49), 1m);
Equal(SoilModel.Strength(151), 1m);
var soil = fresh;
for (int harvest = 0; harvest < 4; harvest++)
    soil = SoilModel.Harvest(soil, corn, 0);
Equal(soil, new Nutrients(16, 52, 36));
Equal(SoilModel.Deficiencies(soil, corn), new Shortages(1, 0, 0));
Equal(SoilModel.Deficiencies(soil, CropProfiles.ByHarvest["252"].Draw), default(Shortages));
soil = SoilModel.Harvest(soil, corn, 0);
Equal(soil, new Nutrients(5, 50, 30));
Equal(SoilModel.Deficiencies(soil, corn), new Shortages(2, 0, 0));
Equal(SoilModel.Harvest(soil, corn, 0), new Nutrients(0, 48, 24));

var beans = CropProfiles.ByHarvest["188"];
var rotated = SoilModel.Harvest(soil, beans.Draw, beans.FixedN);
Equal(rotated, new Nutrients(9, 46, 23));
Equal(SoilModel.Harvest(rotated, beans.Draw, 0), new Nutrients(9, 42, 16));
Equal(SoilModel.Deficiencies(soil.Change(SoilModel.Amendment("(O)369")), corn), default(Shortages));
Equal(soil.Change(SoilModel.Amendment("(O)465")), soil);
Equal(new Nutrients(99, 99, 99).Change(SoilModel.Amendment("(O)919")), new Nutrients(100, 100, 100));

var bare = soil;
for (int night = 0; night < 28; night++)
    bare = SoilModel.WinterNight(bare);
Equal(bare, new Nutrients(12, 50, 30));
Equal(SoilModel.IncorporateCover(bare), new Nutrients(21, 50, 30));
Equal(SoilModel.IncorporateCover(new Nutrients(97, 50, 30)), new Nutrients(100, 50, 30));
Equal(SoilModel.Harvest(bare, CropProfiles.ByHarvest["771"].Draw, 0), new Nutrients(2, 46, 15));

var cauliflower = CropProfiles.ByHarvest["190"].Draw;
var firstCauliflower = SoilModel.Harvest(fresh, cauliflower, 0);
Equal(SoilModel.Deficiencies(firstCauliflower, cauliflower).N, 0);
var continuous = SoilModel.Harvest(firstCauliflower, cauliflower, 0);
var rotation = SoilModel.Harvest(firstCauliflower, beans.Draw, beans.FixedN);
rotation = SoilModel.Harvest(rotation, beans.Draw, 0);
var fertilizerOnly = fresh.Change(SoilModel.Amendment("(O)369"));
fertilizerOnly = SoilModel.Harvest(fertilizerOnly, cauliflower, 0);
fertilizerOnly = SoilModel.Harvest(fertilizerOnly, cauliflower, 0);
for (int night = 1; night <= 28; night++)
{
    continuous = SoilModel.WinterNight(continuous);
    if (night == 28) rotation = SoilModel.IncorporateCover(rotation);
    rotation = SoilModel.WinterNight(rotation);
    fertilizerOnly = SoilModel.WinterNight(fertilizerOnly);
}
Equal(continuous, new Nutrients(27, 44, 20));
Equal(rotation, new Nutrients(60, 44, 26));
Equal(fertilizerOnly, new Nutrients(49, 56, 48));
Equal(SoilModel.Deficiencies(continuous, cauliflower).N, 1);
Equal(SoilModel.Deficiencies(rotation, cauliflower).N, 0);
Equal(SoilModel.Deficiencies(fertilizerOnly, cauliflower).N, 0);
Console.WriteLine("Real Soil C# model assertions passed");
`);
  assert.match(execFileSync('dotnet', ['run', '--project', path.join(dir, 'Model.csproj')], { encoding: 'utf8' }), /model assertions passed/);
});

test('ga mod matches, builds, verifies and remixes the registered source package', {
  skip: host.adapter === 'stardew-smapi' ? false : 'shared hosts/index/remix registration pending',
}, (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'ga-stardew-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const run = (args, expected = 0) => {
    const result = spawnSync(process.execPath, [ga, 'mod', ...args, '--json'], { cwd: dir, encoding: 'utf8' });
    assert.equal(result.status, expected, result.stdout + result.stderr);
    return JSON.parse(result.stdout);
  };
  const zipEntry = (archive, name) => execFileSync('unzip', ['-p', archive, name]);
  writeFileSync(path.join(dir, 'request.json'), JSON.stringify({
    schemaVersion: 1, entry: 'game', gameId: 'stardew-valley', locale: 'en', topic: 'soil fertility',
  }));
  assert.equal(run(['match', 'request.json']).candidates[0].templateId, 'real-soil');
  assert.equal(run(['init', 'request.json', 'farm']).templateId, 'real-soil');
  const first = run(['build', 'farm']);
  const bytes = readFileSync(first.zip);
  rmSync(path.dirname(first.zip), { recursive: true });
  const second = run(['build', 'farm']);
  assert.equal(first.sha256, second.sha256);
  assert.deepEqual(bytes, readFileSync(second.zip));
  assert.deepEqual(run(['verify', 'farm'], 1).checks.map(({ status }) => status), ['pass', 'pass', 'not_run']);
  assert.equal(JSON.parse(readFileSync(first.hostCheck)).runs[0].steps[1].expected, template.hostCheck.en.start);

  for (const [index, base] of [
    basePack,
    new Map([['manifest.json', JSON.stringify({ ...baseManifest, ContentPackFor: undefined, EntryDll: 'Shops.dll' })],
      ['Shops.dll', Buffer.from([77, 90, 0, 23])]]),
  ].entries()) {
    const baseDir = `base-${index}`;
    const workspace = `remix-${index}`;
    for (const [name, value] of base) {
      mkdirSync(path.dirname(path.join(dir, baseDir, name)), { recursive: true });
      writeFileSync(path.join(dir, baseDir, name), value);
    }
    assert.equal(run(['remix', 'request.json', baseDir, workspace]).templateId, 'real-soil');
    const result = run(['build', workspace]);
    for (const [name, value] of base) {
      assert.deepEqual(zipEntry(result.zip, `Real Soil Remix/Base Mod/${name}`), Buffer.from(value));
    }
    assert.deepEqual(run(['verify', workspace], 1).checks.map(({ status }) => status), ['pass', 'pass', 'not_run']);
  }
});

const buildHelp = spawnSync(process.execPath, [ga, 'mod', 'build', '--help'], { encoding: 'utf8' });
test('ga mod build binds the exact tester DLL to the release and host check', {
  skip: host.adapter !== 'stardew-smapi' || !buildHelp.stdout.includes('--compiled-dll') ? 'shared release patch pending' : false,
}, (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'ga-stardew-release-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const run = (args, status = 0) => {
    const result = spawnSync(process.execPath, [ga, 'mod', ...args, '--json'], { cwd: dir, encoding: 'utf8' });
    assert.equal(result.status, status, result.stdout + result.stderr);
    return JSON.parse(result.stdout);
  };
  const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
  const zipEntry = (zip, name) => execFileSync('unzip', ['-p', zip, name]);
  const input = path.join(dir, 'RealSoil.dll');
  const request = { schemaVersion: 1, entry: 'game', gameId: 'stardew-valley', locale: 'en', topic: 'soil fertility' };
  writeFileSync(path.join(dir, 'request.json'), JSON.stringify(request));
  run(['init', 'request.json', 'farm']);
  const source = run(['build', 'farm']);
  assert.equal(source.testerSource, true);
  assert.match(zipEntry(source.zip, 'INSTALL.md').toString(), /Testers only/);
  assert.equal(json(source.hostCheck).compiledDll, undefined);
  assert.match(run(['verify', 'farm'], 1).checks[2].problems.join('\n'), /build the player ZIP with --compiled-dll/);
  const buildArgs = ['build', 'farm', '--compiled-dll', input];
  assert.match(run(buildArgs, 1).problems.join('\n'), /could not read --compiled-dll/);
  writeFileSync(input, 'bad DLL');
  assert.match(run(buildArgs, 1).problems.join('\n'), /managed PE CLI header/);
  const dll = managedHeaderFixture();
  writeFileSync(input, dll);
  assert.match(run(buildArgs, 1).problems.join('\n'), /tester source receipt not found/);
  writeFileSync(input + '.source.json', readFileSync(source.sourceReceipt));
  const release = run(buildArgs);
  const zip = readFileSync(release.zip);
  assert.notEqual(release.sha256, source.sha256);
  assert.doesNotMatch(zipEntry(release.zip, 'INSTALL.md').toString(), /SDK|dotnet/);
  const compiledDll = { path: 'Real Soil/RealSoil.dll', sha256: digest(dll) };
  assert.deepEqual(zipEntry(release.zip, compiledDll.path), dll);
  assert.deepEqual(json(release.hostCheck).compiledDll, compiledDll);
  const receipt = json(source.sourceReceipt);
  assert.equal(receipt.sha256, source.sha256);
  assert.equal(receipt.inputSha256, source.inputSha256);
  assert.deepEqual(json(release.hostCheck).sourceBuild, receipt);
  assert.deepEqual(JSON.parse(zipEntry(release.zip, 'tester-source.json')), receipt);
  const releaseFile = path.join(path.dirname(release.zip), 'release.json');
  const fileManifest = json(path.join(path.dirname(release.zip), 'files.json'));
  assert.equal(fileManifest.find((row) => row.path === compiledDll.path).sha256, compiledDll.sha256);
  assert.deepEqual(json(releaseFile).compiledDll, compiledDll);
  assert.deepEqual(run(['verify', 'farm'], 1).checks.map(({ status }) => status), ['pass', 'pass', 'not_run']);
  const releasesDir = path.join(dir, 'catalogue');
  mkdirSync(releasesDir);
  const ids = [];
  for (const build of [source, release]) {
    const releaseJson = json(path.join(path.dirname(build.zip), 'release.json'));
    const destination = path.join(releasesDir, releaseJson.id);
    ids.push(releaseJson.id);
    mkdirSync(destination);
    writeFileSync(path.join(destination, 'player.zip'), readFileSync(build.zip));
    writeFileSync(path.join(destination, 'host-check.json'), readFileSync(build.hostCheck));
    writeFileSync(path.join(destination, 'release.json'), JSON.stringify(releaseJson));
    writeFileSync(path.join(destination, 'INSTALL.md'), zipEntry(build.zip, 'INSTALL.md'));
  }
  writeFileSync(path.join(releasesDir, 'index.json'), JSON.stringify({ releases: ids }));
  const catalogue = readReleases(releasesDir);
  assert.deepEqual(catalogue.releases, []);
  assert.match(catalogue.problems[0], /release needs a tester-built DLL/);
  assert.match(catalogue.problems[1], /host check is not_run/);
  rmSync(path.dirname(release.zip), { recursive: true });
  const repeated = run(buildArgs);
  assert.deepEqual(readFileSync(repeated.zip), zip);
  const releaseRecord = json(releaseFile);
  writeFileSync(releaseFile, JSON.stringify({ ...releaseRecord, compiledDll: { ...compiledDll, path: 'wrong.dll' } }));
  assert.match(run(['verify', 'farm'], 1).checks[1].problems.join('\n'), /release.json does not describe/);
  writeFileSync(releaseFile, JSON.stringify(releaseRecord));
  const hostCheck = json(release.hostCheck);
  writeFileSync(release.hostCheck, JSON.stringify({ ...hostCheck, compiledDll: { ...compiledDll, sha256: '0'.repeat(64) } }));
  assert.match(run(['verify', 'farm'], 1).checks[2].problems.join('\n'), /host-check.json does not describe/);
  const params = path.join(dir, 'farm', 'parameters.json');
  const authored = readFileSync(params);
  const edited = JSON.parse(authored);
  edited.strength = edited.strength === 100 ? 110 : 100;
  writeFileSync(params, JSON.stringify(edited));
  assert.match(run(buildArgs, 1).problems.join('\n'), /tester receipt does not match the current source build/);
  writeFileSync(params, authored);
  dll[dll.length - 1] = 1;
  writeFileSync(input, dll);
  const changed = run(buildArgs);
  assert.notEqual(changed.sha256, release.sha256);
  assert.equal(json(changed.hostCheck).compiledDll.sha256, digest(dll));
  assert.deepEqual(run(['verify', 'farm'], 1).checks.map(({ status }) => status), ['pass', 'pass', 'not_run']);
});
