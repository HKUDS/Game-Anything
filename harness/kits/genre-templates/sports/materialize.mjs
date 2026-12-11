import { runTemplateBuildCommand } from '../registry.mjs';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pinnedStyleFiles } from '../balance-3d/pinned-style.mjs';
import { compileRules, validateRules } from './build-rules.mjs';
import { publishDirectory } from '../_shared/publish-dir.mjs';
import { stagePackAudio } from '../../style-packs/_shared/audio/stage.mjs';
import { sportsLookRoles } from './game/look-roles.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const repo = path.resolve(root, '../../../..');
const read = (file) => readFileSync(path.join(root, file));
const parse = (file) => JSON.parse(read(file));
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const languages = ['zh-CN', 'en'];
const actions = ['draw-center', 'draw-left', 'draw-right', 'take-center', 'take-left', 'take-right', 'sweep', 'sweep-hard', 'wait'];
const capability = 'placement-under-sweep-budget';
const goal = 'Place counting rocks and displace opposition while conserving sweep energy for later deliveries.';
const integer = { type: 'integer' };
const object = (properties) => ({ type: 'object', properties });
const ints = (...names) => Object.fromEntries(names.map((key) => [key, integer]));
const gameSources = ['index.html', 'shell.css', 'shell.js', 'scene.css', 'scene.js',
  'look-roles.mjs', 'sound.js', 'tutorial.mjs', 'presentation.js'];
const designSources = ['knowledge.json', 'levels.json', 'references.md', 'art.md', 'club-rules.md', 'concept.md'];
const looks = parse('template.json').looks;
const fromPack = (file) => readFileSync(path.join(repo, 'harness/kits/style-packs', file));

function lookFiles(pack, settings) {
  const renderer = looks.includes(pack.id) ? pack.id : 'ink-and-paper';
  const files = ['_shared/draw.mjs', '_shared/recipes.mjs', '_shared/look/index.mjs',
    '_shared/look/geometry.mjs', '_shared/look/content.mjs', '_shared/look/presentation.mjs',
    '_shared/look/overlay.css', renderer + '/look.mjs', renderer + '/look/sports.mjs'];
  if (renderer === pack.id) files.push(renderer + '/look.css');
  return {
    ...Object.fromEntries(files.map((file) => ['game/look-packs/' + file, fromPack(file)])),
    'game/art-look.js': `import { coverage, createLook, role } from './look-packs/_shared/look/index.mjs';
import { createContentBindings } from './look-packs/_shared/look/content.mjs';
import { createPresentation } from './look-packs/_shared/look/presentation.mjs';
import { sportsLookRoles } from './look-roles.mjs';
import { pack as base } from './look-packs/${renderer}/look.mjs';
import { painters } from './look-packs/${renderer}/look/sports.mjs';
import topic from './data/content.json' with { type: 'json' };

const pack = { ...base };
for (const { method, role: name, states } of sportsLookRoles) {
  if (method === 'surface' || method === 'meter' || (method === 'hint' && name !== 'sports-stop')) continue;
  pack[method] = { ...pack[method], roles: { ...pack[method].roles, [name]: role(painters[name], states) } };
}
const audit = coverage(pack, sportsLookRoles);
if (audit.missing.length) throw new Error('Missing sports look roles: ' + JSON.stringify(audit.missing));
export const content = createContentBindings(topic, { required: ['sports-athlete', 'sports-stone'] });
export const look = createLook(pack, { content });
export const presentation = createPresentation(content, { motion: ${JSON.stringify(pack.motion)} }, pack.presentation);
export const settings = ${json({ ...settings, pack: pack.id })}
`,
  };
}

export function sportsFiles(name = 'default', options = {}) {
  if (!slug.test(name)) throw new Error('Theme must be a lowercase slug');
  const theme = parse(name === 'default' ? 'theme.json' : 'themes/' + name + '/theme.json');
  const config = validateRules(parse('rules/' + name + '.json'));
  if (options.pack !== undefined && !looks.includes(options.pack)) throw new Error('Unsupported sports look: ' + options.pack);
  const packId = options.pack ?? (options.style || theme.pack);
  if (!slug.test(packId) || !slug.test(options.id ?? theme.id)) throw new Error('Style and game ID must be lower-case slugs');
  const pack = JSON.parse(readFileSync(path.join(repo, 'harness/kits/style-packs', packId, 'pack.json')));
  if (!['2d', '2.5d'].includes(pack.dimension) || !pack.engines.includes('plain')) {
    throw new Error('Sports needs a look compatible with the plain engine');
  }
  const optionsTitles = { en: options.title, 'zh-CN': options.titleZh };
  for (const title of Object.values(optionsTitles)) {
    if (title !== undefined && (typeof title !== 'string' || !title.trim())) throw new Error('Title must be nonempty');
  }
  const common = parse('copy.json');
  const locales = Object.fromEntries(languages.map((lang) => {
    const copy = { ...common[lang], ...theme.locales[lang] };
    copy.title = optionsTitles[lang] ?? copy.title;
    if (![copy.title, copy.venue, copy.teamYou, copy.teamRival].every((value) => typeof value === 'string' && value.trim())) {
      throw new Error('Sports needs a title, venue and both team names in ' + lang);
    }
    copy.subtitle ??= copy.venue;
    return [lang, copy];
  }));
  const builtTheme = { ...theme, pack: pack.id, locales: Object.fromEntries(languages.map((lang) =>
    [lang, { ...theme.locales[lang], title: locales[lang].title }])) };
  const firstlook = Object.fromEntries(languages.map((lang) => {
    const t = locales[lang];
    return [lang, { about: [t.title, t.about, t.subtitle], goal: [t.goal],
      firstAction: [t.first, t.firstAction], confirmed: [t.confirm], nextAction: [t.next, t.nextAction] }];
  }));
  const manifest = {
    id: options.id ?? theme.id, title: locales.en.title, subtitle: locales.en.subtitle, version: '0.1.0',
    ...(languages.every((lang) => locales[lang].title === 'XXX') && { material: { version: 1, kind: 'template' } }),
    template: 'sports', pipeline: 2, engine: 'plain', genre: { en: 'Sports', 'zh-CN': '体育' },
    workflow: 'sports-match', entry: 'game/index.html', domain: 'curling',
    knowledgeGoal: goal, minutes: 2, viewport: { width: 1280, height: 800 },
    catalogue: { setting: theme.world, era: 'contemporary', coreVerb: 'curling-delivery',
      layout: 'rink-from-the-stands', paletteFamily: pack.id },
    look: { style: pack.style, dimension: '2d', stylisation: pack.description.en,
      camera: 'Elevated fixed camera from the stands, with the near delivery lanes and far rings in the same shot.',
      palette: Object.values(pack.tokens.palette), conceit: theme.world },
    art: { line: 'code', staging: { cases: [
      { id: 'deliver', actor: 'thrower', seed: 1, prefix: [], action: 'draw-center' },
      { id: 'sweep', actor: 'thrower', seed: 1, prefix: ['draw-center'], action: 'sweep-hard' },
      { id: 'hit', actor: 'thrower', seed: 1, prefix: ['draw-center', 'sweep-hard'], action: 'take-left' },
    ] } },
    style: { pack: pack.id }, stylePackFidelity: true,
    // The club's thrower is the one acting character: every move changes their pose at the hack or release.
    life: { cast: 'solo' },
    // A match is lost on the final count, not by a meter crossing a limit; the result names the score.
    // Sweeping draws on an energy pool shown on its meter; no move has a per-turn use limit.
    ux: { loss: 'event', turnLimits: false },
    anim: { cases: [
      ...actions.slice(0, 3).map((id) => ({ id, seed: 1, prefix: [], action: id })),
      ...actions.slice(3, 6).map((id) => ({ id, seed: 1, prefix: ['draw-center', 'sweep-hard'], action: id })),
      ...actions.slice(6, 8).map((id) => ({ id, seed: 1, prefix: ['draw-center'], action: id })),
    ] },
    onboarding: { firstAction: 'draw-center' }, firstlook,
    i18n: { default: 'zh-CN', locales: languages, dir: 'game/i18n', viewports: { phone: { width: 390, height: 844, dpr: 3 } } },
    baselines: { informed: 'agents/informed.mjs' },
    env: {
      version: 1,
      observationSpace: object({
        ...ints('round', 'good', 'bad', 'target', 'energy', 'hammer', 'throws', 'remaining'),
        mode: { enum: ['aim', 'brush', 'measure'] }, ice: object(ints('speed', 'turn', 'curl')),
        stones: { type: 'array', items: object(ints('id', 'team', 'x', 'y')) },
        selected: object({ id: { type: 'string' }, type: { type: 'string' }, lane: integer }),
      }),
      actionSpace: Object.fromEntries(actions.map((id) => [id, {}])),
      seats: { mode: 'turn', ids: ['player'] },
      tasks: { difficulties: [0, 1, 2], defaultDifficulty: config.browserTier, scenarios: ['solo'],
        splits: { train: { from: 100000, to: 199999 }, heldout: { from: 400000, to: 499999 },
          showcase: { from: 700000, to: 709999 } } },
      capabilities: [{ id: capability, description: goal,
        eval: { split: 'heldout', scenario: 'solo', metrics: ['match won', 'point differential'] },
        leakCheck: 'Change future rink sets, rival aim errors and RNG while retaining current positions and legal moves.' }],
    },
  };
  const { files: styleFiles, assets } = pinnedStyleFiles(repo, pack);
  const domain = read('rules/domain.js').toString();
  const environment = '  // Curling stages and two-sided scoring are defined by this family.\n';
  const gameFiles = Object.fromEntries(gameSources.map((file) => ['game/' + file, read('game/' + file)]));
  const designFiles = Object.fromEntries(designSources.map((file) => ['design/' + file, read('design/' + file)]));
  if (looks.includes(pack.id)) gameFiles['game/index.html'] = gameFiles['game/index.html'].toString().replace(
    '</head>', `  <link rel="stylesheet" href="look-packs/${pack.id}/look.css">\n</head>`);
  return stagePackAudio(pack, {
    ...gameFiles, ...designFiles, ...styleFiles, ...lookFiles(pack, theme.art),
    'game/ga-kernel.js': read('../_shared/ga-kernel.js'), 'game/tutorial.css': read('../_shared/tutorial.css'),
    'game/rules.js': compileRules(config, environment, domain),
    'game/data/rules.json': json(config),
    'game/data/environment.source.txt': environment,
    'game/data/domain.source.txt': domain,
    'game/data/content.json': json({ roles: {
      'sports-athlete': { noun: { en: 'Thrower', 'zh-CN': '投壶手' }, visual: { symbol: 'thrower' } },
      'sports-stone': { noun: { en: locales.en.rocks, 'zh-CN': locales['zh-CN'].rocks },
        visual: { symbol: name === 'cedar' ? 'club-stone' : 'curling-stone' },
        cues: Object.fromEntries([['won', 'winReason'], ['lost', 'lossReason'], ['draw', 'drawReason']].map(
          ([status, key]) => [status, { text: Object.fromEntries(languages.map((lang) => [lang, locales[lang][key]])) }])) },
    } }),
    'game/data/phase-witness.json': json(parse('design/phase-witnesses.json')[name]),
    'game/assets/manifest.json': json({ assets }),
    ...Object.fromEntries(languages.map((lang) => ['game/i18n/' + lang + '.json', json(locales[lang])])),
    'agents/informed.mjs': read('agents/informed.mjs'), 'agents/policy.mjs': read('agents/policy.mjs'),
    'theme.json': json(builtTheme),
    'ga.json': json(manifest), 'requirements.json': read('requirements.json'),
    'build-rules.mjs': read('build-rules.mjs'),
    'env-card.md': read('env-card.md').toString().replace('# XXX', '# ' + manifest.title),
  });
}

function writeFiles(dest, files) {
  for (const [file, value] of Object.entries(files)) {
    const target = path.join(dest, file);
    const bytes = Buffer.from(value);
    if (existsSync(target) && readFileSync(target).equals(bytes)) continue;
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, bytes);
  }
}

function create(dest, files) {
  const target = path.resolve(dest);
  mkdirSync(path.dirname(target), { recursive: true });
  const staging = mkdtempSync(path.join(path.dirname(target), '.sports-'));
  try {
    writeFiles(staging, files);
    publishDirectory(staging, target);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
  return target;
}

if (process.argv[1] && existsSync(process.argv[1]) && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const [name, dest] = process.argv.slice(2);
  if (['--sync-default', '--check'].includes(name)) {
    runTemplateBuildCommand('sports', name);
  } else if (name && dest) {
    console.log(create(dest, sportsFiles(name)));
  } else {
    console.error('Usage: node harness/kits/genre-templates/sports/materialize.mjs <theme> <new-directory> | --sync-default | --check');
    process.exitCode = 2;
  }
}
