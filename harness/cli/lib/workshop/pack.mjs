// Materialize a local, dependency-free SDK for one consumer. No registry access.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { modules } from './catalog.mjs';
import { recipes } from './knowledge.mjs';
const root = fileURLToPath(new URL('../../../../', import.meta.url));
const lib = 'harness/cli/lib/workshop/';
export function pack(tool, destination) {
  if (!Object.hasOwn(modules, tool) || !destination)
    throw Error('Usage: node pack.mjs ' + Object.keys(modules).join('|') + ' NEW_DIRECTORY');
  const dir = path.resolve(destination);
  const entry = lib + tool + '.mjs';
  const files = new Set([
    'LICENSE',
    entry,
    lib + 'cli.mjs',
    lib + 'catalog.mjs',
    lib + 'standalone.mjs',
    lib + 'README.md',
  ]);
  const exports = { '.': './' + entry };
  if (['knowledge', 'npc', 'collab'].includes(tool)) files.add(lib + 'game-files.mjs');
  if (['knowledge', 'npc'].includes(tool)) files.add(lib + 'browser-recipes.mjs');
  if (tool === 'npc') {
    exports['./env'] = './harness/cli/lib/env.mjs';
    for (const p of [
      lib + 'simulation.mjs',
      lib + 'controller.mjs',
      lib + 'browser-games.mjs',
      lib + 'strategies.mjs',
      lib + 'playbooks.mjs',
      ...['genetics', 'orbit', 'objection', 'pharma', 'triage'].map(
        (id) => 'games/' + id + '/agents/informed.mjs',
      ),
      'harness/cli/lib/env.mjs',
      'harness/agent-api/js/renovation.mjs',
      'harness/agent-api/js/env-runtime.mjs',
      'harness/agent-api/js/env-pixels.mjs',
      'harness/core/package-file.mjs',
    ])
      files.add(p);
  }
  if (tool === 'knowledge') {
    files.add(lib + 'game-recipes.mjs');
    files.add(lib + 'playbooks.mjs');
    for (const recipe of recipes) {
      for (const file of recipe.sources) files.add(file);
    }
  }
  if (tool === 'backend' || tool === 'liveops') files.add(lib + 'store.mjs');
  if (tool === 'backend') {
    files.add('harness/cli/lib/author/online/authority.mjs');
    files.add('harness/cli/lib/author/online/client.mjs');
    files.add(lib + 'client.mjs');
    exports['./client'] = './' + lib + 'client.mjs';
    exports['./online'] = './harness/cli/lib/author/online/client.mjs';
  }
  if (tool === 'collab') files.add(lib + 'ci.mjs');
  const examples = {
    collab: ['garden'],
    liveops: ['events', 'report', 'sale', 'restore'],
    npc: ['squad'],
    knowledge: ['search', 'request'],
  };
  for (const example of examples[tool] ?? []) files.add(lib + 'examples/' + example + '.json');
  fs.mkdirSync(dir);
  try {
    for (const p of files) {
      const dest = path.join(dir, p);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(path.join(root, p), dest, fs.constants.COPYFILE_EXCL);
    }
    const pkg = {
      name: '@game-anything/' + tool,
      version: '1.0.0',
      private: true,
      license: 'MIT',
      type: 'module',
      exports,
      bin: { ['ga-' + tool]: lib + 'standalone.mjs' },
      engines: { node: ['backend', 'liveops'].includes(tool) ? '>=22.13.0' : '>=20.10.0' },
    };
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');
    fs.chmodSync(path.join(dir, lib, 'standalone.mjs'), 0o755);
    return { directory: dir, ...pkg };
  } catch (e) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw e;
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  console.log(JSON.stringify(pack(...process.argv.slice(2))));
