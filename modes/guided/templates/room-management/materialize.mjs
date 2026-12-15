import { readFileSync } from 'node:fs';
import path from 'node:path';
import { productionFiles } from '../production.mjs';
import { stagePackAudio } from '../../style-packs/_shared/audio/stage.mjs';
import { roomShell } from './shell.mjs';
import { roomWitness } from './witness.mjs';

const languages = ['zh-CN', 'en'];
const actions = ['station-0', 'station-1', 'station-2', 'wait'];
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const def = {
  title: 'Room Management', workflow: 'management-sim', dimension: '2.5d', style: 'paper-cut',
  camera: 'Three-quarter cutaway with three live stations along the front',
  palette: ['#f1ce9b', '#fff3d1', '#322c33', '#983f34', '#ffffff', '#852c34', '#3f705e', '#c48e72', '#564053', '#b88356'],
  capability: 'deadline-service', goal: 'Sequence service operations while work consumes the shift budget.',
};
const observation = Object.fromEntries('round good bad target time guest part'.split(' ').map((key) => [key, { type: 'integer' }]));
observation.queue = { type: 'array', items: { type: 'array', items: { type: 'integer' } } };
const castNames = { en: ['Baker', 'First customer', 'Second customer'], 'zh-CN': ['面包师', '第一位顾客', '第二位顾客'] };

function firstLook(name, config, locales, titles) {
  const intent = { en: ['Running a bakery', 'first workstation', 'second workstation'],
    'zh-CN': ['经营面包店', '第一个工位', '第二个工位'] };
  return Object.fromEntries(languages.map((lang) => {
    const copy = locales[lang];
    const [about, firstAction, nextAction] = intent[lang];
    return [lang, {
      about: [...new Set([copy.subtitle, copy.title, titles[lang], ...(name === 'default' ? [about] : [])])],
      goal: [copy.goal.replaceAll('{target}', config.targets[config.browserTier]).replaceAll('{rounds}', config.rounds)],
      firstAction: [copy.objects[0], firstAction], confirmed: [copy.confirm], nextAction: [copy.objects[1], nextAction],
    }];
  }));
}

function bindings(locales, theme) {
  const localized = (value) => Object.fromEntries(languages.map((lang) => [lang, value(locales[lang], lang)]));
  const roles = Object.fromEntries(actions.slice(0, 3).map((id, i) => [id, {
    noun: localized((copy) => copy.objects[i]), visual: { symbol: theme.art.props[i] },
    cues: { time: { text: localized((copy) => copy.roomTime) } },
  }]));
  for (let i = 0; i < 3; i++) {
    roles['guest-' + i] = { noun: localized((copy) => copy.names[i]), visual: { symbol: 'customer' },
      cues: { order: { text: localized((copy) => copy.ticketDone) } } };
  }
  roles.crew = { noun: localized((copy, lang) => castNames[lang][0]), visual: { symbol: theme.art.headgear } };
  return { roles };
}

function lookFiles(repo, renderer, topic, pack) {
  const files = ['_shared/draw.mjs', '_shared/recipes.mjs', '_shared/look/geometry.mjs', '_shared/look/index.mjs',
    '_shared/look/content.mjs', '_shared/look/presentation.mjs', '_shared/look/overlay.css',
    renderer + '/look.mjs', renderer + '/look.css', renderer + '/look/room-management.mjs'];
  return {
    ...Object.fromEntries(files.map((file) => ['game/look-packs/' + file,
      readFileSync(path.join(repo, 'modes/guided/style-packs', file), 'utf8')])),
    'game/data/content.json': json(topic),
    'game/art-look.js': `import { pack as base } from './look-packs/${renderer}/look.mjs';
import { painters } from './look-packs/${renderer}/look/room-management.mjs';
import { createLook, methods, role } from './look-packs/_shared/look/index.mjs';
import { createContentBindings } from './look-packs/_shared/look/content.mjs';
import { createPresentation } from './look-packs/_shared/look/presentation.mjs';
import { roomRoles } from './look-roles.mjs';
import topic from './data/content.json' with { type: 'json' };
const pack = { ...base };
for (const method of methods) {
  pack[method] = { ...base[method], roles: { ...base[method].roles } };
  const overlays = { 'room-readout': 'readout', 'room-label': 'label' };
  for (const [id, states] of Object.entries(roomRoles[method])) {
    const paint = painters[method]?.[id] ?? base[method].roles[overlays[id] ?? id]?.paint;
    if (!paint) throw new Error('Missing room look role: ' + method + '/' + id);
    pack[method].roles[id] = role(paint, states);
  }
}
export const content = createContentBindings(topic, { required: ${JSON.stringify(Object.keys(topic.roles))} });
export const presentation = createPresentation(content, { motion: ${JSON.stringify(pack.motion)} }, pack.presentation);
export const look = createLook(pack, { content });
`,
  };
}

export function roomManagementFiles(name, root, options, theme, config, styleFiles, { compile, readShared, repo }) {
  const read = (file) => readFileSync(path.join(root, file), 'utf8');
  const parse = (file) => JSON.parse(read(file));
  const { looks } = parse('template.json');
  if (options.pack !== undefined && !looks.includes(options.pack)) throw new Error('Choose a room look: ' + looks.join(', '));
  if (options.pack !== undefined) theme.pack = options.pack;
  const { css, pack, look } = styleFiles(theme, def);
  const renderer = looks.includes(pack?.id) ? pack.id : 'ink-and-paper';
  const media = pack?.audio?.semantic ? pack :
    JSON.parse(readFileSync(path.join(repo, 'modes/guided/style-packs', renderer, 'pack.json'), 'utf8'));
  const authoredTitles = Object.fromEntries(languages.map((lang) => [lang, theme.locales[lang].title]));
  if (options.title) theme.locales.en.title = options.title;
  if (options.titleZh || options.title) theme.locales['zh-CN'].title = options.titleZh || options.title;
  const lines = name === 'default' ? JSON.parse(readFileSync(path.join(repo,
    'modes/guided/skills/ga-narrative/line-sets/room-management.json'), 'utf8')) : null;
  const copy = JSON.parse(readShared('copy.json'));
  const castKeys = ['castNell', 'castMia', 'castBen'];
  const locales = Object.fromEntries(languages.map((lang) => [lang, {
    ...copy[lang], ...theme.locales[lang], ...lines?.locales[lang],
    ...(lines && Object.fromEntries(castKeys.map((key, i) => [key, castNames[lang][i]]))),
  }]));
  const tutorial = { version: 1, goal: 'goal', steps: [
    { action: actions[0], prompt: 'first', confirm: 'confirm' },
    { action: actions[1], prompt: 'next', confirm: 'openingDone' },
  ] };
  const manifest = {
    id: options.id ?? theme.id, title: locales.en.title, version: '0.1.0', engine: 'plain', genre: def.title,
    workflow: def.workflow, entry: 'game/index.html', domain: theme.world, knowledgeGoal: def.goal, minutes: 10,
    viewport: { width: 1280, height: 800 }, look,
    ...(languages.every((lang) => locales[lang].title === 'XXX') && { material: { version: 1, kind: 'template' } }),
    art: { line: 'code', staging: { cases: [
      { id: 'first-step', seed: 1, prefix: [], action: actions[0], actor: 'crew' },
      { id: 'handoff', seed: 1, prefix: [actions[0]], action: actions[1], actor: 'crew' },
      { id: 'rework', seed: 1, prefix: [], action: actions[2], actor: 'crew' },
    ] } },
    ...(pack && { templateStyle: { pack: pack.id, version: pack.version, status: 'preview' } }),
    onboarding: { firstAction: actions[0] },
    ...(theme.runCard && { runCard: { copy: Object.fromEntries(languages.map((lang) =>
      [lang, { title: locales[lang].title, ...theme.runCard[lang] }])) } }),
    firstlook: firstLook(name, config, locales, authoredTitles),
    anim: { cases: actions.slice(0, 3).map((action) => ({ id: 'opening-' + action, seed: 1, prefix: [], action })) },
    i18n: { default: 'zh-CN', locales: languages, dir: 'game/i18n', viewports: { phone: { width: 390, height: 844, dpr: 3 } } },
    baselines: { informed: 'agents/informed.mjs' },
    env: { version: 1, observationSpace: { type: 'object', properties: observation },
      actionSpace: Object.fromEntries(actions.map((id) => [id, {}])),
      seats: { mode: 'turn', ids: ['player'] },
      tasks: { difficulties: [0, 1, 2], defaultDifficulty: 2, scenarios: ['solo'],
        splits: { train: { from: 100000, to: 199999 }, heldout: { from: 400000, to: 499999 },
          showcase: { from: 700000, to: 709999 } } },
      capabilities: [{ id: def.capability, description: def.goal,
        eval: { split: 'heldout', scenario: 'solo', metrics: ['verified success', 'successful rounds'] },
        leakCheck: 'Change unrevealed future rounds and RNG while keeping the current round visible.' }],
    },
  };
  const requirements = { version: 1, frozen: true, ruleSources: [{
    id: 'room-ticket-rules', publisher: 'Game-Anything template authors',
    file: 'game/data/domain.source.txt', version: '1', scope: 'public',
    summary: 'Each ticket requires two ordered workstation actions within a rush time budget.',
  }], requirements: [
    { id: 'R1', source: 'template', text: 'The named first action advances the live rules and succeeds.',
      check: { kind: 'state', seed: 1, script: [actions[0]], expect: 'st === "playing" && s.turn === 1 && s.ok' } },
    { id: 'R2', source: 'template', text: 'A newcomer can understand the goal and first action on the opening screen in both locales.',
      check: { kind: 'visual' } },
    { id: 'R3', source: 'template', text: 'Play on both screen sizes, reach an ending, and resume a paused run.',
      check: { kind: 'play' } },
  ] };
  const levels = parse('design/levels.json');
  const knowledge = parse('design/knowledge.json');
  const domain = read('rules/domain.js');
  const common = readShared('environment.js');
  const rules = compile(config, common, domain);
  const kernel = readShared('ga-kernel.js');
  const source = '_shared/look/overlay.css';
  const index = readShared('index.html').replace('<html lang="zh-CN">', `<html lang="zh-CN" data-pack="${pack?.id ?? 'template-default'}">`)
    .replace('<link rel="stylesheet" href="scene.css">', [
      `<link rel="stylesheet" href="look-packs/${source}">`,
      ...(pack?.id === renderer ? [`<link rel="stylesheet" href="look-packs/${renderer}/look.css">`] : []),
      '<link rel="stylesheet" href="scene.css">',
    ].join('\n  '));
  return stagePackAudio(media, {
    ...productionFiles({ config, manifest, theme, levels: levels.beats, knowledge, rules, kernel }),
    'ga.json': json(manifest), 'requirements.json': json(requirements),
    'env-card.md': `# ${manifest.title}\n\n${def.goal}\n\nUse \x60ga env\x60 or \x60ga arena\x60. The observation excludes future rounds and RNG.\n`,
    'build-rules.mjs': readShared('build-rules.mjs'), 'theme.json': json(theme),
    'design/levels.json': json(levels), 'design/knowledge.json': json(knowledge),
    'game/index.html': index, 'game/assets/manifest.json': json({ version: 1, assets: [] }),
    'game/graybox.css': css, 'game/ga-kernel.js': kernel, 'game/rules.js': rules,
    'game/tutorial.mjs': readFileSync(path.join(repo, 'modes/guided/skills/ga-ux-flow/kit/tutorial.mjs'), 'utf8'),
    'game/shell.js': roomShell(readShared('shell.js')),
    'game/presentation.js': 'export default ' + JSON.stringify({ tutorial, cues: lines && { hud: lines.hud } }) + ';\n',
    'game/art-settings.js': 'export default ' + JSON.stringify({ slots: theme.art, pack: theme.pack }) + ';\n',
    'game/data/rules.json': json(config), 'game/data/environment.source.txt': common, 'game/data/domain.source.txt': domain,
    'game/structure-witness.json': json(roomWitness(name, kernel, rules)),
    'agents/informed.mjs': readShared('informed.mjs'), 'agents/policy.mjs': readShared('policy.mjs'),
    ...Object.fromEntries(languages.map((lang) => ['game/i18n/' + lang + '.json', json(locales[lang])])),
    ...Object.fromEntries(['shell.css', 'tutorial.css'].map((file) => ['game/' + file, readShared(file)])),
    ...Object.fromEntries(['scene.css', 'scene.js', 'look-roles.mjs', 'room-audio.mjs'].map((file) => ['game/' + file, read('game/' + file)])),
    ...lookFiles(repo, renderer, bindings(locales, theme), media),
  });
}
