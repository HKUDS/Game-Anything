import { readFileSync } from 'node:fs';
import path from 'node:path';
import { actionFiles } from '../balance-3d/materialize.mjs';
import { stagePackAudio } from '../../style-packs/_shared/audio/stage.mjs';

const looks = ['cozy-pixel', 'ink-and-paper', 'bold-comic'];
const read = (file) => readFileSync(file, 'utf8');
const local = (file) => read(new URL(file, import.meta.url));
const json = (value) => JSON.stringify(value, null, 2) + '\n';

function lookFiles(packs, adapter, motion) {
  const files = ['_shared/draw.mjs', '_shared/recipes.mjs', '_shared/look/index.mjs',
    '_shared/look/geometry.mjs', '_shared/look/content.mjs', '_shared/look/presentation.mjs',
    '_shared/look/overlay.css', adapter + '/look.mjs', adapter + '/look.css', adapter + '/look/conveyor-action.mjs'];
  return {
    ...Object.fromEntries(files.map((file) => ['game/look-packs/' + file, read(path.join(packs, file))])),
    'game/look-packs/_shared/conveyor-art.mjs': local('game/conveyor-art.mjs'),
    'game/look-roles.mjs': local('game/look-roles.mjs'),
    'game/art-look.js': `import { createLook, role } from './look-packs/_shared/look/index.mjs';
import { createContentBindings } from './look-packs/_shared/look/content.mjs';
import { createPresentation } from './look-packs/_shared/look/presentation.mjs';
import topic from './data/content.json' with { type: 'json' };
import { pack as base } from './look-packs/${adapter}/look.mjs';
import { painters } from './look-packs/${adapter}/look/conveyor-action.mjs';
import { conveyorRoles } from './look-roles.mjs';
export { requiredRoles } from './look-roles.mjs';
const dom = new Set(['conveyor-quota', 'conveyor-readout', 'conveyor-prompt', 'conveyor-control', 'conveyor-panel']);
function overlayOnly() { throw new Error('Conveyor overlay roles require a DOM element'); }
const pack = { ...base };
for (const [method, entries] of Object.entries(conveyorRoles)) {
  const roles = { ...base[method].roles };
  for (const [name, states] of Object.entries(entries)) {
    const paint = painters[name] ?? (dom.has(name) ? overlayOnly : null);
    if (!paint) throw new Error('Missing conveyor look role: ' + name);
    roles[name] = role(paint, states);
  }
  pack[method] = { ...base[method], roles };
}
const content = createContentBindings(topic, { required: ['conveyor-payload', 'conveyor-bin'] });
export const presentation = createPresentation(content, { motion: ${JSON.stringify(motion)} }, pack.presentation);
export const newLook = () => createLook(pack, { content });
export const look = newLook();
`,
  };
}

function topicFor(theme) {
  const symbol = theme.art.item ?? 'apple';
  const label = (key) => Object.fromEntries(Object.entries(theme.locales).map(([lang, table]) => [lang, table[key]]));
  const payload = {
    apple: { en: 'Apple', 'zh-CN': '苹果' },
    letter: { en: 'Mail', 'zh-CN': '邮件' },
    bag: { en: 'Bag', 'zh-CN': '行李' },
  }[symbol];
  return { roles: {
    'conveyor-payload': { noun: payload, visual: { symbol }, cues: { measure: { text: label('size') } } },
    'conveyor-bin': { noun: { en: 'Receiving bin', 'zh-CN': '收料筐' }, visual: { symbol: theme.art.bin ?? 'crate' },
      cues: { sorted: { text: label('sorted') } } },
  } };
}

function sortRuntime(source) {
  const patch = (from, to) => {
    if (!source.includes(from)) throw new Error('Conveyor runtime anchor missing: ' + from);
    source = source.replace(from, to);
  };
  patch("import { playCue } from './sound.js';", "import { sortSound } from './sort-sound.mjs';");
  patch("const log = [];", "const log = [];\nconst audio = sortSound(stage, $('#sound'));");
  patch("    pending = id;", "    audio.input(id, game.legalActions());\n    pending = id;");
  patch("  elapsed = 0;\n  draw();", "  audio.input(id);\n  elapsed = 0;\n  draw();");
  patch("  return el;", `  scene.decorate(el, kind === 'button' ? 'control' : className.split(' ').at(-1), 'idle');
  return el;`);
  patch("        button.setAttribute('aria-pressed', String(active));", `        scene.decorate(button, 'control', active ? 'active'
          : pending === move.id || (state.settle && move.i === state.command) ? 'queued' : 'idle');
        button.setAttribute('aria-pressed', String(active));`);
  patch("  if (dirty) updateHud();", `  if (dirty) updateHud();
  audio.reveal(visibleElapsed - actionAt, reducedMotion.matches || fast);`);
  patch("    motion: !reducedMotion.matches,", "    revealAge: visibleElapsed - actionAt,\n    motion: !reducedMotion.matches,");
  patch("  if (event !== 'step') {", `  if (event !== 'step') {
    audio.reset();`);
  patch("  if (sound && engine.S.notice) playCue(game.status() === 'won' ? 'won' : engine.S.ok ? 'good' : 'miss');",
    "  if (ownStep) audio.resolve(engine.S, game.status(), config);");
  patch("  if (sound) playCue('good');", "  audio.toggle(sound);");
  patch("await scene.mount($('canvas'), palette);", `await scene.mount($('canvas'), palette);
for (const selector of ['#mast h1', '#mast .subtitle', '#mast .goal', '#ready', '#end', '#menu']) {
  scene.decorate($(selector), 'panel', 'idle');
}`);
  return source;
}

export function conveyorFiles(family, root, config, theme, options, styleFiles, dependencies) {
  if (options.pack !== undefined && !looks.includes(options.pack)) throw new Error('Conveyor looks: ' + looks.join(', '));
  if (options.pack !== undefined) theme = { ...theme, pack: options.pack };
  const packs = path.join(dependencies.repo, 'harness/kits/style-packs');
  const adapter = looks.includes(theme.pack) ? theme.pack : 'ink-and-paper';
  const pack = JSON.parse(read(path.join(packs, theme.pack, 'pack.json')));
  const conveyorStyle = (selectedTheme, def) => {
    const style = styleFiles(selectedTheme, def);
    // The ink pack's 2.5D drawing vocabulary has a Canvas implementation.
    return pack.id === 'ink-and-paper' ? { ...style, pack: { ...pack, dimension: '2d' } } : style;
  };
  const files = actionFiles(family, root, config, theme, options, conveyorStyle, dependencies);
  files['game/style-pack/pack.json'] = json(pack);
  const archive = options.pack === undefined;
  const manifest = JSON.parse(files['ga.json']);
  manifest.template = 'conveyor-action';
  if (theme.id === 'orchard-apple-sort') manifest.catalogue.setting = 'XXX';
  if (!archive) {
    const ledger = JSON.parse(files['game/assets/manifest.json']);
    ledger.assets = ledger.assets.filter((asset) => !asset.path.startsWith('art/'));
    files['game/assets/manifest.json'] = json(ledger);
    for (const file of Object.keys(files)) if (file.startsWith('game/assets/art/')) delete files[file];
    manifest.art.line = 'open';
  } else {
    const ledger = JSON.parse(files['game/assets/manifest.json']);
    ledger.assets = ledger.assets.filter((asset) => asset.path !== 'art/cast.webp');
    delete files['game/assets/art/cast.webp'];
    files['game/assets/manifest.json'] = json(ledger);
  }
  files['ga.json'] = json(manifest);
  files['game/runtime.js'] = sortRuntime(files['game/runtime.js']);
  files['game/index.html'] = files['game/index.html']
    .replace('</head>', '  <link rel="stylesheet" href="look-packs/_shared/look/overlay.css">\n' +
      '  <link rel="stylesheet" href="look-packs/' + adapter + '/look.css">\n</head>')
    .replace('<p class="history-label" data-ga-history-label></p>',
      '<details class="result-history"><summary id="history-label" data-ga-history-label></summary>')
    .replace('<ol id="run-history" data-ga-history></ol>',
      '<ol id="run-history" data-ga-history tabindex="0" aria-labelledby="history-label"></ol></details>')
    .replace('    <button type="button" class="ga-button" data-primary data-ga-ui="restart"',
      '    <div class="result-actions"><button type="button" class="ga-button" data-primary data-ga-ui="restart"')
    .replace('id="end-reset" hidden></button>', 'id="end-reset" hidden></button></div>');
  files['game/art-settings.js'] = 'export default ' + json({ art: theme.art, archive });
  files['game/data/content.json'] = json(topicFor(theme));
  files['game/sort-sound.mjs'] = local('game/sort-sound.mjs');
  delete files['game/draw.js'];
  delete files['game/sound.js'];
  return stagePackAudio(pack, { ...files, ...lookFiles(packs, adapter, pack.motion) });
}
