import { runTemplateBuildCommand } from '../registry.mjs';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';
import { compileRules } from './build-rules.mjs';
import { arrangements, width, height, vectors, column, row, parseBoard } from './rules/geometry.mjs';
import { publishDirectory } from '../_shared/publish-dir.mjs';
import { stagePackAudio } from '../../style-packs/_shared/audio/stage.mjs';
import template from './template.json' with { type: 'json' };

const here = fileURLToPath(new URL('.', import.meta.url));
const read = (name) => readFileSync(path.join(here, name), 'utf8');
const shared = (name) => read('../_shared/' + name);
const packFile = (name) => read('../../style-packs/' + name);
const parse = (name) => JSON.parse(read(name));
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const languages = ['zh-CN', 'en'];
const integer = { type: 'integer' };
const array = (items, length) => ({ type: 'array', items, ...(length ? { minItems: length, maxItems: length } : {}) });
const object = (properties) => ({ type: 'object', properties });
const ints = (keys) => Object.fromEntries(keys.split(' ').map((key) => [key, integer]));
const actions = [...Object.keys(vectors), 'record', 'wait'];
const openingMoves = ['east', 'south', 'record'];
const phases = ['opening', 'crossing', 'last-light'];
const goal = 'Position two rovers to record a survey marker with clear, separated optical bearings.';
const camera = 'Orthographic top-down survey board with raised terrain and projected sightlines.';
const ruleSources = [
  { id: 'direct-sight', publisher: 'Esri', url: 'https://doc.esri.com/en/arcgis-pro/latest/tool-reference/3d-analyst/how-line-of-sight-works.html',
    version: 'ArcGIS Pro 3D Analyst, retrieved 2026-12-03', scope: 'public',
    summary: 'A direct line between observer and target can be obstructed by terrain or 3D features.' },
  { id: 'survey-triangulation', publisher: 'NOAA National Geodetic Survey',
    url: 'https://geodesy.noaa.gov/PUBS_LIB/basgeo.pdf#page=30', version: 'Geodesy for the Layman (1984)', scope: 'public',
    summary: 'Survey triangulation uses a measured baseline and angles to determine horizontal positions.' },
  { id: 'site-rules', publisher: 'Game-Anything', file: 'design/survey-rules.md', version: '0.1.0', scope: 'public',
    summary: 'Defines discrete movement, optical obstruction, the moving screen, minimum bearing separation and round settlement.' },
];
const skillIds = ['K1', 'K2'];
const knowledge = { version: 1, rules: [
  { id: 'K1', kind: 'skill', sourceId: 'direct-sight', section: 'Visibility between observer and target; first obstruction',
    statement: 'A straight sightline must clear every solid obstacle at exposure, including the screen’s announced destination.',
    misconception: 'Stand where terrain or the moving screen cuts the rover’s sightline, or take a fix through the obstruction.',
    verification: 'In the default, seed 1 with south, wait, record succeeds at low-wall height 2 and is obstructed at height 3. North, wait, record is intercepted by the screen.',
    boundary: 'simplified', boundaryNote: 'Cells contain closed, flat-topped prisms. Terrain curvature, optical refraction, and instrument field of view are outside the model.', dependsOn: [] },
  { id: 'K2', kind: 'skill', sourceId: 'survey-triangulation', section: 'Surveying, figure 24 and p. 26',
    statement: 'A fix needs two bearings with enough angular separation to define a usable triangle.',
    misconception: 'Take two clear readings from nearly parallel or antiparallel bearings and treat them as a usable fix.',
    verification: 'In the default, seed 1 with south, west, record is rejected at 11 degrees and succeeds at 9 degrees. A collinear pair is rejected on clear terrain.',
    boundary: 'simplified', boundaryNote: 'The threshold is a game parameter. The known baseline is modeled by grid positions. The game does not estimate a coordinate, angular error, or field accuracy.', dependsOn: ['K1'] },
  { id: 'K3', kind: 'fact', sourceId: 'site-rules', section: 'Site turn and settlement',
    statement: 'A and B have one step each. The moving screen advances when the survey team tries a fix.',
    boundary: 'fictionalised', boundaryNote: 'Movement limits and site deadlines are authored rules for the turn-based game.', dependsOn: [] },
] };

function validateTheme(theme, config, pack) {
  if (typeof theme.id !== 'string' || !slug.test(theme.id) || typeof theme.world !== 'string' || !theme.world.trim() ||
      !['quarry', 'glasshouse', 'archive'].includes(theme.art?.site) ||
      !pack.engines.includes('plain') || !['2d', '2.5d'].includes(pack.dimension)) throw new Error('Grid tactics needs a 2D plain-engine style and a known site art slot');
  const required = ['title','site','marker','record','goal','first','confirm','next','openingDone','win','loss','surveyWon','surveyMiss'];
  if (!languages.every((lang) => required.every((key) => typeof theme.locales?.[lang]?.[key] === 'string' && theme.locales[lang][key].trim()))) {
    throw new Error('Grid tactics needs complete en and zh-CN theme copy');
  }
  const increasing = (values, min, max) => values?.length === 3 &&
    values.every((value, i) => Number.isInteger(value) && value >= min && value <= max && (!i || value > values[i - 1]));
  if (config.rounds < 7 || config.rounds > 12 || !Number.isInteger(config.rounds) ||
      ![0, 1, 2].includes(config.browserTier) || ![2, 3].includes(config.clearance) ||
      !increasing(config.targets, 1, config.rounds) || !increasing(config.minAngles, 1, 45) ||
      config.sectors?.length !== 3 || !config.sectors.every((pool) => Array.isArray(pool) && pool.length >= 2)) {
    throw new Error('Grid tactics needs three ascending goal and angle tiers, and three populated terrain bands');
  }
  for (const lines of [config.opening, ...config.sectors.flat()]) {
    if (lines?.length !== height || !lines.every((line) => line.length === width && /^[.:^#AB*?!]+$/.test(line))) {
      throw new Error('A board must use seven columns, six rows and the documented terrain glyphs');
    }
    const cells = [...lines.join('')];
    for (const glyph of 'AB*?!') {
      if (cells.filter((cell) => cell === glyph).length !== 1) throw new Error('Each board requires one ' + glyph);
    }
    const board = parseBoard(lines);
    const { start, sweep } = board;
    if (Math.abs(column(sweep[0]) - column(sweep[1])) + Math.abs(row(sweep[0]) - row(sweep[1])) !== 1) {
      throw new Error('The moving screen must advance exactly one square');
    }
    const solved = arrangements(board, start, 0, config.clearance, config.minAngles.at(-1));
    if (!solved.some(({ result }) => result === 'recorded')) throw new Error('Every board must admit a fix at the hardest angle tier');
    if (lines === config.opening &&
        !solved.some(({ a, b, result }) => a === openingMoves[0] && b === openingMoves[1] && result === 'recorded')) {
      throw new Error('The opening must support both prompted moves and a successful fix');
    }
  }
}

function styleCss(pack) {
  const { palette, spacing, radii, border, shadow, type } = pack.tokens;
  const font = type.serif ? 'Georgia, "Songti SC", serif' : pack.id === 'monochrome-dither'
    ? '"Courier New", "PingFang SC", monospace' : 'system-ui, "PingFang SC", sans-serif';
  const tokens = {
    'ga-pack': pack.id, 'ga-font': font, 'ga-weight': type.weight,
    ...Object.fromEntries(Object.entries(palette).map(([name, value]) => ['ga-' + name, value])),
    ...Object.fromEntries(type.scale.map((size, i) => ['ga-type-' + ['small', 'body', 'label', 'title', 'display'][i], size + 'px'])),
    ...Object.fromEntries(spacing.map((size, i) => ['ga-space-' + ['xs', 'sm', 'md', 'lg', 'xl'][i], size + 'px'])),
    'ga-type-readable': 'max(18px, var(--ga-type-body))', 'ga-border': border + 'px', 'ga-shadow': shadow,
    'ga-radius-action': radii[0] + 'px', 'ga-radius-edge': radii[1] + 'px',
    'ga-fast': (pack.motion?.fastMs ?? 125) + 'ms', 'ga-idle': '1800ms',
    'ga-ease': pack.motion?.ease ?? 'ease-out',
  };
  const css = Object.entries(tokens).map(([key, value]) => '  --' + key + ': ' + value + ';').join('\n');
  // The nursery's page is dark. Panels and controls use their own kit colors.
  const roomText = pack.id === 'cozy-pixel' ? '\n:root { color: var(--ga-surface); }\n' : '';
  return ':root {\n' + css + '\n}\n' + read('../../style-packs/_shared/kit.css') + '\n' +
    packFile(pack.id + '/theme.css') + roomText;
}

function animationCases(rules, kernel) {
  const context = createContext({ window: {} });
  runInContext(kernel + '\n' + rules, context);
  const G = context.window.GAKernel(context.window.GAME_RULES).api;
  const cases = new Map();
  const seed = 1;
  G.reset(seed);
  function inspect(prefix, depth) {
    const snap = G.snapshot();
    const phase = G.phase();
    for (const action of G.legalActions()) {
      const key = phase + '-' + action.id;
      if (!action.idle && !cases.has(key)) cases.set(key, { id: key, seed, prefix, action: action.id });
      if (!depth) continue;
      G.step(action);
      inspect([...prefix, action.id], depth - 1);
      G.restore(snap);
    }
  }
  const prefix = [];
  while (G.status() === 'playing') {
    const { board, team, part, clearance, minimum } = G.state();
    if (part === 0) inspect(prefix.slice(), 2);
    const next = arrangements(board, team, part, clearance, minimum)
      .filter(({ result }) => result === 'recorded').sort((a, b) => b.angle - a.angle)[0];
    const action = part === 2 ? 'record' : next[part === 0 ? 'a' : 'b'];
    if (!G.step(action)) throw new Error('Animation replay rejected ' + action);
    prefix.push(action);
  }
  return [...cases.values()];
}

function gridShell(source) {
  return source.replace("import { playCue } from './sound.js';", `import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';
const audio = createPackAudio(cues);
let audioEpisode = 0;`)
    .replace("  if (sound) playCue(kernel.S.ok ? (G.status() === 'won' ? 'won' : 'good') : 'miss', palette.wave);", `  const S = kernel.S, status = G.status(), occurrence = audioEpisode + '/survey-' + S.turn;
  const impact = status !== 'playing' ? ui.end : effect.newRound ? ui.news : ui.objects;
  impact.dataset.gaAudioOccurrence = occurrence;
  audio.emit({ role: 'ack', occurrence });
  if (status !== 'playing') audio.emit({ role: status === 'won' ? 'win' : 'loss', occurrence });
  else if (effect.newRound) {
    if (S.ok) audio.emit({ role: 'contact', occurrence });
    audio.emit({ role: S.ok ? 'success' : 'mistake', occurrence });
    if (S.round === config.rounds - 1 && S.good < S.target) audio.emit({ role: 'pressure', occurrence });
  }`)
    .replace("  if (sound) playCue('good', palette.wave);", '  void audio.setEnabled(sound);')
    .replace("        if (sound) playCue('miss', palette.wave);", '')
    .replace('function draw(now) {', `let audioQuiet;
function draw(now) {
  const quiet = document.hidden || flow === 'paused';
  if (quiet !== audioQuiet) { audioQuiet = quiet; quiet ? audio.pause() : void audio.resume(); }
  audio.setBed(!quiet && flow === 'playing' && G.status() === 'playing');`)
    .replace("  if (event === 'reset' || event === 'restore') {", "  if (event === 'reset' || event === 'restore') {\n    audioEpisode++;\n    audio.reset();\n    if (audioQuiet) audio.pause();")
    .replace('let prevRound = 0;', 'let prevRound = 0, prevMarker;')
    .replace('    actionTime = performance.now();\n  }\n});', '    actionTime = performance.now();\n  }\n  prevMarker = kernel.S.board.marker;\n});')
    .replace('newRound: S.round !== prevRound };', 'newRound: S.round !== prevRound, marker: S.round !== prevRound ? prevMarker : undefined };')
    .replace('age: reducedMotion.matches ? 1200 : clockNow - actionTime,', 'age: reducedMotion.matches ? 1200 : clockNow - actionTime, effectAge: clockNow - actionTime,');
}

export function gridTacticsFiles(name, options = {}) {
  if (typeof name !== 'string' || !slug.test(name) || (options.id !== undefined && (typeof options.id !== 'string' || !slug.test(options.id)))) throw new Error('Theme and package IDs must be lowercase slugs');
  if ([options.title, options.titleZh].some((value) => value !== undefined &&
    (typeof value !== 'string' || !value.trim()))) throw new Error('Title must be nonempty');
  const theme = parse(name === 'default' ? 'theme.json' : 'themes/' + name + '/theme.json');
  if (options.pack !== undefined && !template.looks.includes(options.pack)) throw new Error('Unknown grid-tactics look: ' + options.pack);
  if (options.pack) theme.pack = options.pack;
  if (options.style !== undefined) theme.pack = options.style || theme.pack;
  if (!slug.test(theme.pack)) throw new Error('Use a 2D style pack slug');
  const pack = parse('../../style-packs/' + theme.pack + '/pack.json');
  const lookId = template.looks.includes(pack.id) ? pack.id : pack.id === 'monochrome-dither' ? 'ink-and-paper' : 'bold-comic';
  const audioPack = pack.audio?.semantic ? pack : parse('../../style-packs/' + lookId + '/pack.json');
  const config = { ...parse('rules/' + name + '.json'), family: 'grid-tactics' };
  validateTheme(theme, config, pack);
  const commonCopy = parse('game/copy-source.json');
  const locales = Object.fromEntries(languages.map((lang) => [lang, { names: ['A', 'B'], ...commonCopy[lang], ...theme.locales[lang] }]));
  if (options.title) locales.en.title = options.title;
  if (options.titleZh) locales['zh-CN'].title = options.titleZh;
  const firstlook = Object.fromEntries(languages.map((lang) => {
    const c = locales[lang];
    return [lang, {
      // The intent leads: a user's own title rarely says what the activity is.
      about: [...(c.about ? [c.about] : []), c.title, c.site], goal: [c.goal.replaceAll('{target}', config.targets[config.browserTier])],
      firstAction: [c.first], confirmed: [c.confirm], nextAction: [c.next],
    }];
  }));
  const geometry = read('rules/geometry.mjs');
  const domain = geometry.replace(/^export /gm, '') + '\n' + read('rules/domain.js');
  const common = shared('environment.js');
  const kernel = shared('ga-kernel.js');
  const rules = compileRules(config, common, domain);
  const manifest = {
    id: options.id ?? theme.id, title: locales.en.title, version: '0.1.0', pipeline: 2,
    ...(languages.every((lang) => locales[lang].title === 'XXX') && { material: { version: 1, kind: 'template' } }),
    template: 'grid-tactics', genre: 'Turn-based grid tactics', engine: 'plain', entry: 'game/index.html',
    workflow: 'turn-strategy', domain: theme.world, knowledgeGoal: goal, minutes: 3,
    viewport: { width: 1280, height: 800 },
    look: { style: pack.style, dimension: pack.dimension, stylisation: pack.description.en, camera,
      palette: Object.values(pack.tokens.palette), conceit: theme.world },
    art: { line: 'code', staging: { cases: [
      { id: 'rover-a', seed: 1, prefix: [], action: 'east', actor: 'rover-a' },
      { id: 'rover-b', seed: 1, prefix: ['east'], action: 'south', actor: 'rover-b' },
    ] } },
    templateStyle: { pack: pack.id, version: pack.version, status: 'preview' },
    catalogue: { setting: theme.art.site, era: 'contemporary', coreVerb: 'triangulate',
      layout: 'overhead-tactical-survey', paletteFamily: pack.id },
    onboarding: { firstAction: openingMoves[0] }, firstlook,
    anim: { cases: animationCases(rules, kernel) },
    life: { cast: 'solo' },
    i18n: { default: 'zh-CN', locales: languages, dir: 'game/i18n', switchKeys: ['language'], viewports: { phone: { width: 390, height: 844, dpr: 3 } } },
    baselines: { informed: 'agents/informed.mjs' },
    env: {
      version: 1, observationSpace: object({ ...ints('round good bad target part clearance minimum'),
        team: array(integer, 2), results: array({ type: 'boolean' }),
        board: object({ terrain: array(integer, width * height), start: array(integer, 2), marker: integer, sweep: array(integer, 2) }),
      }),
      actionSpace: Object.fromEntries(actions.map((id) => [id, {}])), seats: { mode: 'turn', ids: ['player'] },
      tasks: { difficulties: [0, 1, 2], defaultDifficulty: config.browserTier, scenarios: ['solo'],
        splits: { train: { from: 100000, to: 199999 }, heldout: { from: 400000, to: 499999 },
          showcase: { from: 700000, to: 709999 } } },
      capabilities: [{ id: 'coordinated-sightlines', description: goal,
        eval: { split: 'heldout', scenario: 'solo', metrics: ['verified success', 'recorded fixes'] },
        leakCheck: 'Change future layouts and kernel RNG while preserving the current terrain, team and screen forecast.' }],
    },
    runCard: { copy: {
      en: { title: locales.en.title, description: 'Use two rovers and the moving screen forecast to log survey fixes.',
        success: 'Survey shifts completed', policies: { informed: 'Searches rover pairs using public terrain and bearings.', random: 'Samples the legal controls, including wait.' } },
      'zh-CN': { title: locales['zh-CN'].title, description: '指挥两辆测量车，结合挡板预告完成测定。',
        success: '达标班次', policies: { informed: '根据公开的地形和视线搜索双车站位。', random: '从合法动作中随机选择，包含等待。' } },
    } },
  };
  const beats = phases.map((id, i) => ({ id, kind: ['teach', 'practise', 'climax'][i],
    intendedDifficulty: i + 1, newConcepts: i ? [] : ['Clear sightline', 'Bearing separation'],
    rules: i ? skillIds : [...skillIds, 'K3'], goal }));

  const firstDestination = parseBoard(config.opening).start[0] + 1;
  const requirements = { version: 1, frozen: true, ruleSources, requirements: [
    { id: 'R1', source: 'template',
      text: 'The marked destination moves the first rover and hands control to the second rover.',
      check: { kind: 'state', seed: 1, script: [openingMoves[0]], expect: 'st === "playing" && s.turn === 1 && s.part === 1 && s.team[0] === ' + firstDestination } },
    { id: 'R2', source: 'template',
      text: 'Play to a result and use Retry to restore the identical deployment.',
      check: { kind: 'play' } },
  ] };
  const tutorial = { version: 1, goal: 'goal', steps: [
    { action: 'east', prompt: 'first', confirm: 'confirm' },
    { action: 'south', prompt: 'next', confirm: 'openingDone' },
  ] };
  const topic = { roles: Object.fromEntries(Object.entries({ 'site-rover': [['Survey rover', '测量车'], 'rover'],
    'site-marker': [[locales.en.marker, locales['zh-CN'].marker], name === 'night-archive' ? 'fiducial' : 'prism'],
    'site-screen': [[locales.en.terrainSweep, locales['zh-CN'].terrainSweep], 'screen'],
  }).map(([id, [[en, zh], symbol]]) => [id, { noun: { en, 'zh-CN': zh }, visual: { symbol } }])) };
  return stagePackAudio(audioPack, {
    'ga.json': json(manifest), 'requirements.json': json(requirements), 'theme.json': json(theme),
    'design/knowledge.json': json(knowledge),
    'design/levels.json': json({ version: 1, sessionMinutes: 3, beats, turnPressure: {
      turnPath: ['round'], pressurePath: ['knownPressure'],
      checkpoints: [0, 3, 6].map((turn, i) => ({ turn, intendedDifficulty: i + 1 })),
    } }),
    ...Object.fromEntries(['README.md', 'env-card.md', 'build-rules.mjs', 'design/art.md', 'design/survey-rules.md',
      'design/references.md', 'game/scene.js', 'game/scene.css', 'agents/informed.mjs', 'agents/policy.mjs']
      .map((file) => [file, read(file)])),
    'agents/geometry.mjs': geometry, 'game/ga-kernel.js': kernel,
    'game/index.html': shared('index.html')
      .replace('<html lang="zh-CN">', '<html lang="zh-CN" data-pack="' + pack.id + '">')
      .replace('id="sound"', 'id="sound" data-ga-audio="mute"')
      .replace('<link rel="stylesheet" href="scene.css">', '<link rel="stylesheet" href="look.css">\n  <link rel="stylesheet" href="scene.css">')
      // The result card draws its own stamp and site log in #site-results.
      .replaceAll('<div class="seal" aria-hidden="true"></div>', '')
      .replace('<div id="tally"></div>', '<div id="tally"></div>\n      <canvas id="site-results" role="img"></canvas>'),
    ...Object.fromEntries(['shell.css', 'tutorial.css'].map((file) => ['game/' + file, shared(file)])),
    'game/look.css': packFile('_shared/look/overlay.css') + '\n' + packFile(lookId + '/look.css'),
    ...Object.fromEntries(['_shared/draw.mjs', '_shared/recipes.mjs', ...['index', 'content', 'presentation', 'geometry']
      .map((file) => '_shared/look/' + file + '.mjs'), lookId + '/look.mjs', lookId + '/look/grid-tactics.mjs']
      .map((file) => ['game/look-packs/' + file, packFile(file)])),
    'game/look-roles.mjs': read('game/look-roles.mjs'), 'game/data/content.json': json(topic),
    'game/art-look.js': `import { pack as base } from './look-packs/${lookId}/look.mjs';
import { painters } from './look-packs/${lookId}/look/grid-tactics.mjs';
import { createLook } from './look-packs/_shared/look/index.mjs';
import { createContentBindings } from './look-packs/_shared/look/content.mjs';
import { createPresentation } from './look-packs/_shared/look/presentation.mjs';
import { adaptLook } from './look-roles.mjs';
import topic from './data/content.json' with { type: 'json' };
const pack = adaptLook(base, painters);
export const content = createContentBindings(topic, { required: ['site-rover', 'site-marker', 'site-screen'] });
export const newLook = () => createLook(pack, { content });
export const look = newLook();
export const presentation = createPresentation(content, { motion: ${JSON.stringify(pack.motion)} }, {
  ...pack.presentation, default: { ...pack.presentation.default, durationMs: 1150 },
});
`,
    'game/shell.js': gridShell(shared('shell.js'))
      .replace('Math.min(2, devicePixelRatio || 1)', 'devicePixelRatio || 1')
      .replace("if (guidePending === 'reset') guidance?.start();", `if (guidePending === 'reset') guidance?.start();
    else if (guidePending === 'skip') {
      guidance?.skip();
      guideStep = presentation.tutorial.steps.length;
    }`)
      .replace('if (S.ok && presentation.tutorial.steps[guideStep]?.action === action.id) guidePending = action.id;',
        `if (S.ok && presentation.tutorial.steps[guideStep]?.action === action.id) guidePending = action.id;
    else if (presentation.tutorial.steps[guideStep]) guidePending = 'skip';`)
      .replace("ui.news.hidden = !notice || status !== 'playing';",
        "ui.news.hidden = !notice || status !== 'playing' || (S.turn <= 2 && presentation.tutorial.steps[S.turn - 1]?.action === S.last && S.notice === 'moved');"),
    'game/tutorial.mjs': read('../../../../integrations/skills/ga-ux-flow/kit/tutorial.mjs')
      .replace('    let promptRect;', `    // Keep the cue beside the move without covering either rover or the marker.
    for (const { bounds } of window.__GA_ART_STAGE__?.()?.subjects ?? []) {
      const { x, y, width, height } = bounds;
      header.push({ left: x - 4, top: y - 4, right: x + width + 4, bottom: y + height + 4 });
    }
    // Also keep the screen, its landing square, the move squares and the scene labels readable.
    // A move square's step and bearing tags count again on top of the square, so the cue would
    // rather cover a blank square than another choice's numbers.
    header.push(...(window.__GA_KEEP_CLEAR__?.() ?? []),
      ...[...doc.querySelectorAll('#scenery .annotation, #objects .tile :is(.steps, .bearing)')]
        .map((node) => node.getBoundingClientRect()));
    let promptRect;`),
    'game/graybox.css': styleCss(pack),
    'game/presentation.js': 'export default ' + JSON.stringify({ tutorial, cues: null }) + ';\n',
    'game/art-settings.js': 'export default ' + JSON.stringify({ site: theme.art.site, pack: pack.id }) + ';\n',
    'game/rules.js': rules,
    'game/data/rules.json': json(config), 'game/data/environment.source.txt': common, 'game/data/domain.source.txt': domain,
    'game/assets/manifest.json': json({ version: 1, assets: [] }),
    'design/provenance.json': json({ version: 1, art: 'Original Canvas look painters', audio: audioPack.id + ' semantic cues and bed' }),
    ...Object.fromEntries(languages.map((lang) => ['game/i18n/' + lang + '.json', json(locales[lang])])),
  });
}

function write(root, files) {
  for (const [name, content] of Object.entries(files)) {
    const target = path.join(root, name);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [name, target] = process.argv.slice(2);
  if (['--sync-default', '--check'].includes(name)) {
    runTemplateBuildCommand('grid-tactics', name);
  } else if (name && target) {
    const files = gridTacticsFiles(name);
    const dest = path.resolve(target);
    if (existsSync(dest)) throw new Error(dest + ' already exists');
    mkdirSync(path.dirname(dest), { recursive: true });
    const stage = mkdtempSync(path.join(path.dirname(dest), '.grid-tactics-'));
    try {
      write(stage, files);
      publishDirectory(stage, dest);
    } finally { rmSync(stage, { recursive: true, force: true }); }
    console.log(dest);
  } else {
    console.error('Usage: materialize.mjs <theme> <new-directory> | --check | --sync-default');
    process.exitCode = 2;
  }
}
