import { staged, preview } from '../core/staged.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createHost, digest, requireThat } from '../core/index.mjs';
import { atomic, file, fileDigest, store } from '../core/files.mjs';
import { changeFiles, outputMap } from '../core/transaction.mjs';
import { actions, prepare, settings, unity } from './request.mjs';
import { dependencies, describe, inventory, records, toggle } from './source.mjs';
import { executeEditor } from './engine.mjs';

const discovery = createHost({ plugins: [unity] });
const tool = { id: 'unity', operation: 'edit', version: unity.manifest.version };
function checkTool(p) {
  requireThat(p.tool.id === tool.id && p.tool.version === tool.version && p.tool.operation === tool.operation &&
    p.scope.length === 1 && (p.scope[0] === settings || (p.scope[0] === p.inputs.asset &&
      /^Assets\/.+\.(unity|prefab|asset)$/.test(p.scope[0]))), 'Invalid Unity preview', 4);
}


export function openUnity(dir, { dataDir, trusted = false } = {}) {
  const root = fs.realpathSync(dir);
  function execute(action, options = {}) {
    requireThat(Object.hasOwn(actions, action), 'Unknown Unity operation');
    const info = discovery.open(root).inspect();
    const { project } = info;
    const files = inventory(root);
    if (action === 'inspect') return { ...info, files, commands: Object.keys(actions), ...describe(root, files) };
    if (action === 'records') return records(root, files, options.asset);
    if (action === 'deps') return dependencies(root, files, options.asset);
    if (actions[action][2]) requireThat(trusted === true, 'Requires --trusted-package', 3);
    const db = store(root, dataDir);
    return db.locked(() => {
      if (['apply','verify','revert'].includes(action)) {
        const proposal = action === 'apply' ? options.plan : undefined;
        const id = action === 'apply' ? proposal?.id : options.change;
        const { plan } = db.load(id);
        checkTool(plan);
        if (action !== 'verify') requireThat(!fs.existsSync(path.join(root, 'Temp', 'UnityLockfile')), 'Close Unity first', 4);
        const baseline = new Set(plan.preconditions.map(ref => ref.path));
        if (action !== 'revert') requireThat(files.length === baseline.size && files.every(f => baseline.has(f)),
          'Project file set changed', 4);
        return changeFiles({ root, project, adapter: staged(db), db, checkTool, action, id, proposal });
      }
      const req = prepare(action, options, files);
      if (action === 'build' && options.runtime === true) req.runtime = true;
      if (action === 'build' && options.target!==undefined) {
        requireThat(['darwin','linux','win32'].includes(options.target) &&
          (!req.runtime || options.target===process.platform),'Invalid standalone build target');
        req.target=options.target;
      }
      const hashes = Object.fromEntries(files.map(n => [n, fileDigest(file(root, n))]));
      if (action === 'settings') return preview(tool, root, project, db, hashes, options.input, toggle(root, files, options.input));
      if (options.change !== undefined) {
        const { plan, state } = db.load(options.change);
        checkTool(plan);
        const outputs = outputMap(plan);
        requireThat(plan.id === options.change && state === 'applied' && files.length === plan.preconditions.length &&
          plan.preconditions.every(r => hashes[r.path] === (outputs.get(r.path) ?? r.digest)), 'Source changed', 4);
      }
      const id = randomUUID();
      const folder = path.join(db.folder, id);
      const copy = path.join(folder, 'project');
      const report = path.join(folder, 'result.json');
      fs.mkdirSync(folder);
      const evidence = { schema: 'ga.unity.result/1', id, action,
        ...(options.change !== undefined ? { change: options.change } : {}), sourceDigest: digest(hashes),
        engine: project.editor, artifacts: [report] };
      try {
        const result = executeEditor({ root, folder, copy, hashes, req, evidence });
        const value = action === 'plan' ? preview(tool, root, project, db, hashes, options.input, result)
          : { ...evidence, status: 'passed', result };
        atomic(report, JSON.stringify(value, null, 2));
        return value;
      } catch (error) {
        atomic(report, JSON.stringify({ ...evidence, status: 'failed', message: error.message }));
        error.message += ' See ' + folder;
        throw error;
      } finally { fs.rmSync(copy, { recursive: true, force: true }); }
    });
  }
  return { execute, ...Object.fromEntries(Object.keys(actions).map(key => [key, options => execute(key, options)])) };
}
