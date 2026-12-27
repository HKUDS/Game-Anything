import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { digest, registry, requireThat } from './contracts.mjs';
import { changeFiles, outputMap, previewFiles } from './transaction.mjs';
import { atomic, snapshot, store } from './files.mjs';
export { digest, objectSchema, requireThat, slots } from './contracts.mjs';

const version = '1.1.0';
const support = ['inspect', 'plan', 'apply', 'verify', 'revert', 'run'];
const builtin = (slot, operations) => ({ schema: 'ga.plugin/1', slot, id: slot, version, operations });

export function createHost({ plugins = [], dataDir } = {}) {
  const { capabilities, invoke, engines } = registry(plugins);
  function discover() {
    const result = capabilities();
    result.modules[0].plugins.unshift(builtin('project', support));
    result.modules.at(-1).plugins.unshift(builtin('integration', ['discover', 'invoke']));
    return structuredClone(result);
  }
  function open(dir) {
    const root = fs.realpathSync(dir);
    const names = fs.readdirSync(root);
    const matches = [];
    for (const { manifest, adapter } of engines.values()) {
      const info = adapter.discover({ names, read: name => snapshot(root, name).bytes.toString() });
      if (info) matches.push({ manifest, adapter, info });
    }
    requireThat(matches.length === 1, matches.length ? 'Ambiguous project' : 'No installed adapter matches', 3);
    const { manifest, adapter, info } = matches[0];
    const { edits, cases, ...identity } = info;
    const project = { ...identity, adapter: manifest.id, version: manifest.version, platform: process.platform };
    const availableEdits = edits?.filter(key => plugins.some(p => {
      const [id, name] = key.split('.');
      return p.manifest.id === id && p.operations && Object.hasOwn(p.operations, name);
    }));
    const supported = Object.keys(adapter).filter(method => {
      if (method === 'runCase') return !cases || cases.length > 0;
      if (['preview', 'apply', 'saveReload'].includes(method)) return !availableEdits || availableEdits.length > 0;
      return true;
    });
    const journal = () => store(root, dataDir);
    function inspect() {
      return { schema: 'ga.project/1', root, project: structuredClone(project), supported: [...supported],
        ...(availableEdits && { edits: [...availableEdits] }), ...(cases && { cases: [...cases] }),
        editorState: 'unknown', warnings: ['Save and close the editor before changing files.'] };
    }
    function plan(tool, operation, inputs) {
      const key = tool + '.' + operation;
      requireThat(!availableEdits || availableEdits.includes(key), 'Operation unavailable for this project', 3);
      const request = invoke(tool, operation, inputs);
      requireThat(adapter.preview && adapter.apply && adapter.saveReload, 'No preview adapter', 3);
      const version = plugins.find(p => p.manifest.id === tool).manifest.version;
      const descriptor = { id: tool, version, operation };
      return previewFiles({ root, project, adapter, journal, inputs, request, tool: descriptor });
    }

    function change(action, id, proposal) {
      const db = journal();
      function checkTool(p, key) {
        requireThat(!availableEdits || availableEdits.includes(key), 'Edit handler unavailable', 3);
        requireThat(plugins.some(x => x.manifest.id === p.tool.id && x.manifest.version === p.tool.version)
          && isDeepStrictEqual(invoke(p.tool.id, p.tool.operation, p.inputs), p.operations[0]), 'Tool changed', 4);
      }
      return db.locked(() => changeFiles({ root, project, adapter, db, checkTool, action, id, proposal }));
    }
    function run(name, { trusted = false, change } = {}) {
      requireThat(trusted === true, 'Run requires a reviewed, trusted project', 3);
      requireThat(adapter.runCase && (!cases || cases.includes(name)), 'Case unavailable for this project', 3);
      const db = journal();
      return db.locked(() => {
        const id = randomUUID();
        const folder = path.join(db.folder, id);
        fs.mkdirSync(folder);
        const evidence = path.join(folder, 'result.json');
        try {
          const inputs = new Map();
          if (change !== undefined) {
            const { plan, state } = db.load(change);
            requireThat(state === 'applied' && plan.id === change && isDeepStrictEqual(plan.project, project),
              'Change is not applied to this project', 4);
            const outputs = outputMap(plan);
            for (const ref of plan.preconditions) {
              const current = snapshot(root, ref.path);
              const expected = outputs.get(ref.path) ?? ref.digest;
              requireThat(current.digest === expected, 'Changed ' + ref.path, 4);
              inputs.set(ref.path, current.bytes);
            }
          }
          const used = new Set();
          const result = adapter.runCase(name, folder, filename => {
            if (change === undefined) return snapshot(root, filename).bytes;
            requireThat(inputs.has(filename), 'Unpinned case input ' + filename, 4);
            used.add(filename);
            return Buffer.from(inputs.get(filename));
          });
          requireThat(used.size === inputs.size, 'Case did not exercise the pinned file set', 5);
          const report = { ...result, id, change, schema: 'ga.result/1', project: structuredClone(project), status: 'passed',
            toolVersion: manifest.version, inputDigest: digest(name), changed: [], warnings: [], recovery: null,
            artifacts: [evidence, ...result.artifacts] };
          atomic(evidence, JSON.stringify(report, null, 2));
          return report;
        } catch (error) {
          atomic(evidence, JSON.stringify({ id, change, status: 'failed', message: error.message }));
          error.message += ' See ' + evidence;
          throw error;
        }
      });
    }
    return { inspect, plan, apply: p => change('apply', p?.id, p),
      verify: id => change('verify', id), revert: id => change('revert', id), run };
  }
  return { discover, invoke, open };
}
