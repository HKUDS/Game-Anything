import { readFileSync } from 'node:fs';
import path from 'node:path';
import { stagePackAudio } from '../../style-packs/_shared/audio/stage.mjs';
import { contentRoles, evidenceRoles, triggerRoles } from './game/look-roles.mjs';
import { investigationWitness } from './witness.mjs';

const json = (value) => JSON.stringify(value, null, 2) + '\n';
const langs = ['zh-CN', 'en'];
const inspects = [0, 1, 2, 3].map((i) => 'inspect-' + i);
const links = ['link-1', 'link-2'];
const verdicts = ['accuse-0', 'accuse-1', 'accuse-2'];
const actions = [...inspects, ...links, ...verdicts, 'next', 'wait'];
const start = [...inspects.slice(0, 2), 'inspect-3', 'link-1'];
const tutorial = { version: 1, goal: 'goal', steps: [
  { action: 'inspect-0', prompt: 'first', confirm: 'confirm' },
  { action: 'inspect-1', prompt: 'next', confirm: 'openingDone' },
] };
const goal = 'Determine which earlier trigger explains an incident by correcting clock offsets and checking evidence origins.';
const direction = 'Frontal site window above a working evidence bench. A cord joins the incident strip to the chosen log.';
const integer = { type: 'integer' };
const boolean = { type: 'boolean' };
const array = (items) => ({ type: 'array', items });
const integers = (keys) => Object.fromEntries(keys.split(' ').map((key) => [key, integer]));
const observationSpace = { type: 'object', properties: {
  ...integers('round good bad target time budget pinned verdict strikes event offset lower upper'),
  review: boolean, seen: array(boolean), sources: array(integer), stamps: array(array(integer)),
} };

function validate(config, theme, pack) {
  const text = (value) => typeof value === 'string' && value.trim();
  const list = (list, size, accept) => Array.isArray(list) && list.length === size && list.every(accept);
  const ascending = (row) => row.every((n, i) => !i || n > row[i - 1]);
  const [lo, hi] = config.window ?? [];
  if (config.rounds !== 6 || ![0, 1, 2].includes(config.browserTier)
      || !list(config.window, 2, Number.isSafeInteger) || lo < 1 || lo >= hi || hi > 13
      || !Array.isArray(config.offsets) || new Set(config.offsets).size < 2
      || !config.offsets.every((n) => Number.isSafeInteger(n) && Math.abs(n) > hi - lo && Math.abs(n) < 16)
      || ![0, 1, 2].includes(config.openingCause)
      || !list(config.targets, 3, (n) => Number.isSafeInteger(n) && n >= 1 && n <= config.rounds)
      || !ascending(config.targets)
      || !list(config.budgets, 3, (row) => list(row, 3, (n) => Number.isSafeInteger(n) && n >= 6 && n <= 30)
          && ascending([...row].reverse()))
      || !Number.isSafeInteger(config.wrongCost) || config.wrongCost < 2) {
    throw new Error('Investigation needs six cases, three ascending targets, decreasing action budgets and valid relay timings.');
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(theme.id) || !text(theme.world)
      || !['belfry', 'glasshouse', 'coldroom'].includes(theme.art?.setting) || (pack && pack.dimension === '3d')
      || !langs.every((lang) => {
        const table = theme.locales?.[lang];
        return table && ['title', 'subtitle', 'about', 'goal', 'first', 'confirm', 'next'].every((key) => text(table[key]))
          && list(table.objects, 4, text) && list(table.names, 3, text) && list(table.locations, config.rounds, text);
      })) throw new Error('Investigation needs a 2D-compatible pack, scene slot and complete zh-CN and English copy.');
}

function topicContent(locales) {
  const symbols = ['event-strip', 'log', 'log', 'clock-check', 'trigger', 'trigger', 'trigger'];
  return { roles: Object.fromEntries(contentRoles.map((role, i) => [role, {
    visual: { symbol: symbols[i] },
    noun: Object.fromEntries(langs.map((lang) => [lang, i < evidenceRoles.length
      ? locales[lang].objects[evidenceRoles.indexOf(role)] : locales[lang].names[triggerRoles.indexOf(role)]])),
  }])) };
}

function lookFiles(repo, adapter, motion) {
  const fromPack = (file) => readFileSync(path.join(repo, 'modes/guided/style-packs', file), 'utf8');
  const modules = ['_shared/draw.mjs', '_shared/recipes.mjs', '_shared/look/index.mjs',
    '_shared/look/geometry.mjs', '_shared/look/content.mjs', '_shared/look/presentation.mjs',
    '_shared/look/overlay.css', adapter + '/look.mjs', adapter + '/look.css', adapter + '/look/investigation.mjs'];
  return {
    ...Object.fromEntries(modules.map((file) => ['game/look-packs/' + file, fromPack(file)])),
    'game/art-look.js': `import { createLook, role, packForLook } from './look-packs/_shared/look/index.mjs';
import { createContentBindings } from './look-packs/_shared/look/content.mjs';
import { createPresentation } from './look-packs/_shared/look/presentation.mjs';
import { pack as base } from './look-packs/${adapter}/look.mjs';
import { painters } from './look-packs/${adapter}/look/investigation.mjs';
import { contentRoles, withInvestigationRoles } from './look-roles.mjs';
import topic from './data/content.json' with { type: 'json' };

const pack = withInvestigationRoles(base, painters, role);
export const content = createContentBindings(topic, { required: contentRoles });
export const look = createLook(pack, { content });
export { packForLook };
export const presentation = createPresentation(content, { motion: ${JSON.stringify(motion)} }, pack.presentation);
`,
  };
}

function investigationShell(source) {
  const changes = [
    ["import { playCue } from './sound.js';", `import { audio, resetAudio, revealAudio, syncAudio } from './audio-events.mjs';
import structureWitness from './structure-witness.js';`],
    ['const G = kernel.api;', `const G = kernel.api;
Object.assign(G, {
  structureWitness: () => structuredClone(structureWitness),
  structureParameters: kernel.def.structureParameters,
  setStructureParameter: kernel.def.setStructureParameter,
});
document.addEventListener('visibilitychange', () => syncAudio(flow, kernel.S));
window.addEventListener('pagehide', (event) => { if (!event.persisted) void audio.dispose(); });`],
    ['  if (!G.step(id)) return;', '  const before = kernel.S.time;\n  if (!G.step(id)) return;'],
    ["  if (sound) playCue(kernel.S.ok ? (G.status() === 'won' ? 'won' : 'good') : 'miss', palette.wave);",
      '  revealAudio(kernel.S, before, G.status());'],
    ["  if (sound) playCue('good', palette.wave);", '  void audio.setEnabled(sound);'],
    ["        G.step('wait');", "        const before = kernel.S.time;\n        G.step('wait');"],
    ["        if (sound) playCue('miss', palette.wave);", '        revealAudio(kernel.S, before, G.status());'],
    ["  if (event === 'reset' || event === 'restore') {", "  if (event === 'reset' || event === 'restore') {\n    resetAudio();"],
    ["    document.documentElement.dataset.gaState = flow;", "    document.documentElement.dataset.gaState = flow;\n    syncAudio(flow, S);"],
    ["  flow = 'playing';\n  dirty = true;\n  draw(lastTime);", "  flow = 'playing';\n  audio.emit({ role: 'ack', occurrence: 'run-open' });\n  dirty = true;\n  draw(lastTime);"],
    ["S.review || S.mode === 'reward' ? 0 : 1", "status === 'playing' ? 1 : 0"],
    ['age: reducedMotion.matches ? 1200 : clockNow - actionTime', 'age: clockNow - actionTime'],
  ];
  for (const [before, after] of changes) {
    if (!source.includes(before)) throw new Error('Missing investigation shell insertion: ' + before);
    source = source.replace(before, after);
  }
  return source;
}

export function investigationFiles(root, config, theme, options, styleFiles, { compile, readShared, repo }) {
  const read = (name) => readFileSync(path.join(root, name), 'utf8');
  const looks = JSON.parse(read('template.json')).looks;
  if (options.pack && !looks.includes(options.pack)) throw new Error('Choose an investigation look: ' + looks.join(', '));
  if (options.pack) theme = { ...theme, pack: options.pack };
  const { css, pack, look } = styleFiles(theme, {
    title: 'Investigation', dimension: '2d', style: '1-bit-dither', camera: direction,
    palette: ['#e8edde', '#e8edde', '#161b20', '#303d46', '#ffffff', '#4b222a', '#304c42', '#7f8a81', '#161b20', '#d0d9ca'],
  });
  validate(config, theme, pack);
  const adapter = looks.includes(pack?.id) ? pack.id : 'ink-and-paper';
  const audioPack = pack ?? JSON.parse(readFileSync(path.join(repo,
    'modes/guided/style-packs', 'monochrome-dither', 'pack.json'), 'utf8'));
  const shared = JSON.parse(readShared('copy.json'));
  const family = JSON.parse(read('copy.json'));
  const locales = Object.fromEntries(langs.map((lang) => [
    lang, { ...shared[lang], ...family[lang], ...theme.locales[lang] },
  ]));
  for (const table of Object.values(locales)) {
    table.rules = table.rules.replace('{lower}', config.window[0]).replace('{upper}', config.window[1]);
  }
  if (options.title) locales.en.title = options.title;
  if (options.titleZh) locales['zh-CN'].title = options.titleZh;

  const answer = verdicts[config.openingCause];
  const allExhibits = [...inspects, 'link-1'];
  const animCases = [
    ...inspects.map((action, i) => [action, i === 3 ? ['inspect-1'] : []]),
    ...links.map((action) => [action, inspects]),
    ...verdicts.map((action) => [action, allExhibits]),
    ['next', [...start, answer]],
  ].map(([action, prefix]) => ({ id: action, seed: 1, prefix, action }));
  Object.assign(animCases[0], { target: { selector: '[data-look-role="exhibit-strip"]' }, nextAction: 'inspect-1' });
  const clicks = (ids) => ids.map((id) => ({ kind: 'click', target: `[data-ga-action="${id}"]` }));
  const witness = {
    version: 2,
    cases: [
      { id: 'first-hearing', seed: 1, events: clicks([...start, answer]),
        expect: { source: 'state', path: ['good'], equals: 1 } },
      { id: 'rejected-copy', seed: 1, events: clicks([...inspects, 'link-2', answer, 'link-1', answer]),
        expect: { source: 'state', path: ['strikes'], equals: 1 } },
    ],
  };
  const manifest = {
    id: options.id ?? theme.id, title: locales.en.title, version: '0.1.0', engine: 'plain', pipeline: 2,
    ...(langs.every((lang) => locales[lang].title === 'XXX') && { material: { version: 1, kind: 'template' } }),
    template: 'investigation', workflow: 'investigation', genre: 'Investigation / deduction',
    entry: 'game/index.html', domain: theme.world, knowledgeGoal: goal, minutes: 5,
    viewport: { width: 1280, height: 800 }, look,
    life: { cast: 'solo' },
    art: { line: 'code', staging: { cases: [
      { id: 'lift-strip', seed: 1, actor: 'keeper', prefix: [], action: 'inspect-0' },
      { id: 'pull-thread', seed: 1, actor: 'keeper', prefix: start.slice(0, 3), action: 'link-1' },
    ] } },
    ...(pack && { templateStyle: { pack: pack.id, version: pack.version, status: 'preview' } }),
    i18n: { default: 'zh-CN', locales: langs, dir: 'game/i18n', viewports: { phone: { width: 390, height: 844, dpr: 1 } } },
    onboarding: { firstAction: 'inspect-0' }, inputWitness: witness, anim: { cases: animCases },
    perf: { seed: 1, actions: [...start, answer, 'next'] },
    firstlook: Object.fromEntries(langs.map((lang) => {
      const t = locales[lang];
      return [lang, { about: [t.about], goal: [t.goal.replace('{target}', config.targets[config.browserTier])],
        firstAction: [t.first, t.objects[0]], confirmed: [t.confirm], nextAction: [t.next, t.objects[1]] }];
    })),
    baselines: { informed: 'agents/informed.mjs' },
    env: {
      version: 1, observationSpace, actionSpace: Object.fromEntries(actions.map((id) => [id, {}])),
      seats: { mode: 'turn', ids: ['player'] },
      tasks: { difficulties: [0, 1, 2], defaultDifficulty: 2, scenarios: ['solo'],
        splits: { train: { from: 100000, to: 199999 }, heldout: { from: 400000, to: 499999 },
          showcase: { from: 700000, to: 709999 } } },
      capabilities: [{ id: 'source-conditioned-causal-deduction', description: goal,
        eval: { split: 'heldout', scenario: 'solo', metrics: ['verified success', 'files solved', 'false accusations'] },
        leakCheck: 'Change live undisclosed records, future traces and RNG while preserving disclosed evidence.' }],
    },
  };
  const requirements = {
    version: 1, frozen: true,
    requirements: [
      { id: 'R1', source: 'template',
        text: 'Opening the event strip reveals its timestamp and keeps the case live.',
        check: { kind: 'state', seed: 1, script: ['inspect-0'], expect: 'st === "playing" && s.turn === 1 && s.seen[0]' } },
      { id: 'R2', source: 'template',
        text: 'A newcomer can locate the strip and recognise the next prompt in both locales.', check: { kind: 'visual' } },
      { id: 'R3', source: 'template',
        text: 'Six cases end in a verdict and the same seed can retry on phone and desktop.', check: { kind: 'play' } },
      { id: 'R4', source: 'template', text: 'A copied log costs the declared number of moves.',
        check: { kind: 'state', seed: 1, script: [...inspects, 'link-2', answer],
          expect: `s.notice === "echoRejected" && s.strikes === 1 && s.time === ${config.budgets[config.browserTier][0] - 5 - config.wrongCost}` } },
    ],
    ruleSources: [
      { id: 'prov-dm', publisher: 'W3C', date: '2013-04-30', url: 'https://www.w3.org/TR/prov-dm/',
        summary: 'Derivation records one entity being produced from another.', scope: 'public' },
      { id: 'ntp-4', publisher: 'IETF', version: 'RFC 5905', url: 'https://www.rfc-editor.org/rfc/rfc5905.html#section-5',
        summary: 'Clock offset describes the time difference between two clocks.', scope: 'public' },
      { id: 'relay-card', publisher: 'Game-Anything', version: '1.0', file: 'design/rulebook.md',
        summary: 'Defines the simulated equipment limits and evidence requirements.', scope: 'public' },
    ],
  };
  const levels = {
    version: 1, sessionMinutes: 5,
    beats: [
      { id: 'survey', kind: 'teach', intendedDifficulty: 1, newConcepts: ['source origin', 'clock reconciliation'], rules: ['K1', 'K2'] },
      { id: 'hearing', kind: 'climax', intendedDifficulty: 3, newConcepts: [], rules: ['K1', 'K2'] },
    ],
    turnPressure: { turnPath: ['round'], pressurePath: ['pressure'],
      checkpoints: [[0, 1], [2, 2], [4, 3]].map(([turn, intendedDifficulty]) => ({ turn, intendedDifficulty })) },
  };
  const common = readShared('environment.js');
  const domain = read('rules/domain.js');
  const rules = compile(config, common, domain);
  const shippedWitness = investigationWitness(theme.id, readShared('ga-kernel.js'), rules);
  const winRoute = shippedWitness.routes[0].actions;
  const lossRoute = Array.from({ length: config.rounds }, (_, i) => [
    ...Array(config.budgets[config.browserTier][Math.floor(i / 2)]).fill('wait'), 'next',
  ]).flat();
  for (const [terminal, route] of [['won', winRoute], ['lost', lossRoute]]) {
    animCases.push({ id: 'result-' + terminal, seed: 1, prefix: route.slice(0, -1), action: route.at(-1), terminal,
      target: { selector: '#stage > canvas', region: [.15, .40, .70, .52] } });
  }
  return stagePackAudio(audioPack, {
    'ga.json': json(manifest), 'requirements.json': json(requirements), 'theme.json': json(theme), LICENSE: read('LICENSE'),
    'env-card.md': '# ' + manifest.title + '\n\n' + read('env-card.md').split('\n\n').slice(1).join('\n\n'),
    'build-rules.mjs': readShared('build-rules.mjs'),
    'design/levels.json': json(levels),
    ...Object.fromEntries(['knowledge.json', 'rulebook.md', 'provenance.md', 'art.md', 'references.md'].map((file) => [
      'design/' + file, read('design/' + file),
    ])),
    'game/index.html': readShared('index.html').replace('id="run-history" data-ga-history', 'id="run-history" data-ga-history tabindex="0"')
      .replace('<html lang="zh-CN">',
      `<html lang="zh-CN" data-ga-turn="round" data-pack="${pack?.id ?? 'template-default'}">`).replace('  <link rel="stylesheet" href="scene.css">',
      `  <link rel="stylesheet" href="look-packs/_shared/look/overlay.css">
  <link rel="stylesheet" href="look-packs/${adapter}/look.css">
  <link rel="stylesheet" href="scene.css">`),
    'game/graybox.css': css, 'game/assets/manifest.json': json({ assets: [] }),
    'game/presentation.js': 'export default ' + JSON.stringify({ tutorial, cues: null }) + ';\n',
    'game/art-settings.js': 'export default ' + JSON.stringify({ slots: theme.art, pack: theme.pack }) + ';\n',
    ...lookFiles(repo, adapter, pack?.motion ?? audioPack.motion),
    'game/structure-witness.js': 'export default ' + json(shippedWitness).trimEnd() + ';\n',
    'game/data/content.json': json(topicContent(locales)),
    'game/shell.js': investigationShell(readShared('shell.js')),
    'game/tutorial.mjs': readFileSync(path.join(repo, 'modes/guided/skills/ga-ux-flow/kit/tutorial.mjs'), 'utf8'),
    'game/data/rules.json': json(config), 'game/data/environment.source.txt': common, 'game/data/domain.source.txt': domain,
    'game/rules.js': rules,
    ...Object.fromEntries(langs.map((lang) => ['game/i18n/' + lang + '.json', json(locales[lang])])),
    ...Object.fromEntries(['ga-kernel.js', 'shell.css', 'tutorial.css'].map((file) => [
      'game/' + file, readShared(file),
    ])),
    ...Object.fromEntries(['game/scene.js', 'game/scene.css', 'game/look-roles.mjs', 'game/audio-events.mjs',
      'agents/policy.mjs', 'agents/informed.mjs'].map((file) => [file, read(file)])),
  });
}
