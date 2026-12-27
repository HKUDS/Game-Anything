import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { engineInventory } from '../doctor-engines.mjs';
import { digest, requireThat } from './core/index.mjs';

function runCase(scenario, name, folder, read) {
  const inputs = new Map();
  const engine = engineInventory({ godotOnly: true }).godot;
  requireThat(engine?.supported, 'Set GA_GODOT to a standard Godot 4.3+ executable', 3);
  const files = {};
  for (const file of scenario.files) {
    const bytes = read(file);
    inputs.set(file, bytes);
    files[file] = digest(bytes);
    fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
    fs.writeFileSync(path.join(folder, file), bytes, { flag: 'wx' });
  }
  const args = ['--headless', '--path', folder, ...scenario.args];
  const result = spawnSync(engine.bin, args, { cwd: folder, encoding: 'utf8', timeout: 20000 });
  const log = path.join(folder, 'godot.log');
  fs.writeFileSync(log, [result.stdout, result.stderr, result.error?.message].join('\n'));
  requireThat(result.error?.code !== 'ETIMEDOUT', 'Godot timed out', 7);
  requireThat(result.status === 0 && !/ERROR:/.test(result.stderr), 'Godot execution failed', 5);
  const event = scenario.verify(result.stdout, file => inputs.get(file));
  requireThat(event && Object.getPrototypeOf(event) === Object.prototype, 'Native case returned no evidence', 5);
  return { engine: engine.version, args, files, buildDigest: digest(files), checks: [name], event, artifacts: [log] };
}

// Only host code supplies handlers and process arguments. Project files are data during discovery.
export function createGodot({ edits = {}, cases = {} } = {}) {
  for (const [key, edit] of Object.entries(edits)) {
    requireThat(/^[a-z][a-z0-9-]*\.[a-z][a-zA-Z0-9]*$/.test(key) &&
      ['matches', 'preview', 'apply', 'saveReload'].every(method => typeof edit[method] === 'function'),
      'Invalid Godot edit ' + key);
  }
  for (const [name, scenario] of Object.entries(cases)) {
    requireThat(typeof scenario.matches === 'function' && typeof scenario.verify === 'function' &&
      Array.isArray(scenario.args) && Array.isArray(scenario.files) && scenario.files.includes('project.godot'),
      'Invalid Godot case ' + name);
  }
  const available = (handlers, context) => Object.keys(handlers).filter(id => handlers[id].matches(context) === true);
  const adapter = {
    discover({ names, read }) {
      if (!names.includes('project.godot')) return null;
      const config = read('project.godot');
      const entry = config.match(/^run\/main_scene="(.+)"$/m)?.[1] ?? null;
      const context = { entry, names };
      return { entry, edits: available(edits, context), cases: available(cases, context),
        features: config.match(/^config\/features=PackedStringArray\("([^"]+)"/m)?.[1] ?? null,
        configDigest: digest(config) };
    },
  };
  if (Object.keys(edits).length) {
    for (const method of ['preview', 'apply', 'saveReload']) {
      adapter[method] = (a, b, key, file) => edits[key][method](a, b, file);
    }
  }
  if (Object.keys(cases).length) adapter.runCase = (name, folder, read) => runCase(cases[name], name, folder, read);
  return { manifest: { schema: 'ga.plugin/1', id: 'godot', slot: 'godot', version: '1.1.0' }, adapter };
}
