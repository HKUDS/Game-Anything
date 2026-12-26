import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createHost, digest, requireThat } from '../core/index.mjs';
import { atomic, file, fileDigest, store } from '../core/files.mjs';
import { changeFiles, outputMap, previewFiles } from '../core/transaction.mjs';
import { createGodot } from '../godot-adapter.mjs';
import { actions, native, prepare, relative } from './request.mjs';
import { preserveUIDs } from './preserve.mjs';
import { session } from './engine.mjs';

const tool = { id: 'godot', operation: 'edit', version: '1.0.0' };
const discovery = createHost({ plugins: [createGodot()] });

function inventory(root) {
  const files = [];
  function walk(dir, prefix) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || ['node_modules', 'export_credentials.cfg'].includes(entry.name)) continue;
      const name = prefix + entry.name;
      requireThat(!entry.isSymbolicLink(), 'Linked project entry ' + name, 4);
      if (entry.isDirectory()) walk(path.join(dir, entry.name), name + '/');
      else if (entry.isFile()) files.push(name);
    }
  }
  walk(root, '');
  return files.sort();
}

function checkTool(p) {
  requireThat(p.tool.id === tool.id && p.tool.operation === tool.operation &&
    p.tool.version === tool.version && p.scope.length === 1 &&
    p.scope[0] === relative(p.inputs.scene) && p.scope[0].endsWith('.tscn'), 'Not a Godot scene preview', 4);
}

// Godot generates resource IDs while saving. Apply exactly the validated bytes,
// never rerun scene generation when the author accepts a preview.
function staged(db) {
  return {
    apply(_bytes, request) {
      requireThat(/^[a-f0-9]{64}$/.test(request.output), 'Invalid staged output', 6);
      return fs.readFileSync(file(db.folder, request.output + '.tscn'));
    },
    saveReload(bytes, request) { return digest(bytes) === request.output; },
  };
}

function preview({ root, project, db, req, files, copy, engine, hashes, folder }) {
  const name = relative(req.scene);
  requireThat(files.includes(name), 'Missing scene ' + name);
  if (req.sceneDigest) requireThat(req.sceneDigest === hashes[name], 'Scene changed since survey, run it again', 4);
  const scene = file(copy, name);
  const original = fs.readFileSync(scene, 'utf8');
  const result = engine.query(req);
  requireThat(result.expected.length === req.ops.length, 'Incomplete edit', 5);
  const savedText = fs.readFileSync(file(copy, name), 'utf8');
  const text = preserveUIDs(original, savedText);
  if (text !== savedText) fs.writeFileSync(scene, text);
  const output = Buffer.from(text);
  engine.query({ action: 'reload', scene: req.scene, checks: result.expected, layout: result.layout });
  const hash = digest(output);
  requireThat(digest(fs.readFileSync(file(copy, name))) === hash, 'Scene changed during reload', 5);
  const saved = path.join(db.folder, hash + '.tscn');
  atomic(saved, output);
  const adapter = { ...staged(db), preview: () => ({
    target: name, dependencies: files.filter(f => f !== name),
    diff: { nodes: result.edits, engine: engine.version, stagedScene: saved, log: path.join(folder, 'godot.log') },
    checks: ['packed-scene-save', 'fresh-engine-reload', 'node-ownership', 'file-digest'],
  }) };
  const plan = previewFiles({ root, project, adapter, journal: () => db, inputs: req, tool,
    request: { output: hash, engine: engine.version } });
  requireThat(plan.preconditions.every(ref => hashes[ref.path] === ref.digest), 'Project changed during preview', 4);
  return plan;
}

export function openGodot(dir, { dataDir, trusted = false } = {}) {
  const root = fs.realpathSync(dir);
  const inspect = () => discovery.open(root).inspect();
  function execute(action, options = {}) {
    requireThat(Object.hasOwn(actions, action), 'Unknown Godot operation');
    const info = inspect();
    const { project } = info;
    if (action === 'inspect') return { ...info, files: inventory(root), commands: Object.keys(actions) };
    if (native.has(action)) requireThat(trusted === true, 'Engine execution requires --trusted-package', 3);
    const db = store(root, dataDir);
    return db.locked(() => {
      if (!native.has(action)) {
        const proposal = action === 'apply' ? options.plan : undefined;
        const id = action === 'apply' ? proposal?.id : options.change;
        const entry = db.load(id);
        checkTool(entry.plan);
        if (action !== 'revert') {
          const baseline = new Set(entry.plan.preconditions.map(ref => ref.path));
          const files = inventory(root);
          requireThat(files.length === baseline.size && files.every(name => baseline.has(name)), 'Project file set changed', 4);
        }
        return changeFiles({ root, project, adapter: staged(db), db, checkTool, action, id, proposal });
      }
      const req = prepare(action, options);
      const id = randomUUID();
      const folder = path.join(db.folder, id);
      const copy = path.join(folder, 'project');
      const report = path.join(folder, 'result.json');
      fs.mkdirSync(folder, { mode: 0o700 });
      fs.mkdirSync(copy);
      try {
        const files = inventory(root);
        const hashes = Object.create(null);
        for (const name of files) {
          const dest = path.join(copy, name);
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.copyFileSync(file(root, name), dest, fs.constants.COPYFILE_EXCL);
          hashes[name] = fileDigest(dest);
        }
        requireThat(hashes['project.godot'] === project.configDigest, 'Project settings changed', 4);
        if (options.change !== undefined) {
          const { state, plan } = db.load(options.change);
          checkTool(plan);
          const outputs = outputMap(plan);
          requireThat(plan.id === options.change && state === 'applied' && files.length === plan.preconditions.length &&
            plan.preconditions.every(ref => hashes[ref.path] === (outputs.get(ref.path) ?? ref.digest)),
          'Source differs from applied change', 4);
        }
        if (action === 'export' && options.runtime === true) {
          fs.copyFileSync(new URL('../../runtime/GaRuntime.gd',import.meta.url),path.join(copy,'GaRuntime.gd'),fs.constants.COPYFILE_EXCL);
          const cfg = path.join(copy,'project.godot');
          fs.appendFileSync(cfg,'\n[autoload]\nGaRuntime="*res://GaRuntime.gd"\n');
        }
        const engine = session(folder, copy);
        engine.importProject();
        let result;
        if (action === 'plan') {
          result = preview({ root, project, db, req, files, copy, engine, hashes, folder });
          atomic(report, JSON.stringify(result, null, 2));
          return result;
        }
        if (action === 'import') {
          const imported = path.join(copy, '.godot/imported');
          result = { scanned: files.length, imported: fs.existsSync(imported) ? fs.readdirSync(imported) : [] };
        } else if (action === 'build' || action === 'export') result = engine.build(action, options.preset);
        else {
          if (action === 'capture') req.output = path.join(folder, 'frame.png');
          if (action === 'deps' || action === 'check') req.files = files.map(f => 'res://' + f);
          result = engine.query(req);
          if (action === 'capture') {
            requireThat(fs.statSync(req.output).size > 0, 'No screenshot', 5);
            engine.artifacts.push(req.output);
          }
        }
        const evidence = { schema: 'ga.godot.result/1', id, action, status: 'passed', engine: engine.version,
          change: options.change, sourceDigest: digest(hashes), artifacts: [report, ...engine.artifacts], ...result };
        atomic(report, JSON.stringify(evidence, null, 2));
        return evidence;
      } catch (error) {
        atomic(report, JSON.stringify({ id, action, status: 'failed', message: error.message }));
        error.message += ' See ' + folder;
        throw error;
      } finally { fs.rmSync(copy, { recursive: true, force: true }); }
    });
  }
  return { execute, ...Object.fromEntries(Object.keys(actions).map(key => [key, options => execute(key, options)])) };
}
