import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pickupWitness } from './route-witness.mjs';
import { stagePackAudio } from '../../style-packs/_shared/audio/stage.mjs';

const json = (value) => JSON.stringify(value, null, 2) + '\n';
// Apply each [from, to, all] edit to a shared file, and fail the build if one no longer matches.
function patch(source, edits) {
  return edits.reduce((text, [from, to, all]) => {
    const found = typeof from === 'string' ? text.includes(from) : from.test(text);
    if (!found) throw new Error('Production Chain could not patch the shared shell at: ' + from);
    return all ? text.replaceAll(from, to) : text.replace(from, to);
  }, source);
}
const read = (file) => readFileSync(file, 'utf8');
const integer = { type: 'integer' };
const pair = { type: 'array', minItems: 2, maxItems: 2, items: integer };
const object = (properties) => ({ type: 'object', properties });
const machineState = { enum: ['off', 'run', 'empty', 'full'] };
const quantities = (keys) => Object.fromEntries(keys.split(' ').map((key) => [key, integer]));
const actions = ['feed', 'process-0', 'process-1', 'ship-0', 'ship-1', 'press-boost', 'dock-boost', 'wait'];
const languages = ['zh-CN', 'en'];
const phases = ['opening', 'cross-load', 'last-pickup'];
const definition = {
  title: 'Production Chain', dimension: '2d', camera: 'Top-down cutaway across a fork, two lines and two buyer docks.',
  goal: 'Balance a finite production line and deliver the requested grades before pickup at a profit.',
};
const flowSource = {
  id: 'finite-line', publisher: 'Eurandom', version: 'Bierbooms, Adan and van Vuuren, Report 2010044 (2010)',
  url: 'https://pure.tue.nl/ws/files/3222567/694464.pdf', scope: 'public',
  summary: 'Station rates and the state of finite buffers determine blocking, starvation and line throughput.',
};
const observationSpace = object({
  ...quantities('round good bad target missFee press dock raw deadline'),
  pressure: { type: 'number', minimum: 0, maximum: 1 },
  feedOn: { type: 'boolean' }, primed: { type: 'boolean' },
  stock: pair, shipped: pair, remaining: pair, rates: pair, trucks: pair, prices: pair,
  flow: object({ ...quantities('draw make send'), press: machineState, dock: machineState, feed: machineState }),
});
const text = (value) => typeof value === 'string' && value.trim();
const inRange = (min, max) => (n) => Number.isSafeInteger(n) && n >= min && n <= max;
const list = (values, count, accept) => Array.isArray(values) && values.length === count && values.every(accept);
const rising = (values) => values.every((n, i) => !i || n > values[i - 1]);
const localeKeys = ('title subtitle feedStart feedStop process0 process1 machine0 machine1 ship0 ship1 dock0 dock1 ' +
  'first confirm next openingDone third thirdDone').split(' ');

function validate(config, theme, pack) {
  if (!pack || (pack.dimension !== '2d' && pack.id !== 'ink-and-paper') || !['quarry', 'orchard', 'print'].includes(theme.art?.site) ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(theme.id) || !text(theme.world) ||
      !languages.every((lang) => localeKeys.every((key) => text(theme.locales?.[lang]?.[key])))) {
    throw new Error('Production Chain needs a 2D pack, a site, a slug and matching en/zh-CN copy');
  }
  if (!list(config.shifts, 3, inRange(7, 12)) || config.shifts.reduce((a, b) => a + b, 0) !== config.rounds ||
      !inRange(0, 2)(config.browserTier) || !list(config.targets, 3, inRange(1, 300)) || !rising(config.targets) ||
      !['rawCapacity', 'stockCapacity', 'feedRate', 'boost'].every((key) => inRange(1, 10)(config[key])) ||
      (!['raw', 'process', 'boost', 'switch'].every((key) => inRange(1, 15)(config.cost?.[key])) ||
      !list(config.cost?.miss, 3, inRange(0, 10)))) {
    throw new Error('Production Chain needs three timed shifts, ascending targets, buffer limits, rates and costs');
  }
  if (!list(config.orders, 3, (entry) => entry && list(entry.demand, 2, inRange(0, 40)) &&
      list(entry.rate, 2, inRange(1, 8)) && list(entry.truck, 2, inRange(0, 8)) &&
      list(entry.price, 2, inRange(1, 20)) && inRange(0, 5)(entry.swing)) ||
      config.orders[0].demand[0] < 1 || config.orders[0].truck[0] < 1 || config.orders[0].demand[1] !== 0 ||
      config.orders.slice(1).some(({ demand, truck }) => [...demand, ...truck].includes(0))) {
    throw new Error('Use one initial buyer, then two open buyers, with paired per-grade demand, rates and prices');
  }
}

function animationCases(config) {
  const prefix = ['feed', 'process-0', 'ship-0'];
  const cross = [...prefix, ...Array(config.shifts[0] - prefix.length).fill('wait')];
  const last = [...cross, ...Array(config.shifts[1]).fill('wait')];
  const caseAt = (id, prefix, action) => ({ id, seed: 1, prefix, action });
  const branchCases = [
    ['feed', []], ['process-1', []], ['ship-1', []],
    ['process-0', ['process-1']], ['ship-0', ['ship-1']],
    ['press-boost', []], ['dock-boost', []],
  ];
  return [
    ...prefix.map((action, index) => caseAt('link-' + index, prefix.slice(0, index), action)),
    ...['press-boost', 'dock-boost'].map((action) => caseAt('opening-' + action, prefix, action)),
    ...[['cross', cross], ['last', last]].flatMap(([phase, route]) =>
      branchCases.map(([action, setup]) => caseAt(phase + '-' + action, [...route, ...setup], action))),
  ];
}

const looks = ['cozy-pixel', 'ink-and-paper', 'bold-comic'];
const criticalRoles = ['loader', 'screen', 'truck', 'lot', 'buffer', 'clock'];

function artFiles(repo, pack, topic) {
  const dir = path.join(repo, 'modes/guided/style-packs');
  const specific = looks.includes(pack.id);
  const copies = ['_shared/draw.mjs', '_shared/recipes.mjs', '_shared/look/index.mjs', '_shared/look/geometry.mjs',
    '_shared/look/content.mjs', '_shared/look/presentation.mjs', '_shared/look/overlay.css'];
  if (specific) copies.push(pack.id + '/look.mjs', pack.id + '/look/production-chain.mjs', pack.id + '/look.css');
  return {
    ...Object.fromEntries(copies.map((file) => ['game/look-packs/' + file, read(path.join(dir, file))])),
    'game/data/content.json': json(topic),
    'game/art-look.js': [
      "import { createLook } from './look-packs/_shared/look/index.mjs';",
      "import { createContentBindings } from './look-packs/_shared/look/content.mjs';",
      "import { createPresentation } from './look-packs/_shared/look/presentation.mjs';",
      "import { assembleLook, requirements } from './look-roles.mjs';",
      "import topic from './data/content.json' with { type: 'json' };",
      ...(specific ? [
        "import { pack as base } from './look-packs/" + pack.id + "/look.mjs';",
        "import { painters } from './look-packs/" + pack.id + "/look/production-chain.mjs';",
      ] : ['const base = {}, painters = {};']),
      'const pack = assembleLook(base, painters);',
      'const content = createContentBindings(topic, { required: ' + JSON.stringify(criticalRoles) + ' });',
      'export const presentation = createPresentation(content, { motion: ' + JSON.stringify(pack.motion) + ' }, pack.presentation);',
      'export const look = createLook(pack, { content });',
      'export const receiptLook = createLook(pack, { content });',
      'export { requirements };',
    ].join('\n') + '\n',
  };
}

function roleContent(theme, locales) {
  const bindings = { loader: 'feedStart', screen: 'machine0', truck: 'dock0',
    lot: 'confirm', buffer: 'stockFull', clock: 'wait' };
  return { roles: Object.fromEntries(Object.entries(bindings).map(([role, key]) => [role, {
    noun: Object.fromEntries(languages.map((lang) => [lang, locales[lang][key]])),
    visual: { symbol: theme.art.site },
    ...(role === 'truck' && { cues: { dispatch: {
      text: Object.fromEntries(languages.map((lang) => [lang, locales[lang].shipped])),
    } } }),
  }])) };
}

export function productionChainFiles(root, config, theme, options, styleFiles, { compile, readShared, repo }) {
  if (options.pack !== undefined && !looks.includes(options.pack)) {
    throw new Error('Production Chain looks: ' + looks.join(', '));
  }
  const selected = options.pack ? { ...theme, pack: options.pack } : theme;
  const { css, pack, look } = styleFiles(selected, definition);
  const packDir = path.join(repo, 'modes/guided/style-packs');
  const audioPack = pack.audio?.semantic ? pack : JSON.parse(read(path.join(packDir, 'flat-vector/pack.json')));
  validate(config, theme, pack);
  const at = (file) => read(path.join(root, file));
  const sharedCopy = JSON.parse(readShared('copy.json'));
  const authoredCopy = JSON.parse(at('design/locale-copy.json'));
  const settings = ['pause', 'resume', 'restart', 'sound', 'mute', 'language', 'paused', 'tutorial.replay'];
  const locales = Object.fromEntries(languages.map((lang) => [lang, {
    ...Object.fromEntries(settings.map((key) => [key, sharedCopy[lang][key]])),
    ...authoredCopy[lang], ...theme.locales[lang],
  }]));
  locales.en.title = options.title ?? locales.en.title;
  locales['zh-CN'].title = options.titleZh ?? locales['zh-CN'].title;
  const target = config.targets[config.browserTier];
  const firstlook = Object.fromEntries(languages.map((lang) => {
    const copy = locales[lang];
    return [lang, {
      about: [].concat(theme.intent?.[lang] ?? [copy.title, copy.subtitle]),
      goal: [copy.goal.replace('{target}', target)],
      firstAction: [copy.feedStart, copy.first],
      confirmed: [copy.confirm],
      nextAction: [copy.process0, copy.next],
    }];
  }));
  const document = {
    id: options.id ?? theme.id, title: locales.en.title, version: '0.1.0',
    material: { version: 1, kind: 'template' },
    pipeline: 2, genre: definition.title, template: 'production-chain',
    engine: 'plain', entry: 'game/index.html', workflow: 'management-sim',
    domain: theme.world, knowledgeGoal: definition.goal, minutes: 3,
    viewport: { width: 1280, height: 800 },
    look, art: { line: 'code', staging: { cases: [
      { id: 'loader', actor: 'shift-lead', seed: 1, prefix: [], action: 'feed' },
      { id: 'first-dispatch', actor: 'shift-lead', seed: 1, prefix: ['feed', 'process-0'], action: 'ship-0' },
    ] } }, templateStyle: { pack: pack.id, version: pack.version, status: 'preview' },
    catalogue: { setting: theme.art.site, era: 'contemporary', coreVerb: 'route-production',
      layout: 'forked-line', paletteFamily: pack.id },
    anim: { cases: animationCases(config) },
    // The shift lead is the one acting character; the crew by the rack and bay are part of the yard.
    life: { cast: 'solo' },
    // Every order is the whole tick: no action has a use limit within a turn.
    ux: { turnLimits: false },
    onboarding: { firstAction: 'feed' }, firstlook,
    i18n: { default: 'zh-CN', locales: languages, dir: 'game/i18n', viewports: { phone: { width: 390, height: 844, dpr: 3 } } },
    baselines: { informed: 'agents/informed.mjs' },
    env: {
      version: 1, observationSpace, actionSpace: Object.fromEntries(actions.map((id) => [id, {}])),
      seats: { mode: 'turn', ids: ['player'] },
      tasks: { difficulties: [0, 1, 2], defaultDifficulty: config.browserTier, scenarios: ['solo'],
        splits: { train: { from: 100000, to: 199999 }, heldout: { from: 400000, to: 499999 },
          showcase: { from: 700000, to: 709999 } } },
      capabilities: [{
        id: 'bottleneck-planning', description: definition.goal,
        eval: { split: 'heldout', scenario: 'solo', metrics: ['success', 'net profit', 'accepted lots'] },
        leakCheck: 'Change the unrevealed orders and RNG while retaining current station and buyer information.',
      }],
    },
  };
  const { source, section, boundary } = theme.knowledge;
  const knowledge = { version: 1, rules: [{
    id: 'K1', kind: 'skill', sourceId: flowSource.id, section: '§§1–2, finite buffers and server states',
    statement: 'Match the open order and add capacity where it increases usable flow.',
    misconception: 'Extra capacity or throughput on any branch helps, even if its stock cannot be sold.',
    accuracy: 'simplified', boundary: 'simplified',
    boundaryNote: 'Integer lots move one stage per tick. The real line is continuous and its effective rates can vary within an interval.',
    verification: 'From the same opening with one finished lot, dock overtime sends only that lot. When the raw queue is full and stock limit has room, press overtime increases finished output.',
    dependsOn: [],
  }, {
    id: 'K2', kind: 'fact', sourceId: source.id, section,
    statement: source.summary, accuracy: 'simplified', boundary: 'simplified', boundaryNote: boundary,
    verification: 'Feed establishes raw work in progress. Processing converts it to tagged stock. Only a matching dock can consume that stock.',
    dependsOn: [],
  }] };
  const levels = {
    version: 1, sessionMinutes: 3,
    beats: phases.map((id, i) => ({
      id, kind: ['teach', 'practise', 'climax'][i], intendedDifficulty: [1, 2, 4][i],
      newConcepts: i ? [] : ['Connect the line', 'Move stock through a bottleneck'],
      rules: ['K1', 'K2'], goal: definition.goal,
    })),
    turnPressure: { turnPath: ['round'], pressurePath: ['pressure'],
      checkpoints: [0, config.shifts[0], config.shifts[0] + config.shifts[1]].map((turn, i) => ({
        turn, intendedDifficulty: [1, 2, 4][i],
      })) },
  };
  const requirements = { version: 1, frozen: true, ruleSources: [flowSource, source],
    requirements: [
      { id: 'R1', source: 'template', text: 'Connecting the first object begins filling the raw queue.',
        check: { kind: 'state', seed: 1, script: ['feed'], expect: 'st === "playing" && s.feedOn && s.raw > 0 && s.turn === 1' } },
      { id: 'R2', source: 'template', text: 'Finish and restart a run on desktop and phone in both locales.',
        check: { kind: 'play' } },
    ] };
  const tutorial = { version: 1, goal: 'goal', steps: [
    { action: 'feed', prompt: 'first', confirm: 'confirm' },
    { action: 'process-0', prompt: 'next', confirm: 'openingDone' },
    { action: 'ship-0', prompt: 'third', confirm: 'thirdDone' },
  ] };
  const environment = readShared('environment.js');
  const domain = at('rules/domain.js');
  const gameRules = compile(config, environment, domain);
  const kernel = readShared('ga-kernel.js');
  const template = patch(readShared('index.html'), [
    ['  <link rel="stylesheet" href="scene.css">', '  <link rel="stylesheet" href="scene.css">\n' +
      '  <link rel="stylesheet" href="look-packs/_shared/look/overlay.css">\n' +
      (looks.includes(pack.id) ? '  <link rel="stylesheet" href="look-packs/' + pack.id + '/look.css">' : '')],
    ['<html lang="zh-CN">', '<html lang="zh-CN" data-pack="' + pack.id + '">'],
    [/(<section id="end"[^>]*>\s*)<div class="seal" aria-hidden="true"><\/div>/,
      '$1<canvas class="receipt-plot" aria-hidden="true"></canvas>'],
    ['<p class="goal"', '<p class="subtitle" data-ga-copy="subtitle"></p>\n      <p class="goal"'],
  ]);
  const shell = patch(readShared('shell.js'), [
    ["import { playCue } from './sound.js';",
      "import { createLineAudio } from './line-audio.js';\nimport { look } from './art-look.js';\nimport witness from './data/pickup-witness.json' with { type: 'json' };\nconst audio = createLineAudio();"],
    ['const { config } = kernel.def;', `const { config } = kernel.def;
const shippedBoost = config.boost;
const resetRules = G.reset;
Object.assign(G, {
  reset(seed) {
    config.boost = shippedBoost;
    return resetRules(seed);
  },
  routeWitness: () => structuredClone(witness),
  structureParameters: () => ({ K1: { boost: config.boost } }),
  setStructureParameter(slot, key, value) {
    if (slot !== 'K1' || key !== 'boost' || !Number.isInteger(value) || value < 0 || value > 10) {
      throw new TypeError('Invalid Production Chain boost parameter');
    }
    config.boost = value;
  },
});`],
    ['  if (!G.step(id)) return;', '  const before = G.state();\n  if (!G.step(id)) return;'],
    ["  if (sound) playCue(kernel.S.ok ? (G.status() === 'won' ? 'won' : 'good') : 'miss', palette.wave);",
      '  audio.decision(before, kernel.S, id, G.status());'],
    ["  if (sound) playCue('good', palette.wave);", "  void audio.enable(sound, flow === 'playing');"],
    ["        if (sound) playCue('miss', palette.wave);", ''],
    ["  if (event === 'reset' || event === 'restore') {", "  if (event === 'reset' || event === 'restore') {\n    audio.reset(flow === 'playing');"],
    ["  flow = 'playing';\n  dirty = true;", "  flow = 'playing';\n  audio.rest(false);\n  dirty = true;"],
    ["  focusPause.show(paused, true);", "  focusPause.show(paused, true);\n  audio.pause(paused);"],
    ['ui.start.onclick = start;', `document.addEventListener('visibilitychange', () => audio.pause(document.hidden || paused));
window.addEventListener('pagehide', ({ persisted }) => { if (!persisted) void audio.dispose(); });
ui.start.onclick = start;`],
    ['age: reducedMotion.matches ? 1200 : clockNow - actionTime,', 'age: clockNow - actionTime,'],
    ["    text(ui.sound, t(sound ? 'mute' : 'sound'));", `    text(ui.sound, t(sound ? 'mute' : 'sound'));
    for (const el of document.querySelectorAll('#mast h1, #mast .subtitle, #mast .goal, #news')) {
      look.surface({ role: 'plate', element: el });
    }
    for (const el of [ui.ready, ui.menu, ui.end]) look.surface({ role: 'panel', element: el });
    for (const el of ui.settings.querySelectorAll('button')) look.surface({ role: 'control', element: el, state: 'ready' });`],
    ['    const tutorial = S.turn', `    for (const el of ui.stats.children) {
      look.meter({ role: 'shift-meters', element: el, state: el.dataset.gaLevel ?? 'ok' });
    }
    const tutorial = S.turn`],
    ["text($('#mast h1'), t('title'));", "text($('#mast h1'), t('title'));\n    text($('.subtitle'), t('subtitle'));\n    $('.subtitle').hidden = t('subtitle') === t('title');"],
    ['config.rounds * (scene.clock ? 3 : 1)', 'S.target'],
    // The profit meter names the tick counter beside it as its deadline.
    ["stat(t(scene.roundKey, { round, total: config.rounds }), { style: 'round' });",
      "set(stat(t(scene.roundKey, { round, total: config.rounds }), { style: 'round' }), { id: 'tick' });"],
    ["set(el, { 'data-ga-deadline': 'round',", "set(el, { 'aria-describedby': 'tick', 'data-ga-deadline': 'round',"],
    ['t(scene.winKey)', 't(scene.winKey, S)'],
    ['locale.names[announcementGuest ?? S.guest]', 'locale.names?.[announcementGuest ?? S.guest]'],
    ["item(tally, 'span', t('failedCount', S), { class: 'measure' });",
      "item(tally, 'span', t('failedCount', S), { class: 'measure' });\n      scene.receipt($('#end .receipt-plot'), S, palette);"],
    ["ui.news.hidden = !notice || status !== 'playing';",
      "ui.news.hidden = !notice || status !== 'playing' || ['feed', 'process-0'].includes(guidePending);"],
    ['S.turn < 2 && guideStep < 2', 'guideStep < presentation.tutorial.steps.length'],
    ['S.turn > 2', 'S.turn > presentation.tutorial.steps.length', true],
  ]);
  return stagePackAudio(audioPack, {
    ...artFiles(repo, pack, roleContent(theme, locales)),
    'ga.json': json(document), 'requirements.json': json(requirements), 'theme.json': json(theme),
    'design/knowledge.json': json(knowledge), 'design/levels.json': json(levels),
    'design/design.md': at('design/design.md'), 'design/art.md': at('design/art.md'),
    'design/references.md': at('design/references.md'), 'env-card.md': at('env-card.md'),
    'build-rules.mjs': readShared('build-rules.mjs'),
    'agents/informed.mjs': at('agents/informed.mjs'), 'agents/policy.mjs': at('agents/policy.mjs'),
    'game/index.html': template, 'game/shell.js': shell, 'game/shell.css': readShared('shell.css'),
    'game/graybox.css': css, 'game/tutorial.css': readShared('tutorial.css'),
    'game/tutorial.mjs': read(path.join(repo, 'modes/guided/skills/ga-ux-flow/kit/tutorial.mjs')),
    'game/line-audio.js': at('game/line-audio.js'),
    'game/look-roles.mjs': at('game/look-roles.mjs'), 'game/ga-kernel.js': kernel,
    'game/rules.js': gameRules,
    'game/data/pickup-witness.json': json(pickupWitness(kernel, gameRules, theme.id)),
    'game/presentation.js': 'export default ' + json({ tutorial, cues: null }),
    'game/art-settings.js': 'export default ' + json(theme.art),
    'game/scene.js': at('game/scene.js'), 'game/floor.js': at('game/floor.js'), 'game/scene.css': at('game/scene.css'),
    'game/assets/manifest.json': json({ assets: [] }),
    'game/data/rules.json': json(config), 'game/data/environment.source.txt': environment, 'game/data/domain.source.txt': domain,
    ...Object.fromEntries(languages.map((lang) => ['game/i18n/' + lang + '.json', json(locales[lang])])),
  });
}
