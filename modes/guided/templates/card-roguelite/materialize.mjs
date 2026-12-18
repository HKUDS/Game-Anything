import { readFileSync } from 'node:fs';
import path from 'node:path';
import { productionFiles } from '../production.mjs';
import { stagePackAudio } from '../../style-packs/_shared/audio/stage.mjs';
import { rogueliteShell } from './shell.mjs';

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const langs = ['zh-CN', 'en'];
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const integers = { type: 'integer' };
const array = (items) => ({ type: 'array', items });
const object = (properties) => ({ type: 'object', properties });
const schema = (keys) => Object.fromEntries(keys.split(' ').map((key) => [key, integers]));
const text = (value) => typeof value === 'string' && value.trim() !== '';
const textList = (list, count) => Array.isArray(list) && list.length === count && list.every(text);
const integer = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
const looks = JSON.parse(readFileSync(new URL('template.json', import.meta.url), 'utf8')).looks;

function topicContent(locales, theme) {
  const entries = ['names', 'objects'].flatMap((field) => locales.en[field].map((_, index) => {
    const role = (field === 'names' ? 'hazard-' : 'tool-') + index;
    const noun = Object.fromEntries(langs.map((lang) => [lang, locales[lang][field][index]]));
    return [role, { noun, visual: { symbol: theme.art.scenery + '-' + role } }];
  }));
  return { roles: Object.fromEntries(entries) };
}

function lookFiles(repo, read, pack, topic, specialized) {
  const files = ['_shared/draw.mjs', '_shared/recipes.mjs', '_shared/look/index.mjs',
    '_shared/look/geometry.mjs', '_shared/look/content.mjs', '_shared/look/presentation.mjs', '_shared/look/overlay.css',
    ...(specialized ? ['look.mjs', 'look.css', 'look/card-roguelite.mjs'].map((file) => pack.id + '/' + file) : [])];
  return {
    ...Object.fromEntries(files.map((file) => ['game/look-packs/' + file,
      readFileSync(path.join(repo, 'modes/guided/style-packs', file), 'utf8')])),
    'game/look-roles.mjs': read('game/look-roles.mjs'),
    'game/data/content.json': json(topic),
    ...(!specialized && { 'game/default-look.mjs': read('game/default-look.mjs') }),
    'game/art-look.js': `import { createLook, role, methods } from './look-packs/_shared/look/index.mjs';
import { createContentBindings } from './look-packs/_shared/look/content.mjs';
import { createPresentation } from './look-packs/_shared/look/presentation.mjs';
import { withRogueliteRoles } from './look-roles.mjs';
import topic from './data/content.json' with { type: 'json' };
${specialized
    ? `import { pack as base } from './look-packs/${pack.id}/look.mjs';
import { painters } from './look-packs/${pack.id}/look/card-roguelite.mjs';`
    : `import { painters } from './default-look.mjs';
const base = Object.fromEntries(methods.map((method) => [method, { fallback: () => {}, roles: {} }]));
for (const slot of ['panel', 'plate', 'control']) base.surface.roles[slot] = role(() => {});`}
const pack = withRogueliteRoles(base, painters, role);
export const content = createContentBindings(topic, { required: ${JSON.stringify(Object.keys(topic.roles))} });
export const presentation = createPresentation(content, { motion: ${JSON.stringify(pack?.motion ?? { actionMs: 620 })} }, pack.presentation);
export const newLook = () => createLook(pack, { content });
export const look = newLook();
`,
  };
}

const def = {
  title: 'Card Roguelite', workflow: 'roguelite-run', dimension: '2d', style: 'woodcut',
  camera: 'Side-on encounter with route above the characters and a fan below',
  palette: ['#a6bec0', '#fff2d4', '#233b46', '#8f3929', '#ffffff', '#802d3d', '#3f6656', '#6e9295', '#283c51', '#b39368'],
  capability: 'intent-conditioned-response', goal: 'Read a visible threat, preserve health, and draft useful tools for a multi-stage route.',
  action: 'card-0', actions: ['card-0', 'card-1', 'card-2', 'card-3', 'route-0', 'route-1', 'draft-0', 'draft-1', 'wait'],
  phases: ['opening', 'ascent', 'finale'],
  observation: { ...schema('round good bad target enemy hp intent beat path hazard banked energy draw discard'),
    mode: { enum: ['route', 'fight', 'reward'] }, hand: array(integers), deck: array(integers), relic: array(integers) },
};

function validate(theme, config) {
  const copy = (lang) => theme.locales?.[lang];
  const complete = (lang) => copy(lang) && textList(copy(lang).objects, 4) && textList(copy(lang).names, 4) &&
    ['title', 'subtitle', 'goal', 'first', 'confirm', 'next'].every((key) => text(copy(lang)[key])) &&
    text(theme.firstlook?.[lang]?.about);
  if (!slug.test(theme.id) || !text(theme.world) || !textList(theme.art?.symbols, 4) || !langs.every(complete)) {
    throw new Error('Theme needs an ID, world, four art symbols, a first-look intent and complete en/zh-CN text');
  }
  if (!integer(config.rounds, 8, 24) || !integer(config.browserTier, 0, 2) ||
      config.targets?.length !== 3 || !config.targets.every((goal) => integer(goal, 1, config.rounds))) {
    throw new Error('Rules need a valid run length, browser tier and three reachable targets');
  }
  if (config.counters?.length !== 4 || new Set(config.counters).size !== 4 ||
      !config.counters.every((id) => integer(id, 0, 3)) || config.counters[0] !== 0 || config.counters[2] === 1) {
    throw new Error('Card counters must map each hazard to a unique card and preserve distinct opening prompts');
  }
}

// The intent sentence comes first; the shipped title and authored title are accepted alternatives.
function firstLook(theme, config, locales, authoredTitles, nextIndex) {
  const target = config.targets[config.browserTier];
  return Object.fromEntries(langs.map((lang) => {
    const copy = locales[lang];
    const intent = theme.firstlook[lang];
    return [lang, {
      about: [...new Set([intent.about, copy.title, authoredTitles[lang]])],
      goal: [copy.goal.replaceAll('{target}', target).replaceAll('{rounds}', config.rounds)],
      firstAction: [copy.first, copy.objects[0]],
      confirmed: [copy.confirm],
      nextAction: [copy.next, copy.objects[nextIndex] ?? copy.objects[0]],
    }];
  }));
}

export function cardRogueliteFiles(name, root, options, theme, config, styleFiles, dependencies, repo) {
  validate(theme, config);
  const { compile, readShared } = dependencies;
  const read = (file) => readFileSync(path.join(root, file), 'utf8');
  const parse = (file) => JSON.parse(read(file));
  const domain = read('rules/domain.js');
  const common = readShared('environment.js');
  const copy = JSON.parse(readShared('copy.json'));
  if (options.pack !== undefined && !looks.includes(options.pack)) {
    throw new Error(`Choose a card-roguelite look: ${looks.join(', ')}`);
  }
  if (options.pack !== undefined) theme.pack = options.pack;
  const { css, pack, look } = styleFiles(theme, def);
  const specialized = options.pack !== undefined;
  const authoredTitles = Object.fromEntries(langs.map((lang) => [lang, theme.locales[lang].title]));
  if (options.title) theme.locales.en.title = options.title;
  if (options.titleZh) theme.locales['zh-CN'].title = options.titleZh;
  const uxKit = path.join(repo, 'modes/guided/skills/ga-ux-flow/kit');
  const lines = name === 'default'
    ? JSON.parse(readFileSync(path.join(repo, 'modes/guided/skills/ga-narrative/line-sets/card-roguelite.json'), 'utf8')) : null;
  const { locales: lineCopy, ...cues } = lines ?? {};
  if (lineCopy) {
    for (const [lang, names] of Object.entries({ en: ['Scout', 'Rope handler', 'Lookout'], 'zh-CN': ['侦察员', '绳索员', '瞭望员'] })) {
      const originalNames = ['castMara', 'castKit', 'castSol'].map((key) => lineCopy[lang][key]);
      for (const [key, text] of Object.entries(lineCopy[lang])) {
        lineCopy[lang][key] = originalNames.reduce((value, name, index) => value.replaceAll(name, names[index]), text);
      }
    }
  }
  const nextIndex = (config.counters[2] + 3) % 4;
  const nextAction = 'card-' + nextIndex;
  const family = parse('locales.json');
  const locales = Object.fromEntries(langs.map((lang) => [lang,
    { ...copy[lang], ...family[lang], ...theme.locales[lang], ...lineCopy?.[lang] }]));
  const tutorial = { version: 1, goal: 'goal', steps: [
    { action: def.action, prompt: 'first', confirm: 'confirm' },
    { action: nextAction, prompt: 'next', confirm: 'openingDone' },
  ] };
  const animCases = ['card-0', 'card-1', 'card-2'].map((action) => ({ id: 'opening-' + action, seed: 1, prefix: [], action }));
  animCases.push({ id: 'opening-card-3', seed: 1, prefix: [def.action], action: 'card-3' });
  // The rope handler leads every fight; the lookout walks the trail map between fights.
  const staging = [
    { id: 'first-counter', seed: 1, prefix: [], action: 'card-0', actor: 'rope-handler' },
    { id: 'second-counter', seed: 1, prefix: ['card-0'], action: nextAction, actor: 'rope-handler' },
    { id: 'miss', seed: 1, prefix: [], action: 'card-1', actor: 'rope-handler' },
  ];
  const manifest = {
    id: options.id ?? theme.id, title: locales.en.title, version: '0.1.0', engine: 'plain', genre: def.title,
    ...(langs.every((lang) => locales[lang].title === 'XXX') && { material: { version: 1, kind: 'template' } }),
    workflow: def.workflow, entry: 'game/index.html', domain: theme.world, knowledgeGoal: def.goal, minutes: 10,
    viewport: { width: 1280, height: 800 },
    look, art: { line: 'code', staging: { cases: staging } },
    // Every move ends the turn; no action has a separate per-turn use limit.
    ux: { turnLimits: false },
    ...(pack && { templateStyle: { pack: pack.id, version: pack.version, status: 'preview' } }),
    onboarding: { firstAction: def.action },
    firstlook: firstLook(theme, config, locales, authoredTitles, nextIndex),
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
  const knowledge = parse('design/knowledge.json');
  const levels = parse('design/levels.json');
  const env = `# ${manifest.title}\n\n${def.goal}\n\nUse \`ga env\` or \`ga arena\`. Three tiers change the hazard strength, the crew's health and the goal. The observation includes the current round and excludes future rounds and RNG. The rules-based verifier compares successful rounds with the displayed goal after the full run.\n`;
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
  const rules = compile(config, common, domain);
  const audioPack = pack?.audio?.semantic ? pack
    : JSON.parse(readFileSync(path.join(repo, 'modes/guided/style-packs/ink-and-paper/pack.json'), 'utf8'));
  return stagePackAudio(audioPack, {
    ...productionFiles({ config, manifest, theme, levels: levels.beats, knowledge, rules, kernel: readShared('ga-kernel.js') }),
    'ga.json': json(manifest), 'requirements.json': json(requirements), 'env-card.md': env, 'build-rules.mjs': readShared('build-rules.mjs'),
    'theme.json': json(theme),
    'design/levels.json': json(levels),
    'design/knowledge.json': json(knowledge),
    'game/index.html': readShared('index.html')
      .replace('<html lang="zh-CN">', `<html lang="zh-CN" data-pack="${pack?.id || 'template-default'}">`)
      .replace('<link rel="stylesheet" href="scene.css">', [
        '<link rel="stylesheet" href="look-packs/_shared/look/overlay.css">',
        ...(specialized ? [`<link rel="stylesheet" href="look-packs/${pack.id}/look.css">`] : []),
        '<link rel="stylesheet" href="scene.css">',
      ].join('\n  ')),
    'game/assets/manifest.json': json({ version: 1, assets: [] }),
    'game/graybox.css': css,
    'game/tutorial.mjs': readFileSync(path.join(uxKit, 'tutorial.mjs'), 'utf8'),
    'game/tutorial.css': readShared('tutorial.css'),
    'game/cast.js': readShared('cast.js'),
    'game/shell.js': rogueliteShell(readShared('shell.js')),
    'game/presentation.js': `export default ${JSON.stringify({ tutorial, cues: lines ? cues : null })};\n`,
    'game/art-settings.js': `export default ${JSON.stringify({ slots: theme.art, pack: theme.pack })};\n`,
    'game/rules.js': rules,
    'game/data/rules.json': json(config), 'game/data/environment.source.txt': common, 'game/data/domain.source.txt': domain,
    'agents/informed.mjs': readShared('informed.mjs'),
    'agents/policy.mjs': readShared('policy.mjs'),
    ...Object.fromEntries(langs.map((lang) => [`game/i18n/${lang}.json`, json(locales[lang])])),
    ...Object.fromEntries(['ga-kernel.js', 'shell.css', 'draw.js'].map((file) => [`game/${file}`, readShared(file)])),
    ...Object.fromEntries(['scene.js', 'scene.css', 'run-audio.mjs'].map((file) => [`game/${file}`, read(path.join('game', file))])),
    ...lookFiles(repo, read, pack, topicContent(locales, theme), specialized),
  }, { materials: ['card-seat', 'card-miss', 'card-score'] });
}
