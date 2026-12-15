const NS = 'real_ore_deposits';
const id = (name) => `minecraft:${name}`;
const local = (name) => `${NS}:${name}`;
const typed = (type, fields) => ({ type: id(type), ...fields });
const state = (name) => ({ Name: id(name) });
const simple = (name) => typed('simple_state_provider', { state: state(name) });
const weighted = (blocks) => typed('weighted_state_provider', {
  entries: Object.entries(blocks).map(([name, weight]) => ({ data: state(name), weight })),
});
const uniform = (min, max) => typed('uniform', { min_inclusive: min, max_inclusive: max });
const altitude = (min, max, type = 'uniform') => typed('height_range', {
  height: typed(type, { min_inclusive: { absolute: min }, max_inclusive: { absolute: max } }),
});
const blocks = (names, offset) => typed('matching_blocks', {
  blocks: names.map(id), ...(offset ? { offset } : {}),
});
const requireBlock = (predicate) => typed('block_predicate_filter', { predicate });
const shiftY = (height) => typed('random_offset', { xz_spread: 0, y_spread: height });
const relativeSurface = (heightmap, min, max) => typed('surface_relative_threshold_filter', {
  heightmap, min_inclusive: min, max_inclusive: max,
});
const floor = (heightmap) => typed('heightmap', { heightmap });
const count = (n) => typed('count', { count: n });
const rarity = (chance) => typed('rarity_filter', { chance });
const placed = (feature, ...placement) => ({ feature, placement });
const topLevel = (feature, frequency, ...placement) =>
  placed(feature, frequency, typed('in_square'), ...placement, typed('biome'));
const column = (allowed_placement, direction, ...layers) =>
  typed('block_column', { allowed_placement, direction, layers, prioritize_tip: false });
const layer = (height, provider) => ({ height, provider });
const patch = (tries, xz_spread, y_spread, feature) => typed('random_patch', { tries, xz_spread, y_spread, feature });
const disk = (target, radius, half_height, fallback) =>
  typed('disk', { target, radius, half_height, state_provider: { fallback, rules: [] } });
const marker = (ground_state, vegetation_feature, vegetation_chance, xz_radius, extra_edge_column_chance = 0.35) => typed('vegetation_patch', {
  replaceable: `#${local('surface_rock')}`, depth: 1, surface: 'floor', vertical_range: 5,
  extra_bottom_block_chance: 0, extra_edge_column_chance,
  ground_state, vegetation_feature, vegetation_chance, xz_radius,
});

const ROCK = ['stone', 'granite', 'diorite', 'andesite', 'tuff'];
const SURFACE_ROCK = [...ROCK, 'grass_block', 'dirt', 'coarse_dirt', 'gravel'];
const carbonate = blocks(['calcite', 'diorite']);
const drySurface = typed('surface_water_depth_filter', { max_water_depth: 0 });
const dryGround = [drySurface, floor('WORLD_SURFACE_WG'), requireBlock(blocks(['air', 'cave_air']))];
const ground = blocks(ROCK);
const deep = blocks(['deepslate', 'tuff']);

export const DENSITIES = ['sparse', 'balanced', 'rich'];

export function checkParams(params) {
  if (!params || Object.keys(params).length !== 1 || !DENSITIES.includes(params.density)) {
    return ['density must be sparse, balanced or rich'];
  }
  return [];
}

export function content(params) {
  const problems = checkParams(params);
  if (problems.length) throw new Error(problems.join('; '));
  const abundance = DENSITIES.indexOf(params.density);
  const frequency = (defaults) => rarity(defaults[abundance]);
  const resources = {};
  function add(namespace, registry, name, json) {
    resources[`data/${namespace}/worldgen/${registry}/${name}.json`] = json;
  }
  function feature(name, { type, ...config }) {
    add(NS, 'configured_feature', name, { type, config });
    return local(name);
  }
  function replace(name, placement) {
    add('minecraft', 'placed_feature', `ore_${name}`, placement);
  }

  const coalLayers = feature('coal_layers', column(ground, 'down',
    layer(1, simple('gray_terracotta')), layer(1, weighted({ coal_ore: 4, gray_terracotta: 1 })),
    layer(1, simple('gray_terracotta'))));
  const seam = feature('coal_seam', patch(120, 9, 0, placed(coalLayers, requireBlock(ground))));
  replace('coal_upper', topLevel(seam, count([1, 2, 3][abundance]), altitude(40, 100)));

  const jasper = simple('red_terracotta');
  const band = weighted({ iron_ore: 3, stone: 1 });
  const ironLayers = feature('iron_layers', column(ground, 'down',
    layer(1, jasper), layer(1, band), layer(1, jasper), layer(1, band)));
  const iron = feature('banded_iron', patch(90, 8, 0, placed(ironLayers, requireBlock(ground))));
  replace('iron_middle', topLevel(iron, frequency([3, 2, 1]), altitude(12, 52)));

  // A neighboring disk cannot reroll a block that is already part of the body.
  const stockwork = feature('porphyry_stockwork', disk(ground, uniform(7, 8), 4,
    weighted({ polished_granite: 54, polished_andesite: 40, copper_ore: 6 })));
  const gossan = feature('gossan', marker(weighted({ orange_terracotta: 5, brown_terracotta: 3 }),
    placed(stockwork, shiftY(uniform(-21, -10))), 0.28, uniform(6, 7)));
  replace('copper', topLevel(gossan, frequency([19, 12, 8]), ...dryGround,
    requireBlock(blocks(['stone', 'granite', 'diorite', 'andesite', 'grass_block', 'dirt', 'coarse_dirt'], [0, -1, 0]))));

  const vein = feature('quartz_lode', column(ground, 'down',
    layer(uniform(3, 7), weighted({ quartz_block: 5, gold_ore: 1 }))));
  const float = feature('quartz_float', marker(weighted({ quartz_block: 4, calcite: 1 }),
    placed(vein, shiftY(uniform(-7, -3)), requireBlock(ground)), 0.3, uniform(1, 2)));
  // Sample Y=105 to filter low columns, then move to the actual surface.
  const mountainCheck = [
    typed('height_range', { height: { absolute: 105 } }),
    relativeSurface('WORLD_SURFACE_WG', -384, 0),
  ];
  replace('gold_lower', topLevel(float, frequency([4, 2, 1]), ...mountainCheck, ...dryGround,
    requireBlock(blocks(['stone', 'granite', 'diorite', 'andesite', 'gravel'], [0, -1, 0]))));

  const riverSediment = blocks(['gravel', 'sand', 'clay', 'dirt']);
  const placer = feature('river_placer', disk(riverSediment, uniform(2, 4), 2,
    weighted({ gravel: 19, gold_ore: 1 })));
  // Vanilla 1.21.1 only lists seagrass_river in the river biome. Retain its
  // count, order and default feature, diverting a small fraction to placers.
  const riverAttempts = 48;
  const river = feature('river_sediment', typed('random_selector', {
    features: [{
      chance: 1 / (riverAttempts * [8, 5, 3][abundance]),
      feature: placed(placer, shiftY(-1), requireBlock(riverSediment),
        requireBlock(typed('matching_fluids', { fluids: ['minecraft:water'], offset: [0, 1, 0] }))),
    }],
    default: placed(id('seagrass_slightly_less_short')),
  }));
  add('minecraft', 'placed_feature', 'seagrass_river',
    placed(river, typed('in_square'), floor('OCEAN_FLOOR_WG'), count(riverAttempts), typed('biome')));

  const blueGround = { blue_terracotta: 8, cyan_terracotta: 4, green_terracotta: 1 };
  // Block columns look one block ahead. Test the block being written so the
  // shaft ends directly against the marker that authorized this same column.
  const pipeHost = blocks([...SURFACE_ROCK, 'deepslate', 'air', 'cave_air'], [0, -1, 0]);
  const pipeColumn = feature('kimberlite_column', column(pipeHost, 'up',
    layer(12, weighted({ basalt: 28, tuff: 11, deepslate_diamond_ore: 1 })),
    layer(368, weighted({ basalt: 7, tuff: 4 }))));
  const outcrop = feature('kimberlite_outcrop', marker(weighted(blueGround), placed(pipeColumn,
    relativeSurface('WORLD_SURFACE_WG', 0, 0), requireBlock(blocks(Object.keys(blueGround), [0, -1, 0])),
    altitude(-58, -58), requireBlock(deep)), 1, 1, 1));
  replace('diamond_buried', topLevel(outcrop, frequency([13, 9, 6]), ...dryGround,
    requireBlock(blocks(SURFACE_ROCK, [0, -1, 0]))));

  const lapisLayer = feature('lapis_contact_layer', column(carbonate, 'down',
    layer(1, weighted({ calcite: 4, lapis_ore: 1 }))));
  const lapis = feature('lapis_contact', patch(45, 4, 2, placed(lapisLayer, requireBlock(carbonate))));
  replace('lapis', topLevel(lapis, count([3, 5, 7][abundance]), altitude(0, 164)));

  // The retained vanilla entries keep their host rules, but have fewer attempts.
  const background = [
    ['coal_lower', 'coal_buried', 5, 0, 192, 'trapezoid'],
    ['iron_upper', 'iron', 25, 80, 384, 'trapezoid'],
    ['iron_small', 'iron_small', 5, -64, 72],
    ['copper_large', 'copper_large', 8, -16, 112, 'trapezoid'],
    ['gold', 'gold_buried', 3, -64, 32, 'trapezoid'],
    ['gold_extra', 'gold', 20, 32, 256],
    ['diamond', 'diamond_small', 3, -144, 16, 'trapezoid'],
    ['diamond_medium', 'diamond_medium', 1, -64, -4],
    ['lapis_buried', 'lapis_buried', 3, -64, 64],
  ];
  for (const [name, configured, attempts, min, max, type] of background) {
    replace(name, topLevel(id(`ore_${configured}`), count(attempts), altitude(min, max, type)));
  }
  replace('diamond_large', placed(feature('disabled_ore', typed('no_op'))));
  resources[`data/${NS}/tags/block/surface_rock.json`] = {
    values: SURFACE_ROCK.map(id),
  };
  return resources;
}
