import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { test } from 'node:test';
import { check, encodeNbt, nbt, TARGET } from '../lib/mod/adapters/minecraft-java.mjs';
import { loadTemplate } from '../lib/mod/catalog.mjs';
import { HOST_SPEC_FILE } from '../lib/mod/verify.mjs';
import { content, checkParams } from '../../tools/mods/templates/minecraft/java/real-ore-deposits/content.mjs';
import { scanRegion } from '../../tools/mods/templates/minecraft/java/real-ore-deposits/region-scan.mjs';

const ga = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const scratch = fileURLToPath(new URL('../../../.ga-tmp/mod-minecraft/', import.meta.url));
const pack = 'ga-real-ore-deposits';
const plan = { templateId: 'real-ore-deposits' };
const placedPath = (name) => `data/minecraft/worldgen/placed_feature/${name}.json`;
const configPath = (name) => `data/real_ore_deposits/worldgen/configured_feature/${name}.json`;
const defaults = { density: 'balanced' };
const resource = content(defaults);
const configured = (name) => resource[configPath(name)].config;
const unpack = (zip, name) => execFileSync('unzip', ['-p', zip, name]);

function cli(cwd, ...args) {
  const result = spawnSync(process.execPath, [ga, 'mod', ...args, '--json'], { cwd, encoding: 'utf8' });
  const data = result.stdout ? JSON.parse(result.stdout) : result.stderr;
  return { status: result.status, data };
}

function initScratch(t) {
  mkdirSync(scratch, { recursive: true });
  const cwd = mkdtempSync(join(scratch, 'test-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  writeFileSync(join(cwd, 'request.json'), JSON.stringify({
    schemaVersion: 1, entry: 'game', gameId: 'minecraft', edition: 'java', gameVersion: '1.21.1',
    locale: 'zh-CN', topic: '真实矿床和找矿',
  }));
  return cwd;
}

test('a Minecraft geology request generates the same standalone data pack twice', (t) => {
  const cwd = initScratch(t);
  const match = cli(cwd, 'match', 'request.json');
  assert.equal(match.data.candidates[0].templateId, plan.templateId);
  const init = cli(cwd, 'init', 'request.json', 'worldgen');
  assert.equal(init.status, 0, JSON.stringify(init.data));
  assert.equal(init.data.templateId, plan.templateId);
  const first = cli(cwd, 'build', 'worldgen');
  assert.equal(first.status, 0, JSON.stringify(first.data));
  const firstBytes = readFileSync(first.data.zip);
  const repeat = cli(cwd, 'init', 'request.json', 'repeat', '--id', 'worldgen');
  assert.equal(repeat.status, 0, JSON.stringify(repeat.data));
  const second = cli(cwd, 'build', 'repeat');
  assert.equal(second.status, 0, JSON.stringify(second.data));
  assert.notEqual(first.data.zip, second.data.zip);
  assert.equal(first.data.sha256, second.data.sha256);
  assert.deepEqual(firstBytes, readFileSync(second.data.zip));
  const names = execFileSync('unzip', ['-Z1', first.data.zip], { encoding: 'utf8' }).trim().split('\n');
  assert.equal(names.length, Object.keys(resource).length + 3);
  assert.deepEqual(names.filter((name) => !name.startsWith(`${pack}/`)).sort(), ['INSTALL.md', HOST_SPEC_FILE].sort());
  assert.ok(names.every((name) => !/\.mcfunction$|level\.dat$|neoforge/.test(name)));
  const files = new Map(names.map((name) => [name, unpack(first.data.zip, name)]));
  assert.deepEqual(check(files, plan, pack), []);
  const report = cli(cwd, 'verify', 'worldgen');
  assert.deepEqual(report.data.checks.map((row) => row.status), ['pass', 'pass', 'not_run']);

  assert.match(files.get('INSTALL.md').toString(), /datapacks/);
  assert.equal(JSON.parse(files.get(`${pack}/pack.mcmeta`)).pack.pack_format, 48);

  const gold = `${pack}/${placedPath('ore_gold_lower')}`;
  files.set(gold, files.get(gold).toString().replace('quartz_float', 'missing'));
  assert.match(check(files, plan, pack).join('\n'), /ore_gold_lower.*differs/);
  files.delete(`${pack}/${configPath('gossan')}`);
  assert.match(check(files, plan, pack).join('\n'), /missing .*gossan\.json/);
  files.set(`${pack}/data/minecraft/tags/function/tick.json`, '{"values":["example:tick"]}');
  assert.match(check(files, plan, pack).join('\n'), /unexpected .*tick\.json/);

  writeFileSync(join(cwd, 'worldgen', 'parameters.json'), '{"density":0}');
  const invalid = cli(cwd, 'plan', 'worldgen');
  assert.equal(invalid.status, 1);
  assert.match(invalid.data.problems.join('\n'), /density/);
});

test('seams, jasper bands and gold and lapis settings are encoded in the native feature graph', () => {
  assert.equal(configured('coal_seam').y_spread, 0);
  const seam = configured('coal_layers');
  assert.deepEqual(seam.layers.map((row) => row.height), [1, 1, 1]);
  assert.equal(seam.layers[0].provider.state.Name, 'minecraft:gray_terracotta');
  assert.equal(seam.layers[1].provider.entries[0].data.Name, 'minecraft:coal_ore');
  assert.equal(configured('banded_iron').y_spread, 0);
  assert.deepEqual(configured('iron_layers').layers.map((row) => row.provider.state?.Name ?? row.provider.entries[0].data.Name),
    ['minecraft:red_terracotta', 'minecraft:iron_ore', 'minecraft:red_terracotta', 'minecraft:iron_ore']);

  const lode = configured('quartz_lode');
  assert.equal(lode.layers[0].provider.entries[0].data.Name, 'minecraft:quartz_block');
  assert.equal(configured('quartz_float').vegetation_feature.feature, 'real_ore_deposits:quartz_lode');
  const mountain = resource[placedPath('ore_gold_lower')].placement;
  assert.equal(mountain[2].height.absolute, 105);
  assert.equal(mountain[3].max_inclusive, 0);
  assert.equal(mountain[5].heightmap, 'WORLD_SURFACE_WG');

  const river = configured('river_sediment');
  assert.equal(river.default.feature, 'minecraft:seagrass_slightly_less_short');
  assert.equal(river.features[0].chance, 1 / 240);
  assert.equal(river.features[0].feature.placement[2].predicate.type, 'minecraft:matching_fluids');
  assert.equal(configured('river_placer').state_provider.fallback.entries[1].data.Name, 'minecraft:gold_ore');
  assert.equal(configured('river_placer').state_provider.fallback.entries[0].weight, 19);

  assert.deepEqual(configured('lapis_contact_layer').allowed_placement.blocks, ['minecraft:calcite', 'minecraft:diorite']);
  assert.equal(resource[placedPath('ore_coal_lower')].placement[0].count, 5);
  assert.equal(resource[placedPath('ore_diamond_large')].feature, 'real_ore_deposits:disabled_ore');
  assert.equal(resource[placedPath('ore_redstone')], undefined);
});

test('porphyry disks overlap beneath a broad cap without rolling the ore grade twice', () => {
  const cap = configured('gossan');
  assert.equal(resource[placedPath('ore_copper')].feature, 'real_ore_deposits:gossan');
  assert.equal(cap.surface, 'floor');
  assert.ok(cap.xz_radius.min_inclusive >= 6);
  assert.ok(cap.vegetation_chance > 0);
  assert.equal(cap.vegetation_feature.feature, 'real_ore_deposits:porphyry_stockwork');
  const [offset] = cap.vegetation_feature.placement;
  assert.equal(offset.xz_spread, 0);
  const disk = configured('porphyry_stockwork');
  assert.equal(resource[configPath('porphyry_stockwork')].type, 'minecraft:disk');
  const radius = disk.radius.min_inclusive;
  const height = 2 * disk.half_height + 1;
  let footprint = 0;
  for (let x = -radius; x <= radius; x++) {
    for (let z = -radius; z <= radius; z++) {
      if (x * x + z * z <= radius * radius) footprint++;
    }
  }
  assert.ok(footprint * height >= 1300);
  assert.ok(offset.y_spread.max_inclusive + disk.half_height < -1);
  assert.ok(cap.xz_radius.max_inclusive + 1 + disk.radius.max_inclusive <= 16);
  assert.ok(disk.target.blocks.includes('minecraft:stone'));
  const states = disk.state_provider.fallback.entries;
  const grade = states.find((row) => row.data.Name === 'minecraft:copper_ore').weight
    / states.reduce((sum, row) => sum + row.weight, 0);
  assert.ok(grade >= 0.03 && grade <= 0.08);
  assert.ok(states.every((row) => !disk.target.blocks.includes(row.data.Name)));
});

test('every kimberlite column is tied to its exposed outcrop cell and confines diamonds to deep rock', () => {
  const pipeId = 'real_ore_deposits:kimberlite_column';
  assert.equal(resource[placedPath('ore_diamond_buried')].feature, 'real_ore_deposits:kimberlite_outcrop');
  const outcrop = configured('kimberlite_outcrop');
  assert.equal(outcrop.xz_radius, 1);
  assert.equal(outcrop.extra_edge_column_chance, 1);
  assert.equal(outcrop.vegetation_chance, 1);
  const colors = outcrop.ground_state.entries.map((row) => row.data.Name);
  assert.deepEqual(colors, ['minecraft:blue_terracotta', 'minecraft:cyan_terracotta', 'minecraft:green_terracotta']);
  const child = outcrop.vegetation_feature;
  assert.equal(child.feature, pipeId);
  assert.equal(JSON.stringify(resource).split(JSON.stringify(pipeId)).length, 2, 'only the outcrop can place a pipe column');
  const [exposed, marker, depth, host] = child.placement;
  assert.equal(child.placement.length, 4);
  assert.deepEqual(exposed, {
    type: 'minecraft:surface_relative_threshold_filter', heightmap: 'WORLD_SURFACE_WG', min_inclusive: 0, max_inclusive: 0,
  });
  assert.equal(marker.type, 'minecraft:block_predicate_filter');
  assert.deepEqual(marker.predicate, { type: 'minecraft:matching_blocks', blocks: colors, offset: [0, -1, 0] });
  assert.equal(depth.type, 'minecraft:height_range');
  assert.equal(depth.height.min_inclusive.absolute, depth.height.max_inclusive.absolute);
  assert.deepEqual(host.predicate.blocks, ['minecraft:deepslate', 'minecraft:tuff']);

  const pipe = configured('kimberlite_column');
  assert.equal(pipe.direction, 'up');
  assert.equal(pipe.prioritize_tip, false);
  const [deepLayer, shaft] = pipe.layers;
  const baseY = depth.height.min_inclusive.absolute;
  const diamond = 'minecraft:deepslate_diamond_ore';
  const states = deepLayer.provider.entries;
  assert.ok(states.find((row) => row.data.Name === diamond).weight / states.reduce((sum, row) => sum + row.weight, 0) <= 0.03);
  assert.ok(baseY >= -63 && baseY + deepLayer.height - 1 <= -40);
  assert.ok(shaft.provider.entries.every((row) => row.data.Name !== diamond));

  // Vanilla BlockColumnFeature checks the next position before writing the current one.
  for (const surfaceY of [63, 94, 200, 320]) {
    const markerY = surfaceY - 1;
    const blockAt = (y) => y === markerY ? colors[0] : y < 0 ? 'minecraft:deepslate' : 'minecraft:stone';
    assert.ok(marker.predicate.blocks.includes(blockAt(surfaceY + marker.predicate.offset[1])));
    assert.ok(!marker.predicate.blocks.includes('minecraft:grass_block'));
    let y = baseY;
    const limit = baseY + deepLayer.height + shaft.height;
    while (y < limit && pipe.allowed_placement.blocks.includes(blockAt(y + 1 + pipe.allowed_placement.offset[1]))) y++;
    assert.equal(y, markerY, 'the shaft writes up to the block immediately below its marker');
  }
});

test('density only tunes deposit frequency and has no zero preset', async () => {
  const { template, knowledge } = await loadTemplate(plan.templateId);
  assert.deepEqual(template.defaults, defaults);
  for (const locale of ['en', 'zh-CN']) {
    assert.deepEqual(Object.keys(template.hostCheck[locale]), ['install', 'start', 'decision', 'counterexample', 'replay', 'transfer']);
  }
  assert.deepEqual(template.bindings.map((row) => row.ruleId), knowledge.rules.map((row) => row.id));
  const presets = template.parameters.density.values.map((density) => {
    assert.deepEqual(checkParams({ density }), []);
    return content({ density });
  });
  const chances = presets.map((preset) => preset[placedPath('ore_copper')].placement[0].chance);
  assert.deepEqual(chances, [19, 12, 8]);
  const layers = presets.map((preset) => preset[configPath('porphyry_stockwork')]);
  assert.deepEqual(layers, [layers[0], layers[0], layers[0]]);
  for (const invalid of [null, {}, { density: 'none' }, { density: 0 }, { density: 'rich', rounds: 1 }]) {
    assert.notEqual(checkParams(invalid).length, 0);
  }
});

test('remix preserves a second data pack and rejects a conflicting worldgen override', (t) => {
  const cwd = initScratch(t);
  const base = join(cwd, 'MyPack');
  mkdirSync(join(base, 'data', 'mine', 'function'), { recursive: true });
  const meta = '{"pack":{"pack_format":48,"description":"Mine"}}';
  writeFileSync(join(base, 'pack.mcmeta'), meta);
  writeFileSync(join(base, 'data', 'mine', 'function', 'hi.mcfunction'), 'say hi\n');
  const remix = cli(cwd, 'remix', 'request.json', 'MyPack', 'joined');
  assert.equal(remix.status, 0, JSON.stringify(remix.data));
  const build = cli(cwd, 'build', 'joined');
  assert.equal(build.status, 0, JSON.stringify(build.data));
  assert.equal(unpack(build.data.zip, 'MyPack/pack.mcmeta').toString(), meta);
  assert.equal(unpack(build.data.zip, 'MyPack/data/mine/function/hi.mcfunction').toString(), 'say hi\n');
  assert.equal(JSON.parse(unpack(build.data.zip, `${pack}/pack.mcmeta`)).pack.pack_format, 48);
  assert.match(unpack(build.data.zip, 'INSTALL.md').toString(), /MyPack.*ga-real-ore-deposits/);
  assert.deepEqual(cli(cwd, 'verify', 'joined').data.checks.map((row) => row.status), ['pass', 'pass', 'not_run']);

  const override = placedPath('ore_coal_upper');
  mkdirSync(join(base, override, '..'), { recursive: true });
  writeFileSync(join(base, override), '{}');
  assert.equal(cli(cwd, 'remix', 'request.json', 'MyPack', 'conflict').status, 0);
  const conflict = cli(cwd, 'build', 'conflict');
  assert.equal(conflict.status, 1);
  assert.match(conflict.data.problems.join('\n'), /both packs define .*ore_coal_upper/);
});

test('Anvil scanner reads deflate, negative bounds and per-long padding in a synthetic region', () => {
  // Seventeen states force five bits per index. Index 12 starts a new long.
  const palette = ['deepslate', ...Array.from({ length: 15 }, (_, i) => `fixture_${i}`), 'deepslate_diamond_ore'];
  const packed = Array(Math.ceil(4096 / 12)).fill(0n);
  packed[0] |= 16n << 55n;
  packed[1] |= 16n;
  const bytes = deflateSync(encodeNbt(nbt.compound({
    xPos: nbt.int(-1), zPos: nbt.int(0), DataVersion: nbt.int(TARGET.dataVersion), Status: nbt.string('minecraft:full'),
    sections: nbt.list('compound', [nbt.compound({
      Y: nbt.byte(-4), block_states: nbt.compound({
        palette: nbt.list('compound', palette.map((name) => nbt.compound({ Name: nbt.string(`minecraft:${name}`) }))),
        data: nbt.longArray(packed),
      }),
    }), nbt.compound({
      Y: nbt.byte(-3), block_states: nbt.compound({
        palette: nbt.list('compound', [nbt.compound({ Name: nbt.string('minecraft:tuff') })]),
      }),
    })]),
  })));
  const region = Buffer.alloc(3 * 4096);
  region.writeUInt32BE((2 << 8) | 1, 31 * 4);
  region.writeUInt32BE(bytes.length + 1, 8192);
  region[8196] = 2;
  bytes.copy(region, 8197);
  assert.deepEqual(scanRegion(region, [-5, -64, 0, -3, -64, 0]), {
    chunks: 1, blocks: 3, counts: { 'minecraft:deepslate': 1, 'minecraft:deepslate_diamond_ore': 2 },
  });
  assert.deepEqual(scanRegion(region, [-16, -48, 0, -1, -48, 15]), {
    chunks: 1, blocks: 256, counts: { 'minecraft:tuff': 256 },
  });
  assert.deepEqual(scanRegion(region, [0, -64, 0, 15, -64, 15]), { chunks: 0, blocks: 0, counts: {} });
  region[8196] = 4;
  assert.throws(() => scanRegion(region, [-16, -64, 0, -1, -64, 15]), /unsupported region compression/);
});
