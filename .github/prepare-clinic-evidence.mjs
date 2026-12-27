// Provision the trusted release inputs outside the game and site trees.
// The comparison images are never distributed with the game or checked into Git.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../gamehub/evidence/os-clinic/', import.meta.url));
const [root] = process.argv.slice(2);
if (!root) throw new Error('Expected an empty evidence root');
const dest = path.resolve(root, 'os-clinic');
mkdirSync(path.dirname(dest), { recursive: true });
mkdirSync(dest);
for (const dir of ['design', 'qa']) cpSync(path.join(source, dir), path.join(dest, dir), { recursive: true });
cpSync(path.join(source, 'frames'), path.join(dest, 'qa/art/r07'), { recursive: true });
mkdirSync(path.join(dest, 'design/refs'));
const sources = JSON.parse(readFileSync(path.join(source, 'sources.json'), 'utf8'));
for (const [id, { url, sha256 }] of Object.entries(sources)) {
  if (!/^\d+$/.test(id) || !url.startsWith(`https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${id}/`)) {
    throw new Error('Unexpected reference source');
  }
  const bytes = execFileSync('curl', ['-qfsS', '--retry', '2', '--max-time', '20', url]);
  if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw new Error(`Reference changed for ${id}`);
  writeFileSync(path.join(dest, 'design/refs', id + '.jpg'), bytes);
}

// Goldfish in the Machine ships separately. Keep its play-first decision and
// audio route available for fresh CI runs, and its report for catalogue builds.
const goldfish = 'ai-under-the-hood';
// The submitted evidence digest includes pr-shots (release-evidence e5d475f).
cpSync(path.resolve(source, '..', goldfish), path.resolve(root, goldfish), { recursive: true });
