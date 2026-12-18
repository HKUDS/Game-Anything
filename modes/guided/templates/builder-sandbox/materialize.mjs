import { readFileSync } from 'node:fs';
import path from 'node:path';
import { productionFiles } from '../production.mjs';
import { stagePackAudio } from '../../style-packs/_shared/audio/stage.mjs';
import { roles } from './game/look-roles.mjs';
import { routeWitness } from './route-witness.mjs';

const json = (value) => JSON.stringify(value, null, 2) + '\n';
const integers = { type: 'integer' };
const array = (items) => ({ type: 'array', items });
const object = (properties) => ({ type: 'object', properties });
const schema = (keys) => Object.fromEntries(keys.split(' ').map((key) => [key, integers]));
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const langs = ['zh-CN', 'en'];
const text = (value) => typeof value === 'string' && value.trim();
const looks = ['cozy-pixel', 'ink-and-paper', 'bold-comic'];
const pieces = ['site-light', 'site-heavy'];
const ends = ['site-source', 'site-destination'];

function edit(source, from, to) {
  if (!source.includes(from)) throw new Error('Builder sandbox shared hook changed: ' + from);
  return source.replace(from, to);
}

function themeContent(theme, locales) {
  const local = (read) => Object.fromEntries(langs.map((lang) => [lang, read(locales[lang])]));
  const bind = (role, key, index, cueKeys) => [role, {
    noun: local((copy) => copy[key][index]),
    visual: { symbol: theme.art.pieces + '-' + role.slice(5) },
    cues: Object.fromEntries(cueKeys.map((cue) => [cue, { text: local((copy) => copy[cue]) }])),
  }];
  return { roles: Object.fromEntries([
    bind(ends[0], 'names', 0, ['newBoard']),
    bind(ends[1], 'names', 1, ['networkLive', 'tooWeak', 'overBudget', 'notConnected', 'crewMovedOn']),
    ...pieces.map((role, i) => bind(role, 'objects', i, ['placed', 'weakPlaced', 'removed'])),
  ]) };
}

function lookFiles(repo, adapter, motion) {
  const names = ['_shared/draw.mjs', '_shared/recipes.mjs', '_shared/look/index.mjs', '_shared/look/geometry.mjs',
    '_shared/look/content.mjs', '_shared/look/presentation.mjs', '_shared/look/overlay.css',
    adapter + '/look.mjs', adapter + '/look/builder-sandbox.mjs', adapter + '/look.css'];
  return {
    ...Object.fromEntries(names.map((file) => ['game/look-packs/' + file,
      readFileSync(path.join(repo, 'modes/guided/style-packs', file), 'utf8')])),
    'game/art-look.js': `import topic from './data/content.json' with { type: 'json' };
import { createLook, role } from './look-packs/_shared/look/index.mjs';
import { createContentBindings } from './look-packs/_shared/look/content.mjs';
import { createPresentation } from './look-packs/_shared/look/presentation.mjs';
import { pack as base } from './look-packs/${adapter}/look.mjs';
import { painters } from './look-packs/${adapter}/look/builder-sandbox.mjs';
const pack = { ...base };
for (const [method, entries] of Object.entries(${JSON.stringify(roles)})) {
  const overlay = ['surface', 'meter', 'hint'].includes(method);
  const roles = { ...base[method].roles };
  for (const [name, states] of Object.entries(entries)) {
    const paint = overlay ? base[method].fallback : painters[name];
    if (typeof paint !== 'function') throw new Error('Missing builder look role: ' + name);
    roles[name] = role(paint, states);
  }
  pack[method] = { ...base[method], roles };
}
export const content = createContentBindings(topic, { required: ${JSON.stringify([...ends, ...pieces])} });
export const look = createLook(pack, { content });
export const presentation = createPresentation(content, { motion: ${JSON.stringify(motion)} }, pack.presentation);
`,
  };
}

function builderShell(source) {
  const apply = (from, to) => { source = edit(source, from, to); };
  apply("import { playCue } from './sound.js';", `import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';
import { wireBoardAudio } from './audio-events.mjs';
import witness from './data/route-witness.json' with { type: 'json' };`);
  apply('const G = kernel.api;', `const G = kernel.api;
Object.assign(G, {
  routeWitness: () => structuredClone(witness),
  structureParameters: kernel.def.structureParameters,
  setStructureParameter: kernel.def.setStructureParameter,
});`);
  apply('const { config } = kernel.def;', `const { config } = kernel.def;
const audio = createPackAudio(cues);
const boardAudio = wireBoardAudio(audio, config.cost);
const syncAudio = () => boardAudio.sync(flow, kernel.S);
document.addEventListener('visibilitychange', syncAudio);
window.addEventListener('pagehide', ({ persisted }) => { if (!persisted) void audio.dispose(); });`);
  apply('let sound = false;', 'let sound = false;\nlet soundChange = 0;');
  apply("  if (!G.step(id)) return;\n  wallClock = 0;\n  if (sound) playCue(kernel.S.ok ? (G.status() === 'won' ? 'won' : 'good') : 'miss', palette.wave);\n  draw(lastTime);",
    `  const { round, budget, cost } = kernel.S;
  if (!G.step(id)) return;
  wallClock = 0;
  draw(performance.now());
  boardAudio.input({ round, budget, cost }, kernel.S, id, G.status());
  syncAudio();`);
  apply('  el.onclick = () => act(id);\n  return el;', "  el.onclick = () => act(id);\n  return scene.overlay('action', el, opts.style);");
  apply("  return item(ui.scenery, 'div', value, { class: 'annotation ' + (opts.style || ''), ...opts.attrs }, where);",
    "  return scene.overlay('label', item(ui.scenery, 'div', value, { class: 'annotation ' + (opts.style || ''), ...opts.attrs }, where), opts.style);");
  apply('  return el;\n}\nconst roles', "  return scene.overlay('stat', el, opts.style);\n}\nconst roles");
  apply("  palette.wave = style.getPropertyValue('--cue-wave').trim() || 'triangle';\n", '');
  apply("    age: reducedMotion.matches ? 1200 : clockNow - actionTime,", `    age: reducedMotion.matches ? 1200 : clockNow - actionTime,
    effectAge: clockNow - actionTime,`);
  apply('    effect = null;', '    effect = null;\n    boardAudio.reset();\n    syncAudio();');
  apply("  if (sound) playCue('good', palette.wave);", `  const revision = ++soundChange;
  void boardAudio.enable(sound).then((enabled) => {
    if (revision !== soundChange) return;
    sound = enabled;
    syncAudio();
    dirty = true;
  });`);
  apply("  flow = 'playing';\n  dirty = true;\n  draw(lastTime);",
    "  flow = 'playing';\n  syncAudio();\n  dirty = true;\n  draw(lastTime);");
  apply("  flow = next ? 'paused' : 'playing';", "  flow = next ? 'paused' : 'playing';\n  syncAudio();");
  apply("        if (sound) playCue('miss', palette.wave);\n", '');
  apply('  G.reset(seed);\n  guidance =', `  for (const [name, selector] of Object.entries({ title: '#mast h1', ready: '#ready', pause: '#menu', result: '#end', news: '#news' })) {
    scene.overlay(name, $(selector));
  }
  for (const selector of ['#start', '#pause', '#resume', '#restart', '#reset', '#end-reset', '#locale', '#sound']) {
    scene.overlay('action', $(selector));
  }
  G.reset(seed);
  guidance =`);
  return source;
}

function builderCast(source) {
  const begin = source.indexOf('      const c = portrait.getContext');
  const end = source.indexOf('\n    }\n    const half', begin);
  if (begin < 0 || end < 0) throw new Error('Builder sandbox cast portrait hook changed');
  return `import { look as stageLook } from './art-look.js';
import { packForLook, createLook } from './look-packs/_shared/look/index.mjs';
const look = createLook(packForLook(stageLook));
` + source.slice(source.indexOf('export function createCast'), begin) + `      const ctx = portrait.getContext('2d');
      const index = ['installer', 'storekeeper', 'groundskeeper'].indexOf(actor.id);
      look.frame(ctx, { viewport: { w: 25, h: 25 }, time: 0, reducedMotion: true, palette }, 0,
        () => look.background({ role: 'site-portrait', bounds: { x: 0, y: 0, width: 25, height: 25 } }),
        () => look.entity({ role: 'site-crew', at: [12, 52], size: 48, facing: 1, phase: 0, rise: 0, pose: 'idle', index }));
` + source.slice(end);
}

const def = {
  title: 'Builder Sandbox', workflow: 'builder-route', dimension: '2d', style: 'blueprint',
  camera: 'Top-down work board showing candidate links and the finished path',
  palette: ['#f3e9be', '#fcf5dc', '#26493d', '#27624d', '#ffffff', '#8e302e', '#34694d', '#8aa477', '#354f39', '#b0bc82'],
  capability: 'budgeted-network-planning', goal: 'Find a connected route that satisfies terrain requirements within a cost budget.',
  action: 'place-1-0', next: 'place-1-1',
  actions: [0, 1, 2].flatMap((r) => [0, 1].map((k) => `place-${r}-${k}`)).concat('undo', 'test', 'next', 'wait'),
  observation: { ...schema('round good bad target cost weak moves budget tolerance stars'), board: array(array(integers)),
    path: array(object(schema('row kind'))), review: { type: 'boolean' } },
};

function validate(theme, config) {
  const list = (value) => Array.isArray(value) && value.length === 2 && value.every(text);
  const keys = ['title', 'subtitle', 'about', 'goal', 'first', 'confirm', 'next', 'tip'];
  if (!slug.test(theme.id) || !text(theme.world) || !list(theme.art?.symbols) ||
      !langs.every((lang) => list(theme.locales?.[lang]?.objects) && list(theme.locales[lang].names) &&
        keys.every((key) => text(theme.locales[lang][key])))) {
    throw new Error('Theme needs an ID, world, two art symbols and complete en/zh-CN text');
  }
  const integer = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
  if (!integer(config.rounds, 8, 24) || !integer(config.browserTier, 0, 2) || config.targets?.length !== 3 ||
      !config.targets.every((goal) => integer(goal, 1, config.rounds)) || !integer(config.length, 3, 6) ||
      !Number.isFinite(config.roughness) || config.roughness < 0 || config.roughness > 1) {
    throw new Error('Rules need a valid run length, browser tier, three reachable targets, 3–6 columns and roughness 0–1');
  }
}

// Every move is either one placement, an undo, a test or advancing to the next job. No action has a per-turn use limit,
// so the per-turn limit check does not apply (ux.turnLimits: false).
const ux = { turnLimits: false };

export function builderSandboxFiles(family, name, root, config, theme, options, styleFiles, dependencies) {
  const { readShared, compile, repo } = dependencies;
  const read = (...parts) => readFileSync(path.join(...parts), 'utf8');
  validate(theme, config);
  if (options.pack !== undefined && !looks.includes(options.pack)) throw new Error('Choose a declared builder-sandbox look');
  theme = { ...theme, pack: options.pack ?? theme.pack };
  const { css, pack, look } = styleFiles(theme, def);
  const adapter = looks.includes(pack?.id) ? pack.id : 'ink-and-paper';
  const adapterPack = pack?.id === adapter ? pack : JSON.parse(read(repo, 'modes/guided/style-packs', adapter, 'pack.json'));
  const authoredTitles = Object.fromEntries(langs.map((lang) => [lang, theme.locales[lang].title]));
  if (options.title) theme.locales.en.title = options.title;
  if (options.titleZh) theme.locales['zh-CN'].title = options.titleZh;
  const lines = name === 'default'
    ? JSON.parse(read(repo, 'modes/guided/skills/ga-narrative/line-sets', family + '.json')) : null;
  const { locales: lineCopy, ...cues } = lines ?? {};
  if (lineCopy) {
    Object.assign(lineCopy.en, { castJo: 'Installer', castBea: 'Groundskeeper', castLen: 'Storekeeper',
      exchangeJoRed: 'Right here, storekeeper. See the red?' });
    Object.assign(lineCopy['zh-CN'], { castJo: '安装工', castBea: '园丁', castLen: '库管员',
      exchangeJoRed: '库管员，看这儿。红的。' });
    const ids = { jo: 'installer', bea: 'groundskeeper', len: 'storekeeper' };
    for (const entry of [...Object.values(cues.barks), ...cues.exchange.opening, ...Object.values(cues.exchange.replies)]) {
      entry.speaker = ids[entry.speaker];
      if (entry.to) entry.to = ids[entry.to];
    }
    cues.cast = Object.fromEntries(Object.values(cues.cast).map((actor) => [actor.actor, actor]));
  }
  const copy = JSON.parse(readShared('copy.json'));
  const locales = Object.fromEntries(langs.map((lang) => [lang, { ...copy[lang], ...theme.locales[lang], ...lineCopy?.[lang] }]));
  const tutorial = { version: 1, goal: 'goal', steps: [
    { action: def.action, prompt: 'first', confirm: 'confirm' },
    { action: def.next, prompt: 'next', confirm: 'openingDone' },
  ] };
  const placements = def.actions.filter((id) => id.startsWith('place-'));
  const animCases = ['place-1-0', 'place-1-1', 'place-2-0'].map((action) => ({ id: 'opening-' + action, seed: 1, prefix: [], action }));
  const addCase = (phase, action, prefix) => animCases.push({ id: phase + '-' + action, seed: 1, prefix, action });
  for (const action of [...placements, 'undo', 'test'].filter((id) => !animCases.some((row) => row.action === id))) {
    addCase('opening', action, [def.action]);
  }
  const review = [def.action, 'test'];
  addCase('commission', 'next', review);
  for (const action of placements) addCase('commission', action, [...review, 'next']);
  for (const action of ['undo', 'test']) addCase('commission', action, [...review, 'next', def.action]);
  const target = config.targets[config.browserTier];
  const firstlook = Object.fromEntries(langs.map((lang) => {
    const local = locales[lang];
    return [lang, {
      about: [...new Set([local.about, local.title, authoredTitles[lang]])],
      goal: [local.goal.replaceAll('{target}', target).replaceAll('{rounds}', config.rounds)],
      firstAction: [local.objects[0], local.firstSpot],
      confirmed: [local.confirm],
      nextAction: [local.objects[1], local.nextSpot],
    }];
  }));
  const manifest = {
    id: options.id ?? theme.id, title: locales.en.title, version: '0.1.0', engine: 'plain', genre: def.title,
    ...(langs.every((lang) => locales[lang].title === 'XXX') && { material: { version: 1, kind: 'template' } }),
    workflow: def.workflow, entry: 'game/index.html', domain: theme.world, knowledgeGoal: def.goal, minutes: 10,
    viewport: { width: 1280, height: 800 },
    look, art: { line: 'code', staging: { cases: [
      { id: 'first-piece', seed: 1, prefix: [], action: def.action, actor: 'installer' },
      { id: 'heavy-piece', seed: 1, prefix: [def.action], action: def.next, actor: 'installer' },
      // Seed 1 marks the second middle joint, so this route passes: light, heavy, light, light.
      { id: 'route-test', seed: 1, prefix: [def.action, def.next, 'place-1-0', 'place-1-0'], action: 'test', actor: 'groundskeeper' },
    ] } },
    ...(pack && { templateStyle: { pack: pack.id, version: pack.version, status: 'preview' } }),
    onboarding: { firstAction: def.action },
    firstlook,
    anim: { cases: animCases },
    life: { cast: 'ensemble', dialogue: 'npc-exchange', depth: 'spatial' },
    ux,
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
  const knowledge = JSON.parse(read(root, 'design', 'knowledge.json'));
  const levels = JSON.parse(read(root, 'design', 'levels.json'));
  const env = `# ${manifest.title}\n\n${def.goal}\n\nUse \`ga env\` or \`ga arena\`. Three tiers change the board or the margin for error. The observation includes the current round and excludes future rounds and RNG. The rules-based verifier compares successful rounds with the displayed goal after the full run.\n`;
  const requirements = { version: 1, frozen: true, requirements: [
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
  const domain = read(root, 'rules/domain.js');
  const common = readShared('environment.js');
  const rules = compile(config, common, domain);
  const kernel = readShared('ga-kernel.js');
  return stagePackAudio(pack?.audio?.semantic ? pack : adapterPack, {
    ...productionFiles({ config, manifest, theme, levels: levels.beats, knowledge, rules, kernel }),
    'ga.json': json(manifest), 'requirements.json': json(requirements), 'env-card.md': env,
    'build-rules.mjs': readShared('build-rules.mjs'),
    'theme.json': json(theme),
    'design/levels.json': json(levels),
    'design/knowledge.json': json(knowledge),
    ...lookFiles(repo, adapter, adapterPack.motion),
    'game/index.html': readShared('index.html')
      .replace('<html lang="zh-CN">', `<html lang="zh-CN" data-pack="${pack?.id ?? 'template-default'}" data-builder-look="${adapter}">`)
      .replace('  <link rel="stylesheet" href="scene.css">', `  <link rel="stylesheet" href="look-packs/_shared/look/overlay.css">
  <link rel="stylesheet" href="look-packs/${adapter}/look.css">
  <link rel="stylesheet" href="scene.css">`),
    'game/assets/manifest.json': json({ version: 1, assets: [] }),
    'game/graybox.css': css,
    'game/tutorial.mjs': read(repo, 'modes/guided/skills/ga-ux-flow/kit/tutorial.mjs'),
    'game/tutorial.css': readShared('tutorial.css'),
    'game/cast.js': builderCast(readShared('cast.js')),
    'game/data/content.json': json(themeContent(theme, locales)),
    'game/data/route-witness.json': json(routeWitness(config, rules, kernel, theme.id)),
    'game/presentation.js': `export default ${JSON.stringify({ tutorial, cues: lines ? cues : null })};\n`,
    'game/art-settings.js': `export default ${JSON.stringify({ slots: theme.art, pack: theme.pack })};\n`,
    'game/rules.js': rules,
    'game/data/rules.json': json(config), 'game/data/environment.source.txt': common, 'game/data/domain.source.txt': domain,
    'agents/informed.mjs': readShared('informed.mjs'),
    'agents/policy.mjs': readShared('policy.mjs'),
    ...Object.fromEntries(langs.map((lang) => [`game/i18n/${lang}.json`, json(locales[lang])])),
    'game/shell.js': builderShell(readShared('shell.js')),
    'game/ga-kernel.js': kernel,
    'game/shell.css': readShared('shell.css'),
    ...Object.fromEntries(['scene.js', 'scene.css', 'audio-events.mjs'].map((file) => [`game/${file}`, read(root, 'game', file)])),
  }, { materials: ['builder-placement', 'builder-arrival', 'builder-flood'] });
}
