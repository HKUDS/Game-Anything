import { readFileSync } from 'node:fs';
import { stagePackAudio } from '../../audio/stage.mjs';

export const nativeLooks = ['clay-stopmotion', 'low-poly-diorama', 'toon-3d', 'voxel-workshop'];
const read = (relative) => readFileSync(new URL(relative, import.meta.url), 'utf8');
export const nativeManifest = (id) => JSON.parse(read('../../../' + id + '/pack.json'));

export function stageThreeLook(files, lookId, fallback, roles) {
  const id = nativeLooks.includes(lookId) ? lookId : fallback;
  const pack = nativeManifest(id);
  const rolesSource = JSON.stringify(roles.map(([method, role]) => ({ method, role })));
  const topic = Object.fromEntries(roles.map(([, role, en, zh]) => [role, {
    noun: { en, 'zh-CN': zh }, visual: { symbol: role },
  }]));
  const entries = {
    '_shared/draw.mjs': read('../../draw.mjs'),
    '_shared/recipes.mjs': read('../../recipes.mjs'),
    '_shared/look/content.mjs': read('../content.mjs'),
    '_shared/look/presentation.mjs': read('../presentation.mjs'),
    '_shared/look/index.mjs': read('../index.mjs'),
    '_shared/look/three/index.mjs': read('./index.mjs'),
    '_shared/look/three/pack.mjs': read('./pack.mjs'),
    '_shared/look/three/audio.mjs': read('./audio.mjs'),
    '_shared/look/three/overlay.css': read('./overlay.css'),
    [id + '/look.mjs']: read('../../../' + id + '/look.mjs'),
  };
  return stagePackAudio(pack, {
    ...files,
    ...Object.fromEntries(Object.entries(entries).map(([file, body]) => ['game/look-packs/' + file, body])),
    'game/data/content.json': files['game/data/content.json'] ?? JSON.stringify({ roles: topic }, null, 2) + '\n',
    'game/art-look.js': `import pack from './look-packs/${id}/look.mjs';
import { createThreeLook, createThreeOverlay } from './look-packs/_shared/look/three/index.mjs';
import { createSceneAudio } from './look-packs/_shared/look/three/audio.mjs';
import topic from './data/content.json' with { type: 'json' };
import { createContentBindings } from './look-packs/_shared/look/content.mjs';
import { createPresentation } from './look-packs/_shared/look/presentation.mjs';
export const makeAudio = (playing, paused) => createSceneAudio(async () => {
  const [{ createPackAudio }, { default: cues }] = await Promise.all([import('./audio/mixer.mjs'), import('./audio/cues.mjs')]);
  return createPackAudio(cues);
}, playing, paused);
export const profile = pack.profile;
export const roles = ${rolesSource};
const content = createContentBindings(topic, { required: roles.map(({ role }) => role) });
const presentation = createPresentation(content, { motion: ${JSON.stringify(pack.motion)} }, pack.presentation);
export const sceneEvent = (id, kind, objectRole, x, y, z, state) =>
  presentation.event({ id, kind, objectRole, at: { x, y, z }, state, space: 'world' });
export const sampleEvent = presentation.sample;
export const look = createThreeLook(pack);
export const newLook = (THREE, scene) => createThreeLook(pack, { THREE, scene, content });
export const overlay = () => createThreeOverlay(pack, document.querySelector('#stage'));
export const bindLook = (look) => { window.__GA_LOOK__ = look; return look; };
`,
    'game/index.html': String(files['game/index.html']).replace('</head>',
      '  <link rel="stylesheet" href="look-packs/_shared/look/three/overlay.css">\n</head>'),
  });
}
