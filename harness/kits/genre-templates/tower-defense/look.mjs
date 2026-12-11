import { readFileSync } from 'node:fs';
import path from 'node:path';

export const looks = ['cozy-pixel', 'ink-and-paper', 'bold-comic'];
const critical = ['machine-0', 'machine-1', 'cargo-0', 'cargo-1', 'receiver'];
const json = (data) => JSON.stringify(data, null, 2) + '\n';

export function artFiles(repo, pack, theme, locales) {
  const base = looks.includes(pack.id) ? pack.id : 'ink-and-paper';
  const files = ['_shared/draw.mjs', '_shared/recipes.mjs', '_shared/look/index.mjs', '_shared/look/geometry.mjs',
    '_shared/look/content.mjs', '_shared/look/presentation.mjs', '_shared/look/overlay.css',
    base + '/look.mjs', base + '/look.css', base + '/look/tower-defense.mjs'];
  const names = (key) => Object.fromEntries(Object.entries(locales).map(([locale, copy]) => [locale, copy[key]]));
  const bind = (noun, symbol, cues = {}) => ({ noun: names(noun), visual: { symbol }, cues });
  const parcel = theme.look === 'parcel';
  const content = { roles: {
    'machine-0': bind('tool0', 'separator-fan', { fit: { text: names('placedStation') } }),
    'machine-1': bind('tool1', 'separator-screen', { fit: { text: names('placedStation') } }),
    'cargo-0': bind('item0', parcel ? 'parcel' : 'flitter'),
    'cargo-1': bind('item1', parcel ? 'parcel' : 'clod'),
    receiver: bind('outlet', 'receiver', { result: { text: names('lossDeadline') } }),
  } };
  return {
    ...Object.fromEntries(files.map((file) => ['game/look-packs/' + file,
      readFileSync(path.join(repo, 'harness/kits/style-packs', file), 'utf8')])),
    'game/data/content.json': json(content),
    'game/look-roles.mjs': readFileSync(new URL('./game/look-roles.mjs', import.meta.url), 'utf8'),
    'game/art-look.js': `import { createLook, role } from './look-packs/_shared/look/index.mjs';
import { createContentBindings } from './look-packs/_shared/look/content.mjs';
import { createPresentation } from './look-packs/_shared/look/presentation.mjs';
import topic from './data/content.json' with { type: 'json' };
import { pack as base } from './look-packs/${base}/look.mjs';
import { painters } from './look-packs/${base}/look/tower-defense.mjs';
import { presentationStates, yardRoles } from './look-roles.mjs';
export { requirements } from './look-roles.mjs';
const pack = { ...base };
for (const [method, entries] of Object.entries(yardRoles)) {
  const declared = { ...base[method].roles };
  for (const [name, states] of Object.entries(entries)) {
    if (typeof painters[name] !== 'function') throw new Error('Missing tower-defense painter: ' + name);
    declared[name] = role(painters[name], states);
  }
  pack[method] = { ...base[method], roles: declared };
}
pack.effect.roles.presentation = role(base.effect.roles.presentation.paint, presentationStates);
export const content = createContentBindings(topic, { required: ${JSON.stringify(critical)} });
export const look = createLook(pack, { content });
export const portraitLook = createLook(pack, { content });
export const events = createPresentation(content, { motion: ${JSON.stringify(pack.motion)} }, pack.presentation);
export const settings = ${JSON.stringify({ look: theme.look })};
`,
  };
}
