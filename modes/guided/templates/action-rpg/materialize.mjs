import { stagePackAudio } from '../../style-packs/_shared/audio/stage.mjs';
import { createHash } from 'node:crypto';
import { runTemplateBuildCommand } from '../registry.mjs';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';
import { compileRules } from '../_shared/build-rules.mjs';
import { publishDirectory } from '../_shared/publish-dir.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const repo = fileURLToPath(new URL('../../../..', import.meta.url));
const read = (file) => readFileSync(file, 'utf8');
const art = (file) => read(path.join(repo, 'modes/guided/style-packs', file));
const local = (file) => read(path.join(root, file));
const common = (file) => read(path.join(repo, 'modes/guided/templates/_shared', file));
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const languages = ['zh-CN', 'en'];
const lookPacks = ['cozy-pixel', 'ink-and-paper', 'bold-comic'];
const object = (properties) => ({ type: 'object', properties });
const ints = (names) => Object.fromEntries(names.split(' ').map((name) => [name, { type: 'integer' }]));
const enumeration = (...values) => ({ enum: values });
const actions = ['rewind', 'preview-strike', 'strike', 'cross-strike', 'dodge', 'move-n', 'move-e', 'move-s', 'move-w', 'patch', 'fit-quick', 'fit-long', 'wait'];
const capability = 'timed-leverage-and-loadout';
const goal = 'Find a legal contact, read the target frame and clear the signed boundary.';

function stageStyle(pack) {
  const { palette, type, spacing, radii, border, shadow } = pack.tokens;
  const tokens = {
    pack: pack.id, ...palette,
    font: type.serif ? 'Georgia, "Songti SC", serif' : 'system-ui, "PingFang SC", sans-serif',
    weight: type.serif ? 600 : 650, border: border + 'px', shadow,
    'radius-action': radii[0] + 'px', 'radius-edge': radii[1] + 'px',
    fast: pack.motion.fastMs + 'ms', idle: pack.motion.idleMs + 'ms', ease: pack.motion.ease,
    ...Object.fromEntries(type.scale.map((size, i) => ['type-' + ['small', 'body', 'label', 'title', 'display'][i], size + 'px'])),
    ...Object.fromEntries(spacing.map((size, i) => ['space-' + ['xs', 'sm', 'md', 'lg', 'xl'][i], size + 'px'])),
    'type-readable': 'max(18px, var(--ga-type-body))',
  };
  return ':root {\n' + Object.entries(tokens).map(([key, value]) => `  --ga-${key}: ${value};`).join('\n') +
    '\n}\n' + read(path.join(repo, 'modes/guided/style-packs/_shared/kit.css')) + '\n' + read(path.join(repo, 'modes/guided/style-packs', pack.id, 'theme.css'));
}

function sharedShell(usePageLocale) {
  // The shared shell owns the API, tutorial, locale switch, audio, pause and result.
  // Inject this family's subtitle, keyboard controls and live beat clock at its view boundary.
  const substitutions = [
    ["import { playCue } from './sound.js';", `import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';
import { encounterCues } from './audio-flow.js';
const audio = createPackAudio(cues);
let pendingCue;
let pendingResultCue;
let audioEpisode = 0;
let soundChange = 0;
function playAudioImpact(element, event) {
  element.dataset.gaAudioOccurrence = event.occurrence;
  audio.emit(event);
}
let bed = false;`],
    ["window.__GA__ = G;", `const shippedSlots = structuredClone(config.slots);
const resetRules = G.reset;
Object.assign(G, {
  reset(seed) {
    for (const [id, parameters] of Object.entries(shippedSlots)) {
      for (const [key, value] of Object.entries(parameters)) kernel.def.changeSlot(id, key, structuredClone(value));
    }
    return resetRules(seed);
  },
  structureWitness: () => structuredClone(witness),
  structureParameters: () => structuredClone(config.slots),
  setStructureParameter: (id, key, value) => kernel.def.changeSlot(id, key, value),
});
window.__GA__ = G;`],
    ["import presentation from './presentation.js';",
      "import presentation from './presentation.js';\nimport witness from './structure-witness.json' with { type: 'json' };"],
    ["  if (sound) playCue(kernel.S.ok ? (G.status() === 'won' ? 'won' : 'good') : 'miss', palette.wave);",
      "  audio.emit({ role: 'ack', occurrence: audioEpisode + '/turn-' + kernel.S.turn });"],
    ["  if (sound) playCue('good', palette.wave);",
      `  const change = ++soundChange;
  void audio.setEnabled(sound).then((enabled) => {
    if (enabled && sound && soundChange === change) {
      playAudioImpact(ui.sound, { role: 'ack', occurrence: audioEpisode + '/sound-' + change });
    }
  });`],
    ["ui.start.onclick = start;", `ui.sound.dataset.gaAudio = 'mute';
ui.start.onclick = () => {
  const ready = flow === 'ready';
  start();
  if (ready) playAudioImpact(ui.objects, { role: 'ack', occurrence: audioEpisode + '/start' });
};`],
    ["ui.restart.onclick = restart;", `ui.restart.onclick = () => {
  restart();
  playAudioImpact(ui.objects, { role: 'ack', occurrence: audioEpisode + '/retry' });
};`],
    ["  paused = next;\n  flow = next ? 'paused' : 'playing';", `  paused = next;
  flow = next ? 'paused' : 'playing';
  if (next) audio.pause();
  else void audio.resume();`],
    ["  return el;\n}\nconst roles", "  return scene.skinMeter(el, value, opts);\n}\nconst roles"],
    ["    text($('.goal'), t('goal', S));", "    text($('.goal'), t('goal', S));\n    text($('.subtitle'), t('subtitle'));\n    text($('#ready .subtitle'), t('subtitle'));"],
    ["    text(ui.news, notice);", `    text(ui.news, notice);
    const moved = flow === 'playing' && S.last.startsWith('move-');
    text($('#position-report'), moved ? t('moved', { x: S.x + 4, y: S.y + 4 }) : '');`],
    ["    const name = locale.names[announcementGuest ?? S.guest] ?? '';", "    const name = locale.names?.[announcementGuest ?? S.guest] ?? '';"],
    ["    text($('.goal'), t('goal', S));", "    text($('.goal'), t('goal', S));\n    $('.goal').hidden = status !== 'playing' || S.turn > 2;"],
    ["    age: reducedMotion.matches ? 1200 : clockNow - actionTime,", "    age: Math.max(0, clockNow - actionTime),"],
    ["    ui.end.hidden = status === 'playing';", "    if (status === 'playing') ui.end.hidden = true;"],
    ["  if (w <= 0 || h <= 0) return;", `  const liveBed = flow === 'playing' && !document.hidden && scene.actionInterval(kernel.S, config) > 0;
  if (liveBed !== bed) {
    audio.setBed(liveBed);
    bed = liveBed;
  }
  if (pendingCue) {
    const { occurrence, cues: revealed } = pendingCue;
    pendingCue = null;
    for (const cue of revealed) {
      if (cue.role === 'win' || cue.role === 'loss') pendingResultCue = { occurrence, ...cue };
      else playAudioImpact(ui.objects, { occurrence, ...cue });
    }
  }
  if (G.status() !== 'playing' && ui.end.hidden && now - actionTime >= (reducedMotion.matches ? 180 : 620)) {
    ui.end.hidden = false;
    if (pendingResultCue) {
      playAudioImpact(ui.end.querySelector('h2'), pendingResultCue);
      pendingResultCue = null;
    }
    if (document.activeElement === document.body || ui.objects.contains(document.activeElement)) {
      ui.restart.focus({ preventScroll: true });
    }
  }
  if (w <= 0 || h <= 0) return;`],
    ["    const danger = status === 'playing' && S.round === config.rounds - 1 && S.good < S.target;\n", ""],
    ["    stat(t(scene.roundKey, { round, total: config.rounds }), { style: 'round' });",
      "    stat(t('roundGlyph', { round, total: config.rounds }), { style: 'round' }).setAttribute('aria-label', t(scene.roundKey, { round, total: config.rounds }));"],
    ["    stat(t('deadline', { round: config.rounds, good: S.good, target: S.target }), {",
      "    stat(t('scoreGlyph', S), {"],
    ["      key: 'good', title: meterName, warn: danger && t('dueSoon'), deadline: { due: config.rounds, target: S.target } },",
      "      key: 'good', title: meterName },"],
    ["    text($('#end .recap'), t(won ? 'goalMet' : 'goalMissed', S));",
      "    text($('#end .recap'), won ? '' : t(S.loss === 'timeOut' ? 'timeAdvice' : 'goalMissed', S));"],
    ["reason: t(S.lastFailure || scene.lossKey)", "reason: t(S.loss || scene.lossKey)"],
    // Previews come from the same rules: apply the action to a copy of the live state.
    ["scene.view({ S, config, layout, status, t, locale, tutorial, button, label, stat, cues: presentation.cues, palette,",
      "scene.view({ S, config, layout, status, t, locale, tutorial, button, label, stat, cues: presentation.cues, palette,\n      forecast: (id) => {\n        const action = kernel.def.actions(kernel.S).find((entry) => entry.id === id);\n        if (!action) return null;\n        const next = JSON.parse(JSON.stringify(kernel.S));\n        kernel.def.apply(next, action, {});\n        return next;\n      },"],
    ["    cause.dataset.gaCause = won ? '' : 'good';", "    cause.dataset.gaCause = won ? '' : (S.loss === 'noStamina' ? 'hp' : 'time');"],
    ["      guideStep = 0;\n      guidePending = 'reset';", "      guideStep = 0;\n      guidePending = 'reset';\n      acted = false;"],
    ["let prevRound = 0;", "let prevRound = 0;\nconst snapshot = ({ x, y, bay, mode, enemy }) => ({ x, y, bay, mode, enemy: { ...enemy } });\nlet previous;"],
    ["    prevRound = kernel.S.round;", "    prevRound = kernel.S.round;\n    previous = snapshot(kernel.S);"],
    ["    effect = { id: action.id, good: S.ok, newRound: S.round !== prevRound };",
      `    const warning = previous.enemy.stance === 'warn' ? previous.enemy : null;
    effect = { id: action.id, good: S.ok, fromX: previous.x, fromY: previous.y,
      newBay: S.bay !== previous.bay || S.mode !== previous.mode,
      contact: action.type === 'strike',
      releaseDelta: Number(S.events.includes('released')),
      clipped: S.events.includes('clipped'),
      fired: Boolean(warning && warning.clock === 1 && S.enemy.stance === 'open'),
      warning,
    };
    previous = snapshot(S);`],
    ["    previous = snapshot(kernel.S);", `    previous = snapshot(kernel.S);
    pendingCue = null;
    pendingResultCue = null;
    ++audioEpisode;
    audio.reset();
    bed = false;`],
    ["    previous = snapshot(S);", `    const status = G.status();
    pendingCue = { occurrence: audioEpisode + '/turn-' + S.turn, cues: encounterCues({
      ...effect, newlyWarned: !warning && S.enemy.stance === 'warn',
    }, status) };
    previous = snapshot(S);`],
    ["    ui.news.hidden = !notice || status !== 'playing';", "    ui.news.hidden = !notice || status !== 'playing' || S.turn <= 2 || !scene.showNotice(S);"],
    ["  if (event.repeat || event.defaultPrevented", `  if (flow === 'paused' && event.key === 'Tab') {
    const buttons = [...ui.menu.querySelectorAll('button:not([hidden])')];
    const boundary = event.shiftKey ? buttons[0] : buttons.at(-1);
    if (document.activeElement === boundary || !ui.menu.contains(document.activeElement)) {
      event.preventDefault();
      (event.shiftKey ? buttons.at(-1) : buttons[0]).focus();
    }
    return;
  }
  if (event.repeat || event.defaultPrevented`],
    ["  if ((flow === 'paused' || flow === 'ended') && event.key.toLowerCase() === 'r') { reset(); return; }",
      `  if ((flow === 'paused' || flow === 'ended') && event.key.toLowerCase() === 'r') { reset(); return; }
  if (flow !== 'playing' || (event.code === 'Space' && event.target.closest?.('button'))) return;
  const id = scene.keyAction(event.code);
  if (!id || !G.legalActions().some((action) => action.id === id)) return;
  event.preventDefault();
  if (!event.repeat || id.startsWith('move-')) act(id);`],
    [`    if (!fast && acted && scene.clock && G.status() === 'playing') {
      wallClock += dt;
      const cost = Math.min(kernel.S.time, config.rework) * 7000;
      if (wallClock >= cost) {
        // Idle play consumes the same budget as the Wait control. Timers run only in live play.
        const round = kernel.S.round;
        G.step('wait');
        wallClock = kernel.S.round === round ? wallClock - cost : 0;
        if (sound) playCue('miss', palette.wave);
      }
    }`, `    const interval = scene.actionInterval(kernel.S, config);
    if (!fast && acted && interval && G.status() === 'playing') {
      wallClock += dt;
      if (wallClock >= interval) {
        G.step('wait');
        wallClock -= interval;
      }
    }`],
  ];
  if (usePageLocale) substitutions.push(["query.get('lang') === 'en'",
    "(query.get('lang') ?? document.documentElement.lang) === 'en'"]);
  return substitutions.reduce((source, [from, to]) => {
    if (!source.includes(from)) throw new Error('The shared shell changed at: ' + from.trim().split('\n')[0]);
    return source.replace(from, to);
  }, common('shell.js'));
}

const tutorial = { version: 1, goal: 'goal', steps: [
  { action: 'strike', prompt: 'first', confirm: 'confirm' },
  { action: 'dodge', prompt: 'next', confirm: 'openingDone' },
] };

const cases = [
  ['starter-contact', [], 'strike'],
  ['step-east', [], 'move-e'],
  ['step-west', [], 'move-w'],
  ['dodge-jab', ['strike'], 'dodge'],
  ['backstep', ['strike'], 'move-s'],
  ['close-distance', ['strike', 'dodge'], 'move-n'],
  ['use-wrap', ['strike', 'wait'], 'patch'],
  ['angled-contact', ['move-e'], 'strike'],
  ['cross-contact', ['strike', 'dodge', 'move-n'], 'cross-strike'],
].map(([id, prefix, action]) => ({ id, seed: 1, prefix, action }));

const observationSpace = object({
  ...ints('round good bad target guide x y hp hpMax time supplies tier cooldown dodgeCooldown bay relay'),
  guard: enumeration('open', 'warn'),
  atPad: { type: 'boolean' },
  mode: enumeration('fight', 'bench'), gear: enumeration('quick', 'long'), previewed: { type: 'boolean' },
  enemy: object({
    ...ints('latches window windup damage left clock aimX aimY rotation frameAdvance sign bridge'),
    axis: enumeration('x', 'y'), visual: { type: 'string' }, attack: enumeration('none', 'jab', 'sweep', 'burst', 'split'),
    stance: enumeration('open', 'warn'), threshold: { type: 'number' }, load: { type: 'number' }, counter: { type: 'number' },
    ...Object.fromEntries(['aimRow', 'aim', 'signed', 'resist', 'fit', 'rest', 'blocked'].map((key) => [key, { type: 'boolean' }])),
    pad: { type: 'array', items: { type: 'integer' } },
    contacts: { type: 'array', items: { type: 'array', items: { type: 'integer' } } },
  }),
});

const slotShapes = [
  ['ratio-trade-off', { input: 'number', scale: 'number', multiplier: ['multiply', 'half-product'] }],
  ['spatial-constraint', { frame: 'vector', direction: 'vector', projection: ['signed cross-product', 'half signed cross-product'] }],
  ['additive-combination', { contributions: 'vector', aggregation: ['sum signed'], zeroResult: 'number' }],
  ['threshold', { input: 'number', limit: 'number', comparison: ['>', '>='] }],
];
function validateKnowledge(knowledge) {
  const valid = (value, type) => type === 'number' ? Number.isFinite(value)
    : type === 'vector' ? Array.isArray(value) && value.length === 2 && value.every(Number.isFinite) && value.some(Boolean)
      : type.includes(value);
  if (knowledge.version !== 1 || knowledge.rules?.length !== slotShapes.length) throw new Error('Action RPG requires K1 through K4');
  return Object.fromEntries(slotShapes.map(([shape, fields], i) => {
    const id = 'K' + (i + 1);
    const rule = knowledge.rules.find((rule) => rule.id === id);
    if (rule?.shape !== shape || !Object.entries(fields).every(([key, type]) => valid(rule.parameters?.[key], type))) {
      throw new Error('Invalid Action RPG slot: ' + id + ' expects ' + shape);
    }
    return [id, rule.parameters];
  }));
}

export function actionRpgFiles(name = 'default', options = {}) {
  if (!slug.test(name)) throw new Error('Theme must be a lowercase slug');
  const theme = JSON.parse(local(name === 'default' ? 'theme.json' : `themes/${name}/theme.json`));
  const typed = options.content?.structure?.id === 'action-rpg' ? options.content : undefined;
  if (typed && !['default', 'area'].includes(typed.model)) throw new Error('Choose Action RPG content model default or area');
  const fill = typed?.model ?? options.fill ?? 'default';
  if (typeof fill === 'string' && !['default', 'area'].includes(fill)) throw new Error('Choose fill default or area');
  const knowledge = typeof fill === 'object' ? fill : JSON.parse(local(fill === 'area' ? 'design/knowledge-area.json' : 'design/knowledge.json'));
  if (typed) {
    const unit = fill === 'area' ? 'square grid units' : 'N·m';
    for (const rule of knowledge.rules) {
      const slot = typed.slots[rule.id];
      if (slot.unit !== unit || Object.entries(rule.parameters).some(([key, value]) =>
        typeof value === 'string' && slot.parameters[key] !== value)) {
        throw new Error('Content slot ' + rule.id + ' conflicts with the ' + fill + ' source model');
      }
      rule.parameters = { ...rule.parameters, ...slot.parameters };
    }
    knowledge.topic = typed.domain;
    knowledge.goal = typed.knowledgeGoal;
  }
  const config = JSON.parse(local('rules/default.json'));
  const contentFile = fill === 'area' ? 'content-area.json' : 'content-moment.json';
  for (const room of config.rooms) {
    const load = knowledge.calibration?.[room.id];
    if (load !== undefined) {
      if (!Number.isFinite(load) || load <= 0) throw new Error('Invalid fixture load: ' + room.id);
      room.load = load;
    }
  }
  const slots = validateKnowledge(knowledge);
  slots.K2 = { frameOffset: 0, ...slots.K2 };
  slots.K3 = { oppositionScale: 1, fitScale: 1, ...slots.K3 };
  Object.assign(config, { slots, opposition: .44 * slots.K4.input / slots.K4.limit,
    family: 'action-rpg', rounds: config.rooms.length });
  const structureBytes = readFileSync(path.join(repo, 'modes/guided/skills/ga-game-design/structures/action-rpg.json'));
  const structure = JSON.parse(structureBytes);
  const binding = { id: structure.template, version: structure.version, sha256: createHash('sha256').update(structureBytes).digest('hex') };
  const levels = JSON.parse(local('design/levels.json'));
  levels.structure = binding;
  const routeInputs = typeof fill === 'string' ? JSON.parse(local(`design/witness-${fill}.json`))
    : { fill: 'custom', routes: [] };
  theme.pack = options.pack ?? options.style ?? theme.pack;
  if (!lookPacks.includes(theme.pack)) throw new Error(`Choose an Action RPG look pack: ${lookPacks.join(', ')}`);
  if (options.id !== undefined && !slug.test(options.id)) throw new Error('Game id must be a lowercase slug');
  for (const title of [options.title, options.titleZh]) {
    if (title !== undefined && (typeof title !== 'string' || !title.trim())) throw new Error('Title must be nonempty');
  }
  const pack = JSON.parse(read(path.join(repo, 'modes/guided/style-packs', theme.pack, 'pack.json')));
  const base = JSON.parse(local('game/copy.json'));
  const locales = Object.fromEntries(languages.map((lang) => [lang, { ...base[lang], ...theme.locales[lang] }]));
  locales.en.title = options.title ?? locales.en.title;
  locales['zh-CN'].title = options.titleZh ?? locales['zh-CN'].title;
  const firstlook = Object.fromEntries(languages.map((lang) => {
    const row = locales[lang];
    return [lang, { about: [row.title, row.subtitle], goal: [row.goal], firstAction: [row.first, row.strike],
      confirmed: [row.confirm], nextAction: [row.next, row.dodge] }];
  }));
  const manifest = {
    id: options.id ?? theme.id, title: locales.en.title, version: '0.1.0', template: 'action-rpg',
    engine: 'realtime', genre: 'Action RPG', workflow: 'action-rpg', entry: 'game/index.html',
    domain: knowledge.topic, knowledgeGoal: goal, minutes: 17, viewport: { width: 1280, height: 800 },
    look: { style: pack.style, dimension: pack.dimension, stylisation: pack.description.en,
      camera: 'High fixed camera over ten mechanical bays with visible contacts and reserved movement controls.',
      palette: Object.values(pack.tokens.palette), conceit: 'A crew services a sequence of guarded fixtures.' },
    art: { line: 'code', staging: { cases: [
      { id: 'first-strike', actor: 'mechanic', seed: 1, prefix: [], action: 'strike' },
      { id: 'step-aside', actor: 'mechanic', seed: 1, prefix: [], action: 'move-e' },
      { id: 'dodge-jab', actor: 'mechanic', seed: 1, prefix: ['strike'], action: 'dodge' },
      { id: 'close-in', actor: 'mechanic', seed: 1, prefix: ['strike', 'dodge'], action: 'move-n' },
    ] } },
    life: { cast: 'solo' }, ux: { turnLimits: false }, templateStyle: { pack: pack.id, version: pack.version, status: 'preview' },
    onboarding: { firstAction: 'strike' }, firstlook, anim: { cases },
    perf: { actions: ['strike', 'dodge'] },
    baselines: { informed: 'agents/informed.mjs' },
    i18n: { default: 'zh-CN', locales: languages, dir: 'game/i18n', switchKeys: ['language'], viewports: { phone: { width: 390, height: 844, dpr: 3 } } },
    runCard: { copy: Object.fromEntries(languages.map((lang) => {
      const t = locales[lang];
      return [lang, { title: t.title, description: t.goal, success: t.win,
        policies: { random: t.randomPolicy, informed: t.informedPolicy } }];
    })) },
    env: { version: 1, observationSpace,
      actionSpace: Object.fromEntries(actions.map((id) => [id, {}])),
      seats: { mode: 'turn', ids: ['player'] },
      tasks: { difficulties: [0, 1, 2], defaultDifficulty: config.browserTier, scenarios: ['solo'],
        splits: { train: { from: 100000, to: 199999 }, heldout: { from: 400000, to: 499999 },
          showcase: { from: 700000, to: 709999 },
          'family-front': { from: 810000, to: 819999 }, 'family-back': { from: 820000, to: 829999 },
          'family-mirror': { from: 830000, to: 839999 }, 'family-offset': { from: 840000, to: 849999 } } },
      benchmark: { familyFolds: { train: ['family-front'], validation: ['family-offset'], heldout: ['family-back', 'family-mirror'],
        mechanics: [['route', String(config.rooms.length - 1)]] }, hiddenState: [{ path: ['route'], traceActions: ['wait'] }] },
      capabilities: [{ id: capability, description: goal,
        eval: { split: 'heldout', scenario: 'solo', metrics: ['verified success', 'drives', 'stamina'] },
        leakCheck: 'Alter future drive thresholds, entrances and private RNG while preserving the active bay.' }],
    },
  };
  const geometryModule = local('rules/geometry.js');
  const geometry = geometryModule.replace(/^export .*\n/mu, '');
  const domain = local('rules/domain.js');
  const result = {
    'ga.json': json(manifest), 'theme.json': json(theme),
    'build-rules.mjs': common('build-rules.mjs'),
    'env-card.md': local('env-card.md'),
    'requirements.json': json({ ...JSON.parse(local('requirements.json')), ruleSources: knowledge.sources }),
    'game/index.html': common('index.html')
      .replace(/<html lang="zh-CN">/u, `<html lang="${typed?.locale ?? 'zh-CN'}" data-pack="${pack.id}">`)
      .replace('<link rel="stylesheet" href="scene.css">', '<link rel="stylesheet" href="scene.css">\n' +
        '  <link rel="stylesheet" href="look-packs/_shared/look/overlay.css">\n' +
        `  <link rel="stylesheet" href="look-packs/${pack.id}/look.css">`)
      .replace('<p class="goal"', '<p class="subtitle" data-ga-copy="subtitle"></p>\n      <p class="goal"')
      .replace('</h2>\n      <p class="goal"', '</h2>\n      <p class="subtitle" data-ga-copy="subtitle"></p>\n      <p class="goal"')
      .replace('<p class="history-label" data-ga-history-label></p>\n      <ol id="run-history" data-ga-history></ol>',
        '<details class="result-history"><summary data-ga-history-label></summary><ol id="run-history" data-ga-history></ol></details>')
      .replace('<div id="news"', '<output id="position-report" class="position-report" aria-live="polite"></output>\n    <div id="news"')
      .replace('<canvas aria-hidden="true">', '<canvas aria-hidden="true" data-ga-action-object="drive">'),
    'game/graybox.css': stageStyle(pack),
    'game/shell.js': sharedShell(Boolean(typed)),
    'game/tutorial.mjs': read(path.join(repo, 'modes/guided/skills/ga-ux-flow/kit/tutorial.mjs')),
    'game/presentation.js': 'export default ' + json({ tutorial, cues: null }),
    'game/art-look.js': `import { createLook } from './look-packs/_shared/look/index.mjs';
import { createContentBindings } from './look-packs/_shared/look/content.mjs';
import { createPresentation } from './look-packs/_shared/look/presentation.mjs';
import topic from './data/content.json' with { type: 'json' };
import { pack } from './look-packs/${pack.id}/look.mjs';
import { actionRpgLook } from './look-packs/${pack.id}/look/action-rpg.mjs';
const selected = actionRpgLook(pack);
export const content = createContentBindings(topic, { required: ['drive', 'mechanic'] });
export const look = createLook(selected, { content });
export const presentation = createPresentation(content, { motion: ${JSON.stringify(pack.motion)} }, selected.presentation);
`,
    'game/data/content.json': typed ? json({ roles: typed.roles }) : local('design/' + contentFile),
    ...Object.fromEntries(['_shared/draw.mjs', '_shared/recipes.mjs', '_shared/look/index.mjs', '_shared/look/geometry.mjs',
      '_shared/look/content.mjs', '_shared/look/presentation.mjs', '_shared/look/overlay.css',
      pack.id + '/look.mjs', pack.id + '/look.css', pack.id + '/look/action-rpg.mjs']
      .map((file) => ['game/look-packs/' + file, art(file)])),
    'design/knowledge.json': json(knowledge),
    'design/levels.json': json(levels),
    'agents/geometry.mjs': geometryModule,
    'game/geometry.js': geometryModule,
    'game/rules.js': compileRules(config, geometry, domain),
    'game/data/rules.json': json(config),
    'game/structure-witness.json': json({ version: 1, structure: binding, ...routeInputs }),
    'game/data/environment.source.txt': geometry,
    'game/data/domain.source.txt': domain,
    'game/assets/manifest.json': json({ assets: [] }),
    ...Object.fromEntries(['ga-kernel.js', 'shell.css', 'tutorial.css'].map((file) => ['game/' + file, common(file)])),
    ...Object.fromEntries(languages.map((lang) => ['game/i18n/' + lang + '.json', json(locales[lang])])),
  };
  for (const file of ['design/art.md', 'design/concept.md',
    'design/references.md', 'design/fixture-spec.md', 'game/scene.js', 'game/scene.css', 'game/stage.js', 'game/rooms.js', 'game/audio-flow.js',
    'agents/policy.mjs', 'agents/informed.mjs']) {
    result[file] = local(file);
  }
  if (typed) {
    const context = createContext({ window: {} });
    for (const file of ['game/ga-kernel.js', 'game/rules.js']) runInContext(result[file], context);
    const { GAKernel, GAME_RULES } = context.window;
    const { api } = GAKernel(GAME_RULES);
    for (const { seed, actions } of routeInputs.routes) {
      api.reset(seed);
      if (!actions.every((action) => api.step(action)) || api.status() !== 'won') {
        throw new Error('Action RPG content no longer solves the authored campaign route for seed ' + seed);
      }
    }
  }
  return stagePackAudio(pack, result, {
    materials: ['action-warning', 'action-contact', 'action-avoidance'],
  });
}

function writeFiles(target, files) {
  for (const [file, data] of Object.entries(files)) {
    const dest = path.join(target, file);
    if (existsSync(dest) && read(dest) === data) continue;
    mkdirSync(path.dirname(dest), { recursive: true });
    writeFileSync(dest, data);
  }
}

export function materializeActionRpg(target, options = {}) {
  const files = actionRpgFiles(options.theme, options);
  target = path.resolve(target);
  if (existsSync(target)) throw new Error(target + ' already exists');
  mkdirSync(path.dirname(target), { recursive: true });
  const staging = mkdtempSync(path.join(path.dirname(target), '.ga-action-rpg-'));
  try {
    writeFiles(staging, files);
    publishDirectory(staging, target);
  } finally { rmSync(staging, { recursive: true, force: true }); }
  return target;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [theme, target, ...flags] = process.argv.slice(2);
  if (['--sync-defaults', '--check'].includes(theme)) {
    runTemplateBuildCommand('action-rpg', theme);
  } else if (theme && target) {
    const flag = (name) => flags.includes(name) ? flags[flags.indexOf(name) + 1] : undefined;
    console.log(materializeActionRpg(target, { theme, fill: flag('--fill'), pack: flag('--pack') }));
  } else {
    console.error('Usage: node materialize.mjs <theme> <new-directory> [--fill default|area] [--pack ID] | --sync-defaults | --check');
    process.exitCode = 2;
  }
}
