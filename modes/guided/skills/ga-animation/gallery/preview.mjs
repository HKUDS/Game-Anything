import { cp, mkdir, mkdtemp } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../../../../harness/core/runtime.mjs';
import { buildStyleGallery } from '../../../../../harness/cli/lib/styles.mjs';

const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const temporary = path.join(root, '.ga-tmp');
await mkdir(temporary, { recursive: true });
const preview = await mkdtemp(path.join(temporary, 'motion-workshop-'));
const guided = path.join(preview, 'modes/guided');
await mkdir(guided, { recursive: true });
for (const dir of ['assets/three', 'vendor/three/addons']) {
  const relative = path.join('modes/guided/starters/3d/game', dir);
  await cp(path.join(root, relative), path.join(preview, relative), { recursive: true });
}
const { warnings } = await buildStyleGallery(root, { dest: path.join(guided, 'style-packs') });
for (const warning of warnings) console.warn(warning);
const skill = 'modes/guided/skills/ga-animation';
for (const dir of ['gallery', 'kit']) {
  await cp(path.join(root, skill, dir), path.join(preview, skill, dir), { recursive: true });
}
const server = await serve(preview);
console.log(server.base + '/' + skill + '/gallery/');
