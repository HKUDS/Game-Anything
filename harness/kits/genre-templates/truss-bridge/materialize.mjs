import { runTemplateBuildCommand } from '../registry.mjs';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pinnedStyleFiles } from '../balance-3d/pinned-style.mjs';
import { compileRules, stockIds } from './build-rules.mjs';
import { publishDirectory } from '../_shared/publish-dir.mjs';
import { stagePackAudio } from '../../style-packs/_shared/audio/stage.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const repo = fileURLToPath(new URL('../../../..', import.meta.url));
const shared = path.join(repo, 'harness/kits/genre-templates', '_shared');
const styles = path.join(repo, 'harness/kits/style-packs');
const looks = JSON.parse(readFileSync(path.join(root, 'template.json'), 'utf8')).looks;
const langs = ['zh-CN', 'en'];
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const read = (name) => readFileSync(path.join(root, name), 'utf8');
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const object = (properties) => ({ type: 'object', properties });
const array = (items, maxItems) => ({ type: 'array', items, maxItems });
const int = (minimum, maximum) => ({ type: 'integer', minimum, ...(maximum === undefined ? {} : { maximum }) });
const text = (s) => typeof s === 'string' && s.trim().length > 0;
const sameKeys = (actual, expected) => actual && Object.keys(actual).length === expected.length &&
  expected.every((key) => text(actual[key]));

const goal = 'Read the load path, choose members for push and pull, and survive a moving load test within budget.';
const sources = [
  { id: 'trusses', publisher: 'Engineering Statics', version: '2022', url: 'https://engineeringstatics.org/Chapter_06-trusses.html', scope: 'public', summary: 'Truss triangulation, stability and determinacy.' },
  { id: 'joint-forces', publisher: 'Engineering Statics', version: '2022', url: 'https://engineeringstatics.org/method-of-joints.html', scope: 'public', summary: 'Equilibrium and signed member forces.' },
  { id: 'euler', publisher: 'MIT OpenCourseWare', date: '2013-09-01', url: 'https://ocw.mit.edu/courses/2-080j-structural-mechanics-fall-2013/resources/mit2_080jf13_lecture9/', scope: 'public', summary: 'Elastic column instability and Euler buckling.' },
  { id: 'load-cases', publisher: 'Truss Bridge template authors', version: '1', file: 'game/data/rules.json', scope: 'public', summary: 'Fictional stock properties, spans, dead load, axle geometry and test cadence.' },
];
const sections = [
  ['trusses', '§6.3.4 Simple Trusses'], ['joint-forces', '§6.4 Method of Joints'],
  ['load-cases', 'materials.cable'], ['euler', 'Stability of Elastic Structures, Euler load'],
  ['load-cases', 'materials, trucks and testStep'], ['load-cases', 'sites[].pier'],
];

function localeFiles(theme, config, { title, titleZh }) {
  const sharedCopy = JSON.parse(read('copy.json'));
  const required = ['title', 'goal', 'about', 'first', 'next', 'crewReply'];
  return Object.fromEntries(langs.map((lang) => {
    const authored = theme.locales?.[lang];
    if (!authored || !required.every((key) => text(authored[key])) ||
        !sameKeys(authored.materials, stockIds) || !sameKeys(authored.short, stockIds) ||
        !sameKeys(authored.sites, config.sites.map(({ id }) => id)) ||
        !sameKeys(authored.vehicles, Object.keys(config.trucks))) {
      throw new Error('Truss theme needs complete ' + lang + ' copy for the rule table');
    }
    return [lang, {
      ...sharedCopy[lang], ...authored,
      title: (lang === 'en' ? title : titleZh) ?? authored.title,
      subtitle: authored.subtitle ?? 'XXX',
    }];
  }));
}

function environment(config) {
  const number = { type: 'number' };
  const stock = { enum: stockIds };
  return {
    version: 1,
    observationSpace: object({
      site: int(0, 4), sites: int(2, 5), bays: int(2, 6), height: number,
      pier: int(0, 5), budget: int(0), daylightLeft: int(0), trucks: int(0, 4), practiceLeft: int(0, 3),
      tool: stock, tools: array(stock, 3), truckWeight: number, axleSpacing: number, rearShare: number,
      nodes: array(object({ x: number, y: number, fix: { enum: ['pin', 'roller', 'free'] } }), 12),
      slots: array(object({ a: int(0, 11), b: int(0, 11), mat: { enum: [...stockIds, 'none'] },
        locked: { type: 'boolean' }, mark: number }), 25),
      lastResult: { enum: ['none', 'pass', 'slack', 'unstable', 'snap', 'buckle', 'crush'] },
    }),
    actionSpace: Object.fromEntries([
      ...stockIds.map((id) => 'tool-' + id), ...Array.from({ length: 25 }, (_, i) => 'slot-' + i), 'test',
    ].map((id) => [id, {}])),
    seats: { mode: 'turn', ids: ['player'] },
    tasks: {
      difficulties: [0, 1, 2, 3], defaultDifficulty: config.browserTier, scenarios: ['solo'],
      splits: { train: { from: 100000, to: 199999 }, heldout: { from: 400000, to: 499999 } },
    },
    capabilities: [{ id: 'load-path-reasoning', description: goal,
      eval: { split: 'heldout', scenario: 'solo', difficulties: [0, 1, 2, 3], metrics: ['success', 'score', 'sitesCleared'] },
      leakCheck: 'Vary future site loads and the seed/RNG while preserving the visible site and legal actions.' }],
  };
}

export function trussBridgeFiles(config, theme, options = {}) {
  const compiled = compileRules(config, read('rules/domain.js'));
  if (!slug.test(theme.id ?? '') || (theme.setting !== 'XXX' && !slug.test(theme.setting ?? '')) || !slug.test(options.id ?? theme.id) ||
      !text(theme.world) || ![options.title, options.titleZh].every((s) => s === undefined || text(s)) ||
      !['kiln', 'canopy', 'relay'].includes(theme.art?.backdrop) || !['pots', 'seedlings', 'cells'].includes(theme.art?.cargo) ||
      !['highlight', 'roof', 'load', 'heat'].every((key) => /^#[a-f0-9]{6}$/i.test(theme.art?.swatches?.[key] ?? ''))) {
    throw new Error('Truss theme needs a slug, setting, world, art slots and four hex swatches');
  }
  if (options.pack !== undefined && !looks.includes(options.pack)) {
    throw new Error('Choose a truss-bridge look: ' + looks.join(', '));
  }
  const packId = options.pack ?? options.style ?? theme.pack;
  if (!slug.test(packId ?? '')) throw new Error('Choose a 2D style pack for the truss bridge');
  const pack = JSON.parse(readFileSync(path.join(repo, 'harness/kits/style-packs', packId, 'pack.json'), 'utf8'));
  if (!['2d', '2.5d'].includes(pack.dimension) || !pack.engines.includes('plain')) throw new Error('Choose a 2D Canvas-compatible pack');
  const { review, ...packDefinition } = pack;
  const pinned = pinnedStyleFiles(repo, packDefinition);
  const copies = localeFiles(theme, config, options);
  const id = options.id ?? theme.id;
  const firstlook = Object.fromEntries(langs.map((lang) => {
    const c = copies[lang];
    return [lang, { about: [c.about], goal: [c.goal], firstAction: [c.first],
      confirmed: [c.confirm], nextAction: [c.next] }];
  }));
  const tutorial = {
    version: 1, goal: 'goal',
    steps: config.tutorialSlots.map((k, i) => ({ action: 'slot-' + k, prompt: i === 0 ? 'first' : 'next',
      confirm: i === 0 ? 'confirm' : 'openingDone' })),
  };
  const first = tutorial.steps[0].action;
  const manifest = {
    ...(langs.every((lang) => copies[lang].title === 'XXX') && { material: { version: 1, kind: 'template' } }),
    id, title: copies.en.title, version: '0.1.0', pipeline: 2, template: 'truss-bridge',
    genre: 'Bridge-building physics puzzle', engine: 'plain', entry: 'game/index.html',
    domain: config.domain, knowledgeGoal: goal, minutes: 6,
    viewport: { width: 1280, height: 800 }, platforms: ['desktop', 'phone'],
    catalogue: { setting: theme.setting, era: 'workshop-age', coreVerb: 'brace-and-test',
      layout: 'side-cutaway-truss', paletteFamily: pack.id },
    look: { dimension: '2d', style: pack.style, stylisation: pack.description.en,
      camera: 'Side-on cutaway with a working gantry, exposed joints and axle contacts.',
      palette: [...new Set([...Object.values(pack.tokens.palette), ...Object.values(theme.art.swatches)])],
      conceit: theme.world },
    // The crew lead on the approach answers every fit, stock choice and test in the painted frame.
    art: { line: 'code', staging: { cases: tutorial.steps.map(({ action }, i, steps) =>
      ({ id: 'crew-' + action, actor: 'crew', seed: 1, action, prefix: steps.slice(0, i).map((step) => step.action) })) } },
    // One crew lead works the span; nobody else is on screen or speaks after the opening line.
    life: { cast: 'solo' },
    // Every edit spends one move of the day's clock; no action has a per-turn use limit.
    ux: { turnLimits: false },
    style: { pack: pack.id }, onboarding: { firstAction: first }, firstlook,
    i18n: { default: 'zh-CN', locales: langs, dir: 'game/i18n', viewports: { phone: { width: 390, height: 844, dpr: 3 } } },
    anim: { cases: [first, tutorial.steps[1].action, 'slot-4'].map((action, i, actions) =>
      ({ id: 'fit-' + action, seed: 1, action, prefix: actions.slice(0, i) })) },
    playtest: { episodes: 12, randomEpisodes: 40, idleEpisodes: 6, maxSteps: 600, minWinSteps: 20, rollouts: 2, rolloutDepth: 2 },
    baselines: { informed: 'agents/informed.mjs' }, env: environment(config),
  };
  const knowledge = JSON.parse(read('design/knowledge.json'));
  knowledge.rules.forEach((rule, i) => {
    [rule.sourceId, rule.section] = sections[i];
  });
  const sites = config.difficulties[config.browserTier].sites;
  const usesTies = sites.some((base) => config.sites[base].tools.includes('cable'));
  const pierIntro = sites.findIndex((base) => config.sites[base].pier > 0 && config.sites[base].tools.includes('cable'));
  const optional = { K3: usesTies, K6: pierIntro >= 0 };
  knowledge.rules = knowledge.rules.filter(({ id }) => optional[id] ?? true);
  const levels = {
    version: 1,
    sessionMinutes: 6,
    beats: sites.map((base, i) => {
      const site = config.sites[base];
      const first = i === 0;
      const climax = i === sites.length - 1 && i > Math.max(2, pierIntro);
      const concepts = [['Brace triangles', 'Drive the test cart'], ['Read pull and push'],
        ['Size compression members']][i] ?? [];
      return {
        id: site.id,
        kind: first ? 'teach' : climax ? 'climax' : 'practise',
        intendedDifficulty: Math.min(5, i + 1),
        newConcepts: [...concepts, ...(i === pierIntro ? ['Read forces near an interior pier'] : [])],
        // The practice span offers one stock, so sizing members (K5) starts with the second span.
        rules: first ? ['K1', 'K2'] : ['K2', 'K4', 'K5',
          ...(site.tools.includes('cable') ? ['K3', ...(site.pier ? ['K6'] : [])] : [])],
        goal,
      };
    }),
    turnPressure: {
      turnPath: ['turn'],
      pressurePath: ['site', 'pressure'],
      checkpoints: config.pressureTurns.map((turn, i) => ({ turn, intendedDifficulty: i + 1 })),
    },
  };
  const requirements = {
    version: 1, frozen: true, ruleSources: sources, requirements: [
      { id: 'R1', source: 'template', text: 'The first available end brace consumes one move and stock.',
        check: { kind: 'state', seed: 1, script: [first], expect: 'st === "playing" && s.site.mats[2] === s.tool && s.site.day === 1 && s.site.budget < s.site.startBudget' } },
      { id: 'R2', source: 'template', text: 'Fitting three braces on the practice span earns the crossing bonus.',
        check: { kind: 'state', seed: 1, script: [first, tutorial.steps[1].action, 'slot-4', 'test'],
          expect: 'st === "playing" && s.siteIndex === 1 && s.lastTest.pass && s.reward === 0.5 && s.score === s.results[0].left + 10' } },
    ],
  };
  const adapter = looks.includes(pack.id) ? pack.id : 'ink-and-paper';
  const artAsset = (file) => readFileSync(path.join(styles, file), 'utf8');
  const chunks = {
    ...Object.fromEntries([
      '_shared/draw.mjs', '_shared/recipes.mjs', '_shared/look/index.mjs', '_shared/look/geometry.mjs',
      '_shared/look/content.mjs', '_shared/look/presentation.mjs', '_shared/look/overlay.css',
      adapter + '/look.mjs', adapter + '/look.css', adapter + '/look/truss-bridge.mjs',
    ].map((file) => ['game/look-packs/' + file, artAsset(file)])),
    'game/data/content.json': json(topicContent(theme, config, copies)),
    'game/art-look.js': lookModule(adapter, pack.motion),
    'game/look-roles.mjs': read('game/look-roles.mjs'),
    ...pinned.files,
    'ga.json': json(manifest), 'requirements.json': json(requirements), 'theme.json': json({ ...theme, id, pack: pack.id, locales: theme.locales }),
    'design/knowledge.json': json(knowledge), 'design/levels.json': json(levels), 'design/references.md': read('design/references.md'),
    'design/art.md': read('design/art.md'), 'env-card.md': envCard(config, copies.en),
    'build-rules.mjs': read('build-rules.mjs'), 'agents/informed.mjs': read('agents/informed.mjs'),
    'game/assets/manifest.json': json({ assets: pinned.assets }),
    'game/index.html': readFileSync(path.join(shared, 'index.html'), 'utf8')
      .replace('href="graybox.css" data-ga-graybox', 'href="style-pack/entry.css" data-ga-style')
      .replaceAll('data-ga-goal>', 'data-ga-goal data-ga-copy="goal">')
      .replace('</head>', '  <link rel="stylesheet" href="look-packs/_shared/look/overlay.css">\n' +
        '  <link rel="stylesheet" href="look-packs/' + adapter + '/look.css">\n</head>')
      .replace('  <meta charset="utf-8">', '  <meta charset="utf-8">\n  <meta name="theme-color" content="' + pack.tokens.palette.sky + '">'),
    'game/ga-kernel.js': readFileSync(path.join(shared, 'ga-kernel.js'), 'utf8'),
    ...Object.fromEntries(['shell.css', 'tutorial.css'].map((file) => [
      'game/' + file, readFileSync(path.join(shared, file), 'utf8'),
    ])),
    'game/tutorial.mjs': readFileSync(path.join(repo, 'harness/skills/ga-ux-flow/kit/tutorial.mjs'), 'utf8'),
    ...Object.fromEntries(['scene.js', 'scene.css', 'shell.js'].map((file) => ['game/' + file, read('game/' + file)])),
    'game/presentation.js': 'export default ' + json({ tutorial, pack: pack.id }),
    'game/data/domain.source.txt': read('rules/domain.js'), 'game/data/rules.json': json(config), 'game/rules.js': compiled,
    ...Object.fromEntries(langs.map((lang) => ['game/i18n/' + lang + '.json', json(copies[lang])])),
  };
  return stagePackAudio(pack, chunks, { materials: [] });
}

function topicContent(theme, config, copies) {
  const names = (field, key) => Object.fromEntries(langs.map((lang) => [lang, copies[lang][field][key]]));
  const roles = {
    'bridge-valley': { noun: names('sites', config.sites[0].id), visual: { symbol: theme.art.backdrop } },
    'bridge-crew': { noun: { en: 'Crew lead', 'zh-CN': '工长' }, visual: { symbol: 'crew-lead' } },
  };
  for (const truck of Object.keys(config.trucks)) {
    roles['cart-' + truck] = { noun: names('vehicles', truck), visual: { symbol: theme.art.cargo } };
  }
  for (const material of stockIds) {
    roles['member-' + material] = { noun: names('materials', material), visual: { symbol: material } };
  }
  return { roles };
}

function lookModule(adapter, motion) {
  return `import { createLook } from './look-packs/_shared/look/index.mjs';
import { createContentBindings } from './look-packs/_shared/look/content.mjs';
import { createPresentation } from './look-packs/_shared/look/presentation.mjs';
import { withBridgeRoles } from './look-roles.mjs';
import topic from './data/content.json' with { type: 'json' };
import { pack as base } from './look-packs/${adapter}/look.mjs';
import { painters } from './look-packs/${adapter}/look/truss-bridge.mjs';

const pack = withBridgeRoles(base, painters);
export const content = createContentBindings(topic, { required: Object.keys(topic.roles).concat(['bridge-valley', 'bridge-crew',
  'member-timber', 'member-steel', 'member-cable']) });
export const look = createLook(pack, { content });
export const presentation = createPresentation(content, { motion: ${JSON.stringify(motion)} }, pack.presentation);
`;
}

function envCard(config, copy) {
  const tiers = config.difficulties.map((tier, i) => {
    const sites = tier.sites.map((base) => copy.sites[config.sites[base].id]).join(', ');
    return '| ' + [i, sites, tier.prebuilt, tier.budget, tier.load, tier.trucks].join(' | ') + ' |';
  }).join('\n');
  return `# ${copy.title}

${goal}

**Domain.** ${config.domain}. A planar pin-jointed model solves axial forces under
fixed deck weight and two moving axles. The test checks every ${config.testStep} m and
includes the rear axle’s exit if it falls between samples. Stock properties are fictional.

| Difficulty | Sites | Prebuilt fraction | Budget multiplier | Load multiplier | Test carts |
| --- | --- | --- | --- | --- | --- |
${tiers}

- **Observation.** Current site index, coordinates and supports, slots and material locks,
  last signed peak marks, stock, daylight, remaining test carts, practice attempts,
  available tools, axle spacing and rear share. Geometry is in m and forces in kN.
  Future sites, RNG and the reference plan are private to the simulator.
- **Actions.** Select \`tool-timber\`, \`tool-steel\` or \`tool-cable\`. Apply the selected
  stock to \`slot-0\` through \`slot-24\`, as offered. Selecting a matching member again
  recovers its stock. \`test\` is the idle action and sends the cart. Daylight runs down
  with each edit or tool change and the test runs at zero.
- **Terminal verifier.** A natural win requires clearing every site. Exhausting test carts
  loses the run. Score is 10 plus stock saved per player-cleared span. The practice crew can
  clear a span without awarding score. The verifier also reports sitesCleared, trucksLeft and budgetLeft.
- **Rewards.** +0.5 for a successful load test, −0.25 for a failed one, plus +1 on a win
  or −1 on a loss. Ordinary builds and tool changes have zero reward.
- **Splits.** Train 100000–199999, held out 400000–499999. Browser opens on seed 1
  at difficulty ${config.browserTier}. Reset and resume through the stock Game API.
- **Baselines.** The harness random policy samples public legal actions. The informed policy
  rebuilds the observed span and sizes candidate braced layouts with the same deterministic
  statics. It receives only public observations and legal actions.

\`\`\`sh
node build-rules.mjs --check
node harness/cli/ga.mjs arena <package> --split heldout --n 8
\`\`\`
`;
}

function filesFor(name, options = {}) {
  if (!slug.test(name)) throw new Error('Theme must be a lowercase slug');
  const theme = JSON.parse(read(name === 'default' ? 'theme.json' : 'themes/' + name + '/theme.json'));
  return trussBridgeFiles(JSON.parse(read('rules/' + name + '.json')), theme, options);
}

function writeFiles(target, files) {
  for (const [name, body] of Object.entries(files)) {
    const file = path.join(target, name);
    const bytes = Buffer.from(body);
    if (existsSync(file) && readFileSync(file).equals(bytes)) continue;
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, bytes);
  }
}

export function materializeTrussBridge(target, options = {}) {
  const files = filesFor(options.theme ?? 'default', options);
  target = path.resolve(target);
  if (existsSync(target)) throw new Error(target + ' already exists');
  mkdirSync(path.dirname(target), { recursive: true });
  const temp = mkdtempSync(path.join(path.dirname(target), '.ga-truss-'));
  try {
    writeFiles(temp, files);
    publishDirectory(temp, target);
  } finally { rmSync(temp, { recursive: true, force: true }); }
  return target;
}

if (process.argv[1] && existsSync(process.argv[1]) && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const [name, target] = process.argv.slice(2);
  if (['--sync-default', '--check'].includes(name)) {
    runTemplateBuildCommand('truss-bridge', name);
  } else if (target) console.log(materializeTrussBridge(target, { theme: name }));
  else {
    console.error('Usage: node materialize.mjs <theme> <new-directory> | --sync-default | --check');
    process.exitCode = 2;
  }
}
