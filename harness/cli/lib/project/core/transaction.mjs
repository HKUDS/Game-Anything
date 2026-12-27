import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { digest, requireThat } from './contracts.mjs';
import { atomic, file, fileDigest, snapshot } from './files.mjs';

const operationKey = tool => tool.id + '.' + tool.operation;
const summary = outputs => outputs.length === 1 ? outputs[0].digest : digest(outputs);

export function outputMap(plan) {
  if (plan.schema === 'ga.operation/1' && plan.scope.length === 1) {
    return new Map([[plan.scope[0], plan.outputDigest]]);
  }
  requireThat(plan.schema === 'ga.operation/2' && plan.outputs.length === plan.scope.length &&
    plan.outputs.every((o, i) => o.path === plan.scope[i]) && summary(plan.outputs) === plan.outputDigest,
    'Invalid output manifest', 6);
  return new Map(plan.outputs.map(o => [o.path, o.digest]));
}

export function previewFiles({ root, project, adapter, journal, inputs, request, tool }) {
  const key = operationKey(tool);
  const cache = new Map();
  function source(name) {
    if (!cache.has(name)) cache.set(name, snapshot(root, name));
    return cache.get(name);
  }
  const preview = adapter.preview(request, name => source(name).bytes.toString(), key);
  const { target, targets, dependencies, diff, checks } = preview;
  const scope = targets ?? [target];
  requireThat(Array.isArray(scope) && scope.length && !(target && targets), 'Expected one write scope');
  const paths = [...scope, ...dependencies];
  requireThat(paths.every(name => typeof name === 'string') && new Set(paths).size === paths.length, 'Invalid or duplicate path');
  const declared = new Set(paths);
  requireThat([...cache.keys()].every(name => declared.has(name)), 'Undeclared preview dependency');
  const preconditions = paths.map((name, i) => ({
    path: name, digest: i < scope.length || cache.has(name) ? source(name).digest : fileDigest(file(root, name)),
  }));
  const outputs = scope.map(name => {
    const bytes = adapter.apply(Buffer.from(source(name).bytes), request, key, name);
    requireThat(Buffer.isBuffer(bytes) && adapter.saveReload(bytes, request, key, name) === true, 'Invalid output ' + name, 5);
    return { path: name, digest: digest(bytes) };
  });
  const multi = scope.length > 1;
  const plan = { schema: multi ? 'ga.operation/2' : 'ga.operation/1', id: randomUUID(), tool,
    project: structuredClone(project), scope, inputs: structuredClone(inputs), inputDigest: digest(inputs),
    preconditions, operations: [request], diff, checks, outputDigest: summary(outputs), ...(multi && { outputs }) };
  const originals = scope.map(name => source(name).bytes.toString('base64'));
  journal().save({ plan, state: 'planned', ...(multi ? { originals } : { original: originals[0] }) });
  return plan;
}

const allowed = {
  apply: ['planned', 'applying', 'applied'],
  verify: ['applied'],
  revert: ['applied', 'applying', 'reverting', 'reverted'],
};

export function changeFiles({ root, project, adapter, db, checkTool, action, id, proposal }) {
  const entry = db.load(id);
  const p = entry.plan;
  const undo = action === 'revert', verify = action === 'verify';
  const done = undo ? 'reverted' : 'applied';
  const pending = undo ? 'reverting' : 'applying';
  const replay = !verify && entry.state === done;
  requireThat(p.id === id && (!proposal || isDeepStrictEqual(proposal, p)), 'Preview changed', 4);
  requireThat(allowed[action].includes(entry.state), 'Cannot ' + action + ' from ' + entry.state, 4);
  // Restore journaled bytes without executing the original edit handler.
  requireThat(undo ? p.project.adapter === project.adapter : isDeepStrictEqual(p.project, project),
    'Project or adapter changed', 4);
  const key = operationKey(p.tool);
  const [request] = p.operations;
  const outputs = outputMap(p);
  const refs = p.preconditions.slice(p.scope.length);
  const checkRefs = () => {
    if (!undo) for (const ref of refs) {
      requireThat(fileDigest(file(root, ref.path)) === ref.digest, 'Changed ' + ref.path, 4);
    }
  };
  checkRefs();
  if (!undo && !replay) checkTool(p, key);
  const conflicts = [];
  const changed = [];
  const rows = p.scope.map((name, i) => {
    const base = p.preconditions[i];
    const original = Buffer.from((entry.originals ?? [entry.original])[i], 'base64');
    requireThat(name === base.path && digest(original) === base.digest, 'Damaged journal', 6);
    const from = undo ? outputs.get(name) : base.digest;
    const to = undo ? base.digest : outputs.get(name);
    return { name, original, from, to };
  });
  const validate = (bytes, row) => digest(bytes) === row.to &&
    (undo || adapter.saveReload(bytes, request, key, row.name) === true);
  const stage = fs.mkdtempSync(path.join(db.folder, 'stage-'));
  try {
    // Stage the whole set before exposing any change. A retry accepts either side of
    // an interrupted rename, never a third value introduced by another writer.
    const writes = [];
    for (const [i, row] of rows.entries()) {
      const { name, original, from, to } = row;
      const current = snapshot(root, name);
      if (current.digest === to && (verify || replay || from === to || entry.state === pending ||
          (undo && entry.state === 'applying'))) {
        requireThat(validate(current.bytes, row), 'Reload failed ' + name, 5);
        continue;
      }
      if (current.digest !== from || verify || replay) {
        requireThat(undo && !replay && rows.length > 1, 'Edited ' + name, 4);
        conflicts.push(name);
        continue;
      }
      const bytes = undo ? original : adapter.apply(original, request, key, name);
      requireThat(digest(bytes) === to, 'Output changed since preview', 4);
      const copy = path.join(stage, String(i));
      fs.writeFileSync(copy, bytes);
      requireThat(validate(fs.readFileSync(copy), row), 'Staging failed ' + name, 5);
      writes.push({ row, copy, mode: current.mode });
    }
    if (replay) return entry.result;
    if (writes.length) {
      entry.state = pending;
      db.save(entry);
    }
    for (const { row, copy, mode } of writes) {
      const { name, from, to } = row;
      const bytes = fs.readFileSync(copy);
      requireThat(digest(bytes) === to, 'Staged file changed ' + name, 5);
      atomic(file(root, name), bytes, mode, () => {
        checkRefs();
        const last = snapshot(root, name);
        requireThat(last.digest === from && last.mode === mode, 'Concurrent edit ' + name, 4);
      });
      changed.push(name);
      requireThat(validate(snapshot(root, name).bytes, row), 'Reload failed ' + name, 5);
      if (rows.length > 1) {
        entry.progress = { action, changed };
        db.save(entry);
      }
    }
    requireThat(!conflicts.length, 'Preserved user edits in ' + conflicts.join(', '), 4);
    checkRefs();
    for (const { name, to } of rows) {
      requireThat(snapshot(root, name).digest === to, 'Concurrent edit ' + name, 4);
    }
    const result = { schema: 'ga.result/1', id, status: verify ? 'verified' : done, toolVersion: p.tool.version,
      inputDigest: p.inputDigest, buildDigest: summary(rows.map(r => ({ path: r.name, digest: r.to }))),
      changed, checks: undo ? ['original-bytes'] : p.checks, artifacts: [db.record(id)],
      warnings: ['File checks only. Native execution is separate.'], recovery: undo ? null : { change: id } };
    if (verify) entry.verification = result;
    else Object.assign(entry, { state: done, result });
    db.save(entry);
    return result;
  } catch (error) {
    if (changed.length) {
      error.exit = 6;
      error.message += ' Check journal ' + db.record(id);
    }
    throw error;
  } finally { fs.rmSync(stage, { recursive: true, force: true }); }
}
