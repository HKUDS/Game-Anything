import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createContext, runInContext } from 'node:vm';
import { stagePackAudio } from '../../style-packs/_shared/audio/stage.mjs';

const langs = ['zh-CN', 'en'];
const low = 'road-low', homes = 'zone-homes', wait = 'wait';
const options = [low, 'road-ridge', homes, 'zone-compact', 'zone-basin', 'site-left', 'site-right',
  'pace-steady', 'pace-burst', 'store-release', 'preview', 'undo', wait];
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const capability = 'seasonal-network-planning';
const goal = 'Use site loads, stores, directed paths and rate limits to commission connected districts.';
const camera = 'Close district view with a town overview and two supply routes.';
const looks = ['cozy-pixel', 'ink-and-paper', 'bold-comic'];
const cityRoles = {
  background: { 'city-terrain': [] },
  link: { 'city-channel': ['bed', 'current'], 'city-road': ['open', 'closed', 'planned'] },
  tile: { 'city-lot': ['active', 'resting'] },
  entity: { 'city-building': ['lit', 'unlit'], 'city-vehicle': ['rolling', 'idle', 'react', 'celebrate', 'fail'],
    'city-worker': ['idle', 'work', 'fail', 'celebrate', 'react'], 'city-crossing': ['clear', 'flooded'] },
  meter: { 'city-households': [] },
  hint: { 'city-active-lot': [], 'city-cutoff': [] },
  effect: { 'city-project-response': ['accepted', 'failed'], 'city-rain': [], 'city-watermark': ['overflow', 'flooded'] },
};

function lookFiles(repo, pack, settings) {
  const adapter = looks.includes(pack) ? pack : 'ink-and-paper';
  const motion = JSON.parse(readFileSync(path.join(repo, 'modes/guided/style-packs', adapter, 'pack.json'), 'utf8')).motion;
  const packFiles = ['_shared/draw.mjs', '_shared/recipes.mjs', '_shared/look/index.mjs', '_shared/look/geometry.mjs',
    '_shared/look/content.mjs', '_shared/look/presentation.mjs',
    adapter + '/look.mjs', adapter + '/look/city-builder.mjs'];
  if (looks.includes(pack)) packFiles.push('_shared/look/overlay.css', adapter + '/look.css');
  return {
    ...Object.fromEntries(packFiles.map((file) => ['game/look-packs/' + file,
      readFileSync(path.join(repo, 'modes/guided/style-packs', file), 'utf8')])),
    'game/art-look.js': `import { createLook, role } from './look-packs/_shared/look/index.mjs';
import { createContentBindings } from './look-packs/_shared/look/content.mjs';
import { createPresentation } from './look-packs/_shared/look/presentation.mjs';
import topic from './data/content.json' with { type: 'json' };
import { pack as base } from './look-packs/${adapter}/look.mjs';
import { painters } from './look-packs/${adapter}/look/city-builder.mjs';
const pack = { ...base };
for (const [method, entries] of Object.entries(${JSON.stringify(cityRoles)})) {
  const roles = { ...base[method].roles };
  for (const [name, states] of Object.entries(entries)) {
    if (typeof painters[name] !== 'function') throw new Error('Missing city look role: ' + name);
    roles[name] = role(painters[name], states);
  }
  pack[method] = { ...base[method], roles };
}
export const content = createContentBindings(topic, { required: ['city-building', 'city-crossing'] });
export const presentation = createPresentation(content, { motion: ${JSON.stringify(motion)} }, pack.presentation);
export const look = createLook(pack, { content });
export const settings = ${JSON.stringify(settings)};
`,
  };
}

function topicContent(knowledge, locales) {
  const names = (key) => Object.fromEntries(langs.map((lang) => [lang, locales[lang][key]]));
  const settling = knowledge.fill === 'settling';
  return { roles: {
    'city-building': {
      noun: names('store'), visual: { symbol: settling ? 'sludge-compartment' : 'detention-basin' },
      cues: { served: { text: { en: 'Households served', 'zh-CN': '已供给住户' } },
        verdict: { text: { en: 'District service result', 'zh-CN': '街区供给结果' } } },
    },
    'city-crossing': {
      noun: names('rate'), visual: { symbol: settling ? 'processing-outlet' : 'road-crossing' },
      cues: { limit: { text: names('rate') } },
    },
  } };
}

function readSlots(knowledge) {
  const shapes = ['ratio-trade-off', 'conservation', 'spatial-constraint', 'threshold'];
  const slots = knowledge.slots;
  const [source, end, path, peak] = shapes.map((shape, i) => {
    const id = 'K' + (i + 1);
    const slot = slots?.[id];
    if (!slot?.claim || !slot.terms?.length || !slot.parameters ||
        knowledge.rules?.[i]?.id !== id || knowledge.rules[i].shape !== shape) {
      throw new Error('City-builder needs a claim, terms and the declared shape for ' + id);
    }
    return slot.parameters;
  });
  const numbers = [source.input, source.area, source.coefficient, end.incoming, end.freeCapacity, peak.volume,
    peak.duration, peak.rateLimit, knowledge.exposureScale];
  const edges = path.directedLinks;
  if (!numbers.every((n) => Number.isFinite(n) && n > 0) || typeof end.excessRoute !== 'string' ||
      !end.excessRoute.trim() || edges?.length !== 2 || !edges.every((edge) => Array.isArray(edge) && edge.length === 2 &&
      edge.every((node) => typeof node === 'string' && node.trim())) ||
      edges[0][1] !== path.position || edges[1][0] !== path.position || path.test !== 'on path before ' + edges[1][1] ||
      new Set([edges[0][0], path.position, edges[1][1], end.excessRoute]).size !== 4) {
    throw new Error('City-builder needs positive slot quantities and a source → store → outlet path plus a separate excess route');
  }
  return slots;
}

function bindKnowledge(knowledge, fill, charterFile, charter) {
  const { version, source, units } = knowledge;
  const lines = charter.split('\n').map((line) => line.trim());
  if (version !== 1 || knowledge.fill !== fill || source?.file !== charterFile ||
      !lines.includes('Model: ' + source.id + '@' + source.version) ||
      !lines.includes('Amount unit: ' + units?.amount)) {
    throw new Error('City-builder K1–K4 source, model version or amount unit does not match the ' + fill + ' charter');
  }
  if (knowledge.rules?.length !== 4) throw new Error('City-builder needs four rules, K1–K4');
  const slots = readSlots(knowledge);
  const rules = knowledge.rules.map((rule) => {
    const { id, section } = rule;
    if (!slots[id] || !section?.startsWith(id + ' · ') || !lines.includes('## ' + section)) {
      throw new Error('City-builder ' + id + ' needs a section in the ' + fill + ' charter');
    }
    return { ...rule, statement: slots[id].claim, sourceId: source.id };
  });
  return { ...knowledge, rules };
}

function cityShell(source, beats, usePageLocale) {
  const edit = (from, to) => {
    if (!source.includes(from)) throw new Error('City-builder shared shell hook missing: ' + from);
    source = source.replace(from, to);
  };
  if (usePageLocale) edit("query.get('lang') === 'en'", "(query.get('lang') ?? document.documentElement.lang) === 'en'");
  edit("import { playCue } from './sound.js';", `import { actionCues } from './sound.js';
import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';`);
  edit("import presentation from './presentation.js';", `import presentation from './presentation.js';
import witness from './structure-witness.js';`);
  edit('window.__GA__ = G;', `Object.assign(G, {
  structureWitness: () => structuredClone(witness),
  structureParameters: kernel.def.structureParameters,
  setStructureParameter: kernel.def.setStructureParameter,
});
window.__GA__ = G;`);
  edit('function act(id) {', `const audio = createPackAudio(cues);
const scoreBeats = ${JSON.stringify(beats)};
let episode = 0, soundChange = 0, audioPaused = false, pendingArrival;
ui.sound.dataset.gaAudio = 'mute';
function emitAudio(occurrence, event, anchor = ui.stage, audible = true) {
  anchor.dataset.gaAudioOccurrence = occurrence;
  if (audible) audio.emit({ ...event, occurrence });
}
function syncCityAudio() {
  const quiet = flow === 'paused' || document.hidden;
  if (audioPaused !== quiet) {
    audioPaused = quiet;
    if (quiet) {
      if (pendingArrival) pendingArrival.audible = false;
      audio.pause();
    }
    else void audio.resume();
  }
  const { round, window } = kernel.S;
  if (scoreBeats[round]) audio.setVolume(.56 + scoreBeats[round].tension * .22);
  audio.setBed(!quiet && flow === 'playing' && !(scoreBeats[round]?.rest && window === 0));
}
document.addEventListener('visibilitychange', syncCityAudio);
window.addEventListener('pagehide', ({ persisted }) => { if (!persisted) void audio.dispose(); });

function act(id) {`);
  edit('  if (!G.step(id)) return;', `  const before = { round: kernel.S.round };
  if (!G.step(id)) return;`);
  edit('lastFocus = focus?.matches(\':focus-visible\') && focus.dataset.gaAction === id;',
    'lastFocus = focus?.matches(\':focus-visible\') && (focus.dataset.gaAction ?? focus.dataset.cityMirror) === id;');
  edit("  if (sound) playCue(kernel.S.ok ? (G.status() === 'won' ? 'won' : 'good') : 'miss', palette.wave);\n  draw(lastTime);", `  draw(lastTime);
  const occurrence = episode + '/move-' + kernel.S.turn;
  audio.emit({ occurrence, role: 'ack' });
  for (const event of actionCues(G.status(), id, kernel.S, before, scoreBeats)) {
    if (event.revealMs && !fast && !reducedMotion.matches) {
      pendingArrival = { occurrence, event, effect, audible: sound && !document.hidden };
    } else emitAudio(occurrence, event, id === 'wait' && event.role === 'pressure' ? ui.stats : ui.stage);
  }`);
  edit("  if (event === 'reset' || event === 'restore') {", `  if (event === 'reset' || event === 'restore') {
    episode++;
    pendingArrival = null;
    audio.reset();
    audioPaused = false;
    syncCityAudio();`);
  edit("  if (sound) playCue('good', palette.wave);", `  const change = ++soundChange;
  if (!sound && pendingArrival) pendingArrival.audible = false;
  void audio.setEnabled(sound).then((enabled) => {
    if (enabled && sound && change === soundChange) emitAudio(episode + '/sound-' + change, { role: 'ack' }, ui.sound);
  });`);
  edit("ui.start.onclick = start;", `ui.start.onclick = () => {
  if (flow !== 'ready') return;
  start();
  emitAudio(episode + '/opening', { role: 'ack' });
};`);
  edit('ui.restart.onclick = restart;', `ui.restart.onclick = () => {
  restart();
  emitAudio(episode + '/retry', { role: 'ack' });
};`);
  edit("        if (sound) playCue('miss', palette.wave);", '');
  edit("    ui.stage.dataset.status = status;", `    ui.stage.dataset.status = status;
    syncCityAudio();`);
  edit('    age: reducedMotion.matches ? 1200 : clockNow - actionTime,',
    '    age: reducedMotion.matches ? 1200 : clockNow - actionTime, revealAge: clockNow - actionTime,');
  edit('  if (w <= 0 || h <= 0) return;', `  if (pendingArrival && (pendingArrival.effect !== effect || reducedMotion.matches ||
      clockNow - actionTime >= pendingArrival.event.revealMs)) {
    emitAudio(pendingArrival.occurrence, pendingArrival.event, ui.stage, pendingArrival.audible);
    pendingArrival = null;
  }
  if (w <= 0 || h <= 0) return;`);
  return source;
}

export function cityBuilderFiles(root, theme, opts, styleFiles, { compile, readShared, repo }) {
  const read = (name) => readFileSync(path.join(root, name), 'utf8');
  const packId = opts.pack ?? theme.pack;
  if (!looks.includes(packId) && packId !== 'flat-vector') throw new Error('Choose a supported city builder look');
  theme = { ...theme, pack: packId };
  const { pack, css, look } = styleFiles(theme, { title: 'City Builder', camera });
  const typed = opts.content?.structure?.id === 'city-builder' ? opts.content : undefined;
  if (typed && !['default', 'settling'].includes(typed.model)) throw new Error('Choose City Builder content model default or settling');
  const fill = typed?.model ?? opts.content?.fill ?? theme.fill ?? 'default';
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(fill)) throw new Error('Choose a city builder knowledge fill slug');
  const fillSuffix = fill === 'default' ? '' : '-' + fill;
  const charterFile = fill === 'default' ? 'design/charter.md' : 'design/domain.md';
  const charter = read('design/charter' + fillSuffix + '.md');
  const authored = opts.content?.knowledge ?? JSON.parse(read('design/knowledge' + fillSuffix + '.json'));
  if (typed) {
    const { amount, time } = authored.units;
    const units = { K1: amount, K2: amount, K3: '1', K4: amount + '/' + time };
    for (const [id, { unit, parameters }] of Object.entries(typed.slots)) {
      if (unit !== units[id]) throw new Error('Content slot ' + id + ' needs ' + units[id] + ' for ' + fill);
      authored.slots[id].parameters = parameters;
    }
    authored.topic = typed.domain;
  }
  const knowledge = bindKnowledge(authored, fill, charterFile, charter);
  const levels = JSON.parse(read('design/levels.json'));
  const structure = readFileSync(path.join(repo, 'modes/guided/skills/ga-game-design/structures/city-builder.json'));
  levels.structure = { id: 'city-builder', version: JSON.parse(structure).version,
    sha256: createHash('sha256').update(structure).digest('hex') };
  if (opts.content?.knowledge && !opts.content.witness) throw new Error('City-builder replacement knowledge needs its paired routes');
  const routes = opts.content?.witness ?? JSON.parse(read('design/witness-' + fill + '.json'));
  const data = JSON.parse(read('rules/default.json'));
  if (data.districts.map(({ id }) => id).join() !== levels.beats.map(({ id }) => id).join()) {
    throw new Error('City-builder district order differs from design/levels.json');
  }
  const config = { ...data, family: 'city-builder', rounds: data.districts.length, slots: knowledge.slots,
    exposureScale: knowledge.exposureScale };
  const commonCopy = JSON.parse(read('copy.json'));
  const locales = Object.fromEntries(langs.map((lang) => {
    const [load, store, upstream, rate, excess] = knowledge.display[lang];
    return [lang, { ...commonCopy[lang], title: (lang === 'en' ? opts.title : opts.titleZh) ?? 'XXX',
      subtitle: 'XXX', load, store, upstream, rate, excess, districtNames: levels.beats.map(({ title }) => title[lang]) }];
  }));
  const staging = [low, homes, wait].map((action, i, actions) => ({
    id: action, seed: 1, prefix: actions.slice(0, i), actor: i === 2 ? 'courier' : 'surveyor', action,
  }));
  const [{ seed, actions }] = routes;
  const districtPermits = config.districts[0].permits.length;
  let remaining = districtPermits;
  const firstDistrictEnd = actions.findIndex((action) => action === wait && --remaining === 0) + 1;
  const lot = { selector: '#stage > canvas', region: [.28, .29, .44, .49] };
  const animation = [
    ...staging.map(({ actor, ...entry }) => ({ ...entry, ...(entry.action === low && { target: lot, nextAction: homes }) })),
    { id: 'serviced-town', seed, prefix: actions.slice(0, -1), action: wait, terminal: 'won', target: lot },
    { id: 'short-district', seed, prefix: [...Array(districtPermits).fill(wait), ...actions.slice(firstDistrictEnd, -1)],
      action: wait, terminal: 'lost', target: lot },
  ];
  const contract = {
    id: opts.id ?? theme.id, title: locales.en.title, description: locales['zh-CN'].subtitle,
    version: '0.1.0', pipeline: 2, template: 'city-builder', engine: 'plain', genre: 'City Builder',
    ...(langs.every((lang) => locales[lang].title === 'XXX') && { material: { version: 1, kind: 'template' } }),
    workflow: 'management-sim', entry: 'game/index.html', domain: knowledge.topic, knowledgeGoal: goal,
    minutes: levels.sessionMinutes, viewport: { width: 1280, height: 800 }, look,
    art: { line: 'code', staging: { cases: staging } },
    templateStyle: { pack: pack.id, version: pack.version, status: 'preview' },
    onboarding: { firstAction: low },
    firstlook: Object.fromEntries(langs.map((lang) => {
      const t = locales[lang];
      return [lang, { about: [t.subtitle], goal: [t.goal], firstAction: [t.first], confirmed: [t.confirm], nextAction: [t.next] }];
    })),
    anim: { cases: animation },
    i18n: { default: 'zh-CN', locales: langs, dir: 'game/i18n', viewports: { phone: { width: 390, height: 844, dpr: 3 } } },
    baselines: { informed: 'agents/informed.mjs' },
    env: { version: 1, observationSpace: { type: 'object', properties: {
      round: { type: 'integer' }, window: { type: 'integer' }, good: { type: 'integer' }, bad: { type: 'integer' },
      stage: { type: 'integer', minimum: 0, maximum: 2 }, variant: { type: 'integer', minimum: 0, maximum: 2 },
      lots: { type: 'array', minItems: 10, maxItems: 10, items: { type: 'array',
        items: { type: 'object', properties: {
          road: { type: 'string' }, plan: { type: 'string' }, served: { type: 'integer' },
          low: { type: 'boolean' }, ridge: { type: 'boolean' }, households: { type: 'integer' },
        } } } },
      tier: { type: 'integer' }, road: { type: 'string', enum: ['', 'road-low', 'road-ridge'] }, forecastUsed: { type: 'integer' },
      review: { type: 'boolean' }, undoUsed: { type: 'integer' }, previousPlan: { type: 'string' },
    } }, actionSpace: Object.fromEntries(options.map((id) => [id, {}])),
      seats: { mode: 'turn', ids: ['player'] },
      tasks: { difficulties: [0, 1, 2], defaultDifficulty: config.browserTier, scenarios: ['solo'],
        splits: { train: { from: 100000, to: 199999 }, heldout: { from: 400000, to: 499999 },
          showcase: { from: 700000, to: 709999 },
          'family-level': { from: 810000, to: 819999 }, 'family-switch': { from: 820000, to: 829999 },
          'family-reverse': { from: 830000, to: 839999 }, 'family-raised': { from: 840000, to: 849999 } } },
      benchmark: { familyFolds: { train: ['family-level'], validation: ['family-raised'], heldout: ['family-switch', 'family-reverse'],
        mechanics: [['surveyProfile']] }, hiddenState: [{ path: ['_draws'], traceActions: ['zone-homes'] }] },
      capabilities: [{ id: capability, description: goal,
        eval: { split: 'heldout', scenario: 'solo', metrics: ['verified success', 'districts', 'missed deliveries'] },
        leakCheck: 'Change unrevealed site surveys without changing the current observation.', source: knowledge.source.id }],
    },
    runCard: { copy: {
      en: { title: locales.en.title, description: 'Connect, zone and supply ten districts.',
        success: 'Towns supplied', policies: { random: 'Samples legal actions.', informed: 'Previews the current network.' } },
      'zh-CN': { title: locales['zh-CN'].title, description: '修路、划区，为十个街区送达补给。',
        success: '达标小镇', policies: { random: '随机选用可用操作。', informed: '预报当前网络的负荷。' } },
    } },
  };
  const domain = read('rules/domain.js');
  const common = readShared('environment.js');
  const tutorial = { version: 1, goal: 'goal', steps: [
    { action: low, prompt: 'first', confirm: 'confirm' },
    { action: homes, prompt: 'next', confirm: 'openingDone' },
  ] };
  const requirements = JSON.parse(read('requirements.json'));
  requirements.ruleSources = [knowledge.source];
  const shipped = [
    'env-card.md', 'design/art.md', 'design/design.md', 'agents/informed.mjs', 'agents/policy.mjs',
    'game/camera.mjs', 'game/scene.js', 'game/scene.css', 'game/sound.js', 'game/tutorial.mjs', 'game/assets/manifest.json',
  ];
  const rules = compile(config, common, domain);
  if (typed) {
    const context = createContext({ window: {} });
    runInContext(readShared('ga-kernel.js'), context);
    runInContext(rules, context);
    const { GAKernel, GAME_RULES } = context.window;
    const { api } = GAKernel(GAME_RULES);
    for (const { seed: routeSeed, actions: routeActions } of routes) {
      api.reset(routeSeed);
      if (!routeActions.every((action) => api.step(action)) || api.status() !== 'won') {
        throw new Error('City Builder content no longer solves the authored campaign route for seed ' + routeSeed);
      }
    }
  }
  return stagePackAudio(pack, {
    ...Object.fromEntries(shipped.map((name) => [name, read(name)])),
    ...lookFiles(repo, pack.id, { weather: knowledge.presentation?.weather === 'rain' }),
    ...Object.fromEntries(['ga-kernel.js', 'shell.css', 'tutorial.css', 'draw.js', 'cast.js'].map((name) => ['game/' + name, readShared(name)])),
    'game/shell.js': cityShell(readShared('shell.js'),
      levels.beats.map(({ act, tension, rest }) => ({ act, tension, rest: rest.active })), Boolean(typed)),
    'build-rules.mjs': readShared('build-rules.mjs'),
    'ga.json': json(contract),
    'theme.json': json(theme),
    'requirements.json': json(requirements),
    'design/knowledge.json': json(knowledge),
    [charterFile]: charter,
    'design/references.md': read('design/references.md').replace('(charter.md)', '(' + path.basename(charterFile) + ')'),
    'design/levels.json': json(levels),
    'game/graybox.css': css,
    'game/presentation.js': 'export default ' + JSON.stringify({ tutorial }) + ';\n',
    'game/structure-witness.js': 'export default ' + JSON.stringify({ version: 1, structure: levels.structure, fill, routes }) + ';\n',
    'game/data/content.json': json(typed ? { roles: typed.roles } : topicContent(knowledge, locales)),
    'game/data/rules.json': json(config),
    'game/data/environment.source.txt': common,
    'game/data/domain.source.txt': domain,
    'game/rules.js': rules,
    'game/index.html': read('game/index.html')
      .replace('<html lang="zh-CN"', `<html lang="${typed?.locale ?? 'zh-CN'}"`)
      .replace('data-pack="cozy-pixel"', 'data-pack="' + pack.id + '"')
      .replace('  <link rel="stylesheet" href="scene.css">', looks.includes(pack.id) ?
        `  <link rel="stylesheet" href="look-packs/_shared/look/overlay.css">
  <link rel="stylesheet" href="look-packs/${pack.id}/look.css">
  <link rel="stylesheet" href="scene.css">` : '  <link rel="stylesheet" href="scene.css">'),
    ...Object.fromEntries(langs.map((lang) => ['game/i18n/' + lang + '.json', json(locales[lang])])),
  }, { materials: ['builder-placement', 'builder-arrival', 'builder-flood'] });
}
