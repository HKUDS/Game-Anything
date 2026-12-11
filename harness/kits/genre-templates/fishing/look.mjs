import { readFileSync } from 'node:fs';
import path from 'node:path';

export const roles = {
  background: { 'fishing-shore': [], 'fishing-current': [] },
  tile: { 'fishing-deck': [], 'fishing-habitat': ['shallow', 'deep'] },
  entity: { 'fishing-reel': [], 'fishing-float': ['drift', 'nibble'], 'fishing-fish': ['fight', 'landed', 'specimen'],
    'fishing-bait': [], 'fishing-depth': [], 'fishing-lantern': [] },
  link: { 'fishing-rod': ['slack', 'loaded'], 'fishing-line': ['slack', 'loaded', 'danger'] },
  surface: { 'fishing-board': [], 'fishing-dialog': [], 'fishing-note': [], 'fishing-mast': [], 'fishing-controls': [] },
  meter: { 'fishing-scale': [], 'fishing-stat': [], 'fishing-tension': ['ok', 'danger'] },
  hint: { 'fishing-rings': [], 'fishing-action': ['normal', 'primary'], 'fishing-label': [], 'fishing-delta': [] },
  effect: { 'fishing-ripple': ['nibble', 'bite', 'fight', 'landed'], 'fishing-net': [],
    presentation: ['contact', 'rejected-action', 'transfer', 'state-change', 'terminal-payoff'] },
};

export function fishingLookFiles(repo, pack, ported, locales) {
  const folder = path.join(repo, 'harness/kits/style-packs');
  const modules = ['_shared/draw.mjs', '_shared/recipes.mjs', '_shared/look/index.mjs', '_shared/look/geometry.mjs',
    '_shared/look/content.mjs', '_shared/look/presentation.mjs', '_shared/look/overlay.css'];
  if (ported) modules.push(pack.id + '/look.mjs', pack.id + '/look.css', pack.id + '/look/fishing.mjs');
  const adapter = ported
    ? `import { pack as base } from './look-packs/${pack.id}/look.mjs';
import { painters } from './look-packs/${pack.id}/look/fishing.mjs';`
    : "import { base, painters } from './legacy-look.js';";
  const names = (key) => Object.fromEntries(Object.entries(locales).map(([lang, table]) => [lang, table[key]]));
  const topic = {
    roles: {
      'fishing-float': { noun: { en: 'Float', 'zh-CN': '浮漂' }, visual: { symbol: 'float-rig' },
        cues: { load: { text: names('load') } } },
      'fishing-fish-0': { noun: names('fish0'), visual: { symbol: 'bluegill' }, cues: { released: { text: names('landed') } } },
      'fishing-fish-1': { noun: names('fish1'), visual: { symbol: 'catfish' }, cues: { released: { text: names('landed') } } },
    },
  };
  return {
    ...Object.fromEntries(modules.map((file) => ['game/look-packs/' + file, readFileSync(path.join(folder, file), 'utf8')])),
    'game/data/content.json': JSON.stringify(topic, null, 2) + '\n',
    'game/art-look.js': `import { createLook, role } from './look-packs/_shared/look/index.mjs';
import { createContentBindings } from './look-packs/_shared/look/content.mjs';
import { createPresentation } from './look-packs/_shared/look/presentation.mjs';
import topic from './data/content.json' with { type: 'json' };
${adapter}
export const roles = ${JSON.stringify(roles)};
const pack = { ...base };
for (const [method, entries] of Object.entries(roles)) {
  const fallback = base[method]?.fallback ?? (() => {});
  const declared = { ...base[method]?.roles };
  for (const [id, states] of Object.entries(entries)) {
    if (typeof painters[id] !== 'function') throw new Error('Missing fishing look role: ' + id);
    declared[id] = role(painters[id], states);
  }
  pack[method] = { fallback, roles: declared };
}
export const content = createContentBindings(topic, { required: Object.keys(topic.roles) });
export const presentation = createPresentation(content, { motion: ${JSON.stringify(pack.motion)} }, pack.presentation);
export const newLook = () => createLook(pack, { content });
export const look = newLook();
`,
  };
}
