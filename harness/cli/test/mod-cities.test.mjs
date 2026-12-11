import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as adapter from '../lib/mod/adapters/cities-skylines-i.mjs';
import { loadTemplate } from '../lib/mod/catalog.mjs';
import { HOST_SPEC_FILE } from '../lib/mod/verify.mjs';
import { json, syntheticReview, writeJson } from './fixtures/mod-host-review.mjs';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const { template, module: heat } = await loadTemplate('heat-island');
const { Surface, Sunlight, Cooling, PercentileIndex, HeatDay, Exposure, Sickness, AirConditioning, HeatWave } = heat.model;

function workspace(t, locale = 'en') {
  const dir = mkdtempSync(path.join(tmpdir(), 'ga-heat-island-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(path.join(dir, 'request.json'), JSON.stringify({
    schemaVersion: 1, entry: 'game', locale, gameId: 'cities-skylines',
    topic: locale === 'en' ? 'urban heat and tree shade' : '城市热岛、树荫和地表温度',
  }));
  return dir;
}

function run(dir, expectedStatus, ...args) {
  const result = spawnSync(process.execPath, [cli, 'mod', ...args, '--json'], { cwd: dir, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.status, expectedStatus, result.stderr || result.stdout);
  return JSON.parse(result.stdout);
}

function unzip(zip, file) {
  return execFileSync('unzip', ['-p', zip, file], { encoding: 'utf8' });
}

test('pavement, building mass and industry warm a cell; trees, parks, shade and water cool it', () => {
  const rural = Surface(1, 0, 0, 0, 0, 0, 0, 0, 0);
  const asphalt = Surface(1, 1, 0, 0, 0, 0, 0, 0, 0);
  const built = Surface(1, 0.5, 0.5, 0, 0, 0, 0, 0, 0);
  assert.equal(rural, 0);
  assert.equal(asphalt - rural, 10);
  assert.equal(built, asphalt);
  assert.equal(Surface(1, 0.5, 0.5, 0.5, 0, 0, 0, 0, 0), 11.8);
  assert.equal(Surface(1, 0.5, 0.5, 0, 1, 0, 0, 0, 0), 13.6);
  assert.equal(Surface(1, 1, 0, 0, 0, 0.5, 0, 0, 0), 3.2);
  for (const i of [6, 7, 8]) {
    const cell = [1, 1, 0, 0, 0, 0, 0, 0, 0];
    cell[i] = 1;
    assert.equal(Surface(...cell), 6.4);
  }
  assert.equal(Cooling(0, 192), 1);
  assert.equal(Cooling(96, 192), 0.5);
  assert.equal(Cooling(192, 192), 0);
  assert.equal(Cooling(256, 192), 0);
  assert.equal(Surface(1, 1, 0, 0, 0, 0, Cooling(96, 192), 0, 0), 8.2);
  const rainyNight = Sunlight(-1, 1);
  assert.ok(Surface(rainyNight, 1, 0, 0, 0, 0, 0, 0, 0) > Surface(rainyNight, 1, 0, 0, 0, 0.5, 0, 0, 0));
});

test('the same city sees the same heat dates and exposure across cool and hot temperature series', () => {
  const city = Surface(Sunlight(1, 0), 0.5, 0.5, 0, 0, 0.5, 0, 0, 0);
  function season(base) {
    const days = Array.from({ length: 120 }, (_, index) => base + ((index * 7) % 30) / 4);
    return days.slice(heat.climateWindow).map((peak, index) => {
      const prior = days.slice(index, index + heat.climateWindow).sort((a, b) => a - b);
      const threshold = prior[PercentileIndex(prior.length)];
      const hot = HeatDay(peak, threshold);
      const exposure = Exposure(peak - threshold, city);
      return [hot, Sickness(hot, exposure, true), AirConditioning(hot, exposure)];
    });
  }
  const cool = season(-10);
  const warm = season(27);
  assert.deepEqual(cool, warm);
  assert.equal(cool.filter(([hot]) => hot).length / cool.length, 0.1);
  assert.ok(cool.every(([hot, risk, ac]) => hot ? risk > 0 && ac > 0 : risk === 0 && ac === 0));
  assert.equal(HeatDay(14, 14), false);
  assert.equal(HeatDay(14, Infinity), false);
});

test('tree cover reduces heat-day risk and AC demand, and ordinary days only show surface contrast', () => {
  const bare = Surface(1, 1, 0, 0, 0, 0, 0, 0, 0);
  const trees = Surface(1, 1, 0, 0, 0, 0.5, 0, 0, 0);
  assert.ok(trees < bare);
  assert.equal(Exposure(0, bare), 3.5);
  assert.equal(Exposure(0, 30), 3.9);
  const hot = HeatDay(14.25, 14);
  const bareExposure = Exposure(0.25, bare);
  const shadeExposure = Exposure(0.25, trees);
  assert.ok(Sickness(hot, shadeExposure, true) < Sickness(hot, bareExposure, true));
  assert.ok(AirConditioning(hot, shadeExposure) < AirConditioning(hot, bareExposure));
  assert.equal(Sickness(true, 1, true), 0.001);
  assert.equal(Sickness(true, 1, false), 0);
  assert.equal(Sickness(true, 5, true), 0.0039);
  assert.equal(AirConditioning(true, 1), 0.027);
  assert.equal(AirConditioning(true, 5), 0.1);
  assert.equal(Sickness(false, bareExposure, true), 0);
  assert.equal(AirConditioning(false, bareExposure), 0);
  assert.deepEqual([HeatWave(false, 7), HeatWave(true, -1), HeatWave(true, 1), HeatWave(true, 7)], [0, 0, 1, 4]);
});

test('checkParams rejects invalid switches, zero or oversized reach and unknown parameters', () => {
  assert.deepEqual(heat.checkParams(template.defaults), []);
  for (const bad of [0, 127, 257, 192.5, '192']) {
    assert.match(heat.checkParams({ ...template.defaults, parkReachMeters: bad }).join('\n'), /parkReachMeters/);
  }
  for (const key of ['heatWaves', 'heatSickness', 'airConditioning']) {
    assert.match(heat.checkParams({ ...template.defaults, [key]: true }).join('\n'), new RegExp(key));
  }
  assert.match(heat.checkParams({ ...template.defaults, rounds: [] }).join('\n'), /rounds/);
});

for (const locale of ['en', 'zh-CN']) {
  test(`${locale} request builds a reproducible Heat Island source ZIP`, (t) => {
    const dir = workspace(t, locale);
    run(dir, 0, 'init', 'request.json', 'ws');
    const plan = JSON.parse(readFileSync(path.join(dir, 'ws', 'plan.json')));
    assert.equal(plan.templateId, 'heat-island');
    const first = run(dir, 0, 'build', 'ws');
    const bytes = readFileSync(first.zip);
    const repeated = run(dir, 0, 'build', 'ws');
    assert.equal(repeated.sha256, first.sha256);
    assert.deepEqual(readFileSync(repeated.zip), bytes);

    const name = 'GameAnythingHeatIsland/Source/HeatIsland.cs';
    const source = unzip(first.zip, name);
    assert.ok(source.includes(template.card[locale].title));
    assert.match(source, /citizen\.Sick = true/);
    assert.match(source, /TryFetchElectricity/);
    assert.match(source, /class HeatSave : SerializableDataExtensionBase/);
    assert.match(source, /SaveData\(Key, data\)/);
    assert.match(source, /ClimateHistory\.Load\(serializableDataManager\.LoadData\(Key\)\)/);
    assert.match(source, /new HeatField\(HeatSave\.TakeClimate\(\)\)/);
    assert.match(source, /Temperature\.GetValue\(WeatherManager\.instance\)[\s\S]*climate\.Observe\(date, air\)/);
    assert.match(source, /field\.Refresh\([^;]+;\s*if \(field\.Map == null\) return;/);
    assert.match(source, /if \(diagnostics != null\) diagnostics\.Surface\(surface, rain\);\s*if \(!heatDay\) return;/);
    assert.match(source, /Environment\.GetEnvironmentVariable\("GA_HEAT_DIAGNOSTICS_CELL"\)/);
    assert.match(source, /int delivered = fetch\(b\.m_position, amount, amount\);\s*if \(diagnostics != null\) diagnostics\.Power/);
    assert.match(source, /citizens\[i\] = citizen;[\s\S]*?if \(diagnostics != null\) diagnostics\.Sickness/);
    assert.deepEqual(heat.checkPackage(new Map([[name, source]]), 'GameAnythingHeatIsland'), []);
    assert.deepEqual(JSON.parse(unzip(first.zip, HOST_SPEC_FILE)), heat.hostCheckSpec(template.defaults, locale));
    assert.ok(source.includes(locale === 'en' ? 'Surface vs air' : '地表比空气'));
    assert.deepEqual(adapter.check(new Map([[name, source]]), plan), []);
    assert.deepEqual(run(dir, 1, 'verify', 'ws').checks.map(({ status }) => status), ['pass', 'pass', 'not_run']);
  });
}

test('package checks catch a missing entry, broken C# and disconnected native callbacks', () => {
  const plan = { templateId: 'heat-island' };
  const { files, root } = adapter.files({ plan, content: heat.content(template.defaults, 'en') });
  const [name, source] = [...files][0];
  assert.deepEqual(adapter.check(files, plan, root), []);
  assert.deepEqual(heat.checkPackage(files, root), []);
  assert.match(adapter.check(new Map(), plan, root).join('\n'), /no C# source/);
  for (const [changed, expected] of [
    [source.replace(' : IUserMod', ''), /IUserMod/],
    [source.replace(/}\s*$/, ''), /unbalanced/],
  ]) {
    assert.match(adapter.check(new Map([[name, changed]]), plan, root).join('\n'), expected);
  }
  for (const [changed, expected] of [
    [source.replace('override void OnBeforeSimulationFrame()', 'void Unused()'), /simulation frame/],
    [source.replace('field.Refresh(', '// field.Refresh('), /simulation frame/],
    [source.replace(' : LoadingExtensionBase', ''), /loading extension/],
    [source.replace('int delivered = fetch(b.m_position, amount, amount);', 'int delivered = amount;'), /power callback/],
    [source.replace('if (HeatField.Health) CheckResidents(', '// if (HeatField.Health) CheckResidents('), /health callback/],
    [source.replace('serializableDataManager.SaveData(Key, data)', 'System.GC.KeepAlive(data)'), /save callbacks/],
  ]) {
    const modified = new Map([[name, changed]]);
    assert.deepEqual(adapter.check(modified, plan, root), []);
    assert.match(heat.checkPackage(modified, root).join('\n'), expected);
  }
});

const treatment = { date: 2260, warmedDays: 11, cell: 1390, peak: 28, threshold: 24, rain: 0,
  hot: true, surface: 3.5, requested: 80, delivered: 78, newCases: 1 };
const unshaded = { ...treatment, surface: 5.75, requested: 102, delivered: 99, newCases: 3 };

function measuredReview(check) {
  const record = syntheticReview(check);
  for (const step of record.runs[0].steps) {
    if (step.id === 'install') continue;
    step.measurements = { map: step.id === 'transfer' ? 'Second fixture map' : 'First fixture map',
      treated: [{ ...(step.id === 'counterexample' ? unshaded : treatment) }] };
    if (['decision', 'transfer'].includes(step.id)) step.measurements.control = [{ ...unshaded }];
  }
  return record;
}

test('Heat Island requires cooled shade and a lower enabled callback signal under the same warmed weather', (t) => {
  const dir = workspace(t);
  run(dir, 0, 'init', 'request.json', 'ws');
  const build = run(dir, 0, 'build', 'ws');
  const healthy = measuredReview(build.hostCheck);
  writeJson(build.hostCheck, healthy);
  assert.equal(run(dir, 0, 'verify', 'ws').status, 'pass');
  for (const [change, reason] of [
    [(pair) => { pair.control[0].peak += 1; }, /same dates, cell and weather/],
    [(pair) => { pair.control[0].rain = 0.25; }, /same dates, cell and weather/],
    [(pair) => { pair.treated[0].warmedDays = 9; }, /after warmup/],
    [(pair) => { pair.treated[0].surface = pair.control[0].surface; }, /did not cool/],
    [(pair) => { Object.assign(pair.treated[0], { requested: 102, newCases: 3 }); }, /no enabled native effect fell/],
    [(pair) => { pair.control = []; }, /same dates, cell and weather/],
  ]) {
    const record = structuredClone(healthy);
    change(record.runs[0].steps.find(({ id }) => id === 'decision').measurements);
    writeJson(build.hostCheck, record);
    assert.match(run(dir, 1, 'verify', 'ws').checks[2].problems.join('\n'), reason);
  }
  const sameMap = structuredClone(healthy);
  sameMap.runs[0].steps.find(({ id }) => id === 'transfer').measurements.map = 'First fixture map';
  writeJson(build.hostCheck, sameMap);
  assert.match(run(dir, 1, 'verify', 'ws').checks[2].problems.join('\n'), /different map/);
  const paramsFile = path.join(dir, 'ws', 'parameters.json');
  writeJson(paramsFile, { ...json(paramsFile), airConditioning: 'off', heatSickness: 'off' });
  const disabled = run(dir, 0, 'build', 'ws');
  const spec = JSON.parse(unzip(disabled.zip, HOST_SPEC_FILE));
  assert.deepEqual(spec.measurements.effects, []);
  writeJson(disabled.hostCheck, measuredReview(disabled.hostCheck));
  assert.match(run(dir, 1, 'verify', 'ws').checks[2].problems.join('\n'), /no enabled native effect fell/);
});

test('remix preserves the base source and carries only its own IUserMod entry', (t) => {
  const dir = workspace(t);
  const source = 'using ICities; namespace Base { public class BaseMod : IUserMod { public string Name { get { return "Base"; } } public string Description { get { return "Base mod"; } } } }\n';
  const base = path.join(dir, 'Existing', 'Source');
  mkdirSync(base, { recursive: true });
  writeFileSync(path.join(base, 'BaseMod.cs'), source);
  run(dir, 0, 'remix', 'request.json', 'Existing', 'ws');
  const build = run(dir, 0, 'build', 'ws');
  const root = 'ExistingGameAnything/Source';
  assert.equal(unzip(build.zip, `${root}/BaseMod.cs`), source);
  const addition = unzip(build.zip, `${root}/GameAnything/HeatIsland.cs`);
  assert.doesNotMatch(addition, /: IUserMod/);
  assert.match(addition, /: ThreadingExtensionBase/);
  assert.match(unzip(build.zip, 'INSTALL.md'), /original mod's display name/);
  assert.deepEqual(run(dir, 1, 'verify', 'ws').checks.map(({ status }) => status), ['pass', 'pass', 'not_run']);
  assert.equal(readFileSync(path.join(base, 'BaseMod.cs'), 'utf8'), source);

  const plan = { templateId: 'heat-island' };
  const ours = adapter.files({ plan, content: heat.content(template.defaults, 'en', { baseName: 'Existing' }) });
  assert.throws(() => adapter.merge({
    base: new Map([['Source/GameAnything/HeatIsland.cs', 'existing source']]), ours, baseName: 'Existing',
  }), /Source collision/);
});
