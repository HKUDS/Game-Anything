import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { productionFiles } from './production.mjs';
import { compileRules } from './_shared/build-rules.mjs';
import { discoverTemplates, syncTemplateReadme, templateRoot as here, templateSlug as slug } from './registry.mjs';
import { isPackageBodyPath } from '../../../harness/cli/lib/package-layout.mjs';
import { publishDirectory } from './_shared/publish-dir.mjs';

const repo = fileURLToPath(new URL('../../..', import.meta.url));
const read = (file) => readFileSync(file, 'utf8');
const readShared = (name) => read(path.join(here, '_shared', name));
const parse = (file) => JSON.parse(read(file));
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const integers = { type: 'integer' };
const boolean = { type: 'boolean' };
const array = (items) => ({ type: 'array', items });
const object = (properties) => ({ type: 'object', properties });
const schema = (keys) => Object.fromEntries(keys.split(' ').map((key) => [key, integers]));
const defaultPalette = (value) => Object.fromEntries(
  'sky surface ink accent on-accent danger success mid night ground'.split(' ').map((name, i) => [name, value[i]]));
const definitions = {
  'room-management': {
    title: 'Room Management', workflow: 'management-sim', dimension: '2.5d', style: 'paper-cut',
    camera: 'Three-quarter cutaway with three live stations along the front',
    palette: ['#f1ce9b', '#fff3d1', '#322c33', '#983f34', '#ffffff', '#852c34', '#3f705e', '#c48e72', '#564053', '#b88356'],
    capability: 'deadline-service', goal: 'Sequence service operations while work consumes the shift budget.',
    action: 'station-0', actions: ['station-0', 'station-1', 'station-2', 'wait'], phases: ['opening', 'rush', 'closing'],
    observation: { ...schema('round good bad target time guest part'), queue: array(array(integers)) },
    knowledge: ['Complete the steps of an order in sequence before the deadline.',
      'Working a station out of order consumes time and cannot finish the ticket.'],
  },
  'card-roguelite': {
    title: 'Card Roguelite', workflow: 'roguelite-run', dimension: '2d', style: 'woodcut',
    camera: 'Side-on encounter with route above the characters and a fan below',
    palette: ['#a6bec0', '#fff2d4', '#233b46', '#8f3929', '#ffffff', '#802d3d', '#3f6656', '#6e9295', '#283c51', '#b39368'],
    capability: 'intent-conditioned-response', goal: 'Read a visible threat, preserve health, and draft useful tools for a multi-stage route.',
    action: 'card-0', actions: ['card-0', 'card-1', 'card-2', 'card-3', 'route-0', 'route-1', 'draft-0', 'draft-1', 'wait'],
    phases: ['opening', 'ascent', 'finale'],
    observation: { ...schema('round good bad target enemy hp intent beat path hazard banked energy draw discard'), mode: { enum: ['route', 'fight', 'reward'] },
      hand: array(integers), deck: array(integers), relic: array(integers) },
    knowledge: ['The right tool addresses the announced hazard and prevents its counterstrike.',
      'Using another tool in that same window leaves the hazard free to push back.'],
  },
  'builder-sandbox': {
    title: 'Builder Sandbox', workflow: 'builder-route', dimension: '2d', style: 'blueprint',
    camera: 'Top-down work board showing candidate links and the finished path',
    palette: ['#f3e9be', '#fcf5dc', '#26493d', '#27624d', '#ffffff', '#8e302e', '#34694d', '#8aa477', '#354f39', '#b0bc82'],
    capability: 'budgeted-network-planning', goal: 'Find a connected route that satisfies terrain requirements within a cost budget.',
    action: 'place-1-0', actions: [0, 1, 2].flatMap((r) => [0, 1].map((k) => `place-${r}-${k}`)).concat('undo', 'test', 'next', 'wait'),
    phases: ['opening', 'commission', 'handover'],
    observation: { ...schema('round good bad target cost weak moves budget tolerance stars'), board: array(array(integers)),
      path: array(object(schema('row kind'))), review: boolean },
    knowledge: ['Weak pieces cannot safely cover every marked stretch in a connected route.',
      'Using a light piece on a marked stretch can make the whole route fail its simulation.'],
    additionalKnowledge: ['A submitted route must reach the destination within the total cost budget.',
      'Spend the budget before finishing the route, or submit it when a connection still has a gap.'],
  },
};
async function loadMaterializer(manifest) {
  const { id, modulePath, materializer: entry } = manifest;
  try {
    // These three packages share the original materializer in this module.
    if (modulePath === fileURLToPath(import.meta.url) &&
        Object.hasOwn(definitions, id) && entry.export === 'legacyPackageFiles') {
      return legacyPackageFiles;
    }
    if (modulePath === fileURLToPath(import.meta.url)) throw new Error('materializer cannot import the builder');
    const module = await import(pathToFileURL(modulePath));
    if (typeof module[entry.export] !== 'function') {
      throw new Error(`${entry.module} does not export a function named ${entry.export}`);
    }
    return module[entry.export];
  } catch (error) {
    throw new Error(`modes/guided/templates/${id}/template.json: ${error.message}`, { cause: error });
  }
}

const discovered = new Map(await Promise.all(discoverTemplates().map(async (manifest) =>
  [manifest.id, { ...manifest, files: await loadMaterializer(manifest) }])));
const contentLook = [...discovered.values()].some(({ contentBinding }) => contentBinding?.version === 1)
  ? await import('../style-packs/_shared/look/content.mjs') : undefined;
const standard = Object.keys(definitions).filter((id) => discovered.has(id));
export const templates = Object.freeze([...standard, ...[...discovered.keys()].filter((id) => !standard.includes(id))]);

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const nonblank = (value) => typeof value === 'string' && value.trim().length > 0;
const knownFields = (value, fields) => record(value) && Object.keys(value).every((key) => fields.includes(key));
const parameterTypes = { array: Array.isArray, number: Number.isFinite, integer: Number.isSafeInteger,
  string: nonblank, boolean: (value) => typeof value === 'boolean', object: record };
const sum = (values) => values.reduce((total, n) => total + n, 0);
const numericList = (values, valid = Number.isFinite) => Array.isArray(values) && values.length > 0 && values.every(valid);
const positive = (value) => Number.isFinite(value) && value > 0;
const cross = (frame, direction) => numericList(frame) && numericList(direction) && frame.length === 2 && direction.length === 2
  ? frame[0] * direction[1] - frame[1] * direction[0] : NaN;

// An operator evaluates the installed slot's authored parameter names. Returning undefined rejects its domain.
const operators = {
  sum: ['additive-combination', ({ inputs, reducer }) => reducer === 'sum' && numericList(inputs) ? sum(inputs) : undefined],
  'signed-sum': ['additive-combination', ({ contributions, aggregation, zeroResult }) =>
    aggregation === 'sum signed' && zeroResult === 0 && numericList(contributions) ? sum(contributions) : undefined],
  'reciprocal-sum': ['ratio-trade-off', ({ inputs, reducer }) =>
    reducer === 'reciprocal sum' && numericList(inputs, positive) ? 1 / sum(inputs.map((n) => 1 / n)) : undefined],
  'divide-by-count': ['ratio-trade-off', ({ repeatedValue, count, reducer }) =>
    reducer === 'divide by count' && Number.isSafeInteger(count) && count > 0 ? repeatedValue / count : undefined],
  'scoped-zero': ['classification', ({ specialInput, scope, output }) =>
    specialInput === 0 && nonblank(scope) && output === 0 ? output : undefined],
  multiply: ['ratio-trade-off', ({ input, scale, multiplier }) => multiplier === 'multiply' ? input * scale : undefined],
  'half-product': ['ratio-trade-off', ({ input, scale, multiplier }) => multiplier === 'half-product' ? input * scale / 2 : undefined],
  'cross-product': ['spatial-constraint', ({ frame, direction, projection }) =>
    projection === 'signed cross-product' ? cross(frame, direction) : undefined],
  'half-cross-product': ['spatial-constraint', ({ frame, direction, projection }) =>
    projection === 'half signed cross-product' ? cross(frame, direction) / 2 : undefined],
  'greater-than': ['threshold', ({ input, limit, comparison }) => comparison === '>' ? input > limit : undefined],
  'scaled-amount': ['ratio-trade-off', ({ input, area, coefficient }) =>
    [input, area, coefficient].every(positive) ? input * area * coefficient : undefined],
  overflow: ['conservation', ({ incoming, freeCapacity, excessRoute }) =>
    [incoming, freeCapacity].every(positive) && nonblank(excessRoute) ? Math.max(0, incoming - freeCapacity) : undefined],
  'upstream-path': ['spatial-constraint', ({ directedLinks, position, test }) => {
    if (directedLinks?.length !== 2 || !directedLinks.every((edge) => Array.isArray(edge) && edge.length === 2 && edge.every(nonblank))) return;
    const [[source, junction], [start, outlet]] = directedLinks;
    if (test === `on path before ${outlet}` && new Set([source, position, outlet]).size === 3) return junction === position && start === position;
  }],
  'rate-exceeds': ['threshold', ({ volume, duration, rateLimit }) =>
    [volume, duration, rateLimit].every(positive) ? volume / duration > rateLimit : undefined],
};

/** Compile one package-relative authored binding against the installed template and look declarations. */
function compileContent(manifest, pack, source) {
  const { id, contentBinding: contract } = manifest;
  if (contract?.version !== 1) throw new Error(`${id} has no version 1 content materializer`);
  if (!Array.isArray(contract.roles) || !record(contract.slots)) throw new Error(`${id} has an incomplete content materializer declaration`);
  if (!manifest.looks?.includes(pack)) throw new Error(`${id} does not support pack ${pack}; choose ${manifest.looks?.join(', ')}`);
  const look = parse(path.join(repo, 'modes/guided/style-packs', pack, 'pack.json'));
  if (look.id !== pack || !look.engines?.includes('plain')) throw new Error(`${pack} is incompatible with ${id}'s browser engine`);

  let binding;
  try { binding = JSON.parse(source.bytes); }
  catch (error) { throw new Error(`Content binding is not JSON: ${error.message}`); }
  if (!knownFields(binding, ['version', 'structure', 'domain', 'knowledgeGoal', 'model', 'slots', 'roles']) || binding.version !== 1 ||
      !nonblank(binding.domain) || !nonblank(binding.knowledgeGoal) || !record(binding.slots) || !record(binding.roles) ||
      (binding.model !== undefined && (!nonblank(binding.model) || !slug.test(binding.model)))) {
    throw new Error('Content binding needs version 1, structure, domain, knowledgeGoal, slots and roles');
  }
  const bytes = readFileSync(path.join(repo, 'modes/guided/skills/ga-game-design/structures', id + '.json'));
  const structure = JSON.parse(bytes);
  const identity = { id, version: structure.version, sha256: sha256(bytes) };
  if (structure.template !== id || !isDeepStrictEqual(binding.structure, identity)) {
    throw new Error(`Content structure is incompatible; expected ${id} version ${identity.version} sha256 ${identity.sha256}`);
  }
  const extras = Object.keys(binding.slots).filter((key) => !structure.slots.some(({ id }) => id === key));
  if (extras.length) throw new Error(`Content has unsupported slot ${extras[0]}`);
  const slots = Object.fromEntries(structure.slots.map(({ id, shape, parameters }) => {
    const authored = binding.slots[id];
    if (!knownFields(authored, ['operator', 'unit', 'parameters'])) throw new Error(`Content slot ${id} needs an operator, unit and parameters`);
    const support = contract.slots?.[id];
    const operation = Object.hasOwn(operators, authored.operator) && operators[authored.operator];
    if (!operation || operation[0] !== shape || !support?.operators?.includes(authored.operator)) {
      throw new Error(`Content slot ${id} has unsupported operator ${authored.operator} for ${shape}`);
    }
    if (!nonblank(authored.unit) || !support.units?.includes(authored.unit)) {
      throw new Error(`Content slot ${id} has incompatible unit ${authored.unit}; expected ${support.units?.join(', ')}`);
    }
    if (!knownFields(authored.parameters, Object.keys(parameters))) throw new Error(`Content slot ${id} has incompatible parameters`);
    for (const [key, type] of Object.entries(parameters)) {
      if (!parameterTypes[type]?.(authored.parameters[key])) throw new Error(`Content slot ${id}.${key}: expected ${type}`);
    }
    const result = operation[1](authored.parameters);
    if (typeof result !== 'boolean' && !Number.isFinite(result)) throw new Error(`Content slot ${id} has invalid inputs for ${authored.operator}`);
    return [id, { ...authored, shape, result }];
  }));
  for (const [id, role] of Object.entries(binding.roles)) {
    if (!contract.roles?.includes(id)) throw new Error(`Content has unsupported role ${id}`);
    if (!knownFields(role, ['noun', 'visual', 'cues']) || Object.values(role.cues ?? {}).some((cue) => !knownFields(cue, ['text', 'unit']))) {
      throw new Error(`Content role ${id} has incompatible fields`);
    }
  }
  contentLook.createContentBindings(binding, { required: contract.roles });
  return { content: { ...binding, slots, pack, locale: source.locale, concept: source.concept, sha256: sha256(source.bytes),
    phases: structure.levels.map(({ id, rules }) => ({ id, rules })) }, climax: structure.climax };
}

function completeBoundPackage(files, manifest, { content, climax }) {
  const { entry, i18n, templateStyle } = manifest;
  if (!/\.html?$/i.test(entry) || !String(files[entry]).replace(/<!--[\s\S]*?-->/g, '').trim()) {
    throw new Error('Content materializer emitted a blank or non-HTML browser entry');
  }
  if (templateStyle?.pack !== content.pack) throw new Error(`Content materializer must emit pack ${content.pack}`);
  if (!Array.isArray(i18n?.locales) || !i18n.locales.includes(content.locale) || !i18n.dir) {
    throw new Error(`Content materializer must ship locale ${content.locale}`);
  }
  for (const lang of i18n.locales) {
    if (!files[`${i18n.dir}/${lang}.json`]) throw new Error(`Content materializer is missing the ${lang} locale table`);
    for (const [id, { noun, cues = {} }] of Object.entries(content.roles)) {
      if (!nonblank(noun[lang]) || Object.values(cues).some(({ text, unit }) => !nonblank(text[lang]) || unit && !nonblank(unit[lang]))) {
        throw new Error(`Content role ${id} is missing copy for locale ${lang}`);
      }
    }
  }
  const plan = JSON.parse(files['design/levels.json'] ?? 'null');
  if (!isDeepStrictEqual(plan?.structure, content.structure) || plan?.beats?.at(-1)?.id !== climax ||
      !isDeepStrictEqual(plan?.beats?.map(({ id, rules }) => ({ id, rules: [...(rules ?? [])].sort() })),
        content.phases.map(({ id, rules }) => ({ id, rules: rules.map(({ id }) => id).sort() })))) {
    throw new Error('Content materializer must emit design/levels.json with the pinned phases and scheduled slots');
  }
  const knowledge = JSON.parse(files['design/knowledge.json'] ?? 'null');
  const rules = knowledge?.rules;
  if (!Array.isArray(rules) || !rules.every((rule) => nonblank(rule?.statement)) ||
      !isDeepStrictEqual(rules.map(({ id }) => id).sort(), Object.keys(content.slots).sort())) {
    throw new Error('Content materializer must emit one design/knowledge.json rule for each bound slot');
  }
  Object.assign(manifest, { template: content.structure.id, contentBindingVersion: 1, domain: content.domain,
    knowledgeGoal: content.knowledgeGoal, i18n: { ...i18n, default: content.locale } });
  files['ga.json'] = json(manifest);
  files['game/data/content-binding.json'] = json(content);
}

function firstLookKey(family, name, authoredTitles, config, locales, nextAction) {
  const hints = {
    'room-management': {
      en: { about: 'Running a bakery', first: 'first workstation', next: 'second workstation' },
      'zh-CN': { about: '经营面包店', first: '第一个工位', next: '第二个工位' },
    },
    'card-roguelite': {
      en: { about: 'Mountain rescue', first: 'first tool card', next: 'match a card to the next hazard' },
      'zh-CN': { about: '山路救援', first: '第一张工具牌', next: '用对应的牌应对下一处险情' },
    },
    'builder-sandbox': {
      en: { about: 'Lighting park paths', first: 'middle socket', next: 'red socket' },
      'zh-CN': { about: '给公园路灯接线', first: '中间的接点', next: '红色接点' },
    },
  }[family];
  const nextIndex = family === 'builder-sandbox' ? 1 : Number(nextAction.at(-1));
  const target = config.targets[config.browserTier];
  return Object.fromEntries(Object.entries(locales).map(([lang, copy]) => {
    const local = hints[lang];
    const about = [copy.title, authoredTitles[lang]];
    if (family === 'room-management' && copy.subtitle) about.unshift(copy.subtitle);
    if (name === 'default') about.push(local.about);
    const goal = copy.goal.replaceAll('{target}', target).replaceAll('{rounds}', config.rounds);
    return [lang, {
      about: [...new Set(about)], goal: [goal],
      firstAction: [copy.objects[0], local.first], confirmed: [copy.confirm],
      nextAction: [copy.objects[nextIndex] ?? copy.objects[0], local.next],
    }];
  }));
}

function styleFiles(theme, def) {
  const pack = theme.pack ? parse(path.join(repo, 'modes/guided/style-packs', theme.pack, 'pack.json')) : null;
  const tokens = pack?.tokens ?? { palette: defaultPalette(def.palette), type: { family: 'system-ui', weight: 500 },
    spacing: [4, 7, 11, 20, 32], radii: [7, 5], border: 2, shadow: '3px 3px 0 var(--ga-ink)' };
  const palette = tokens.palette;
  const scale = tokens.type.scale ?? [14, 16, 22, 34, 62];
  const settings = {
    'ga-pack': pack?.id || 'template-default',
    ...Object.fromEntries(Object.entries(palette).map(([role, val]) => ['ga-' + role, val])),
    'ga-font': tokens.type.serif ? 'Georgia, "Songti SC", serif' : pack?.id === 'monochrome-dither'
      ? '"Courier New", "PingFang SC", monospace' : 'system-ui, "PingFang SC", sans-serif',
    'ga-weight': tokens.type.weight, 'ga-border': tokens.border + 'px',
    ...Object.fromEntries(scale.map((size, i) => ['ga-type-' + ['small', 'body', 'label', 'title', 'display'][i], size + 'px'])),
    'ga-type-readable': 'max(var(--ga-type-body), 18px)', 'ga-idle': '1800ms',
    'ga-radius-action': tokens.radii[0] + 'px', 'ga-radius-edge': tokens.radii[1] + 'px',
    'ga-shadow': tokens.shadow, 'ga-fast': (pack?.motion?.fastMs ?? 125) + 'ms',
    'ga-ease': pack?.motion?.ease ?? 'ease-out', 'cue-wave': pack?.id === 'cozy-pixel' ? 'square' : 'triangle',
    ...Object.fromEntries(tokens.spacing.map((value, i) => ['ga-space-' + ['xs', 'sm', 'md', 'lg', 'xl'][i], value + 'px'])),
  };
  const preview = pack ? read(path.join(repo, 'modes/guided/style-packs', pack.id, 'theme.css')) : '';
  const css = ':root {\n' + Object.entries(settings).map(([key, value]) => `  --${key}: ${value};`).join('\n') + '\n}\n' +
    read(path.join(repo, 'modes/guided/style-packs', '_shared', 'kit.css')) + '\n' + preview;
  return { css, pack, look: { style: pack?.style || def.style, dimension: pack?.dimension || def.dimension,
    stylisation: pack?.description.en || def.title, camera: def.camera,
    palette: Object.values(palette), conceit: theme.world } };
}

function validateTheme(theme, config) {
  const { family } = config;
  const room = family === 'room-management';
  const card = family === 'card-roguelite';
  const objects = room ? 3 : card ? 4 : 2;
  const text = (value) => typeof value === 'string' && value.trim();
  const textList = (list, count) => Array.isArray(list) && list.length === count && list.every(text);
  const integer = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
  const validKeys = (lang) => {
    const copy = theme.locales?.[lang];
    return copy && textList(copy.objects, objects) && textList(copy.names, objects) &&
      ['title', 'goal', 'first', 'confirm', 'next', ...(room || card ? [] : ['tip'])].every((key) => text(copy[key]));
  };
  if (!slug.test(theme.id) || !text(theme.world) || !textList(theme.art?.symbols, objects) ||
      !['en', 'zh-CN'].every(validKeys)) {
    throw new Error('Theme needs an ID, world, art symbols and complete en/zh-CN text for this genre');
  }
  if (!integer(config.rounds, 8, 24) || !integer(config.browserTier, 0, 2) ||
      config.targets?.length !== 3 || !config.targets.every((goal) => integer(goal, 1, config.rounds * (room ? 3 : 1)))) {
    throw new Error('Rules need a valid run length, browser tier and three reachable targets');
  }
  if (room && (!Array.isArray(config.recipes) || config.recipes.length < 3 ||
      !config.recipes.every((recipe) => Array.isArray(recipe) && recipe.length === 2 && recipe.every((slot) => integer(slot, 0, 2))) ||
      config.recipes[0].join() !== '0,1' || !textList(theme.art.props, 3) || !textList(theme.art.clothes, 3))) {
    throw new Error('Room needs three recipes starting with [0,1], three props and three cast colours');
  }
  if (card && (config.counters?.length !== 4 || new Set(config.counters).size !== 4 ||
      !config.counters.every((id) => integer(id, 0, 3)) || config.counters[0] !== 0 || config.counters[2] === 1)) {
    throw new Error('Card counters must map each hazard to a unique card and preserve distinct opening prompts');
  }
  if (!room && !card && (!integer(config.length, 3, 6) || !Number.isFinite(config.roughness) ||
      config.roughness < 0 || config.roughness > 1)) {
    throw new Error('Builder needs three to six columns and roughness between zero and one');
  }
}

function packageFiles(family, name, options) {
  const manifest = discovered.get(family);
  if (!manifest) throw new Error(`Choose a template: ${templates.join(', ')}`);
  name ??= manifest.defaultTheme;
  if (!slug.test(name)) throw new Error('Theme must be a lowercase slug');
  if (options.style !== undefined && options.style !== '' && !slug.test(options.style)) {
    throw new Error('Style must be a pack slug');
  }
  if (options.id !== undefined && !slug.test(options.id)) throw new Error('Game id must be a lowercase slug');
  if ([options.title, options.titleZh].some((value) => value !== undefined &&
      (typeof value !== 'string' || !value.trim()))) throw new Error('Title must be nonempty');
  const binding = options.contentSource && compileContent(manifest, options.pack, options.contentSource);
  if (binding) {
    const { contentSource, ...publicOptions } = options;
    options = { ...publicOptions, content: structuredClone(binding.content) };
  }
  const root = path.join(here, family);
  const args = {
    family, name, root, options, styleFiles, repo, dependencies: { compile: compileRules, readShared, repo },
    get theme() {
      const source = parse(path.join(root, ...(name === 'default' ? [] : ['themes', name]), 'theme.json'));
      if (options.style !== undefined) source.pack = options.style;
      return source;
    },
    get rules() { return parse(path.join(root, 'rules', name + '.json')); },
    get config() { return { ...this.rules, family }; },
  };
  const files = manifest.files(...(manifest.materializer.args ?? ['name', 'options']).map((arg) => args[arg]));
  if (!files || !Object.hasOwn(files, 'ga.json')) throw new Error(`${family}/${name}: materializer must return a package file map`);
  const manifestData = JSON.parse(files['ga.json']);
  if (typeof manifestData.entry !== 'string' || !Object.hasOwn(files, manifestData.entry) ||
      !isPackageBodyPath(manifestData.entry, manifestData)) {
    throw new Error(`${family}/${name}: materializer must emit the declared browser entry`);
  }
  for (const [file, content] of Object.entries(files)) {
    if (/[\\:]/.test(file) || file.split('/').some((part) => !part || part === '.' || part === '..') ||
        (typeof content !== 'string' && !Buffer.isBuffer(content))) {
      throw new Error(`${family}/${name}: invalid package output ${file}`);
    }
  }
  if (binding) completeBoundPackage(files, manifestData, binding);
  return files;
}

export function legacyPackageFiles(family, name, root, config, theme, options) {
  const def = definitions[family];
  validateTheme(theme, config);
  const domain = read(path.join(root, 'rules/domain.js'));
  const common = readShared('environment.js');
  const copy = JSON.parse(readShared('copy.json'));
  const { css, pack, look } = styleFiles(theme, def);
  const langs = ['zh-CN', 'en'];
  const authoredTitles = Object.fromEntries(langs.map((lang) => [lang, theme.locales[lang].title]));
  if (options.title) theme.locales.en.title = options.title;
  // A new title never leaves the template's own name in the other locale.
  if (options.titleZh || options.title) theme.locales['zh-CN'].title = options.titleZh || options.title;
  const uxKit = path.join(repo, 'modes/guided/skills/ga-ux-flow/kit');
  const lines = name === 'default' ? parse(path.join(repo, 'modes/guided/skills/ga-narrative/line-sets', family + '.json')) : null;
  const { locales: lineCopy, ...cues } = lines ?? {};
  const nextAction = family === 'card-roguelite' ? 'card-' + ((config.counters[2] + 3) % 4) :
    family === 'room-management' ? 'station-1' : 'place-1-1';
  const locales = Object.fromEntries(langs.map((lang) => [lang, { ...copy[lang], ...theme.locales[lang], ...lineCopy?.[lang] }]));
  const tutorial = { version: 1, goal: 'goal', steps: [
    { action: def.action, prompt: 'first', confirm: 'confirm' },
    { action: nextAction, prompt: 'next', confirm: 'openingDone' },
  ] };
  const animCases = def.actions.filter((id) => family === 'room-management' ? id.startsWith('station-') :
    family === 'card-roguelite' ? /^card-[0-2]$/.test(id) : ['place-1-0', 'place-1-1', 'place-2-0'].includes(id))
    .map((action) => ({ id: 'opening-' + action, seed: 1, prefix: [], action }));
  if (family === 'card-roguelite') animCases.push({ id: 'opening-card-3', seed: 1, prefix: [def.action], action: 'card-3' });
  if (family === 'builder-sandbox') {
    const addCase = (phase, action, prefix) => animCases.push({ id: phase + '-' + action, seed: 1, prefix, action });
    const opening = new Set(animCases.map(({ action }) => action));
    const placements = def.actions.filter((id) => id.startsWith('place-'));
    for (const action of [...placements, 'undo', 'test'].filter((id) => !opening.has(id))) {
      addCase('opening', action, [def.action]);
    }
    const review = [def.action, 'test'];
    addCase('commission', 'next', review);
    for (const action of placements) addCase('commission', action, [...review, 'next']);
    for (const action of ['undo', 'test']) addCase('commission', action, [...review, 'next', def.action]);
  }
  const manifest = {
    id: options.id ?? theme.id, title: locales.en.title, version: '0.1.0', engine: 'plain', genre: def.title,
    workflow: def.workflow, entry: 'game/index.html', domain: theme.world, knowledgeGoal: def.goal, minutes: 10,
    viewport: { width: 1280, height: 800 },
    look, art: { line: 'code', ...(family === 'room-management' && { staging: { cases: [
      { id: 'first-step', seed: 1, prefix: [], action: 'station-0', actor: 'crew' },
      { id: 'handoff', seed: 1, prefix: ['station-0'], action: 'station-1', actor: 'crew' },
      { id: 'rework', seed: 1, prefix: [], action: 'station-2', actor: 'crew' },
    ] } }) },
    ...(pack && { templateStyle: { pack: pack.id, version: pack.version, status: 'preview' } }),
    onboarding: { firstAction: def.action },
    ...(theme.runCard && { runCard: { copy: Object.fromEntries(langs.map((lang) =>
      [lang, { title: locales[lang].title, ...theme.runCard[lang] }])) } }),
    firstlook: firstLookKey(family, name, authoredTitles, config, locales, nextAction),
    anim: { cases: animCases },
    i18n: { default: 'zh-CN', locales: langs, dir: 'game/i18n', viewports: { phone: { width: 390, height: 844, dpr: 3 } } },
    baselines: { informed: 'agents/informed.mjs' },
    env: { version: 1, observationSpace: object(def.observation),
      actionSpace: Object.fromEntries(def.actions.map((id) => [id, {}])),
      seats: { mode: 'turn', ids: ['player'] },
      tasks: { difficulties: [0, 1, 2], defaultDifficulty: 2, scenarios: ['solo'],
        splits: { train: { from: 100000, to: 199999 }, heldout: { from: 400000, to: 499999 },
          showcase: { from: 700000, to: 709999 } } },
      capabilities: [{ id: def.capability, description: def.goal,
        eval: { split: 'heldout', scenario: 'solo', metrics: ['verified success', 'successful rounds'] },
        leakCheck: 'Change unrevealed future rounds and RNG while keeping the current round visible.' }],
    },
  };
  const room = family === 'room-management';
  const knowledge = room ? parse(path.join(root, 'design', 'knowledge.json')) :
    { version: 1, rules: [def.knowledge, def.additionalKnowledge].filter(Boolean)
    .map(([statement, misconception], i) => ({ id: 'K' + (i + 1), kind: 'skill', statement, misconception,
      source: 'Package game/data/domain.source.txt and game/data/rules.json. The simulation uses discrete, simplified units.',
      accuracy: 'simplified', dependsOn: [] })) };
  const levels = def.phases.map((id, i) => ({ id, kind: ['teach', 'practise', 'climax'][i],
    intendedDifficulty: [1, 1, 3][i],
    newConcepts: i ? [] : knowledge.rules.map((rule) => rule.statement),
    rules: knowledge.rules.map((rule) => rule.id), goal: def.goal }));
  const env = `# ${manifest.title}\n\n${def.goal}\n\nUse \`ga env\` or \`ga arena\`. Three tiers change the board or the margin for error. The observation includes the current round and excludes future rounds and RNG. The rules-based verifier compares successful rounds with the displayed goal after the full run.\n`;
  const requirements = { version: 1, frozen: true, ...(room && { ruleSources: [{
    id: 'room-ticket-rules', publisher: 'Game-Anything template authors',
    file: 'game/data/domain.source.txt', version: '1', scope: 'public',
    summary: 'Each ticket requires two ordered workstation actions within a rush time budget.',
  }] }), requirements: [
    { id: 'R1', source: 'template',
      text: 'The named first action advances the live rules and succeeds.',
      check: { kind: 'state', seed: 1, script: [def.action], expect: 'st === "playing" && s.turn === 1 && s.ok' } },
    { id: 'R2', source: 'template',
      text: 'A newcomer can understand the goal and first action on the opening screen in both locales.',
      check: { kind: 'visual' } },
    { id: 'R3', source: 'template',
      text: 'Play on both screen sizes, reach an ending, and resume a paused run.',
      check: { kind: 'play' } },
  ] };
  const rules = compileRules(config, common, domain);
  const files = {
    ...productionFiles({ config, manifest, theme, levels, knowledge, rules, kernel: readShared('ga-kernel.js') }),
    'ga.json': json(manifest), 'requirements.json': json(requirements), 'env-card.md': env, 'build-rules.mjs': readShared('build-rules.mjs'),
    'theme.json': json(theme),
    'design/levels.json': json({ version: 1, beats: levels, sessionMinutes: 10 }),
    'design/knowledge.json': json(knowledge),
    'game/index.html': readShared('index.html').replace('<html lang="zh-CN">', `<html lang="zh-CN" data-pack="${pack?.id || 'template-default'}">`),
    'game/assets/manifest.json': json({ version: 1, assets: [] }),
    'game/graybox.css': css,
    'game/tutorial.mjs': read(path.join(uxKit, 'tutorial.mjs')),
    'game/tutorial.css': readShared('tutorial.css'),
    'game/cast.js': readShared('cast.js'),
    'game/presentation.js': `export default ${JSON.stringify({ tutorial, cues: lines ? cues : null })};\n`,
    'game/art-settings.js': `export default ${JSON.stringify({ slots: theme.art, pack: theme.pack })};\n`,
    'game/rules.js': rules,
    'game/data/rules.json': json(config), 'game/data/environment.source.txt': common, 'game/data/domain.source.txt': domain,
    'agents/informed.mjs': readShared('informed.mjs'),
    'agents/policy.mjs': readShared('policy.mjs'),
    ...Object.fromEntries(langs.map((lang) => [`game/i18n/${lang}.json`, json(locales[lang])])),
    ...Object.fromEntries(['ga-kernel.js', 'shell.js', 'shell.css', 'sound.js', 'draw.js'].map((file) => [`game/${file}`, readShared(file)])),
    ...Object.fromEntries(['scene.js', 'scene.css'].map((file) => [`game/${file}`, read(path.join(root, 'game', file))])),
  };
  return files;
}
const sameFile = (file, content) => existsSync(file) && readFileSync(file).equals(Buffer.from(content));
const write = (root, files) => {
  for (const [name, content] of Object.entries(files)) {
    const target = path.join(root, name);
    if (sameFile(target, content)) continue;
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
};

export function materializeTemplate(family, target, options = {}) {
  const files = packageFiles(family, options.theme, options);
  const manifest = JSON.parse(files['ga.json']);
  const body = Object.fromEntries(Object.entries(files).filter(([file]) => isPackageBodyPath(file, manifest)));
  target = path.resolve(target);
  if (existsSync(target)) throw new Error(`${target} already exists`);
  mkdirSync(path.dirname(target), { recursive: true });
  const staging = mkdtempSync(path.join(path.dirname(target), '.ga-template-'));
  try {
    write(staging, body);
    publishDirectory(staging, target);
  } finally { rmSync(staging, { recursive: true, force: true }); }
  return target;
}

// Each theme's untouched package files, in memory, for comparing a game against the template it came from.
export function templateThemeFiles(family) {
  const manifest = discovered.get(family);
  if (!manifest) return [];
  return manifest.themes.map(({ id }) => ({ theme: id, files: packageFiles(family, id, {}) }));
}

export function templateFromSourceDirectory(dir) {
  if (!existsSync(dir)) return undefined;
  const real = realpathSync(dir);
  const family = path.basename(real);
  return path.dirname(real) === realpathSync(here) && discovered.has(family) ? family : undefined;
}

function scratchDirectory(prefix) {
  const parent = path.resolve('.ga-tmp');
  mkdirSync(parent, { recursive: true });
  return mkdtempSync(path.join(parent, prefix));
}

// Keep the preview in the workspace so run-card reproduction commands can use it.
export function materializeTemplatePreview(family) {
  const parent = scratchDirectory('template-preview-');
  try {
    return materializeTemplate(family, path.join(parent, family));
  } catch (error) {
    rmSync(parent, { recursive: true, force: true });
    throw error;
  }
}

export function buildTemplateDefaults({ check, family } = {}) {
  const selected = family === undefined ? [...discovered.values()] : [discovered.get(family)];
  if (!selected[0]) throw new Error(`Unknown template: ${family}`);
  const defaults = new Map();
  let count = 0;
  for (const { id, defaultTheme, themes } of selected) {
    for (const { id: name } of themes) {
      try {
        const files = packageFiles(id, name, {});
        if (name === defaultTheme && !check) defaults.set(id, files);
        count++;
      } catch (error) {
        throw new Error(`modes/guided/templates/${id}/template.json: cannot build theme ${name}: ${error.message}`, { cause: error });
      }
    }
  }
  if (check) return `${count} themes from ${selected.length} genre templates built successfully`;
  const destination = scratchDirectory('genre-templates-');
  try {
    for (const [id, files] of defaults) write(path.join(destination, id), files);
  } catch (error) {
    rmSync(destination, { recursive: true, force: true });
    throw error;
  }
  return destination;
}

function main(args) {
  const [family, name, dest] = args;
  if (args.length === 1 && (family === '--sync-defaults' || family === '--check')) {
    console.log(buildTemplateDefaults({ check: family === '--check' }));
  } else if (family === '--readme' && (args.length === 1 || (args.length === 2 && name === '--check'))) {
    console.log(syncTemplateReadme(templates.map((id) => discovered.get(id)), name === '--check'));
  } else if (args.length === 3 && !family.startsWith('--')) {
    console.log(materializeTemplate(family, dest, { theme: name }));
  } else {
    console.error('Usage: node modes/guided/templates/build.mjs <template> <theme> <new-directory> | --sync-defaults | --check | --readme [--check]');
    process.exitCode = 2;
  }
}

const entry = process.argv[1];
if (entry && existsSync(entry) && realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url))) {
  try { main(process.argv.slice(2)); }
  catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
