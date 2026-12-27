// Read a game without executing project code. Only follow the project's real game directory.
import fs from 'node:fs';
import path from 'node:path';

export function gameFiles(dir) {
  if (!dir) throw Error('Supply --dir with a Game-Anything project');
  const root = fs.realpathSync(dir);
  const regular = (p) => {
    const stat = fs.lstatSync(path.join(root, p));
    if (!stat.isFile() || stat.nlink !== 1) throw Error('Expected a regular file: ' + p);
    return fs.readFileSync(path.join(root, p));
  };
  const raw = regular('ga.json'),
    manifest = JSON.parse(raw);
  if (
    !manifest.id ||
    !manifest.entry?.startsWith('game/') ||
    !fs.lstatSync(path.join(root, 'game')).isDirectory()
  )
    throw Error('Expected ga.json and a local game directory');
  return { root, manifest, raw, regular };
}

export function assetsFor(dir) {
  const { root, manifest } = gameFiles(dir);
  const files = [];
  function visit(folder) {
    for (const entry of fs
      .readdirSync(path.join(root, folder), { withFileTypes: true })
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      const file = folder + '/' + entry.name;
      if (entry.name.startsWith('.') || ['node_modules', '__pycache__'].includes(entry.name)) continue;
      if (entry.isDirectory()) visit(file);
      else if (entry.isFile() && fs.lstatSync(path.join(root, file)).nlink === 1) files.push(file);
      else throw Error('Linked or special asset: ' + file);
    }
  }
  visit('game');
  if (!files.includes(manifest.entry)) throw Error('Missing game entry');
  const assets = files.map((p) =>
    p === manifest.entry ? { path: p, deps: files.filter((f) => f !== p) } : { path: p },
  );
  const license = fs.lstatSync(path.join(root, 'LICENSE'), { throwIfNoEntry: false });
  if (license?.isFile() && license.nlink === 1) assets.push({ path: 'LICENSE' });
  // ga.json is metadata. A translation edit changes the playable entry, not the rule kernel.
  assets.push({ path: 'ga.json' });
  return { assets };
}

// Strip whitespace only outside strings. Parsing and serializing can round 64-bit asset IDs.
export function compact(bytes) {
  const text = bytes.toString('utf8');
  return Buffer.from(
    text.replace(/"(?:[^"\\]|\\.)*"|\s+/g, (part) => (part.startsWith('"') ? part : '')) + '\n',
  );
}
