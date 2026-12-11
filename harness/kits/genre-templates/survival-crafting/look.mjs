import { readFileSync } from 'node:fs';
import path from 'node:path';

const roles = {
  background: { 'camp-terrain': [], 'camp-weather': ['exposed', 'sheltered'] },
  entity: { 'camp-shelter': ['playing', 'won', 'lost'], 'camp-stock': [],
    'camp-source': ['stocked', 'empty'], 'camp-worker': ['idle', 'work', 'celebrate', 'fail'],
    'camp-hearth': ['unlit', 'lit', 'warm'], 'camp-rest': [] },
  link: { 'camp-screen': ['unbuilt', 'exposed', 'sheltered'], 'camp-flag': ['east', 'west'] },
  tile: { 'camp-mat': ['unbuilt', 'built'] },
  meter: { 'camp-meter': ['normal', 'danger'] },
  hint: { 'camp-guide': [] },
  surface: { 'camp-control': ['normal', 'guided'], 'camp-panel': [] },
  effect: { 'camp-night': ['warm', 'cold'], 'camp-outcome': ['won', 'lost'],
    presentation: ['accepted', 'failed', 'won', 'lost'] },
};

export const requirements = Object.entries(roles).flatMap(([method, entries]) =>
  Object.entries(entries).map(([role, states]) => ({ method, role, states })));

export function stageLook(repo, pack, specialized) {
  const adapter = specialized ? pack.id : 'ink-and-paper';
  const files = ['_shared/draw.mjs', '_shared/recipes.mjs', '_shared/look/index.mjs', '_shared/look/geometry.mjs',
    '_shared/look/content.mjs', '_shared/look/presentation.mjs', adapter + '/look.mjs'];
  if (specialized) files.push('_shared/look/overlay.css', adapter + '/look.css', adapter + '/look/survival-crafting.mjs');
  return {
    ...Object.fromEntries(files.map((file) => ['game/look-packs/' + file,
      readFileSync(path.join(repo, 'harness/kits/style-packs', file))])),
    'game/art-look.js': `import { createLook, role } from './look-packs/_shared/look/index.mjs';
import { createContentBindings } from './look-packs/_shared/look/content.mjs';
import { createPresentation } from './look-packs/_shared/look/presentation.mjs';
import topic from './data/content.json' with { type: 'json' };
import { pack as base } from './look-packs/${adapter}/look.mjs';
import { painters } from '${specialized ? './look-packs/' + adapter + '/look/survival-crafting.mjs' : './legacy-look.js'}';
const pack = { ...base${specialized ? '' : ', resolution: 1'} };
for (const [method, entries] of Object.entries(${JSON.stringify(roles)})) {
  const definitions = { ...base[method].roles };
  for (const [name, states] of Object.entries(entries)) {
    const paint = ['meter', 'hint', 'surface'].includes(method) ? base[method].fallback : painters[name];
    if (typeof paint !== 'function') throw new Error('Missing survival-crafting look role: ' + name);
    definitions[name] = role(paint, states);
  }
  pack[method] = { ...base[method], roles: definitions };
}
export const content = createContentBindings(topic, { required: ['wood', 'fiber', 'haul', 'screen', 'mat', 'stoke', 'camp-shelter'] });
export const feedback = createPresentation(content, { motion: ${JSON.stringify(pack.motion)} }, pack.presentation);
export const look = createLook(pack, { content });
export const lookRoles = ${JSON.stringify(requirements)};
`,
  };
}

export function campContent(theme, tables) {
  const { terrain } = theme.art;
  const symbols = {
    wood: 'wood-bundle', fiber: terrain === 'slate' ? 'mineral-fiber' : 'reed-bundle',
    haul: 'supply-cache', screen: 'windbreak', mat: 'floor-mat', stoke: 'hearth', 'camp-shelter': 'shelter',
  };
  return { roles: Object.fromEntries(Object.entries(symbols).map(([id, symbol]) => {
    const key = id === 'camp-shelter' ? 'goal' : id;
    const noun = Object.fromEntries(Object.entries(tables).map(([lang, table]) => [lang,
      id === 'camp-shelter' ? (lang === 'en' ? 'Shelter' : '营地') : table[key]]));
    return [id, { noun, visual: { symbol } }];
  })) };
}
