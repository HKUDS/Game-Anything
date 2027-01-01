import { runTemplateBuildCommand } from '../registry.mjs';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileFill, compileRules, publicRuleDescription } from './build-rules.mjs';
import { publishDirectory } from '../_shared/publish-dir.mjs';
import { stagePackAudio } from '../../style-packs/_shared/audio/stage.mjs';
import { campaignWitness, presentationRoutes } from './witness.mjs';
import { cardRole } from './game/look-roles.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const repo = path.resolve(root, '../../../..');
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const langs = ['en', 'zh-CN'];
const read = (file) => readFileSync(path.join(root, file), 'utf8');
const fromRepo = (file) => readFileSync(path.join(repo, file), 'utf8');
const art = (file) => fromRepo('modes/guided/style-packs/' + file);
const lookPacks = JSON.parse(read('template.json')).looks;
const json = (data) => JSON.stringify(data, null, 2) + '\n';
const types = (keys, type) => Object.fromEntries(keys.split(' ').map((key) => [key, { type }]));
const array = (items) => ({ type: 'array', items });
const knowledgeGoal = 'Lay and sequence cards to bring your reading closer to the target than the rival.';

function themeStyles(packId) {
  if (!slug.test(packId)) throw new Error('Style must be a 2D pack slug');
  const pack = JSON.parse(fromRepo(`modes/guided/style-packs/${packId}/pack.json`));
  if (!['2d', '2.5d'].includes(pack.dimension) || !pack.engines.includes('plain')) {
    throw new Error('Card Duel needs a style pack compatible with the plain engine');
  }
  const { palette, type, spacing, radii, border, shadow } = pack.tokens;
  const props = {
    ...Object.fromEntries(Object.entries(palette).map(([role, color]) => ['ga-' + role, color])),
    ...Object.fromEntries(spacing.map((px, i) => ['ga-space-' + ['xs', 'sm', 'md', 'lg', 'xl'][i], px + 'px'])),
    ...Object.fromEntries(type.scale.map((px, i) => ['ga-type-' + ['small', 'body', 'label', 'title', 'display'][i], px + 'px'])),
    'ga-pack': packId,
    'ga-font': type.serif ? 'Georgia, "Songti SC", serif' :
      packId === 'bold-comic' ? '"Arial Narrow", "PingFang SC", system-ui, sans-serif' : 'system-ui, "PingFang SC", sans-serif',
    'ga-weight': type.weight, 'ga-border': border + 'px', 'ga-shadow': shadow,
    'ga-type-readable': 'max(var(--ga-type-body), 18px)', 'ga-radius-action': radii[0] + 'px',
    'ga-radius-edge': radii[1] + 'px', 'ga-idle': pack.motion.idleMs + 'ms',
    'ga-fast': pack.motion.fastMs + 'ms', 'ga-ease': pack.motion.ease,
  };
  const tokens = Object.entries(props).map(([key, value]) => `  --${key}: ${value};`).join('\n');
  return {
    pack, css: ':root {\n' + tokens + '\n}\n' + fromRepo('modes/guided/style-packs/_shared/kit.css') + '\n' +
      fromRepo(`modes/guided/style-packs/${packId}/theme.css`),
  };
}

function manifestFor(theme, locales, knowledge, levels, config, pack, options) {
  return {
    id: options.id ?? theme.id, title: locales.en.title, version: '0.2.0',
    ...(langs.every((lang) => locales[lang].title === 'XXX') && { material: { version: 1, kind: 'template' } }),
    engine: 'plain', genre: 'Card Duel', template: 'card-duel', domain: knowledge.topic, knowledgeGoal,
    entry: 'game/index.html', minutes: levels.sessionMinutes, platforms: ['desktop', 'phone'],
    viewport: { width: 1280, height: 800 },
    look: { style: pack.style, dimension: pack.dimension, stylisation: pack.name.en,
      camera: 'Face-on across a card table', palette: Object.values(pack.tokens.palette), conceit: 'Two places at one table' },
    art: { line: 'code', staging: { cases: [{ id: 'first-placement', actor: 'bench-meter', seed: 1, prefix: [], action: 'card-0' }] } },
    templateStyle: { pack: pack.id, version: pack.version, status: 'preview' },
    onboarding: { firstAction: 'card-0' },
    firstlook: Object.fromEntries(Object.entries(locales).map(([lang, local]) => [lang, {
      about: local.rules.split(/(?<=[.。])\s*/u).filter(Boolean), goal: [local.goal], firstAction: [local.first], confirmed: [local.confirm], nextAction: [local.next],
    }])),
    anim: { cases: ['card-0', 'card-1', 'card-2'].map((action) => ({ id: action, seed: 1, prefix: [], action })) },
    life: { cast: 'ensemble', dialogue: 'none', depth: 'flat' },
    i18n: { default: 'zh-CN', locales: ['zh-CN', 'en'], dir: 'game/i18n',
      switchKeys: ['language'], viewports: { phone: { width: 390, height: 844, dpr: 3 } } },
    baselines: { informed: 'agents/informed.mjs' },
    env: {
      version: 2,
      observationSpace: { type: 'object', properties: {
        ...types('heat inLevel quota work tried', 'integer'),
        level: { type: 'integer', minimum: 1, maximum: config.beats.length },
        ...types('target reading', 'number'), ...types('rest preview match', 'boolean'),
        bands: array({ type: 'number' }), scores: array({ type: 'integer' }), errors: array({ type: 'number' }),
        groups: array(array({ type: 'number' })), reveal: { type: 'string' },
        hand: array({ type: 'object', properties: { ...types('rule scope', 'string'), ...types('socket cost copies', 'integer'),
          inputs: array(array({ type: 'number' })) } }),
      } },
      actionSpace: Object.fromEntries(['card-0', 'card-1', 'card-2', 'card-3', 'undo', 'lock', 'continue'].map((id) => [id, {}])),
      seats: { mode: 'turn', ids: ['player', 'rival'] },
      tasks: { difficulties: [0, 1, 2], defaultDifficulty: config.browserTier, scenarios: ['trials'],
        splits: { train: { from: 100000, to: 199999 }, heldout: { from: 400000, to: 499999 }, showcase: { from: 700000, to: 709999 },
          'family-add': { from: 810000, to: 819999 }, 'family-lower': { from: 820000, to: 829999 },
          'family-repeat': { from: 830000, to: 839999 }, 'family-shunt': { from: 840000, to: 849999 } } },
      benchmark: { familyFolds: { train: ['family-add'], validation: ['family-shunt'], heldout: ['family-lower', 'family-repeat'],
        mechanics: [['mixedPlan']] }, hiddenState: [{ path: ['course'], traceActions: ['card-0'] }] },
      capabilities: [{ id: 'scoped-card-sequencing', description: knowledgeGoal,
        eval: { split: 'heldout', scenario: 'trials', metrics: ['duel wins', 'precision points'] },
        leakCheck: 'Reorder hidden cards and change later deals while preserving the observed seat.', source: knowledge.source.id,
      }],
    },
  };
}

function designFiles(knowledge, levels, config) {
  const opening = knowledge.slots.K1.parameters.inputs.reduce((sum, value) => sum + value, 0);
  const requirements = {
    version: 1, frozen: true, ruleSources: [knowledge.source],
    requirements: [
      { id: 'R1', source: 'domain', text: 'Place the opening contribution and hit the initial target.',
        check: { kind: 'state', seed: 1, script: ['card-0'], expect: 's.benches[0].reading === ' + opening + ' && s.benches[0].work === 0' } },
      { id: 'R2', source: 'domain', text: 'Lock a different opening contribution and miss the target.',
        check: { kind: 'state', seed: 1, script: ['card-1', 'lock'], expect: 's.record[0].errors[0] > 0' } },
      { id: 'R3', source: 'template', text: 'The opening points to the playable card in both languages.', check: { kind: 'visual' } },
      { id: 'R4', source: 'template', text: 'Complete the campaign and retry with the on-screen controls.', check: { kind: 'play' } },
    ],
  };
  return {
    'requirements.json': json(requirements), 'design/levels.json': json(levels),
    'design/references.md': '# Visual direction\n\nTwo seats share one table. Card marks show their operation. One scoreplate connects the target to the lock reward.\n',
    'env-card.md': `# XXX environment

Match the called value while leaving the rival behind. The browser campaign runs ten levels and ${config.rounds} heats.

- Commit a card by hand slot, lock the reading, undo at the practice table, and continue after a shared reveal. An agent sees its own cards and both public scores, with future deals and the rival hand private.
- Precision awards zero to three points. The terminal bonus is +1 for a win and −1 for a loss. Scored heats accumulate absolute error for ties. The player also needs the precision seals on the marked qualifiers.
- Seeded matches use two opening heats at entry and four heats on both higher tiers. Both seats must qualify on points; at the highest tier they also need a precision seal on an equal-input transfer heat. Ties on points go to the lower total error. Identical results or a match with no qualifiers draw. The entry tier uses smaller hands and requires a placement before locking. Campaign practice gives the player ${config.practiceUndos} undos per heat.
- The informed policy searches affordable lines using the same reducers as play. For frozen transfer use the source policy and source rules unchanged. In the separate rule-conditioned route, pass the target package's [public rule description](game/data/rule-description.json) to conditionPolicy in game/policy.mjs before starting an episode.
- Splits use seed ranges 100000–199999 (train), 400000–499999 (held out), and 700000–709999 (showcase).
- Named families share an opening and change the later repeated-reading deal. Train on family-add, validate on family-shunt, and hold out family-lower and family-repeat. The later deal changes the follow-up card, its socket, or the number of placements needed to match the call.
`,
  };
}

function topicContent(knowledge, locales) {
  const pooling = knowledge.source.id === 'weighted-means';
  const roles = Object.fromEntries(Object.keys(knowledge.slots).map((id) => [cardRole(id), {
    noun: Object.fromEntries(langs.map((lang) => [lang, locales[lang][id]])),
    visual: { symbol: (pooling ? 'estimate-' : 'circuit-') + id.toLowerCase() },
  }]));
  roles['duel-terminal'] = {
    noun: Object.fromEntries(langs.map((lang) => [lang, locales[lang].scopeLabel])),
    visual: { symbol: pooling ? 'estimate-group' : 'circuit-terminal' },
    cues: {
      transfer: { text: { en: 'Reading changed', 'zh-CN': '读数变化' },
        ...(locales.en.unit && locales['zh-CN'].unit && { unit: { en: locales.en.unit, 'zh-CN': locales['zh-CN'].unit } }) },
      verdict: { text: { en: 'Final reading locked', 'zh-CN': '最终读数已锁定' } },
    },
  };
  return { roles };
}

export function cardDuelFiles(name = 'default', options = {}) {
  if (!slug.test(name) || (options.id !== undefined && !slug.test(options.id))) throw new Error('Theme and game ID must be lowercase slugs');
  const theme = JSON.parse(read(name === 'default' ? 'theme.json' : `themes/${name}/theme.json`));
  const levels = JSON.parse(read('design/levels.json'));
  const structureBytes = fromRepo('integrations/skills/ga-game-design/structures/card-duel.json');
  const structure = JSON.parse(structureBytes);
  levels.structure = { id: structure.template, version: structure.version,
    sha256: createHash('sha256').update(structureBytes).digest('hex') };
  const typed = options.content?.structure?.id === 'card-duel' ? options.content : undefined;
  const models = JSON.parse(read('design/operators.json'));
  let authored = options.content?.knowledge ?? options.knowledge ?? JSON.parse(read('design/knowledge.json'));
  if (typed) {
    if (!Object.hasOwn(models, typed.model)) throw new Error('Choose Card Duel content model resistance or variance');
    const model = models[typed.model];
    const basis = JSON.parse(read(typed.model === 'variance' ? 'design/pooling.json' : 'design/knowledge.json'));
    const slots = Object.fromEntries(Object.entries(model.operators).map(([operator, { slot }]) => {
      const { unit, parameters } = typed.slots[slot];
      return [slot, { operator, unit, parameters }];
    }));
    authored = { ...basis, topic: typed.domain, slots };
  }
  const { config, knowledge, documentation } = compileFill(authored, levels, models);
  if (options.pack !== undefined && !lookPacks.includes(options.pack)) {
    throw new Error(`Choose a Card Duel look pack: ${lookPacks.join(', ')}`);
  }
  const { pack, css } = themeStyles(options.pack ?? (options.style || theme.pack));
  const specialized = lookPacks.includes(pack.id);
  theme.pack = pack.id;
  theme.id = options.id ?? theme.id;
  const common = JSON.parse(read('locales.json'));
  const locales = Object.fromEntries(langs.map((lang) => {
    const title = (lang === 'en' ? options.title : options.titleZh) ?? 'XXX';
    if (typeof title !== 'string' || !title.trim()) throw new Error('Title must be nonempty');
    const nouns = typed && Object.fromEntries(Object.keys(knowledge.slots).map((id) => [id, typed.roles[cardRole(id)].noun[lang]]));
    return [lang, { ...common[lang], ...knowledge.copy[lang], ...nouns,
      ...(typed && { scopeLabel: typed.roles['duel-terminal'].noun[lang] }), title, subtitle: 'XXX' }];
  }));
  const manifest = manifestFor(theme, locales, knowledge, levels, config, pack, options);
  const calibration = read('rules/calibration.mjs');
  const domain = read('rules/domain.js');
  const shared = (file) => fromRepo('modes/guided/templates/_shared/' + file);
  const rules = compileRules(config, calibration, domain);
  const witness = campaignWitness(manifest, knowledge, levels, shared('ga-kernel.js'), rules);
  const [{ seed, actions, cases }] = witness.routes;
  const practiceUndo = actions.indexOf('undo');
  const finalDeal = cases.find(({ phase, id }) => phase === config.climax && id === 'K4');
  const settledTable = { selector: '#hall-canvas', region: [.29, .60, .42, .30] };
  manifest.anim.cases.push(
    { id: 'practice-placement', seed, synchronousPrefix: true, prefix: actions.slice(0, practiceUndo - 1), action: actions[practiceUndo - 1],
      target: { selector: '#own-groups' }, nextAction: 'undo' },
    { id: 'winning-table', seed, synchronousPrefix: true, prefix: actions.slice(0, -1), action: 'continue', terminal: 'won', target: settledTable },
    { id: 'losing-table', seed, synchronousPrefix: true, prefix: [...actions.slice(0, finalDeal.at), ...finalDeal.control], action: 'continue',
      terminal: 'lost', target: settledTable },
  );
  presentationRoutes(manifest, shared('ga-kernel.js'), rules);
  const shell = read('game/shell.js');
  return stagePackAudio(pack, {
    'ga.json': json(manifest),
    'theme.json': json(theme),
    ...designFiles(knowledge, levels, config),
    ...documentation,
    'game/data/knowledge-input.json': json(authored),
    'game/data/rule-description.json': json(publicRuleDescription(config)),
    'game/data/operators.json': json({ [authored.model]: models[authored.model] }),
    ...Object.fromEntries(['design/design.md', 'design/art.md', 'design/trials-v1.md',
      'build-rules.mjs', 'agents/informed.mjs', 'game/scene.js', 'game/scene.css',
      'game/look-roles.mjs', 'game/assets/manifest.json'].map((file) => [file, read(file)])),
    'game/shell.js': typed ? shell.replace("query.get('lang') === 'en'", "(query.get('lang') ?? root.lang) === 'en'") : shell,
    'game/duel.mjs': read('game/duel.mjs').replace('../../../../../harness/agent-api/js/env-runtime.mjs', './env-runtime.mjs'),
    'game/policy.mjs': read('game/policy.mjs').replace('../rules/calibration.mjs', './calibration.mjs'),
    'game/structure-witness.json': json(witness),
    'game/data/content.json': json(typed ? { roles: typed.roles } : topicContent(knowledge, locales)),
    'game/index.html': read('game/index.html').replace('<html lang="zh-CN"',
      `<html lang="${typed?.locale ?? 'zh-CN'}" data-pack="${pack.id}"`).replace('  <link rel="stylesheet" href="scene.css">',
      (specialized ? `  <link rel="stylesheet" href="look-packs/${pack.id}/look.css">\n` : '') +
      '  <link rel="stylesheet" href="scene.css">'),
    'game/art-look.js': `import { createLook, role${specialized ? '' : ', methods'} } from './look-packs/_shared/look/index.mjs';\n` +
      "import topic from './data/content.json' with { type: 'json' };\n" +
      "import { createContentBindings } from './look-packs/_shared/look/content.mjs';\n" +
      "import { createPresentation } from './look-packs/_shared/look/presentation.mjs';\n" +
      `import { withCardDuelRoles } from './look-roles.mjs';\n` +
      (specialized ? `import { pack as base } from './look-packs/${pack.id}/look.mjs';\n` +
        `import { painters } from './look-packs/${pack.id}/look/card-duel.mjs';\n` :
        `import { legacyPainters } from './default-look.mjs';\n` +
        'const base = Object.fromEntries(methods.map((method) => [method, { fallback: () => {}, roles: {} }]));\n' +
        `const painters = legacyPainters(${JSON.stringify(pack.tokens.palette)});\n`) +
      'const pack = withCardDuelRoles(base, painters, role);\n' +
      (specialized ? '' : 'pack.effect.roles.presentation = role(painters.presentation);\n') +
      "export const content = createContentBindings(topic, { required: ['duel-card', 'duel-card-k2', 'duel-card-k3', 'duel-card-k4', 'duel-terminal'] });\n" +
      `export const presentation = createPresentation(content, { motion: ${JSON.stringify(pack.motion)} }, pack.presentation);\n` +
      'export const newLook = () => createLook(pack, { content });\n',
    ...Object.fromEntries(['_shared/draw.mjs', '_shared/recipes.mjs', '_shared/look/index.mjs', '_shared/look/geometry.mjs',
      '_shared/look/content.mjs', '_shared/look/presentation.mjs',
      ...(specialized ? ['look.mjs', 'look.css', 'look/card-duel.mjs'].map((file) => pack.id + '/' + file) : [])]
      .map((file) => ['game/look-packs/' + file, art(file)])),
    ...(!specialized && { 'game/default-look.mjs': read('game/default-look.mjs') }),
    ...Object.fromEntries(['ga-kernel.js', 'shell.css'].map((file) => ['game/' + file, shared(file)])),
    'game/env-runtime.mjs': fromRepo('harness/agent-api/js/env-runtime.mjs'),
    'game/rules.js': rules,
    'game/calibration.mjs': calibration, 'game/data/domain.source.txt': domain, 'game/data/rules.json': json(config),
    'game/graybox.css': css,
    'game/presentation.js': 'export default ' + json({ manifest, instrument: 'cards' }).trimEnd() + ';\n',
    ...Object.fromEntries(langs.map((lang) => [`game/i18n/${lang}.json`, json(locales[lang])])),
  }, { materials: ['card-seat', 'card-miss', 'card-score'] });
}

function writeFiles(dest, files) {
  for (const [file, content] of Object.entries(files)) {
    const target = path.join(dest, file);
    if (existsSync(target) && readFileSync(target, 'utf8') === content) continue;
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

if (process.argv[1] && existsSync(process.argv[1]) && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const [name, dest] = process.argv.slice(2);
  if (['--sync-default', '--check'].includes(name)) {
    runTemplateBuildCommand('card-duel', name);
  } else if (name && dest) {
    const target = path.resolve(dest);
    if (existsSync(target)) throw new Error(`${target} already exists`);
    const flag = process.argv.indexOf('--knowledge');
    const knowledge = flag < 0 ? undefined : JSON.parse(readFileSync(process.argv[flag + 1], 'utf8'));
    const files = cardDuelFiles(name, { knowledge });
    mkdirSync(path.dirname(target), { recursive: true });
    const staging = mkdtempSync(path.join(path.dirname(target), '.ga-duel-'));
    try {
      writeFiles(staging, files);
      publishDirectory(staging, target);
    } finally { rmSync(staging, { recursive: true, force: true }); }
    console.log(target);
  } else {
    console.error('Usage: node materialize.mjs <theme> <new-directory> [--knowledge <file>] | --sync-default | --check');
    process.exitCode = 2;
  }
}
