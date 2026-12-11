import { runTemplateBuildCommand } from '../registry.mjs';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile } from './build-rules.mjs';
import { publishDirectory } from '../_shared/publish-dir.mjs';
import { stagePackAudio } from '../../style-packs/_shared/audio/stage.mjs';

export const family = 'rts-lite';
const here = fileURLToPath(new URL('.', import.meta.url));
const repo = fileURLToPath(new URL('../../../../', import.meta.url));
const read = (file) => readFileSync(file, 'utf8');
const local = (file) => read(path.join(here, file));
const shared = (file) => read(path.join(repo, 'harness/kits/genre-templates/_shared', file));
const parse = (file) => JSON.parse(local(file));
const json = (data) => JSON.stringify(data, null, 2) + '\n';
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const langs = ['en', 'zh-CN'];
const actions = ['gather-0', 'gather-1', 'build-0', 'build-1', 'send-0-0', 'send-0-1', 'send-1-0', 'send-1-1', 'wait'];
const capability = 'concurrent-resource-dispatch';
const decision = 'Allocate limited parts and travel time to cover the discharge at two crossings.';
const camera = 'Fixed terrain from the catchment ridge down to the service yard.';
const ints = (keys) => Object.fromEntries(keys.split(' ').map((key) => [key, { type: 'integer' }]));
const object = (properties) => ({ type: 'object', properties });
const array = (items, length) => ({ type: 'array', items, ...(length && { minItems: length, maxItems: length }) });
const integer = { type: 'integer' };
const looks = parse('template.json').looks;
const style = (file) => read(path.join(repo, 'harness/kits/style-packs', file));
const stageCanvas = '#stage > canvas';
const finalCrossings = { selector: stageCanvas, region: [.17, .44, .66, .105] };
const winningPrefix = [
  'gather-0', 'build-0', 'wait', 'gather-0', 'build-1', 'wait', 'gather-0', 'gather-1', 'send-0-1',
  'wait', 'wait', 'wait', 'send-0-0', 'wait', 'wait', 'send-1-1', 'wait', 'wait', 'wait', 'wait',
  'send-0-1', 'send-1-0', ...Array(7).fill('wait'),
];
const lookRoles = {
  background: { valley: [], current: [] },
  entity: { tree: [], station: [], crossing: ['open', 'building', 'built'],
    vehicle: ['idle', 'active', 'work'], worker: ['idle', 'walk', 'work', 'react'] },
  tile: { stockpile: [] },
  link: { waterway: [], roadway: ['road', 'track'], dispatch: [] },
  surface: { 'crest-report': [], portrait: [], plate: [], panel: [] },
  meter: { readout: [] },
  hint: { label: ['normal', 'ready', 'short'], control: ['normal', 'primary'], delta: ['normal'] },
  effect: { crest: ['dry', 'flooded'], 'order-response': ['accepted', 'dry', 'flooded'] },
};
const observation = object({
  ...ints('round good bad target time stock nearLeft'),
  hauler: object({ job: { enum: ['idle', 'gather', 'build'] }, ...ints('place eta total') }),
  flow: array(integer, 2), built: array({ type: 'boolean' }, 2), capacity: array(integer, 2),
  units: array(object(ints('lane from eta total')), 2),
  report: array(array(object(ints('lane limit flow spill')), 2)),
});

function fallbackStyle(theme) {
  const pack = JSON.parse(read(path.join(repo, 'harness/kits/style-packs', theme.pack, 'pack.json')));
  const { tokens, motion } = pack;
  const entries = {
    'ga-pack': pack.id,
    ...Object.fromEntries(Object.entries(tokens.palette).map(([role, color]) => ['ga-' + role, color])),
    'ga-font': tokens.type.serif ? 'Georgia, "Songti SC", serif' : 'system-ui, "PingFang SC", sans-serif',
    'ga-weight': tokens.type.weight, 'ga-border': tokens.border + 'px', 'ga-type-readable': 'max(var(--ga-type-body), 18px)',
    'ga-idle': '1800ms', 'ga-radius-action': tokens.radii[0] + 'px', 'ga-radius-edge': tokens.radii[1] + 'px',
    'ga-shadow': tokens.shadow, 'ga-fast': (motion?.fastMs ?? 125) + 'ms', 'ga-ease': motion?.ease ?? 'ease-out',
    ...Object.fromEntries(tokens.type.scale.map((n, i) => ['ga-type-' + ['small', 'body', 'label', 'title', 'display'][i], n + 'px'])),
    ...Object.fromEntries(tokens.spacing.map((n, i) => ['ga-space-' + ['xs', 'sm', 'md', 'lg', 'xl'][i], n + 'px'])),
  };
  return { pack, look: { style: pack.style, dimension: pack.dimension, stylisation: pack.description.en,
    camera, palette: Object.values(tokens.palette), conceit: theme.world },
    css: ':root {\n' + Object.entries(entries).map(([key, val]) => `  --${key}: ${val};`).join('\n') + '\n}\n' +
      read(path.join(repo, 'harness/kits/style-packs/_shared/kit.css')) + '\n' + read(path.join(repo, 'harness/kits/style-packs', pack.id, 'theme.css')) };
}

function lookFiles(pack, settings, locales) {
  const adapter = looks.includes(pack.id) ? pack.id : 'ink-and-paper';
  const sources = ['_shared/draw.mjs', '_shared/recipes.mjs', '_shared/look/index.mjs',
    '_shared/look/geometry.mjs', '_shared/look/content.mjs', '_shared/look/presentation.mjs',
    '_shared/look/overlay.css', adapter + '/look.css', adapter + '/look.mjs', adapter + '/look/rts-lite.mjs'];
  const noun = (key) => Object.fromEntries(langs.map((lang) => [lang, locales[lang][key]]));
  return {
    ...Object.fromEntries(sources.map((file) => ['game/look-packs/' + file, style(file)])),
    'game/data/content.json': json({ roles: {
      crossing: { noun: { en: 'Crossing', 'zh-CN': '路口' }, visual: { symbol: 'road-crossing' },
        cues: { dry: { text: noun('dryMark') }, flooded: { text: noun('spillMark') } } },
      stockpile: { noun: noun('near'), visual: { symbol: 'parts-stack' }, cues: { delivered: { text: noun('delivered') } } },
      vehicle: { noun: Object.fromEntries(langs.map((lang) => [lang, locales[lang].names[0]])),
        visual: { symbol: 'crew-vehicle' }, cues: { ready: { text: noun('pumpReady') } } },
    } }),
    'game/art-look.js': `import { coverage, createLook, role } from './look-packs/_shared/look/index.mjs';
import { createContentBindings } from './look-packs/_shared/look/content.mjs';
import { createPresentation } from './look-packs/_shared/look/presentation.mjs';
import topic from './data/content.json' with { type: 'json' };
import { pack as base } from './look-packs/${adapter}/look.mjs';
import { painters } from './look-packs/${adapter}/look/rts-lite.mjs';

export const requirements = Object.entries(${JSON.stringify(lookRoles)}).flatMap(([method, entries]) =>
  Object.entries(entries).map(([role, states]) => ({ method, role, states })));
const pack = { ...base };
for (const method of new Set(requirements.map(({ method }) => method))) {
  pack[method] = { ...base[method], roles: { ...base[method].roles } };
}
for (const { method, role: name, states } of requirements) {
  // DOM descriptors use the pack's CSS. Every Canvas descriptor needs its specific painter.
  const overlay = ['plate', 'panel', 'readout', 'label', 'control', 'delta'].includes(name);
  if (!overlay && typeof painters[name] !== 'function') throw new Error('Missing RTS look role: ' + name);
  pack[method].roles[name] = role(overlay ? base[method].fallback : painters[name], states);
}
export const lookCoverage = coverage(pack, requirements);
const content = createContentBindings(topic, { required: ['crossing', 'stockpile', 'vehicle'] });
export const presentation = createPresentation(content, { motion: ${JSON.stringify(pack.motion)} }, pack.presentation);
export const newLook = () => createLook(pack, { content });
export const look = newLook();
export const settings = ${JSON.stringify(settings)};
`,
  };
}

function rtsShell() {
  return shared('shell.js')
    .replace("import { playCue } from './sound.js';", "import { rtsAudio } from './audio-events.mjs';")
    .replace('let sound = false;', 'let sound = false;\nconst audio = rtsAudio();\nscene.dress();')
    .replace('  if (!G.step(id)) return;', "  if (!audio.dispatch(() => G.step(id), () => G.status(), () => kernel.S)) return;")
    .replace("  if (sound) playCue(kernel.S.ok ? (G.status() === 'won' ? 'won' : 'good') : 'miss', palette.wave);\n", '')
    .replace("        G.step('wait');", "        audio.dispatch(() => G.step('wait'), () => G.status(), () => kernel.S);")
    .replace("        if (sound) playCue('miss', palette.wave);\n", '')
    .replace('    document.documentElement.dataset.gaState = flow;', `    document.documentElement.dataset.gaState = flow;
    audio.sync(flow, S);`)
    .replace('    age: reducedMotion.matches ? 1200 : clockNow - actionTime,', `    age: reducedMotion.matches ? 1200 : clockNow - actionTime,
    eventAge: clockNow - actionTime,`)
    .replace("  if (event === 'reset' || event === 'restore') {", "  if (event === 'reset' || event === 'restore') {\n    audio.reset(event === 'reset');")
    .replace("  if (sound) playCue('good', palette.wave);", '  void audio.enable(sound);')
    .replace('Math.min(2, devicePixelRatio || 1)', '(devicePixelRatio || 1)');
}

export function rtsFiles(name = 'default', options = {}) {
  if (!slug.test(name) || (options.id !== undefined && !slug.test(options.id)) ||
      (options.style !== undefined && !slug.test(options.style))) throw new Error('Use lowercase slugs for theme, id and style');
  if (options.pack !== undefined && !looks.includes(options.pack)) throw new Error('Choose an RTS look: ' + looks.join(', '));
  const theme = parse(name === 'default' ? 'theme.json' : 'themes/' + name + '/theme.json');
  theme.pack = options.pack ?? options.style ?? theme.pack;
  const config = { family, rounds: 3, rework: 1, ...parse('rules/' + name + '.json') };
  const rules = compile(config, local('rules/domain.js'));
  if (![...looks, 'flat-vector', 'textured-wash'].includes(theme.pack)) {
    throw new Error('RTS Lite styles: ' + [...looks, 'flat-vector', 'textured-wash'].join(', '));
  }
  const { pack, look, css } = fallbackStyle(theme);
  if (!slug.test(theme.id) || !theme.world?.trim() || !['pass', 'orchard', 'mill'].includes(theme.art?.site) ||
    !langs.every((lang) => ['title', 'goal'].every((key) => theme.locales?.[lang]?.[key]?.trim()))) {
    throw new Error('RTS theme needs an id, world, site and bilingual titles and goals');
  }
  const common = JSON.parse(shared('copy.json'));
  const localized = parse('copy.json');
  const locales = Object.fromEntries(langs.map((lang) => [lang, {
    ...Object.fromEntries(['pause', 'resume', 'restart', 'sound', 'mute', 'paused', 'dueSoon'].map((key) =>
      [key, common[lang][key]])),
    ...localized[lang], ...theme.locales[lang],
  }]));
  if (options.title) locales.en.title = options.title;
  if (options.titleZh) locales['zh-CN'].title = options.titleZh;
  const target = config.tiers[config.browserTier].target;
  const tutorial = { version: 1, goal: 'goal', steps: [
    { action: 'gather-0', prompt: 'first', confirm: 'confirm' },
    { action: 'build-0', prompt: 'next', confirm: 'openingDone' },
  ] };
  const manifest = {
    id: options.id ?? theme.id, title: locales.en.title, template: family, version: '0.1.0', engine: 'plain',
    ...(langs.every((lang) => locales[lang].title === 'XXX') ? { material: { version: 1, kind: 'template' } } : {}),
    genre: 'Real-time strategy, lite', workflow: 'management-sim', entry: 'game/index.html',
    domain: theme.world, knowledgeGoal: decision, minutes: 3, look, art: { line: 'code', staging: { cases: [
      { id: 'hauler-acknowledges', seed: 1, prefix: [], action: 'gather-0', actor: 'driver' },
      { id: 'rig-leaves-yard', seed: 1, prefix: ['gather-0'], action: 'send-1-1', actor: 'rig-tech' },
    ] } },
    viewport: { width: 1280, height: 800 },
    templateStyle: { pack: pack.id, version: pack.version, status: 'preview' },
    playtest: { maxSteps: 48 },
    onboarding: { firstAction: 'gather-0' },
    // Every order spends one step of the surge clock; no order has a per-turn use limit to disclose.
    ux: { turnLimits: false },
    firstlook: Object.fromEntries(langs.map((lang) => {
      const c = locales[lang];
      return [lang, { about: [...new Set([theme.firstlook?.[lang]?.about, c.title, theme.locales[lang].title].filter(Boolean))], goal: [c.goal.replace('{target}', target)],
        firstAction: [c.near, c.first], confirmed: [c.confirm], nextAction: [c.next] }];
    })),
    anim: { cases: [
      ...actions.filter((id) => id !== 'wait').map((action) => ({
        id: action, seed: 1, prefix: action.startsWith('gather') ? [] : ['gather-0'], action,
        ...(action === 'gather-0' && { target: { selector: stageCanvas, region: [.1, .67, .24, .15] },
          nextAction: 'build-0' }),
      })),
      ...(name === 'default' ? [
        { id: 'dry-crest', seed: 1, prefix: winningPrefix, action: 'wait', terminal: 'won', target: finalCrossings },
        { id: 'flooded-crest', seed: 1, prefix: Array(config.windows.reduce((a, b) => a + b) - 1).fill('wait'),
          action: 'wait', terminal: 'lost', target: finalCrossings },
      ] : []),
    ] },
    i18n: { default: 'zh-CN', locales: ['zh-CN', 'en'], dir: 'game/i18n', viewports: { phone: { width: 390, height: 844, dpr: 3 } } },
    baselines: { informed: 'agents/informed.mjs' },
    runCard: { copy: {
      en: { title: locales.en.title, description: decision, success: 'Roads open',
        policies: { random: 'Samples the legal orders.', informed: 'Plans deployments from the visible forecast.' } },
      'zh-CN': { title: locales['zh-CN'].title, description: '根据两边的来水，调度料车、涵洞和泵车。',
        success: '道路通行', policies: { random: '随机选择可用命令。', informed: '根据可见的来水预报安排施工与调度。' } },
    } },
    env: { version: 1, observationSpace: observation, actionSpace: Object.fromEntries(actions.map((id) => [id, {}])),
      seats: { mode: 'turn', ids: ['player'] },
      tasks: { difficulties: [0, 1, 2], defaultDifficulty: config.browserTier, scenarios: ['solo'],
        splits: { train: { from: 100000, to: 199999 }, heldout: { from: 400000, to: 499999 },
          showcase: { from: 700000, to: 709999 } } },
      capabilities: [{ id: capability, description: decision,
        eval: { split: 'heldout', scenario: 'solo', metrics: ['verified success', 'dry crossings', 'total overflow'] },
        leakCheck: 'Vary unannounced surges and internal RNG while preserving the public view.' }] },
  };
  const levels = { version: 1, sessionMinutes: 3,
    beats: ['opening', 'second-surge', 'crest'].map((id, i) => ({ id, kind: ['teach', 'practise', 'climax'][i],
      intendedDifficulty: [1, 2, 4][i], newConcepts: i ? [] : ['Match local discharge to the surge forecast'],
      rules: ['K1'], goal: ['Cover both crossings', 'Move pumps as the load shifts', 'Ride out the largest surge'][i] })),
    turnPressure: { turnPath: ['turn'], pressurePath: ['pressure'],
      checkpoints: [0, config.windows[0], config.windows[0] + config.windows[1]]
        .map((turn, i) => ({ turn, intendedDifficulty: [1, 2, 4][i] })) } };
  const requirements = parse('requirements.json');
  requirements.requirements.find(({ id }) => id === 'R2').check.script = Array(config.windows[0]).fill('wait');
  const files = {
    ...lookFiles(pack, theme.art, locales),
    'ga.json': json(manifest), 'requirements.json': json(requirements), 'env-card.md': local('env-card.md'),
    'theme.json': json(theme), 'build-rules.mjs': local('build-rules.mjs'),
    'design/levels.json': json(levels),
    'game/index.html': shared('index.html').replace('<html lang="zh-CN">', `<html lang="zh-CN" data-pack="${pack.id}">`)
      .replace('<p class="goal"', '<p class="tagline" data-ga-copy="subtitle"></p>\n      <p class="goal"')
      .replace('  <link rel="stylesheet" href="scene.css">', `  <link rel="stylesheet" href="look-packs/_shared/look/overlay.css">
  <link rel="stylesheet" href="look-packs/${looks.includes(pack.id) ? pack.id : 'ink-and-paper'}/look.css">
  <link rel="stylesheet" href="scene.css">`)
      .replace('<div id="tally">', '<canvas id="crossing-report" role="img"></canvas>\n      <div id="tally">'),
    'game/assets/manifest.json': json({ assets: [] }),
    'game/data/rules.json': json(config), 'game/data/domain.source.txt': local('rules/domain.js'), 'game/rules.js': rules,
    'game/graybox.css': css,
    'game/shell.js': rtsShell(),
    'game/presentation.js': `export default ${JSON.stringify({ tutorial })};\n`,
    'game/tutorial.mjs': read(path.join(repo, 'harness/skills/ga-ux-flow/kit/tutorial.mjs')),
  };
  for (const name of ['shell.css', 'tutorial.css', 'ga-kernel.js', 'draw.js', 'cast.js']) {
    files['game/' + name] = shared(name);
  }
  // Keep the shared renderer and portrait crisp at the declared phone DPR.
  files['game/cast.js'] = files['game/cast.js']
    .replace('t, fallback) {', 't, fallback, paintPortrait) {')
    .replace('portrait.width = portrait.height = 25;', 'portrait.width = portrait.height = Math.round(25 * devicePixelRatio);')
    .replace(/      const c = portrait.getContext\('2d'\);[\s\S]*?palette.ink\);\n    }/, "      paintPortrait(portrait.getContext('2d'), actor, palette);\n    }");
  for (const name of ['design/knowledge.json', 'design/design.md', 'design/art.md', 'design/references.md',
    'game/scene.js', 'game/scene.css', 'game/audio-events.mjs', 'agents/policy.mjs', 'agents/informed.mjs']) files[name] = local(name);
  for (const [lang, copy] of Object.entries(locales)) files['game/i18n/' + lang + '.json'] = json(copy);
  return stagePackAudio(pack, files, { materials: ['builder-placement', 'builder-arrival', 'builder-flood'] });
}

function write(target, files) {
  for (const [name, contents] of Object.entries(files)) {
    const file = path.join(target, name);
    if (existsSync(file) && read(file) === contents) continue;
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, contents);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [theme, dest] = process.argv.slice(2);
  if (['--sync-default', '--check'].includes(theme)) {
    runTemplateBuildCommand('rts-lite', theme);
  } else if (dest) {
    const target = path.resolve(dest);
    if (existsSync(target)) throw new Error(target + ' already exists');
    const files = rtsFiles(theme);
    mkdirSync(path.dirname(target), { recursive: true });
    const staging = mkdtempSync(path.join(path.dirname(target), '.ga-rts-'));
    try {
      write(staging, files);
      publishDirectory(staging, target);
      console.log(target);
    } finally { rmSync(staging, { recursive: true, force: true }); }
  } else throw new Error('Usage: materialize.mjs <theme> <directory> | --sync-default | --check');
}
