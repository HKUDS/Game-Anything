import { runTemplateBuildCommand } from '../registry.mjs';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileRules } from './build-rules.mjs';
import { contract, levels, makeManifest } from './tools/package-data.mjs';
import { publishDirectory } from '../_shared/publish-dir.mjs';
import { stagePackAudio } from '../../style-packs/_shared/audio/stage.mjs';
import { storyShell } from './tools/story-shell.mjs';
import { storyWitness } from './tools/story-witness.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const repo = path.resolve(root, '../../../..');
const read = (dir, name) => readFileSync(path.join(dir, name), 'utf8');
const local = (name) => read(root, name);
const shared = (name) => read(path.resolve(root, '../_shared'), name);
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const langs = ['en', 'zh-CN'];
const looks = JSON.parse(local('template.json')).looks;

function lookFiles(pack) {
  const adapter = looks.includes(pack.id) ? pack.id : 'ink-and-paper';
  const sources = ['_shared/draw.mjs', '_shared/recipes.mjs', '_shared/look/index.mjs',
    '_shared/look/geometry.mjs', '_shared/look/content.mjs', '_shared/look/presentation.mjs',
    '_shared/look/overlay.css', adapter + '/look.mjs', adapter + '/look/story-rpg.mjs', adapter + '/look.css'];
  return {
    ...Object.fromEntries(sources.map((file) => ['game/look-packs/' + file, read(repo, 'modes/guided/style-packs/' + file)])),
    'game/art-look.js': `import { createLook } from './look-packs/_shared/look/index.mjs';
import { createContentBindings } from './look-packs/_shared/look/content.mjs';
import { createPresentation } from './look-packs/_shared/look/presentation.mjs';
import topic from './data/content.json' with { type: 'json' };
import { pack as base } from './look-packs/${adapter}/look.mjs';
import { painters } from './look-packs/${adapter}/look/story-rpg.mjs';
import { criticalRoles, withStoryRoles } from './look-roles.mjs';

const pack = withStoryRoles(base, painters);
export const content = createContentBindings(topic, { required: criticalRoles });
export const presentation = createPresentation(content, { motion: ${JSON.stringify(pack.motion)} }, pack.presentation);
export const newLook = () => createLook(pack, { content });
export const look = newLook();
`,
  };
}

function topicContent(theme) {
  const item = (symbol, noun, cue) => ({
    noun: Object.fromEntries(langs.map((lang) => [lang, noun(theme.locales[lang])])),
    visual: { symbol },
    ...(cue && { cues: { contact: { text: Object.fromEntries(langs.map((lang) => [lang, theme.locales[lang].confirm])) } } }),
  });
  return { roles: {
    petition: item(theme.art.scene, (l) => l.props[0], true),
    lectern: item('lectern', (l) => l.props[2]),
    delegate: item('delegate', (l) => l.people[0]),
    door: item('door', (l) => l.props[1]),
  } };
}

function validate(config, theme) {
  const asInteger = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
  const three = (value) => Array.isArray(value) && value.length === 3;
  const ballot = (b) => ['cast', 'present'].includes(b.basis) &&
    asInteger(b.numerator, 1, 10) && asInteger(b.denominator, b.numerator + 1, 10) && typeof b.strict === 'boolean';
  if (config.family !== 'story-rpg' || config.version !== 1 || config.rounds !== 3 ||
      !asInteger(config.beats, 6, 10) || !asInteger(config.reserve, 4, 8) || !asInteger(config.browserTier, 0, 2) ||
      !three(config.chapters) || !config.chapters.every(({ yes, no }) => asInteger(yes, 0, 20) && asInteger(no, 0, 20)) ||
      !three(config.tiers) || !config.tiers.every(({ opposition, wrongVotesNo, backing = 0 }) =>
        asInteger(opposition, -10, 10) && asInteger(backing, 0, 10) && typeof wrongVotesNo === 'boolean') ||
      !three(config.ballots) || !config.ballots.every(ballot)) {
    throw new Error('Story RPG needs three complete chapters, ballots and difficulty tiers');
  }
  if (!slug.test(theme.id) || !slug.test(theme.world) || !slug.test(theme.pack) ||
    !['ward', 'archive', 'dome'].includes(theme.art?.scene)) throw new Error('Theme needs an ID, world, style pack and scene');
  const validText = (text) => typeof text === 'string' && !!text.trim();
  const list = (items, count) => Array.isArray(items) && items.length === count && items.every(validText);
  const grids = (rows) => three(rows) && rows.every((row) => list(row, 3));
  for (const lang of langs) {
    const l = theme.locales?.[lang];
    if (!l || !['title', 'goal', 'first', 'confirm', 'next'].every((key) => validText(l[key])) ||
        !['chapter', 'people', 'concerns', 'props', 'names'].every((key) => list(l[key], 3)) ||
        !list(l.choices, 6) || !list(l.went, 13) || !list(l.result, 5) || !grids(l.roles) || !grids(l.lines)) {
      throw new Error('Missing or incomplete story localization: ' + lang);
    }
  }
}

function styleFiles(id) {
  const pack = JSON.parse(read(repo, 'modes/guided/style-packs/' + id + '/pack.json'));
  const { palette, type, spacing, radii, border, shadow } = pack.tokens;
  const map = (names, values) => Object.fromEntries(names.split(' ').map((name, i) => [name, values[i]]));
  const properties = {
    pack: pack.id, ...palette,
    font: type.serif ? 'Georgia, "Songti SC", serif' : 'system-ui, "PingFang SC", sans-serif',
    weight: type.weight, border: border + 'px',
    ...map('type-small type-body type-label type-title type-display', type.scale.map((n) => n + 'px')),
    'type-readable': 'max(var(--ga-type-body), 18px)',
    'radius-action': radii[0] + 'px', 'radius-edge': radii[1] + 'px', shadow,
    fast: pack.motion.fastMs + 'ms', idle: '1800ms', ease: pack.motion.ease,
    ...map('space-xs space-sm space-md space-lg space-xl', spacing.map((n) => n + 'px')),
  };
  const tokens = ':root {\n' + Object.entries(properties).map(([k, v]) => '  --ga-' + k + ': ' + v + ';').join('\n') + '\n}\n';
  return { pack, css: tokens + read(repo, 'modes/guided/style-packs/_shared/kit.css') + '\n' + read(repo, 'modes/guided/style-packs/' + id + '/theme.css') };
}

const tutorial = { version: 1, goal: 'goal', steps: [
  { action: 'read', prompt: 'first', confirm: 'confirm' },
  { action: 'witness', prompt: 'next', confirm: 'promiseMade' },
] };

export function packageFiles(name = 'default', options = {}) {
  if (!slug.test(name)) throw new Error('Theme must be a lowercase slug');
  const theme = JSON.parse(local(name === 'default' ? 'theme.json' : `themes/${name}/theme.json`));
  const config = JSON.parse(local(`rules/${name}.json`));
  if (options.id !== undefined) theme.id = options.id;
  if (options.title !== undefined) theme.locales.en.title = options.title;
  if (options.titleZh !== undefined) theme.locales['zh-CN'].title = options.titleZh;
  if (options.pack !== undefined && !looks.includes(options.pack)) {
    throw new Error('Choose a Story RPG look pack: ' + looks.join(', '));
  }
  if (options.pack !== undefined) theme.pack = options.pack;
  else if (options.style !== undefined) theme.pack = options.style;
  validate(config, theme);
  const common = local('rules/environment.js');
  const domain = local('rules/domain.js');
  const kernel = shared('ga-kernel.js');
  const rules = compileRules(config, common, domain);
  const { pack, css } = styleFiles(theme.pack);
  if (!['2d', '2.5d'].includes(pack.dimension)) throw new Error('Story RPG requires a Canvas style pack');
  const manifest = makeManifest(theme, config, pack);
  if (theme.locales.en.title === 'XXX' || theme.locales['zh-CN'].title === 'XXX') {
    manifest.material = { version: 1, kind: 'template' };
  }
  // A run is lost by an event, the final vote failing or falling below quorum, named on the result
  // screen by data-ga-cause; no meter crosses a threshold. Every move ends its own turn and none has
  // a per-turn use limit.
  manifest.ux = { ...manifest.ux, loss: 'event', turnLimits: false };
  const { knowledge, requirements } = contract(theme);
  const copy = JSON.parse(shared('copy.json'));
  const storyCopy = JSON.parse(local('game/story-copy.json'));
  const notices = ['pledgedWitness', 'pledgedEscort', 'pledgedNone', 'answered', 'unanswered', 'bell',
    'witnessArrives', 'witnessReturn', 'escortReturn', 'recalled', 'escorted', 'votePassed', 'voteFailed'];
  const files = {
    'ga.json': json(manifest), 'requirements.json': json(requirements), 'env-card.md': local('env-card.md'),
    'theme.json': json(theme), 'build-rules.mjs': local('build-rules.mjs'),
    'design/knowledge.json': json(knowledge), 'design/levels.json': json(levels(config)),
    'game/index.html': shared('index.html')
      .replace('<html lang="zh-CN">', '<html lang="zh-CN" data-pack="' + pack.id + '">')
      .replace('<h1 data-ga-copy="title"></h1>', '<h1 data-ga-copy="title"></h1>\n      <span class="story-subtitle" data-ga-copy="subtitle"></span>')
      .replace('  <link rel="stylesheet" href="scene.css">', `  <link rel="stylesheet" href="look-packs/_shared/look/overlay.css">
${looks.includes(pack.id) ? `  <link rel="stylesheet" href="look-packs/${pack.id}/look.css">\n` : ''}  <link rel="stylesheet" href="scene.css">`)
      .replace('<section id="end"', '<canvas id="result-mark" aria-hidden="true"></canvas>\n    <section id="end"')
      .replace(/(<section id="end"[^>]*>\s*)<div class="seal" aria-hidden="true"><\/div>/, '$1')
      .replace(/<p class="history-label" data-ga-history-label><\/p>\s*(<ol id="run-history" data-ga-history><\/ol>)/,
        '<details id="story-history"><summary class="history-label" data-ga-history-label></summary>$1</details>')
      .replace('      <button type="button" class="ga-button" data-primary data-ga-ui="restart" id="restart">',
        '      <div class="result-actions"><button type="button" class="ga-button" data-primary data-ga-ui="restart" id="restart">')
      .replace('id="end-reset" hidden></button>', 'id="end-reset" hidden></button></div>'),
    'game/graybox.css': css, 'game/presentation.js': 'export default ' + json({ tutorial, cues: null }),
    'game/art-settings.js': 'export default ' + json({ slots: theme.art, pack: pack.id }),
    'game/rules.js': rules,
    'game/structure-witness.json': json(storyWitness(name, kernel, rules)),
    'game/data/rules.json': json(config), 'game/data/environment.source.txt': common, 'game/data/domain.source.txt': domain,
    'game/data/content.json': json(topicContent(theme)),
    'game/assets/manifest.json': json({ assets: [] }),
    'game/tutorial.mjs': read(repo, 'modes/guided/skills/ga-ux-flow/kit/tutorial.mjs').replace(
      '      if (!prompt.hidden) promptRect = place(prompt, activeRect, [activeRect, ...header], width, height);',
      `      const prop = targetId(active) === 'read' && window.__GA_ART_STAGE__?.()?.petition;
      const protectedArt = prop ? [{ left: prop.x, right: prop.x + prop.width, top: prop.y, bottom: prop.y + prop.height }] : [];
      if (!prompt.hidden) promptRect = place(prompt, activeRect, [activeRect, ...header, ...protectedArt], width, height);`),
    'game/shell.js': storyShell(shared('shell.js')),
    ...lookFiles(pack),
    ...Object.fromEntries(['ga-kernel.js', 'shell.css', 'tutorial.css', 'cast.js', 'draw.js']
      .map((file) => ['game/' + file, shared(file)])),
    ...Object.fromEntries(['game/scene.js', 'game/scene.css', 'game/chamber.js', 'game/look-roles.mjs', 'game/story-audio.mjs', 'game/story-witness.mjs',
      'agents/informed.mjs', 'agents/policy.mjs',
      'design/charters.md', 'design/art.md', 'design/narrative.md', 'design/references.md', 'game/PROVENANCE.md']
      .map((file) => [file, local(file)])),
  };
  for (const lang of langs) {
    const l = theme.locales[lang];
    const feedback = Object.fromEntries(notices.map((key, i) => [key, l.went[i]]));
    const results = Object.fromEntries(['win', 'loss', 'storyWin', 'noQuorum', 'storyLoss'].map((key, i) => [key, l.result[i]]));
    files['game/i18n/' + lang + '.json'] = json({ ...copy[lang], ...storyCopy[lang], ...l, ...feedback, ...results, subtitle: l.subtitle });
  }
  return stagePackAudio(pack, files);
}

function writeFiles(dir, files) {
  for (const [name, value] of Object.entries(files)) {
    const target = path.join(dir, name);
    mkdirSync(path.dirname(target), { recursive: true });
    const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value);
    if (!existsSync(target) || !readFileSync(target).equals(bytes)) writeFileSync(target, bytes);
  }
}

export function materializeStoryRpg(target, options = {}) {
  const files = packageFiles(options.theme ?? 'default', options);
  target = path.resolve(target);
  if (existsSync(target)) throw new Error(target + ' already exists');
  mkdirSync(path.dirname(target), { recursive: true });
  const staging = mkdtempSync(path.join(path.dirname(target), '.ga-story-'));
  try {
    writeFiles(staging, files);
    publishDirectory(staging, target);
  } finally { rmSync(staging, { recursive: true, force: true }); }
  return target;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [theme, dest] = process.argv.slice(2);
  if (['--sync-default', '--check'].includes(theme)) {
    runTemplateBuildCommand('story-rpg', theme);
  } else if (dest) console.log(materializeStoryRpg(dest, { theme }));
  else {
    console.error('Usage: node materialize.mjs <theme> <new-directory> | --sync-default | --check');
    process.exitCode = 2;
  }
}
