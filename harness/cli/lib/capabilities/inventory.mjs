import { sources } from '../../../tools/art-kits/studio/library.js';
import { readFileSync } from 'node:fs';
import { regularFile, sha256 } from '../reuse-files.mjs';

export async function studioInventory(repo) {
  const license = { code: 'MIT', file: 'LICENSE' };
  if (!readFileSync(regularFile(repo, license.file), 'utf8').includes('MIT License')) throw Error('Check Studio license');
  return Object.entries(sources).flatMap(([group, items]) => {
    const file = 'harness/tools/art-kits/studio/' + group + '.js';
    const revision = sha256(readFileSync(regularFile(repo, file)));
    return items.map(item => ({ id: item.id, file, revision, license,
      entry: item.samples ? 'samples' : item.build ? 'build' : 'draw',
      dependencies: group === 'materials' ? ['THREE','harness/tools/art-kits/textures/textures.js']
        : item.samples ? [] : [item.build ? 'THREE' : 'CanvasRenderingContext2D'] }));
  });
}
